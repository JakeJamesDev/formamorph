import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { validateParityFixture, type ParityRequestRecord, type ParityTurnRecord } from './parityRecorder';
import type { TurnPassId, TurnPlanInput, TurnPrompts, TurnSettings } from './turnPlan';
import type { AIRequestType, ChatMessage } from '@/types';
import { CLOCK_SCHEMA_FORMAT } from '@/lib/gameClock';
import { TURN_PASS_CAPS } from './turnPasses';
import {
  defaultChoicesPrompt, defaultChoicesUserPrompt,
  defaultDiaryPrompt, defaultDirectorPrompt,
  defaultCharacterPrompt, defaultStoryboardPrompt, defaultDiscoverEntityPrompt, defaultDiscoverEntityUserPrompt,
  defaultSceneTagsPrompt, defaultSceneTagsUserPrompt,
  defaultLocationChangePrompt, defaultLocationChangeUserPrompt, defaultMoveCheckPrompt, defaultMoveCheckUserPrompt, defaultNarratedMovePrompt, defaultNarratedMoveUserPrompt, defaultEntityLocationPrompt,
  defaultNarrationUserPrompt, defaultOocDirectivePrompt,
  defaultOpeningTimePrompt, defaultOpeningTimeUserPrompt, OPENING_SCENE_CUE,
  defaultItemPickUserPrompt,
  defaultStatPickUserPrompt,
  defaultStatUpdatesUserPrompt,
  defaultSummaryPrompt, defaultSummaryUserPrompt,
  defaultThinkingPrompt, defaultTimePassedPrompt, defaultWeatherPrompt,
  PROMPT_TEXT_DEFAULTS,
} from '@/components/game/GamePrompts';
import { placeLockedChips } from '@/lib/lockedChips';
import { splitToken } from '@/lib/promptVariables';
import { builtinStatTextPrompts } from '@/lib/statTextPrompts';

/**
 * The recorded run every parity test replays, plus the settings and prompts it ran with. Shared by the plan's
 * parity test and the runner's, so the two can never disagree about what the recording represents.
 */

const FIXTURE_PATH = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../../testing/parity/turn-pipeline-parity.json',
);

export const fixture = validateParityFixture(JSON.parse(readFileSync(FIXTURE_PATH, 'utf8')) as unknown);

/** The settings the `parity` harness profile ran with (testing/baseline/harness/profiles.example.json). */
export const PARITY_SETTINGS: TurnSettings = {
  thinkingMode: 'staged',
  concurrentTurnRequests: true,
  choicesEnabled: true,
  statUpdatesEnabled: true,
  worldStatPrompt: false,
  statCount: 3,
  locationChangeEnabled: true,
  locationAutoApply: true,
  // On, as it ships: a world with no tracked entity sends no entity request, so the recording still holds.
  entityMovement: true,
  aiClock: true,
  memoryDigests: true,
  characterDiaries: true,
  // The recorded narration never invented a character, so no discovery request was dispatched; the
  // setting's own effect on the plan is covered in planTurn.test.ts.
  describeCharacters: false,
  // The recorded world had no items, so no inventory request was dispatched.
  inventoryDue: false,
  inventoryTextPass: false, inventorySlots: [], skillUsesDue: false, skillUsesTextPass: false, entityLocationTextPass: false, clockTextPass: false, weatherTextPass: false,
  imageAttachments: false,
  promptAttachments: {},
  language: 'English',
  stripLinksAndImages: false,
};

/** The current defaults with their Locked Chips, as the Default preset holds them. */
const PLACED = placeLockedChips(PROMPT_TEXT_DEFAULTS);

