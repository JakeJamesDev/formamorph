import type { ChatMessage } from '@/types';
import type { TurnPassRecord, TurnPassRequest, TurnPlanInput, TurnMaterial, TurnPassSubject } from './turnPlan';
import type { StatText, StatTextPrompts } from '@/lib/statTextPrompts';
import { renderPromptTemplateRuns, promptTemplatePieces } from '@/lib/promptTemplate';
import { REPLY_FORMAT_CHIP } from '@/lib/promptVariables';
import { layerValues, type TokenValues } from '@/lib/promptValues';
import {
  tilePieces, trimEndTiled, trimTiled, collapseBlankLines,
  type AnatomyPiece, type AnatomySource, type ContextLabel, type TiledRuns,
} from '@/lib/requestAnatomy';
import { NONE_PLACEHOLDER } from '@/lib/promptFallbacks';
import { estimateTokens } from '@/lib/memoryUtils';
import {
  buildCharacterUserMessage,
  buildDiaryUserMessage,
  buildStoryboardUserMessage,
  parseDirectorCast,
  type ParsedDirector,
} from '@/lib/stagedPlanning';
import { languageDirective } from '@/lib/languages';
import { stripLinksAndImages } from '@/lib/stripLinksAndImages';
import { matchLocationResponse, matchNarratedMoveResponse, matchRouterResponse } from '@/lib/locationMatch';
import {
  entityMoveCandidates, entityMoveOptions, entityMoveOptionsText, entityMoveStateText, entityMoveTimeLine, type EntityMove,
  type EntityReply,
} from '@/lib/entityFollowing';
import type { ResponseSchema } from '@/lib/aiRequest/responseSchema';
import { parseJsonReply } from '@/lib/aiRequest/jsonReply';
import { parseChoices } from '@/lib/choices';
import { parseStatUpdates } from '@/lib/statChanges';
import { INVENTORY_JSON_FORMAT, INVENTORY_TEXT_FORMAT, inventoryPassSchema, inventorySlotsFormat, parseInventoryReply } from '@/lib/inventory/pass';
import { backingStatIds } from '@/lib/currency';
import { toldLines } from '@/lib/actionList';
import { ownSkillsBlock, skillsBlock, storyboardSkillsBlock, type SkillOutcomeTable } from '@/lib/skillOutcomes';
import {
  parseSkillUses, skillPassList, skillPassReady, skillPassSchema, skillStatsLine, SKILL_JSON_FORMAT, SKILL_TEXT_FORMAT,
  type FoundSkillUse, type SkillStats,
} from '@/lib/skillPass';
import type { Currency, InventoryPassOp } from '@/types';
import { statRequestSchema, textPassTargets, type StatRequestSnapshot, type StatRequestTarget } from '@/lib/statRequest';
import {
  CLOCK_SCHEMA_FORMAT, CLOCK_TEXT_FORMAT, clockReadingSchema, parseClockReply, parseOpeningDaypart, type ClockReading,
} from '@/lib/gameClock';
import { parseWeatherReply, weatherPassSchema, weatherSchemaFormat, weatherTextFormat, type WeatherPassOffer } from '@/lib/weatherPass';
import type { WeatherKind } from '@/types';
import { ALL_WEATHER_KINDS } from '@/lib/weather';
import type { OverWindow } from '@/lib/hostedAi/hostedPromptCount';
import { cleanDiscoveredDescription, DISCOVER_LATER_LABEL, DISCOVER_PASSAGE_LABEL } from '@/lib/runtimeCharacters';
import {
  hasOocDirective,
  stripOocDirectives,
  planDirective,
  INLINE_THINKING_DIRECTIVE,
  STAT_PICK_FORMAT,
  ITEM_PICK_DEEDS,
  ITEM_PICK_FORMAT,
} from '@/components/game/GamePrompts';

/**
 * The turn's passes as data records. Each one owns its eligibility rule, its request assembly and its
 * response parse; nothing here reaches for React state, a clock, or a global.
 */

/**
 * Output caps per pass. The narration takes the request type's own default (null); the stat and location
 * passes size theirs from the world (below). The rest are sized for the verbose small tier (Rocinante 12B)
 * so a cast list or an intent completes rather than truncating mid-word.
 */
export const TURN_PASS_CAPS = {
  director: 320,
  character: 256,
  storyboard: 300,
  /** The precall planner's single call. */
  thinking: 256,
  summary: 200,
  /** One value like "2h"; anything longer is stray prose the parser ignores. */
  timePassed: 12,
  /** The clock pass's three-field JSON reply, with room for spacing. */
  timePassedSchema: 60,
  /** One daypart word. */
  openingTime: 8,
  /** A yes or no, a dash, and one weather word or "no change". */
  weather: 12,
  /** The Weather Pass's two-field JSON reply, with room for spacing. */
  weatherSchema: 40,
  /** A diary entry is one or two first-person sentences. */
  diary: 80,
  /** ~2 short paragraphs, trimmed to the last full sentence — headroom against a mid-word cut. */
  discoverEntity: 200,
  /** One line of tags: enough for a rich action line, not for prose. */
  sceneTags: 120,
  /** A handful of short options; room for the last one on a verbose model. */
  choices: 256,
  /** A yes or no. */
  moveCheck: 8,
  /** A handful of item operations: a busy turn moves five or six. */
  inventory: 320,
  /** The same turn with a slot on each new item: about 65 tokens an operation, and an equip for each item put on. */
  inventorySlots: 800,
  /** A few short `who`/`did`/`item` entries, or none. */
  itemPick: 160,
  /** A few uses, each a Skill id and its targets. */
  skillUses: 240,
} as const;

/** One stat line (a name, a sign and a number) per live stat, plus slack for a stray word. */
export const statUpdatesCap = (statCount: number): number => 16 * statCount + 16;

/** A `"Name":n,"Name max":n` pair per stat, each owner's key and braces, and the outer braces. */
export const statSchemaCap = (statCount: number, ownerCount = 1): number => 32 * statCount + 16 * ownerCount + 16;

/** The longest destination name the reply may echo, plus slack for quoting or a NONE. */
export const locationChangeCap = (destinations: readonly string[]): number =>
  estimateTokens(Math.max(0, ...destinations.map((name) => name.length))) + 8;

/** What `<IN FRAME>` renders to when the turn put nobody in the picture. */
export const SCENE_TAGS_EMPTY_CAST = 'nobody - an empty scene';

/**
 * The Request Anatomy sidecar (see lib/requestAnatomy). Every pass below assembles its request from
 * labeled pieces rather than describing it afterward, so the content IS the pieces joined and the runs
 * cannot drift from the text they index.
 */

/** A system prompt and the runs over it: what the author typed, against the values its chips inject. */
const systemTiled = (template: string, values: TokenValues): TiledRuns =>
  renderPromptTemplateRuns(template, values, { source: 'system-template' });

/** What each chip that holds another prompt's text, or the player's, is named for in a user message. */
const USER_CHIP_LABELS: Record<string, ContextLabel> = { '<PLAYER ACTION>': 'action', '<NARRATION>': 'narration' };

/** A user-message template and the runs over it. A few of the chips a user message carries hold what an
 *  earlier prompt wrote — the action, the narration, who is in frame — so those name what wrote them. */
const userTiled = (
  template: string,
  values: TokenValues,
  tokens?: Record<string, ContextLabel>,
): TiledRuns =>
  renderPromptTemplateRuns(template, values, {
    source: 'user-template',
    tokens: { ...USER_CHIP_LABELS, ...tokens },
  });

/** A tracker's user message over the action and the narration, for each reply format its pass can ask for. */
const userByFormat = (template: string, action: string, narration: string) => (format: string): TiledRuns =>
  userTiled(template, { '<PLAYER ACTION>': action, '<NARRATION>': narration, [REPLY_FORMAT_CHIP]: format });

/** A user message the app assembles outright, with nothing authored in it to point at. */
const assembledTiled = (text: string, contextLabel: ContextLabel): TiledRuns =>
  tilePieces([{ text, contextLabel }]);

/** The Skills block as a paragraph after what precedes it; nothing when it is empty. */
const skillsPieces = (block: string): AnatomyPiece[] =>
  (block ? [{ text: '\n\n', glue: true }, { text: block, contextLabel: 'skills' }] : []);

/** An assembled user message with the Skills block ahead of its closing ask, which stays last. */
const assembledWithSkills = (text: string, contextLabel: ContextLabel, block: string): TiledRuns => {
  const ask = text.lastIndexOf('\n\n');
  return tilePieces([{ text: text.slice(0, ask), contextLabel }, ...skillsPieces(block), { text: text.slice(ask), contextLabel }]);
};

/** A pass's request rebuilt on a smaller trimmable part, or null when nothing is left to trim. */
const refitWith = <T>(part: T | null, rebuild: (part: T) => TurnPassRequest<ChatMessage>) => {
  if (!part) return null;
  const { systemPrompt, messages, anatomy } = rebuild(part);
  return { systemPrompt, messages, anatomy };
};

/** One system prompt and one user message, joined to the sidecar that tiles them. */
const labeledRequest = (
  base: Omit<TurnPassRequest<ChatMessage>, 'systemPrompt' | 'messages' | 'anatomy'>,
  system: TiledRuns,
  message: TiledRuns,
): TurnPassRequest<ChatMessage> => ({
  ...base,
  systemPrompt: system.content,
  messages: [{ role: 'user', content: message.content }],
  anatomy: { system: system.runs, messages: [message.runs] },
});

/** A schema request that falls back to the text request's prompt when the endpoint refuses the schema. */
const withTextFallback = (
  textRequest: TurnPassRequest<ChatMessage>,
  schemaRequest: TurnPassRequest<ChatMessage>,
  responseSchema: ResponseSchema,
): TurnPassRequest<ChatMessage> => {
  const { systemPrompt, messages, maxTokens, anatomy } = textRequest;
  return { ...schemaRequest, responseSchema, textFallback: { systemPrompt, messages, maxTokens, anatomy } };
};

const isOpening = (input: TurnPlanInput): boolean => !input.isGameStarted;

/** The opening turn's action as history and every prompt but the narration's and the planners' hold it. */
export const OPENING_STAND_IN = 'START GAME';

/** The action every consumer but the narration and the planners sees: the opening turn's cue is a narrator
 *  directive that derails the other prompts, so they get the terse proxy instead. */
export const effectiveActionFor = (input: TurnPlanInput): string =>
  isOpening(input) ? OPENING_STAND_IN : input.action;

/** The action the narration writes from and the planners plan: on the opening turn, the cue the story opens on. */
const narratedAction = (input: TurnPlanInput, material: TurnMaterial): string =>
  isOpening(input) && material.action === OPENING_STAND_IN ? input.prompts.openingCue : material.action;

/** What a script's `turn.action` reads: the action the narration gets, trimmed. A written page one reads empty. */
export const scriptActionFor = (input: TurnPlanInput): string => {
  if (!isOpening(input)) return input.action.trim();
  if (input.writtenNarration?.trim()) return '';
  return (input.action === OPENING_STAND_IN ? input.prompts.openingCue : input.action).trim();
};

/**
 * The four assemblies a pass shares with a caller that asks the same thing outside a turn — the
 * Background Pass Queue, which works on a turn that has already been stored, and the standalone
 * re-rolls. Those callers have no Turn Plan to run, so they call these directly rather than
 * fabricating one; what matters is that the wording, and the conditions on it, exist once.
 */

/**
 * The choices system prompt, rendered against the scene's own entity roster. The language directive rides
 * the template's own `<LANGUAGE>` chip, so an author who moved or deleted it gets what they wrote; the
 * trailing trim is what lets that chip sit last and cost an English game nothing.
 */
export const choicesSystemTiled = (
  template: string,
  language: string,
  values: TokenValues,
): TiledRuns =>
  trimEndTiled(systemTiled(template, layerValues(values, { '<LANGUAGE>': languageDirective('choices', language) })));

export const choicesSystemPrompt = (
  template: string,
  language: string,
  values: TokenValues,
): string => choicesSystemTiled(template, language, values).content;

/** The digest's user message. A bracketed authorial direction never reaches it — it records story content. */
export const summaryUserTiled = (template: string, action: string, narration: string): TiledRuns =>
  userTiled(template, { '<PLAYER ACTION>': stripOocDirectives(action), '<NARRATION>': narration });

/** A headed block chip's value: its header over the text, or nothing at all. */
const headedBlock = (header: string, text: string): string => (text.trim() ? `${header}\n${text}` : '');

/**
 * The character note's user message. Blank lines left by an empty block collapse, and both ends are
 * trimmed, so a rewrite with nothing later sends exactly what a first note sends.
 */
const discoverUserTiled = (template: string, subject: TurnPassSubject, firstPassage: string): TiledRuns =>
  trimTiled(tilePieces(collapseBlankLines(promptTemplatePieces(
    template,
    {
      '<CHARACTER NAME>': subject.name.trim(),
      '<FIRST PASSAGE>': headedBlock(DISCOVER_PASSAGE_LABEL, firstPassage),
      '<LATER MATERIAL>': headedBlock(DISCOVER_LATER_LABEL, (subject.laterMaterial ?? []).join('\n\n')),
    },
    { source: 'user-template', tokens: { '<FIRST PASSAGE>': 'narration' } },
  ))));

/**
 * A foreground post-narration request's label behavior. Dispatched together, the batch shows one steady
 * label instead of three racing writes; dispatched one at a time, each pass names itself.
 */
const quietInBatch = (input: TurnPlanInput): boolean => input.settings.concurrentTurnRequests;

/** Past narration text as the Strip Links And Images setting sends it. */
const strippedText = (text: string, input: TurnPlanInput): string =>
  input.settings.stripLinksAndImages ? stripLinksAndImages(text) : text;

const strippedEntries = (entries: string[], input: TurnPlanInput): string[] =>
  entries.map((entry) => strippedText(entry, input));

const stageValues = (material: TurnMaterial): TokenValues =>
  layerValues(material.ctx, { '<ACTIVE CHARACTER GUIDANCE>': material.activeCharacterGuidance });

const subjectOf = (material: TurnMaterial): TurnPassSubject => {
  if (!material.subject) throw new Error('this pass runs once per subject, and none was given');
  return material.subject;
};

// A silent pass never shows a label at all, so `quiet` is moot for it.
const silentOn = (material: TurnMaterial): Pick<TurnPassRequest, 'silent' | 'attachTurnId' | 'quiet'> => ({
  silent: true,
  attachTurnId: material.turnId,
  quiet: true,
});

/** Resolve the move up front, from the action alone, so the whole turn runs in the new location. */
const locationAutoPass: TurnPassRecord<string | null> = {
  id: 'locationAuto',
  type: 'locationChange',
  stage: 'preNarration',
  fanOut: false,
  // Nowhere to go means nothing to route: the reply is matched against the destination list, so with it
  // empty the call cannot produce a move however the model answers.
  isDue: (input) =>
    !isOpening(input) &&
    input.settings.locationAutoApply &&
    input.settings.locationChangeEnabled &&
    input.destinationCount > 0 &&
    input.prompts.locationChange !== '' &&
    input.hasCurrentLocation,
  // Rendered against the pre-move context: no narration exists yet, and the move it decides is what
  // scopes every later pass.
  buildRequest: (input, material) => labeledRequest(
    { type: 'locationChange', maxTokens: locationChangeCap(material.destinations), silent: false, quiet: false },
    systemTiled(input.prompts.locationChange, material.baseCtx),
    userTiled(input.prompts.locationChangeUser, { '<PLAYER ACTION>': material.action }),
  ),
  parseResponse: (raw, material) => matchRouterResponse(raw, material.destinations, material.farDestinations ?? [], material.here),
  fold: (parsed) => (parsed === null ? {} : { moved: true }),
};

/** The narrated-move request: where the narration left the player, among the places they can go. A yes/no
 *  check goes first, so the place question is asked only of a narration that moved them. The opening has no
 *  action of the player's. */