/** Current defaults for request previews and assembly tests. */
export const PARITY_PROMPTS: TurnPrompts = {
  locationChange: defaultLocationChangePrompt,
  locationChangeUser: defaultLocationChangeUserPrompt,
  moveCheck: defaultMoveCheckPrompt,
  moveCheckUser: defaultMoveCheckUserPrompt,
  narratedMove: defaultNarratedMovePrompt,
  narratedMoveUser: defaultNarratedMoveUserPrompt,
  entityLocation: defaultEntityLocationPrompt,
  entityLocationUser: PLACED.entityLocationUserPrompt,
  thinking: defaultThinkingPrompt,
  thinkingUser: PLACED.thinkingUserPrompt,
  director: defaultDirectorPrompt,
  directorUser: PLACED.directorUserPrompt,
  character: defaultCharacterPrompt,
  characterUser: PLACED.characterUserPrompt,
  storyboard: defaultStoryboardPrompt,
  storyboardUser: PLACED.storyboardUserPrompt,
  narrationUser: defaultNarrationUserPrompt,
  oocDirective: defaultOocDirectivePrompt,
  actionList: PLACED.actionListPrompt,
  effects: PLACED.effectsPrompt,
  skills: PLACED.skillsMessagePrompt,
  inlinePlan: PLACED.inlinePlanPrompt,
  turnPlan: PLACED.turnPlanPrompt,
  openingCue: OPENING_SCENE_CUE,
  choices: defaultChoicesPrompt,
  choicesUser: defaultChoicesUserPrompt,
  statPick: PLACED.statPickPrompt,
  statPickUser: defaultStatPickUserPrompt,
  statUpdates: PLACED.statUpdatesPrompt,
  statUpdatesUser: defaultStatUpdatesUserPrompt,
  statText: builtinStatTextPrompts('markdown'),
  summary: defaultSummaryPrompt,
  summaryUser: defaultSummaryUserPrompt,
  timePassed: defaultTimePassedPrompt,
  timePassedUser: PLACED.timePassedUserPrompt,
  openingTime: defaultOpeningTimePrompt,
  openingTimeUser: defaultOpeningTimeUserPrompt,
  weather: defaultWeatherPrompt,
  weatherUser: PLACED.weatherUserPrompt,
  diary: defaultDiaryPrompt,
  diaryUser: PLACED.diaryUserPrompt,
  discoverEntity: defaultDiscoverEntityPrompt,
  discoverEntityUser: defaultDiscoverEntityUserPrompt,
  // The recording is of a turn, and the scene-tag pass is dispatched by the scene-image flow instead, so
  // these carry the shipped defaults for completeness rather than because the capture used them.
  sceneTags: defaultSceneTagsPrompt,
  sceneTagsUser: defaultSceneTagsUserPrompt,
  inventory: PLACED.inventoryPrompt,
  inventoryUser: PLACED.inventoryUserPrompt,
  itemPick: PLACED.itemPickPrompt,
  itemPickUser: defaultItemPickUserPrompt,
  skillUses: PLACED.skillUsesPrompt,
  skillUsesUser: PLACED.skillUsesUserPrompt,
  itemDescription: PLACED.itemDescriptionPrompt,
  itemDescriptionUser: PLACED.itemDescriptionUserPrompt,
};

// Historical replay uses the exact user templates that produced the recorded messages.
const RECORDED_USER_PROMPTS: Partial<TurnPrompts> = {
  narrationUser: '<PLAYER ACTION>',
  directorUser: `What just happened:
<NARRATION>

The player's next action: <PLAYER ACTION>

Describe the scene and list the cast now.`,
  choicesUser: `The scene just told to me, the player character:
<NARRATION>

Now write my options - one per line, each a single action I take.`,
  summaryUser: `The player's action this turn: <PLAYER ACTION>

The narration that resulted:
<NARRATION>

Now record what this turn changed - the player's action and its outcome - in one or two short second-person, present-tense sentences on a single line: what you do and what now stands true as a result. Report reactions only as what they settle (agreed, refused, hesitated), not the moment-by-moment. No quoted dialogue. Nothing else.`,
  timePassedUser: `What the character did:
<PLAYER ACTION>

What happened:
<NARRATION>

How much in-world time passed?

<REPLY FORMAT>`,
  openingTimeUser: `The opening scene:
<NARRATION>

What time of day does this scene take place at?`,
};

/** Request types the turn itself dispatches. Anything else in the recording is an idle drainer. */
export const PASS_ID_BY_TYPE: Partial<Record<AIRequestType, TurnPassId>> = {
  locationChange: 'locationAuto', // auto-apply was on, so the router ran up front
  director: 'director',
  character: 'character',
  storyboard: 'storyboard',
  narration: 'narration',
  choices: 'choices',
  statUpdates: 'statUpdates',
  summary: 'summary',
  timePassed: 'timePassed',
  openingTime: 'openingTime',
  diary: 'diary',
};

/** The dock's destinations, as every recorded router prompt lists them. */
export const PARITY_DESTINATIONS = ['Far Bank', 'The Common Green'];

/** How a pass changed since the recording, so a replay knows what the run would send today. */
interface RecordedShape {
  /** Replaces the recorded cap. */
  cap?: number;
  /** Fills a cap the recording holds as null. */
  capSinceRecording?: number;
  /** Turns the recorded messages into the ones a replay sends. */
  messages?: (recorded: ChatMessage[]) => ChatMessage[];
  /** Turns the current system template into the one the run rendered. */
  systemPrompt?: (template: string) => string;
}