const narratedMoveRequest = (input: TurnPlanInput, material: TurnMaterial, quiet: boolean): TurnPassRequest<ChatMessage> => {
  const turn = { '<PLAYER ACTION>': isOpening(input) ? '' : material.action, '<NARRATION>': material.narration };
  return {
    ...labeledRequest(
      { type: 'narratedMove', silent: false, quiet, maxTokens: locationChangeCap(material.destinations) },
      systemTiled(input.prompts.narratedMove, material.ctx),
      userTiled(input.prompts.narratedMoveUser, turn),
    ),
    ...(input.prompts.moveCheck !== '' && {
      check: labeledRequest(
        { type: 'moveCheck', silent: false, quiet, maxTokens: TURN_PASS_CAPS.moveCheck },
        systemTiled(input.prompts.moveCheck, material.ctx),
        userTiled(input.prompts.moveCheckUser, turn),
      ),
    }),
  };
};

/** After the narration, follow a move the story made. Auto mode only, and only when nothing moved the player
 *  before the narration. */
const narratedMovePass: TurnPassRecord<string | null> = {
  id: 'narratedMove',
  type: 'narratedMove',
  stage: 'narratedMove',
  fanOut: false,
  companion: true,
  isDue: (input) =>
    input.settings.locationAutoApply &&
    input.settings.locationChangeEnabled &&
    input.destinationCount > 0 &&
    input.prompts.narratedMove !== '' &&
    input.hasCurrentLocation,
  isReady: (material) => !material.moved,
  buildRequest: (input, material) => narratedMoveRequest(input, material, false),
  parseResponse: (raw, material) => matchNarratedMoveResponse(raw, material.destinations, material.here),
};

/** After the narration, ask whether the story moved the player and offer it. Suggest mode only. */
const locationSuggestPass: TurnPassRecord<string | null> = {
  id: 'locationSuggest',
  type: 'narratedMove',
  stage: 'postNarration',
  fanOut: false,
  // A single-location world has nowhere to move, so don't run it even when enabled.
  isDue: (input) =>
    !isOpening(input) &&
    !input.settings.locationAutoApply &&
    input.settings.locationChangeEnabled &&
    input.locationCount > 1 &&
    input.prompts.narratedMove !== '',
  buildRequest: (input, material) => narratedMoveRequest(input, material, quietInBatch(input)),
  parseResponse: (raw, material) => matchNarratedMoveResponse(raw, material.destinations, material.here),
};

/** The tokens each subject's key and quotes add to its line in the schema reply. */
const JSON_REPLY_SLACK = 6;

/** `tiled` with `text` appended as its own run. */
const withAppended = ({ content, runs }: TiledRuns, text: string, contextLabel: ContextLabel): TiledRuns => ({
  content: content + text,
  runs: text ? [...runs, { start: content.length, end: content.length + text.length, contextLabel }] : runs,
});

/** `user` with the Skills block after it. */
const withSkills = (user: TiledRuns, block: string): TiledRuns => withAppended(user, block && `\n\n${block}`, 'skills');

/** What `<CHARACTER NAME>` renders in a saved entity location template that still holds it (Q117): the request
 *  covers every subject at once. */
const SAVED_TEMPLATE_CHARACTER_NAME = 'each character listed';

const movesOf = (subject: TurnPassSubject) => subject.moves ?? entityMoveOptions(false);

/** The story minute the subject's request reads. Its time line and wait ends need one. */
const clockOf = (subject: TurnPassSubject): number => {
  if (subject.moveClock === undefined) throw new Error('an entity location request needs the story clock');
  return subject.moveClock;
};

/** Each line a subject is offered, with the move it stands for. */
const subjectCandidates = (subject: TurnPassSubject): [string, EntityMove][] =>
  entityMoveCandidates(movesOf(subject), subject.destinations ?? [], clockOf(subject));

/** Each subject's name in the request, in order. A later namesake is numbered from (2), so each reply maps back. */
export const entityReplyKeys = (subjects: readonly TurnPassSubject[]): string[] => {
  const seen = new Map<string, number>();
  return subjects.map(({ name }) => {
    const count = (seen.get(name) ?? 0) + 1;
    seen.set(name, count);
    return count === 1 ? name : `${name} (${count})`;
  });
};

/** The entity location request's schema: one field per subject, each from that subject's closed list. */
export const entityMovesSchema = (subjects: readonly TurnPassSubject[]): ResponseSchema => {
  const keys = entityReplyKeys(subjects);
  return {
    name: 'entity_moves',
    schema: {
      type: 'object', additionalProperties: false, required: keys,
      properties: Object.fromEntries(subjects.map((subject, i) => [
        keys[i], { type: 'string' as const, enum: subjectCandidates(subject).map(([label]) => label) },
      ])),
    },
  };
};

/** The entity location request's reply format: the time, the ask, then each subject's state and closed list. */
const entityMovesFormat = (subjects: readonly TurnPassSubject[], json: boolean): string => {
  const keys = entityReplyKeys(subjects);
  const blocks = subjects.map((subject, i) => {
    const moves = movesOf(subject);
    const list = entityMoveOptionsText(moves, subject.destinations ?? [], clockOf(subject));
    return `## ${keys[i]}\n${entityMoveStateText(keys[i], moves.includes('keepFollowing'))}\nLines for ${keys[i]}:\n${list}`;
  });
  const ask = json
    ? 'Decide for each character alone. Reply for each character with the one line from their own list that fits.'
    : 'Decide for each character alone. Reply with one row per character: the name, a colon, and one line from their own list. Write nothing else.';
  return `${entityMoveTimeLine(clockOf(subjects[0]))}\n${ask}\n\n${blocks.join('\n\n')}`;
};

/** `pieces` tiled, with blank lines before the Reply Format chip cut to one, so a narration that ends in blank
 *  lines adds none. Without the chip, the message ends at its last word. */
const tiledBeforeFormat = (pieces: AnatomyPiece[]): TiledRuns => {
  const at = pieces.findIndex((piece) => piece.chip === REPLY_FORMAT_CHIP);
  if (at < 0) return trimEndTiled(tilePieces(pieces));
  const before = pieces.slice(0, at);
  const text = before.map((piece) => piece.text).join('');
  const blank = text.slice(text.trimEnd().length);
  let cut = blank.length;
  const head = before.reduceRight<AnatomyPiece[]>((kept, piece) => {
    const end = Math.max(0, piece.text.length - cut);
    cut -= piece.text.length - end;
    return [{ ...piece, text: piece.text.slice(0, end) }, ...kept];
  }, []);
  const gap = blank.split('\n').length > 2 ? '\n\n' : blank;
  return tilePieces([...head, { source: 'user-template', text: gap }, ...pieces.slice(at)]);
};

/**
 * The turn's one entity location request: the system prompt over `values`, and the user message over the action,
 * the narration and the reply format, which covers every subject. The schema request carries the text request
 * as its fallback; an endpoint that refused the schema before gets the text request alone.
 */
const entityLocationRequest = (
  input: TurnPlanInput, subjects: readonly TurnPassSubject[], material: TurnMaterial, values: TokenValues, narration: string,
): TurnPassRequest<ChatMessage> => {
  const keys = entityReplyKeys(subjects);
  const system = systemTiled(input.prompts.entityLocation, layerValues(values, { '<CHARACTER NAME>': SAVED_TEMPLATE_CHARACTER_NAME }));
  const user = (json: boolean) => tiledBeforeFormat(promptTemplatePieces(
    input.prompts.entityLocationUser,
    {
      '<CHARACTER NAME>': SAVED_TEMPLATE_CHARACTER_NAME,
      '<PLAYER ACTION>': material.action,
      '<NARRATION>': narration,
      // Each subject's state and list ride in the reply format (Q117); a saved template that still holds these
      // chips sends nothing there.
      '<MOVE STATE>': '',
      '<MOVE OPTIONS>': '',
      [REPLY_FORMAT_CHIP]: entityMovesFormat(subjects, json),
    },
    { source: 'user-template', tokens: USER_CHIP_LABELS },
  ));
  // One row per subject: its key, a colon, and its longest line.
  const cap = subjects.reduce(
    (sum, subject, i) => sum + estimateTokens(keys[i].length + 2) + locationChangeCap(subjectCandidates(subject).map(([label]) => label)), 0,
  );
  const shared = { type: 'entityLocation' as const, silent: false, quiet: true };
  const textRequest = labeledRequest({ ...shared, maxTokens: cap }, system, user(false));
  if (input.settings.entityLocationTextPass) return textRequest;
  return withTextFallback(
    textRequest,
    labeledRequest(
      { ...shared, maxTokens: cap + JSON_REPLY_SLACK * subjects.length }, system, user(true),
    ),
    entityMovesSchema(subjects),
  );
};

/** A schema reply's fields that hold a line, by key. Null when the reply is not a JSON object. */
const jsonReplies = (raw: string): Map<string, string> | null => {
  const parsed = parseJsonReply(raw);
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return null;
  return new Map(Object.entries(parsed).flatMap(([key, line]): [string, string][] => (typeof line === 'string' ? [[key, line]] : [])));
};

/** A text reply's rows, by the key each starts with. The first row for a key wins; a row naming no key is dropped. */
const textReplies = (raw: string, keys: readonly string[]): Map<string, string> => {
  const said = new Map<string, string>();
  for (const row of raw.split('\n')) {
    const text = row.replace(/\*\*/g, '').replace(/^[\s>*•-]+/, '').trim();
    const colon = text.indexOf(':');
    if (colon < 0) continue;
    const head = text.slice(0, colon).trim().toLowerCase();
    const key = keys.find((k) => k.toLowerCase() === head);
    if (key && !said.has(key)) said.set(key, text.slice(colon + 1).trim());
  }
  return said;
};

/** Each subject's matched move, in subject order, null where the reply has nothing usable for it. A key the
 *  request did not ask about is ignored, and a place a subject was not offered, and so not allowed, matches
 *  nothing. */
export const parseEntityMoves = (raw: string, subjects: readonly TurnPassSubject[]): EntityReply[] => {
  const keys = entityReplyKeys(subjects);
  const said = jsonReplies(raw) ?? textReplies(raw, keys);
  return subjects.flatMap((subject, i) => {
    if (!subject.entity) return [];
    const line = said.get(keys[i]);
    const candidates = subjectCandidates(subject);
    const matched = line === undefined ? null : matchLocationResponse(line, candidates.map(([label]) => label));
    return [{ entity: subject.entity, move: candidates.find(([label]) => label === matched)?.[1] ?? null }];
  });
};

/**
 * One entity location pass: every tracked entity in the scene, asked in one request beside the router that
 * `router` names. `scope` reads the context and the narration its stage sees.
 */
const entityLocationPass = (
  id: 'entityLocationAuto' | 'entityLocationSuggest',
  stage: TurnPassRecord['stage'],
  router: TurnPassRecord<string | null>,
  scope: (material: TurnMaterial) => { values: TokenValues; narration: string },
): TurnPassRecord<EntityReply[]> => {
  const subjects = (material: TurnMaterial): TurnPassSubject[] => material.subjects?.[id] ?? [];
  return {
    id,
    type: 'entityLocation',
    stage,
    fanOut: false,
    companion: true,
    isDue: (input) => router.isDue(input) && input.settings.entityMovement && input.prompts.entityLocation !== '',
    isReady: (material) => subjects(material).length > 0,
    buildRequest: (input, material) => {
      const { values, narration } = scope(material);
      return entityLocationRequest(input, subjects(material), material, values, narration);
    },
    parseResponse: (raw, material) => parseEntityMoves(raw, subjects(material)),
  };
};

/** Before the narration, from the action alone. */
const entityLocationAutoPass = entityLocationPass(
  'entityLocationAuto', 'preNarration', locationAutoPass, (material) => ({ values: material.baseCtx, narration: '' }),
);

/** After the narration, in suggest mode only. */
const entityLocationSuggestPass = entityLocationPass(
  'entityLocationSuggest', 'postNarration', locationSuggestPass, (material) => ({ values: material.ctx, narration: material.narration }),
);

/** The precall planner: one call that lays out the turn before the narration. */
const thinkingPass: TurnPassRecord<ParsedDirector> = {
  id: 'thinking',
  type: 'thinking',
  stage: 'planning',
  fanOut: false,
  isDue: (input) => input.settings.thinkingMode === 'precall',
  // Framed as a single instruction: reusing the narration's message history primes the model to continue
  // the story instead of planning it.
  buildRequest: (input, material) => {
    const pieces: AnatomyPiece[] = [];
    if (material.plannerRecap) pieces.push({ text: material.plannerRecap, contextLabel: 'condensed' }, { text: '\n\n', glue: true });
    if (material.lastStory) pieces.push({ text: `What just happened:\n${material.lastStory}`, contextLabel: 'past-narration' }, { text: '\n\n', glue: true });
    pieces.push(
      { text: `The player's next action: ${narratedAction(input, material)}`, contextLabel: 'action' },
      ...skillsPieces(skillsBlock(material.skillOutcomes)),
      { text: '\n\n', glue: true },
      { text: 'List the cast and lay out the beats now. Do not narrate.', contextLabel: 'mode-directive' },
    );
    const { refitPlanner } = material;
    return {
      ...labeledRequest(
        { type: 'thinking', maxTokens: TURN_PASS_CAPS.thinking, silent: false, quiet: false },
        systemTiled(input.prompts.thinking, material.ctx),
        tilePieces(pieces),
      ),
      ...(refitPlanner && { fit: (over: OverWindow) => refitWith(refitPlanner(over), (band) => thinkingPass.buildRequest(input, { ...material, ...band })) }),
    };
  },
  parseResponse: (raw) => parseDirectorCast(raw),
};

/** Staged pass 1: who is in the scene and what carries over. */
const directorPass: TurnPassRecord<ParsedDirector> = {
  id: 'director',
  type: 'director',
  stage: 'planning',
  fanOut: false,
  isDue: (input) => input.settings.thinkingMode === 'staged',
  buildRequest: (input, material) => labeledRequest(
    { type: 'director', maxTokens: TURN_PASS_CAPS.director, silent: false, quiet: false },
    systemTiled(input.prompts.director, stageValues(material)),
    // The narration the director reads is the previous turn's, so it is named as the past rather than as
    // this turn's own — nothing has been written yet.
    withSkills(userTiled(
      input.prompts.directorUser,
      { '<NARRATION>': material.lastStory || NONE_PLACEHOLDER, '<PLAYER ACTION>': narratedAction(input, material) },
      { '<NARRATION>': 'past-narration' },
    ), skillsBlock(material.skillOutcomes)),
  ),
  parseResponse: (raw) => parseDirectorCast(raw),
};

/** Staged pass 2: what one cast member wants and does this turn. One request per chosen character. */
const characterPass: TurnPassRecord<string> = {
  id: 'character',
  type: 'character',
  stage: 'planning',
  fanOut: true,
  isDue: (input) => input.settings.thinkingMode === 'staged',
  buildRequest: (input, material) => {
    const subject = subjectOf(material);
    return labeledRequest(
      { type: 'character', maxTokens: TURN_PASS_CAPS.character, silent: false, quiet: false },
      systemTiled(input.prompts.character, layerValues(stageValues(material), { '<CHARACTER NAME>': subject.name })),
      assembledWithSkills(
        buildCharacterUserMessage({
          character: { name: subject.name, stance: subject.stance, entity: subject.entity },
          stats: subject.stats,
          scene: material.directorScene,
          action: narratedAction(input, material),
          diary: subject.diary && strippedEntries(subject.diary, input),
          recap: material.lastStory,
        }),
        'character-brief',
        ownSkillsBlock(material.skillOutcomes, subject.entity?.id),
      ),
    );
  },
  parseResponse: (raw) => raw,
};

/** Staged pass 3: reconcile the cast's independent intents into one plan for the turn. */
const storyboardPass: TurnPassRecord<string> = {
  id: 'storyboard',
  type: 'storyboard',
  stage: 'planning',
  fanOut: false,
  isDue: (input) => input.settings.thinkingMode === 'staged',
  // With nobody in the cast there is nothing to reconcile, and a storyboard would only invent filler.
  isReady: (material) => material.npcCastSize > 0,
  buildRequest: (input, material) => labeledRequest(
    { type: 'storyboard', maxTokens: TURN_PASS_CAPS.storyboard, silent: false, quiet: false },
    systemTiled(input.prompts.storyboard, stageValues(material)),
    assembledWithSkills(
      buildStoryboardUserMessage({
        recap: material.lastStory,
        scene: material.directorScene,
        intents: material.intents,
        overflow: material.overflow,
        action: narratedAction(input, material),
      }),
      'intents',
      storyboardSkillsBlock(material.skillOutcomes),
    ),
  ),
  parseResponse: (raw) => raw,
};