const RECORDED_SHAPES: Partial<Record<TurnPassId, RecordedShape>> = {
  // 'The Common Green' (4 tokens) plus 8.
  locationAuto: { capSinceRecording: 12 },
  choices: {
    capSinceRecording: 256,
    // Matched paragraph by paragraph: the run recorded the world blocks between them.
    systemPrompt: (template) => template.replace(/(<[^<>]+>)|\n\n/g, (match, chip: string | undefined) => chip ?? '<PARAGRAPH>'),
  },
  statUpdates: {
    // 16 per stat for the run's 3 stats, plus 16.
    capSinceRecording: 64,
    // The text prompt from its rules on: no owner rule or slight-shift rule, and the change bound it had.
    systemPrompt: (template) => template.slice(template.indexOf('## What to change'))
      .replace(/^- The stats under Player Character.*\n/m, '')
      .replace('a value-over-maximum. Put', 'a value-over-maximum; keep it between -20 and 20. Put')
      .replace(/^- A slight but clear shift still gets a line.*\n/m, ''),
  },
  // The run sent the opening turn's planners the stand-in; they now plan from the cue the story opens on.
  director: {
    messages: (recorded) => recorded.map((m) => ({
      ...m, content: m.content.replace("The player's next action: START GAME", `The player's next action: ${OPENING_SCENE_CUE}`),
    })),
  },
  // Before its closing rule named the player character.
  storyboard: { systemPrompt: (template) => template.replace("- Let the player character's stats", "- Let the player's stats") },
  // The run predates the falling-asleep line and the schema request: its reply format sat in the system prompt, not after the user message.
  timePassed: {
    cap: TURN_PASS_CAPS.timePassedSchema,
    messages: (recorded) => recorded.map((m, i) => (i === recorded.length - 1 ? { ...m, content: `${m.content}\n\n${CLOCK_SCHEMA_FORMAT}` } : m)),
    systemPrompt: (template) => `${template.replace(/^- Lying down or falling asleep.*\n/m, '').replace(
      'Decide how long it took.',
      'Decide how long it took, then write that as a count followed by its unit. Always write the count first - a bare unit letter is not an answer. Use m for minutes, h for hours, d for days, w for weeks.',
    )}\n\nYour entire reply is that count and its unit, with nothing before or after it.`,
  },
};

/** The cap a replayed pass must carry. */
export const expectedCap = (id: TurnPassId, request: ParityRequestRecord): number | null => {
  const shape = RECORDED_SHAPES[id];
  return shape?.cap ?? request.maxTokens ?? shape?.capSinceRecording ?? null;
};

/** The messages a replayed pass must send. */
export const expectedMessages = (id: TurnPassId, messages: ChatMessage[]): ChatMessage[] =>
  RECORDED_SHAPES[id]?.messages?.(messages) ?? messages;

/** The plan the narrator was handed, recovered from the recorded narration message. */
export const recordedTurnPlan = (messages: ChatMessage[]): string => {
  const last = messages[messages.length - 1].content;
  const marker = `\n\n${splitToken(PARITY_PROMPTS.turnPlan)!.pre}`.replace(/\n$/, '');
  const at = last.indexOf(marker);
  return at === -1 ? '' : last.slice(at + marker.length + 1);
};

/** The system template as the recorded run rendered it. */
export const recordedTemplate = (id: TurnPassId, template: string): string =>
  RECORDED_SHAPES[id]?.systemPrompt?.(template) ?? template;

/** The recorded turn's requests that are turn passes, in dispatch order. */
export const recordedPasses = (turn: ParityTurnRecord): { id: TurnPassId; request: ParityRequestRecord }[] =>
  turn.requests
    .filter((r) => PASS_ID_BY_TYPE[r.type])
    .map((r) => ({ id: PASS_ID_BY_TYPE[r.type] as TurnPassId, request: r }));

export const inputFor = (index: number): TurnPlanInput => ({
  action: fixture.turns[index].action,
  isGameStarted: index > 0,
  // Sedge Landing: the dock has somewhere to go, and the world has more than one place.
  destinationCount: 2,
  locationCount: 3,
  hasCurrentLocation: true,
  settings: PARITY_SETTINGS,
  // The recorded run holds no narrated-move request; an empty prompt keeps the check out.
  prompts: { ...PARITY_PROMPTS, ...RECORDED_USER_PROMPTS, narratedMove: '' },
});

export const narrationOf = (turn: ParityTurnRecord): ParityRequestRecord => {
  const found = turn.requests.find((r) => r.type === 'narration');
  if (!found) throw new Error(`turn ${turn.index} recorded no narration`);
  return found;
};