/** Lines under the preset's wrapper line, after the action; a blank wrapper sends the lines alone. */
function listPieces(wrapper: string, lines: string, source: AnatomySource, contextLabel: ContextLabel): AnatomyPiece[] {
  if (!lines) return [];
  return [
    { text: '\n\n', glue: true },
    ...(wrapper.trim() ? [{ text: wrapper, source }, { text: '\n', glue: true }] : []),
    { text: lines, contextLabel },
  ];
}

/**
 * The turn's story text. Its system prompt is assembled by the caller (dictionary scan, banded history,
 * notes fallback); what the pass owns is the final user turn — the action as the model receives it, plus
 * whatever this turn's mode rides on it.
 */
export const narrationPass: TurnPassRecord<string> = {
  id: 'narration',
  type: 'narration',
  stage: 'narration',
  fanOut: false,
  isDue: () => true,
  buildRequest: (input, material) => {
    // The opening turn sends the player's (editable) cue verbatim; the legacy "START GAME" sentinel maps
    // to the cue this world opens on. Later turns send the bare action, matching the stored history shape.
    const actionText = narratedAction(input, material);
    // The user template and the OOC rider apply only with thinking off — plan and inline modes append
    // their own directives, which must never sandwich against custom text.
    const ridden = hasOocDirective(actionText) && input.prompts.oocDirective.trim();
    // The message is assembled as labeled pieces, so the Request Anatomy sidecar below cannot describe a
    // message the model isn't sent: the content IS the pieces joined.
    const pieces: AnatomyPiece[] =
      input.settings.thinkingMode === 'off'
        ? [
            ...promptTemplatePieces(
              input.prompts.narrationUser,
              { '<PLAYER ACTION>': actionText },
              { source: 'user-template', tokens: { '<PLAYER ACTION>': 'action' } },
            ),
            ...(ridden
              ? [{ text: '\n\n', glue: true }, { text: input.prompts.oocDirective, source: 'direction' as const }]
              : []),
            // The told panel actions (Q19), then the player's own Effects.
            ...listPieces(input.prompts.actionList, input.toldActions?.length ? toldLines(input.toldActions, input.calendar) : '', 'action-list', 'listed-actions'),
            ...listPieces(input.prompts.effects, material.playerEffects ?? '', 'effects', 'held-effects'),
          ]
        : [{ text: actionText, contextLabel: 'action' }];
    // In every Thinking Mode, unlike the lists above: without it the narrator can only invent how a Skill ends.
    pieces.push(...skillsPieces(skillsBlock(material.skillOutcomes)));
    // Both directives ride the final user turn, adjacent to where the model writes — recency is what makes
    // small models actually honor them.
    if (input.settings.thinkingMode === 'inline') pieces.push({ text: INLINE_THINKING_DIRECTIVE, contextLabel: 'mode-directive' });
    if (material.turnPlan) pieces.push({ text: planDirective(material.turnPlan), contextLabel: 'turn-plan' });
    const finalTurn = tilePieces(pieces);
    // A caller that assembled the history without a sidecar leaves those messages unlabeled rather than
    // misaligning the ones this pass does own.
    const historyRuns =
      material.historyRuns.length === material.trimmedHistory.length
        ? material.historyRuns
        : material.trimmedHistory.map(() => []);
    const { refitHistory } = material;
    return {
      type: 'narration',
      systemPrompt: material.narrationSystemPrompt,
      messages: [...material.trimmedHistory, { role: 'user', content: finalTurn.content }],
      maxTokens: null,
      silent: false,
      quiet: false,
      anatomy: { system: material.narrationSystemPromptRuns, messages: [...historyRuns, finalTurn.runs] },
      ...(refitHistory && { fit: (over: OverWindow) => refitWith(refitHistory(over), (history) => narrationPass.buildRequest(input, { ...material, ...history })) }),
    };
  },
  parseResponse: (raw) => raw,
};

/** What the player could do next. Sees only who is in the scene, never the whole location roster. */
export const choicesPass: TurnPassRecord<string[]> = {
  id: 'choices',
  type: 'choices',
  stage: 'postNarration',
  fanOut: false,
  isDue: (input) => input.settings.choicesEnabled,
  buildRequest: (input, material) => labeledRequest(
    { type: 'choices', maxTokens: TURN_PASS_CAPS.choices, silent: false, quiet: quietInBatch(input) },
    choicesSystemTiled(input.prompts.choices, input.settings.language, layerValues(material.ctx, material.sceneEntityTokens)),
    userTiled(input.prompts.choicesUser, {
      '<PLAYER ACTION>': material.effectiveAction,
      '<NARRATION>': material.narration,
    }),
  ),
  parseResponse: (raw) => parseChoices(raw),
};

/** The stat pass's prompts: the schema request's, and the text pass's where a built-in preset supplies them. */
export interface StatPrompts {
  system: string;
  user: string;
  text: StatText;
}

/** The stat request's item line (Q53): the items whose effects the game applies, so the tracker leaves them out. */
export const statItemEffectsLine = (names: readonly string[]): string =>
  `

The game applies what these items do to stats when they are equipped, used or consumed: ${names.join(', ')}. The readings already hold those changes; record the other changes this turn made.`;

/** What the Inventory pass's schema request adds to the prompt in a world with Bodies: the slots a new item can take (Q2). */
export const inventorySlotsLine = (names: readonly string[]): string =>
  `

The world's slots: ${names.join(', ')}.
A new item is one that Items Here does not list. It arrives by a gain, or by a buy from its seller, and never by a transfer. An item Items Here marks hidden is already listed, so it has a reveal when it comes into view.`;

/** A system prompt with the line `lineOf` words after it, when there are names for it. */
const withNamesLine = (system: TiledRuns, names: readonly string[] | undefined, lineOf: (names: readonly string[]) => string): TiledRuns =>
  (names?.length ? withModeLine(system, lineOf(names)) : system);

/** A system prompt with `line` after it, out of the author's reach. */
const withModeLine = (system: TiledRuns, line: string): TiledRuns => withAppended(system, line, 'mode-directive');

/** What a stat request is built over, besides its prompts and values. */
interface StatRequestBase {
  statCount: number;
  statRequest?: StatRequestSnapshot;
  quiet: boolean;
  itemNames?: readonly string[];
  skillStats?: readonly SkillStats[];
}

/** A stat request's system prompt with the lines on what the game itself changes: the items', then the Skills' over the `asked` stats. */
const withGameLines = (
  system: TiledRuns, { itemNames, skillStats }: StatRequestBase, asked: readonly StatRequestTarget[] = [], listsMovedOnly = false,
): TiledRuns => withModeLine(withNamesLine(system, itemNames, statItemEffectsLine), skillStatsLine(skillStats, asked, listsMovedOnly));

/** The text pass's prompts. A side with no built-in text wording is sent as written. */
const resolveStatText = ({ system, user, text }: StatPrompts): StatTextPrompts => ({
  system: text.system ?? system,
  user: text.user ?? user,
});

/**
 * The stat request: the schema request over every owner, carrying the player's text pass as its fallback. A
 * snapshot marked for the text pass, or none at all, sends the text pass alone. Nothing is appended for any
 * language: the reply echoes the stats' authored names, which a translation rider would only invite the model
 * to translate.
 */
export function statUpdatesRequest(
  prompts: StatPrompts,
  values: { ctx: TokenValues; action: string; narration: string },
  base: StatRequestBase,
): TurnPassRequest<ChatMessage> {
  const { statRequest } = base;
  const user = { '<PLAYER ACTION>': values.action, '<NARRATION>': values.narration };
  const shared = { type: 'statUpdates' as const, silent: false, quiet: base.quiet, statRequest };
  const text = resolveStatText(prompts);
  const textStats = statRequest ? textPassTargets(statRequest).length : base.statCount;
  const textRequest = labeledRequest(
    { ...shared, maxTokens: statUpdatesCap(textStats) },
    withGameLines(systemTiled(text.system, layerValues(values.ctx, statRequest?.context)), base, statRequest && textPassTargets(statRequest), true),
    userTiled(text.user, user),
  );
  if (!statRequest || statRequest.textPass) return textRequest;
  const schemaRequest = labeledRequest(
    { ...shared, maxTokens: statSchemaCap(statRequest.targets.length, new Set(statRequest.targets.map((t) => t.ownerKey)).size) },
    withGameLines(systemTiled(prompts.system, layerValues(values.ctx, statRequest.context)), base, statRequest.targets),
    userTiled(prompts.user, user),
  );
  const responseSchema = statRequestSchema(statRequest);
  // With no stat of the player's, the text pass has nothing to ask.
  return textStats > 0 ? withTextFallback(textRequest, schemaRequest, responseSchema) : { ...schemaRequest, responseSchema };
}

/** Whether a stat request has a stat to ask about on the path it takes. No snapshot sends the text pass. */
export const statRequestReady = (snapshot: StatRequestSnapshot | undefined): boolean =>
  !snapshot || (snapshot.textPass ? textPassTargets(snapshot) : snapshot.targets).length > 0;

// A world with no live stats would only get hallucinated stat names that match nothing.
const statPassDue = (input: TurnPlanInput): boolean => input.settings.statUpdatesEnabled && input.settings.statCount > 0;

/** Whether a turn picks before its stat pass: a schema stat request with a stat to ask about. */
export const statPickReady = (snapshot: StatRequestSnapshot | undefined): snapshot is StatRequestSnapshot =>
  !!snapshot && !snapshot.textPass && snapshot.targets.length > 0;

/** A short reply: a few ids, or none. */
export const statPickCap = (statCount: number): number => 16 * statCount + 40;

/** A stat as the pick names it: its owner's key, a slash, and its own key. */
const statPickId = (target: StatRequestTarget): string => `${target.ownerKey}/${target.key}`;

/** The pick's schema: the moved stats, each one of the request's ids. */
export const statPickSchema = (snapshot: StatRequestSnapshot): ResponseSchema => ({
  name: 'stat_pick',
  schema: {
    type: 'object', additionalProperties: false, required: ['stats'],
    properties: { stats: { type: 'array', items: { type: 'string', enum: snapshot.targets.map(statPickId) } } },
  },
});

/** The Stat Pick's schema request. */
export function statPickRequest(
  prompts: { system: string; user: string },
  values: { ctx: TokenValues; narration: string },
  base: StatRequestBase,
): TurnPassRequest<ChatMessage> {
  const { statRequest } = base;
  const shared = {
    type: 'statPick' as const, silent: false, quiet: base.quiet, statRequest,
    maxTokens: statPickCap(statRequest ? statRequest.targets.length : base.statCount),
  };
  const readings = layerValues(values.ctx, statRequest?.context);
  const system = withGameLines(
    systemTiled(prompts.system, layerValues(readings, { [REPLY_FORMAT_CHIP]: STAT_PICK_FORMAT })), base, statRequest?.targets, true,
  );
  const user = userTiled(prompts.user, { '<NARRATION>': values.narration });
  const request = labeledRequest(shared, system, user);
  return statRequest ? { ...request, responseSchema: statPickSchema(statRequest) } : request;
}

/** `Owner/Stat`, `Owner - Stat` or `Owner: Stat`, read against the request's targets. */
const pickedTarget = (id: string, targets: readonly StatRequestTarget[]): StatRequestTarget | undefined =>
  targets.find((target) => {
    if (!id.startsWith(target.ownerKey)) return false;
    const rest = id.slice(target.ownerKey.length);
    return [/^\s*\/\s*/, /^\s+-\s+/, /^\s*:\s*/].some((sep) => sep.test(rest) && rest.replace(sep, '') === target.key);
  });

/** One field of a JSON-object reply, any code fence removed. Undefined when the reply is not an object. */
function replyField(raw: string, field: string): unknown {
  const text = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  const reply = text.startsWith('{') ? parseJsonReply(text) : null;
  return reply && typeof reply === 'object' && !Array.isArray(reply) ? (reply as Record<string, unknown>)[field] : undefined;
}

/** The stats a pick reply's `stats` array names, in reply order. Null when it is unreadable or names a stat not asked. */
export function readStatPick(raw: string, snapshot: StatRequestSnapshot): StatRequestTarget[] | null {
  const ids = replyField(raw, 'stats');
  if (!Array.isArray(ids)) return null;
  const picked = ids.map((id) => (typeof id === 'string' ? pickedTarget(id.trim(), snapshot.targets) : undefined));
  return picked.every((target) => target !== undefined) ? [...new Set(picked as StatRequestTarget[])] : null;
}

/**
 * The stats the turn moved, named before the stat pass. Its answer decides whether the stat pass goes out; a failed
 * call drops it and the stat pass goes out as without it.
 */
export const statPickPass: TurnPassRecord<StatRequestTarget[] | null> = {
  id: 'statPick',
  type: 'statPick',
  stage: 'postNarration',
  fanOut: false,
  companion: true,
  isDue: (input) => statPassDue(input) && !input.settings.worldStatPrompt,
  isReady: (material) => statPickReady(material.statRequest),
  buildRequest: (input, material) => statPickRequest(
    { system: input.prompts.statPick, user: input.prompts.statPickUser },
    { ctx: material.statCtx ?? material.ctx, narration: material.narration },
    {
      statCount: input.settings.statCount, statRequest: material.statRequest, quiet: quietInBatch(input), skillStats: material.skillStats,
      ...(input.settings.inventoryDue && { itemNames: material.statItemNames }),
    },
  ),
  parseResponse: (raw, material) => (material.statRequest ? readStatPick(raw, material.statRequest) : null),
  fold: (statPick) => ({ statPick }),
};

/**
 * A stat pass sent outside a turn, behind its Stat Pick as a turn sends it. Null when the pick named no stat, so no
 * stat request went out; any other pick outcome sends it, given the picked stats or null for the full request.
 */
export async function statsAfterPick<T>(
  snapshot: StatRequestSnapshot,
  sendPick: () => Promise<string>,
  sendStats: (picked: readonly StatRequestTarget[] | null) => Promise<T>,
  signal?: AbortSignal,
): Promise<T | null> {
  if (!statPickReady(snapshot)) return sendStats(null);
  const picked = await sendPick().then((raw) => readStatPick(raw, snapshot), (error: unknown) => {
    if (signal?.aborted) throw error;
    return null;
  });
  return picked?.length === 0 ? null : sendStats(picked);
}

/** How the turn moved every present owner's stats. */
export const statUpdatesPass: TurnPassRecord<ReturnType<typeof parseStatUpdates>> = {
  id: 'statUpdates',
  type: 'statUpdates',
  stage: 'postNarration',
  fanOut: false,
  isDue: statPassDue,
  after: 'statPick',
  // Entities join once the narration names who is present, and the text pass skips them. An empty pick sends none.
  isReady: (material) => statRequestReady(material.statRequest) && material.statPick?.length !== 0,
  buildRequest: (input, turn) => {
    const requestOver = (material: TurnMaterial) => statUpdatesRequest(
      { system: input.prompts.statUpdates, user: input.prompts.statUpdatesUser, text: input.prompts.statText },
      { ctx: material.statCtx ?? material.ctx, action: material.effectiveAction, narration: material.narration },
      {
        statCount: input.settings.statCount, statRequest: material.statRequest, quiet: quietInBatch(input), skillStats: material.skillStats,
        ...(input.settings.inventoryDue && { itemNames: material.statItemNames }),
      },
    );
    if (!turn.statPick?.length || !turn.pickedStatRequest) return requestOver(turn);
    // A pick narrows the request to the stats it named.
    const picked = requestOver({ ...turn, ...turn.pickedStatRequest(turn.statPick) });
    if (picked.textFallback || !picked.statRequest) return picked;
    // The text pass skips entity stats, so a pick of only those falls back to the full text pass.
    const { textFallback } = requestOver(turn);
    return textFallback ? { ...picked, statRequest: { ...picked.statRequest, textRequest: turn.statRequest }, textFallback } : picked;
  },
  parseResponse: (raw) => parseStatUpdates(raw),
};

/**
 * The Inventory pass's request: the schema request, carrying the text request as its fallback. An endpoint that
 * refused the schema before gets the text request alone. Each request fills the Reply Format chip with its own format.
 */
export function inventoryRequest(
  prompts: { system: string; user: string },
  values: { ctx: TokenValues; action: string; narration: string },
  base: { textPass: boolean; quiet: boolean; slotNames?: readonly string[] },
): TurnPassRequest<ChatMessage> {
  const slotNames = [...new Set(base.slotNames?.map((name) => name.trim()).filter(Boolean))];
  const system = systemTiled(prompts.system, values.ctx);
  const user = userByFormat(prompts.user, values.action, values.narration);
  const shared = { type: 'inventory' as const, maxTokens: TURN_PASS_CAPS.inventory, silent: false, quiet: base.quiet };
  const textRequest = labeledRequest(shared, system, user(INVENTORY_TEXT_FORMAT));
  if (base.textPass) return textRequest;
  // Only the schema request asks for slots: cloud leaves them out of a text line, and asking costs it other changes.
  const schemaRequest = slotNames.length
    ? labeledRequest({ ...shared, maxTokens: TURN_PASS_CAPS.inventorySlots }, withNamesLine(system, slotNames, inventorySlotsLine), user(inventorySlotsFormat(slotNames)))
    : labeledRequest(shared, system, user(INVENTORY_JSON_FORMAT));
  return withTextFallback(textRequest, schemaRequest, inventoryPassSchema(slotNames));
}

/** How the story changed who has which item and money (R1, Q23). Due only in a world with items or money that settles (Q37, Q55). */
export const inventoryPass: TurnPassRecord<InventoryPassOp[]> = {
  id: 'inventory',
  type: 'inventory',
  stage: 'postNarration',
  fanOut: false,
  isDue: (input) => input.settings.inventoryDue && input.prompts.inventory !== '',
  after: 'itemPick',
  // An empty pick skips it; an unreadable or failed pick leaves it due.
  isReady: (material) => material.itemPick?.length !== 0,
  buildRequest: (input, material) => inventoryRequest(
    { system: input.prompts.inventory, user: input.prompts.inventoryUser },
    { ctx: material.ctx, action: material.effectiveAction, narration: material.narration },
    { textPass: input.settings.inventoryTextPass, quiet: quietInBatch(input), slotNames: input.settings.inventorySlots },
  ),
  parseResponse: (raw) => parseInventoryReply(raw),
};

/** The Item Pick's schema: at most eight changes, each a person, a deed from the closed list, and an item or "money". */
export const ITEM_PICK_SCHEMA: ResponseSchema = {
  name: 'item_pick',
  schema: {
    type: 'object', additionalProperties: false, required: ['changes'],
    properties: {
      changes: {
        type: 'array', maxItems: 8,
        items: {
          type: 'object', additionalProperties: false, required: ['who', 'did', 'item'],
          properties: { who: { type: 'string' }, did: { type: 'string', enum: [...ITEM_PICK_DEEDS] }, item: { type: 'string' } },
        },
      },
    },
  },
};

/** The Item Pick's schema request. */
export function itemPickRequest(
  prompts: { system: string; user: string },
  values: { ctx: TokenValues; action: string; narration: string },
  base: { quiet: boolean },
): TurnPassRequest<ChatMessage> {
  return {
    ...labeledRequest(
      { type: 'itemPick', maxTokens: TURN_PASS_CAPS.itemPick, silent: false, quiet: base.quiet },
      systemTiled(prompts.system, layerValues(values.ctx, { [REPLY_FORMAT_CHIP]: ITEM_PICK_FORMAT })),
      userTiled(prompts.user, { '<PLAYER ACTION>': values.action, '<NARRATION>': values.narration }),
    ),
    responseSchema: ITEM_PICK_SCHEMA,
  };
}

/** The changes a pick reply's `changes` array holds. Null when the reply is unreadable; only emptiness is read. */
export function readItemPick(raw: string): unknown[] | null {
  const changes = replyField(raw, 'changes');
  return Array.isArray(changes) ? changes : null;
}

/**
 * The item and money changes the turn made, named before the Inventory pass. Due when that pass is due as a schema
 * request. An empty pick skips the Inventory pass; any other outcome sends it unchanged.
 */
export const itemPickPass: TurnPassRecord<unknown[] | null> = {
  id: 'itemPick',
  type: 'itemPick',
  stage: 'postNarration',
  fanOut: false,
  companion: true,
  isDue: (input) => inventoryPass.isDue(input) && !input.settings.inventoryTextPass,
  buildRequest: (input, material) => itemPickRequest(
    { system: input.prompts.itemPick, user: input.prompts.itemPickUser },
    { ctx: material.ctx, action: material.effectiveAction, narration: material.narration },
    { quiet: quietInBatch(input) },
  ),
  parseResponse: (raw) => readItemPick(raw),
  fold: (itemPick) => ({ itemPick }),
};

/**
 * The Skill pass's request over the turn's outcome table: the schema request with the text request as its fallback, or
 * the text request alone. The list sits outside the author's prompt, since the reader depends on it.
 */
export function skillUsesRequest(
  prompts: { system: string; user: string },
  values: { ctx: TokenValues; action: string; narration: string },
  base: { table: SkillOutcomeTable; textPass: boolean; quiet: boolean },
): TurnPassRequest<ChatMessage> {
  const system = withSkills(systemTiled(prompts.system, values.ctx), skillPassList(base.table));
  const user = userByFormat(prompts.user, values.action, values.narration);
  const shared = { type: 'skillUses' as const, maxTokens: TURN_PASS_CAPS.skillUses, silent: false, quiet: base.quiet };
  const textRequest = labeledRequest(shared, system, user(SKILL_TEXT_FORMAT));
  if (base.textPass) return textRequest;
  return withTextFallback(textRequest, labeledRequest(shared, system, user(SKILL_JSON_FORMAT)), skillPassSchema(base.table));
}

/**
 * The Skill Uses the narration shows, due in a world with Skills. A failed call lands no use, and the turn goes on.
 */
export const skillUsesPass: TurnPassRecord<FoundSkillUse[]> = {
  id: 'skillUses',
  type: 'skillUses',
  stage: 'postNarration',
  fanOut: false,
  companion: true,
  isDue: (input) => input.settings.skillUsesDue && input.prompts.skillUses !== '',
  isReady: (material) => skillPassReady(material.skillOutcomes),
  buildRequest: (input, material) => skillUsesRequest(
    { system: input.prompts.skillUses, user: input.prompts.skillUsesUser },
    { ctx: material.ctx, action: material.effectiveAction, narration: material.narration },
    { table: material.skillOutcomes ?? [], textPass: input.settings.skillUsesTextPass, quiet: quietInBatch(input) },
  ),
  parseResponse: (raw, material) => parseSkillUses(raw, material.skillOutcomes),
};

/** The stats the stat pass can't write this turn: what backs a Currency, while the Inventory pass settles money (Q9, Q27). */
export const statPassOmits = (input: TurnPlanInput, currencies: readonly Currency[]): ReadonlySet<string> =>
  (inventoryPass.isDue(input) ? backingStatIds(currencies) : new Set<string>());

/**
 * This turn's memory digest. Due in the batch only; the Background Pass Queue writes any digest a turn
 * leaves behind.
 */
export const summaryPass: TurnPassRecord<string> = {
  id: 'summary',
  type: 'summary',
  stage: 'postNarration',
  fanOut: false,
  isDue: (input) => input.settings.memoryDigests && input.settings.concurrentTurnRequests,
  buildRequest: (input, material) => labeledRequest(
    { type: 'summary', maxTokens: TURN_PASS_CAPS.summary, ...silentOn(material) },
    systemTiled(input.prompts.summary, material.baseCtx),
    summaryUserTiled(input.prompts.summaryUser, material.effectiveAction, material.narration),
  ),
  parseResponse: (raw) => raw.trim(),
};

/** How much in-world time this turn consumed, as a reading the turn commit resolves against the clock. */
const timePassedPass: TurnPassRecord<ClockReading | null> = {
  id: 'timePassed',
  type: 'timePassed',
  stage: 'postNarration',
  fanOut: false,
  isDue: (input) => input.settings.aiClock,
  // An endpoint that refused the schema before gets the text request alone.
  buildRequest: (input, material) => {
    const system = systemTiled(input.prompts.timePassed, material.ctx);
    const user = userByFormat(input.prompts.timePassedUser, stripOocDirectives(material.effectiveAction), material.narration);
    const shared = { type: 'timePassed' as const, ...silentOn(material) };
    const textRequest = labeledRequest({ ...shared, maxTokens: TURN_PASS_CAPS.timePassed }, system, user(CLOCK_TEXT_FORMAT));
    if (input.settings.clockTextPass) return textRequest;
    return withTextFallback(
      textRequest,
      labeledRequest({ ...shared, maxTokens: TURN_PASS_CAPS.timePassedSchema }, system, user(CLOCK_SCHEMA_FORMAT)),
      clockReadingSchema(),
    );
  },
  parseResponse: (raw) => parseClockReply(raw),
};

/** The opening action the opening-time pass reads, where a stated time often lives after the narration drops
 *  it. Empty for the stand-in, a written page one, and the generic cue, which carry no time. */
const openingActionFor = (input: TurnPlanInput, material: TurnMaterial): string => {
  const action = stripOocDirectives(material.action).trim();
  return action === OPENING_STAND_IN || action === input.prompts.openingCue.trim() ? '' : action;
};

/**
 * What time of day the story starts at. Opening turn only: it reads the scene the world was written to
 * open on, and a retroactive answer would re-date every memory stamp already written.
 */
const openingTimePass: TurnPassRecord<number | null> = {
  id: 'openingTime',
  type: 'openingTime',
  stage: 'postNarration',
  fanOut: false,
  isDue: (input) => input.settings.aiClock && isOpening(input) && !input.startHourSet,
  buildRequest: (input, material) => labeledRequest(
    { type: 'openingTime', maxTokens: TURN_PASS_CAPS.openingTime, ...silentOn(material) },
    systemTiled(input.prompts.openingTime, material.ctx),
    userTiled(input.prompts.openingTimeUser, { '<PLAYER ACTION>': openingActionFor(input, material), '<NARRATION>': material.narration }),
  ),
  parseResponse: (raw) => parseOpeningDaypart(raw),
};

const weatherOf = (input: TurnPlanInput) => {
  if (!input.weather) throw new Error('the Weather Pass needs the world weather');
  return input.weather;
};

/** What the pass is offered: on the page-one read there is no weather before the passage. */
const weatherOffer = (input: TurnPlanInput): WeatherPassOffer => {
  const weather = weatherOf(input);
  return { current: isOpening(input) ? null : weather.current, offered: weather.offered };
};

/**
 * Whether the narration changed the World Weather, limited to the offered kinds. Every turn while the world's
 * weather can change (two or more kinds allowed); on the opening turn only when no start weather was authored (Q24).
 */
export const weatherPass: TurnPassRecord<WeatherKind | null> = {
  id: 'weather',
  type: 'weather',
  stage: 'postNarration',
  fanOut: false,
  isDue: (input) => !!input.weather && (!isOpening(input) || !input.weather.startWeatherSet),
  // An endpoint that refused the schema before gets the text request alone.
  buildRequest: (input, material) => {
    const offer = weatherOffer(input);
    const system = systemTiled(input.prompts.weather, material.ctx);
    const user = userByFormat(input.prompts.weatherUser, stripOocDirectives(material.effectiveAction), material.narration);
    const shared = { type: 'weather' as const, ...silentOn(material) };
    const textRequest = labeledRequest({ ...shared, maxTokens: TURN_PASS_CAPS.weather }, system, user(weatherTextFormat(offer)));
    if (input.settings.weatherTextPass) return textRequest;
    return withTextFallback(
      textRequest,
      labeledRequest({ ...shared, maxTokens: TURN_PASS_CAPS.weatherSchema }, system, user(weatherSchemaFormat(offer))),
      weatherPassSchema(offer.offered),
    );
  },
  // Any kind reads here; the Turn Commit drops one outside the plan's offer.
  parseResponse: (raw) => parseWeatherReply(raw, ALL_WEATHER_KINDS),
};

/**
 * One participant's private record of the turn. Diaries are read only by the staged character pass, so
 * they are only written in that mode; like the digest, they are the queue's job outside the batch.
 */
export const diaryPass: TurnPassRecord<string> = {
  id: 'diary',
  type: 'diary',
  stage: 'postNarration',
  fanOut: true,
  isDue: (input) =>
    input.settings.characterDiaries &&
    input.settings.thinkingMode === 'staged' &&
    input.settings.concurrentTurnRequests,
  buildRequest: (input, material) => {
    const subject = subjectOf(material);
    return labeledRequest(
      { type: 'diary', maxTokens: TURN_PASS_CAPS.diary, ...silentOn(material) },
      systemTiled(input.prompts.diary, material.baseCtx),
      assembledTiled(
        buildDiaryUserMessage({ name: subject.name, entity: subject.entity, narration: material.narration }),
        'diary-brief',
      ),
    );
  },
  parseResponse: (raw) => raw.trim(),
};

/**
 * A lasting description for a participant the narration invented. The Background Pass Queue and the player's
 * rewrite build theirs here too; a rewrite adds the subject's later material.
 */
export const discoverEntityPass: TurnPassRecord<string> = {
  id: 'discoverEntity',
  type: 'discoverEntity',
  stage: 'postNarration',
  fanOut: true,
  isDue: (input) => input.settings.describeCharacters && input.settings.concurrentTurnRequests,
  buildRequest: (input, material) => {
    const subject = subjectOf(material);
    return labeledRequest(
      { type: 'discoverEntity', maxTokens: TURN_PASS_CAPS.discoverEntity, ...silentOn(material) },
      systemTiled(input.prompts.discoverEntity, material.ctx),
      discoverUserTiled(
        input.prompts.discoverEntityUser,
        { ...subject, laterMaterial: subject.laterMaterial && strippedEntries(subject.laterMaterial, input) },
        strippedText(material.narration, input),
      ),
    );
  },
  parseResponse: (raw, material) => cleanDiscoveredDescription(raw, subjectOf(material).name),
};

/**
 * What is happening in a scene, for the image model to draw. Its subjects and its location bring their own
 * tags; this pass writes only the action layer over them.
 *
 * A pass record for its request assembly, not for the turn runner: a picture is drawn when the player asks
 * for one, so this one is dispatched by the scene-image flow and is deliberately absent from
 * {@link TURN_PASSES}.
 */
export const sceneTagsPass: TurnPassRecord<string> = {
  id: 'sceneTags',
  type: 'sceneTags',
  stage: 'postNarration',
  fanOut: false,
  isDue: () => true,
  buildRequest: (input, material) => labeledRequest(
    { type: 'sceneTags', maxTokens: TURN_PASS_CAPS.sceneTags, ...silentOn(material) },
    systemTiled(input.prompts.sceneTags, material.ctx),
    userTiled(
      input.prompts.sceneTagsUser,
      {
        '<NARRATION>': material.narration,
        '<IN FRAME>': material.sceneCast.length ? material.sceneCast.join(', ') : SCENE_TAGS_EMPTY_CAST,
      },
      { '<IN FRAME>': 'scene-cast' },
    ),
  ),
  parseResponse: (raw) => raw,
};

/**
 * Every pass, in dispatch order: the up-front move, the planning stages, the narration, then the passes
 * that depend on it. The runner keeps this order in both concurrency modes.
 */
export const TURN_PASSES: TurnPassRecord[] = [
  locationAutoPass,
  entityLocationAutoPass,
  thinkingPass,
  directorPass,
  characterPass,
  storyboardPass,
  narrationPass,
  narratedMovePass,
  choicesPass,
  statPickPass,
  statUpdatesPass,
  itemPickPass,
  inventoryPass,
  skillUsesPass,
  locationSuggestPass,
  entityLocationSuggestPass,
  summaryPass,
  timePassedPass,
  openingTimePass,
  weatherPass,
  diaryPass,
  discoverEntityPass,
];
