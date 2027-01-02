/**
 * The fixed inputs of the request recording, and the requests they build. Every value here is a literal, so
 * a change in what a request says comes from the app and never from this file.
 */
import { turnReadsOver } from '@/lib/gameActions/turnReads';
import { planTurn } from '@/lib/turnPipeline/planTurn';
import { OPENING_STAND_IN, sceneTagsPass } from '@/lib/turnPipeline/turnPasses';
import { buildNarrationPrompt } from '@/lib/turnPipeline/narrationPrompt';
import {
  emptyTurnMaterial, type TurnMaterial, type TurnPassSubject, type TurnPlanInput, type TurnPrompts,
  type TurnSettings,
} from '@/lib/turnPipeline/turnPlan';
import { createStatRequest, statAddress, type StatRequestTarget } from '@/lib/statRequest';
import { entityMoveOptions } from '@/lib/entityFollowing';
import type { SkillOutcomeRow, SkillOutcomeTable } from '@/lib/skillOutcomes';
import type { ToldAction } from '@/lib/actionList';
import type { useSettings } from '@/contexts/SettingsContext';
import type { ChatMessage, Entity, GameLocation, PlayerStat } from '@/types';

export type Settings = ReturnType<typeof useSettings>;

/** A request as flat text fields, keyed by where each sits. A key ending in `#` holds JSON. */
export type FlatRequest = Record<string, string>;

// Today's context chips. A chip a later change adds has no value here, so the app fills it.
const CHIPS = new Set([
  'ACTIVE CHARACTER GUIDANCE', 'CHARACTER NAME', 'DICTIONARY', 'EFFECTS', 'ENTITIES', 'FIRST PASSAGE', 'IN FRAME',
  'INVENTORY', 'LANGUAGE', 'LATER MATERIAL', 'LENGTH GUIDANCE', 'LOCATION', 'MARKDOWN GUIDANCE', 'NARRATION', 'NOTES',
  'PERSONA', 'PLAYER ACTION', 'STATS DESCRIPTION', 'TIME', 'TRAITS DESCRIPTION', 'WEATHER', 'WORLD DESCRIPTION',
]);
const chips = (key: string): string | undefined => {
  const name = /^<([^|>]+)/.exec(key)?.[1];
  return name && CHIPS.has(name) ? `{${key.slice(1, -1).split('|').slice(0, 2).join('|')}}` : undefined;
};

const ACTION = 'I ask Wren what the tide left behind.';
const NARRATION = 'Wren points at a crate on the wet stones and says it came in overnight.';
const HISTORY: ChatMessage[] = [
  { role: 'user', content: 'I walk down to the Landing.' },
  { role: 'assistant', content: 'The Landing is quiet. Wren stands at the rail.' },
];

const stat = (id: string, name: string, value: number) =>
  ({ id, name, value, min: 0, max: 10, type: 'number', description: `${name} of the holder.` }) as unknown as PlayerStat;
const PLAYER_STATS = [stat('p1', 'Resolve', 5), stat('p2', 'Warmth', 7)];
const WREN_STATS = [stat('w1', 'Trust', 3)];

const WREN = { id: 'wren', name: 'Wren', aiSummary: 'A ferry keeper.' } as unknown as Entity;
const PLACES = [{ id: 'causeway', name: 'The Causeway' }, { id: 'stair', name: 'The Town Stair' }] as unknown as GameLocation[];
const SUBJECT: TurnPassSubject = {
  name: 'Wren',
  stance: 'at the rail',
  entity: WREN,
  stats: 'Trust: 3/10',
  diary: ['I told them about the crate.'],
  laterMaterial: ['Wren hauled the crate up the stair.'],
  destinations: PLACES,
  moveClock: 18 * 60,
};

const cast = (...subjects: TurnPassSubject[]): Partial<TurnMaterial> =>
  ({ subject: subjects[0], subjects: { entityLocationAuto: subjects, entityLocationSuggest: subjects } });
/** A character with nothing of their own to tell. */
const BARE_SUBJECT: TurnPassSubject = { name: 'Wren', moveClock: 18 * 60 };

const TOLD: ToldAction[] = [
  { facts: { kind: 'use', item: { key: 'item:oil', name: 'Lamp Oil' }, instanceId: 'c1' }, count: 1 },
  { facts: { kind: 'give', item: { key: 'item:map', name: 'Tide Map' }, quantity: 1, to: { id: 'wren', name: 'Wren' } }, count: 1 },
];
const HELD_EFFECTS = '- Salt Chill (2 hours left): Wet clothes cling.';
const BRACKET = ' [keep the tide going out]';

const skillRow = (name: string, outcome: SkillOutcomeRow['outcome']): SkillOutcomeRow => ({
  skill: { id: name, name, description: '', target: 'everyone', rows: [] },
  name, description: `${name} steadies the boat.`, reach: 'everyone here', outcome,
});
const OUTCOMES: SkillOutcomeTable = [
  { user: { kind: 'you' }, name: 'The traveler', rows: [skillRow('Keen Eye', { kind: 'rolled', hit: false })] },
  { user: { kind: 'entity', id: 'wren' }, name: 'Wren', rows: [skillRow('Steady', { kind: 'rolled', hit: true })] },
];
const USED_OUTCOMES: SkillOutcomeTable = [
  {
    user: { kind: 'entity', id: 'wren' }, name: 'Wren',
    rows: [skillRow('Steady', { kind: 'used', hit: true }), skillRow('Haul', { kind: 'refused', refusal: { reason: 'noTarget' } })],
  },
];

interface Variant {
  settings?: Partial<TurnSettings>;
  input?: Partial<TurnPlanInput>;
  material?: Partial<TurnMaterial>;
  /** The stat request asks in its text form, as for an endpoint that refused the schema. */
  textStats?: boolean;
  /** The world's own Stat Updates prompt. */
  worldStatPrompt?: string;
  /** The stats a Stat Pick named, which narrow the Stat Updates request. */
  pick?: Pick<StatRequestTarget, 'ownerId' | 'id'>[];
}

const SKILL_STATS = [{ holder: 'Wren', skill: 'Steady', own: ['w1'], reached: ['p1'] }];

/** One option changed per variant, against `base`. `text endpoints` refuses every schema, with every list filled. */
export const VARIANTS: Record<string, Variant> = {
  base: {},
  'opening turn': {
    input: { isGameStarted: false, action: OPENING_STAND_IN },
    material: {
      action: OPENING_STAND_IN, effectiveAction: OPENING_STAND_IN, trimmedHistory: [], lastStory: '', plannerRecap: '',
      ...cast(BARE_SUBJECT),
    },
  },
  'suggested moves': { settings: { locationAutoApply: false } },
  'text endpoints': {
    settings: {
      inventoryTextPass: true, skillUsesTextPass: true, skillUsesDue: true, entityLocationTextPass: true,
      clockTextPass: true, weatherTextPass: true, inventorySlots: ['Head', 'Torso'],
    },
    material: { skillOutcomes: OUTCOMES, skillStats: SKILL_STATS, statItemNames: ['Lucky Coin'] },
    textStats: true,
  },
  'world stat prompt': { settings: { worldStatPrompt: true }, worldStatPrompt: 'Track the stats. <STATS DESCRIPTION>' },
  'items that move stats': { material: { statItemNames: ['Lucky Coin', 'Iron Ring'] } },
  'equipment slots': { settings: { inventorySlots: ['Head', 'Torso'] } },
  Skills: {
    settings: { skillUsesDue: true },
    material: { skillStats: SKILL_STATS },
  },
  'Skill outcomes': { settings: { skillUsesDue: true }, material: { skillOutcomes: OUTCOMES } },
  'used and refused Skills': { settings: { skillUsesDue: true }, material: { skillOutcomes: USED_OUTCOMES } },
  'bracket direction': { input: { action: ACTION + BRACKET }, material: { action: ACTION + BRACKET, effectiveAction: ACTION + BRACKET } },
  'listed actions': { input: { toldActions: TOLD } },
  'held effects': { material: { playerEffects: HELD_EFFECTS } },
  'no plan': { material: { turnPlan: '' } },
  'nothing to tell': {
    material: {
      lastStory: '', plannerRecap: '', directorScene: '', intents: [], overflow: [], activeCharacterGuidance: '',
      npcCastSize: 0, sceneCast: [], trimmedHistory: [], ...cast(BARE_SUBJECT),
    },
  },
  'introduced character': { material: cast({ ...SUBJECT, entity: undefined }) },
  'follower and namesake': {
    material: cast(
      { ...SUBJECT, moves: entityMoveOptions(true) },
      { ...SUBJECT, entity: { ...WREN, id: 'wren-2' }, destinations: [] },
    ),
  },
  'picked stats': { pick: [{ ownerId: null, id: 'p1' }, { ownerId: 'wren', id: 'w1' }] },
  'picked entity stats': { pick: [{ ownerId: 'wren', id: 'w1' }] },
};

/** The turn prompts as the game reads them from the settings. */
function turnPromptsOf(settings: Settings, worldStatPrompt: string | undefined): TurnPrompts {
  const worldOverview = worldStatPrompt === undefined ? {} : { statUpdatesPrompt: worldStatPrompt, statUpdatesPromptEnabled: true };
  const deps = {
    play: { read: () => ({ playWorld: { worldOverview } }) },
    port: {
      settings: () => ({ settings, declinedWorldPrompts: [] }),
      openingCue: () => 'Begin at the Landing.',
    },
    run: { runningTurn: { current: null } },
  };
  return turnReadsOver(deps as unknown as Parameters<typeof turnReadsOver>[0]).turnPrompts();
}

export function flatten(request: object): FlatRequest {
  const out: FlatRequest = {};
  const walk = (value: unknown, path: string) => {
    if (typeof value === 'string') out[path] = value;
    else if (Array.isArray(value)) value.forEach((each, i) => walk(each, `${path}.${i}`));
    else if (value && typeof value === 'object') Object.entries(value).forEach(([key, each]) => walk(each, path ? `${path}.${key}` : key));
    else if (value !== undefined) out[`${path}#`] = JSON.stringify(value);
  };
  // Every field is recorded but these, which no request body carries, so a field added later is recorded too.
  const unsent = new Set(['anatomy', 'fit', 'statRequest', 'attachTurnId']);
  const plain = (each: object): Record<string, unknown> => Object.fromEntries(
    Object.entries(each).filter(([key]) => !unsent.has(key)).map(([key, value]) => {
      if (key === 'responseSchema') return [key, value && JSON.stringify(value, null, 1)];
      return [key, (key === 'textFallback' || key === 'check') && value ? plain(value as object) : value];
    }),
  );
  walk(plain(request), '');
  return out;
}

/** Every request of one turn under `settings`, by pass. */
export function turnRequests(settings: Settings, variant: Variant): Record<string, FlatRequest> {
  const prompts = turnPromptsOf(settings, variant.worldStatPrompt);
  const input: TurnPlanInput = {
    action: ACTION,
    isGameStarted: true,
    destinationCount: PLACES.length,
    locationCount: 3,
    hasCurrentLocation: true,
    weather: { current: 'rain', offered: ['clear', 'rain', 'storm'], startWeatherSet: false },
    prompts,
    ...variant.input,
    settings: {
      thinkingMode: settings.thinkingMode,
      concurrentTurnRequests: true,
      choicesEnabled: true,
      statUpdatesEnabled: true,
      worldStatPrompt: false,
      statCount: 3,
      locationChangeEnabled: true,
      locationAutoApply: true,
      entityMovement: true,
      aiClock: true,
      memoryDigests: true,
      characterDiaries: true,
      describeCharacters: true,
      inventoryDue: true,
      inventoryTextPass: false,
      inventorySlots: [],
      skillUsesDue: false,
      skillUsesTextPass: false,
      entityLocationTextPass: false,
      clockTextPass: false,
      weatherTextPass: false,
      imageAttachments: false,
      promptAttachments: {},
      language: 'English',
      stripLinksAndImages: false,
      ...variant.settings,
    },
  };
  const narration = buildNarrationPrompt({
    template: settings.systemPrompt,
    ctx: chips,
    action: input.action,
    history: HISTORY,
    dictionary: [],
    actionVec: null,
    semanticLore: false,
    embedVectors: new Map(),
    language: 'English',
    paragraphLimit: 'auto',
    maxTokens: 600,
    markdownOutput: true,
    sectionStyle: settings.activeSectionStyle,
    resolvePH: (text: string) => text,
  });
  const statRequest = (keep?: ReadonlySet<string>) => createStatRequest(PLAYER_STATS, {
    textPass: variant.textStats, entities: [{ id: 'wren', name: 'Wren', stats: WREN_STATS }], inSceneIds: ['wren'], keep,
  });
  const asked = statRequest();
  const keep = new Set((variant.pick ?? []).map(statAddress));
  // Only these modes write a plan before the narration.
  const planned = settings.thinkingMode === 'precall' || settings.thinkingMode === 'staged';
  const material: TurnMaterial = {
    ...emptyTurnMaterial({
      action: input.action, effectiveAction: input.action, turnId: 'turn-2', baseCtx: chips,
      destinations: PLACES.map((place) => place.name),
    }),
    statRequest: asked,
    ...(variant.pick && {
      statPick: asked.targets.filter((target) => keep.has(statAddress(target))),
      pickedStatRequest: () => ({ statRequest: statRequest(keep) }),
    }),
    ctx: chips,
    sceneEntityTokens: {},
    narrationSystemPrompt: narration.prompt,
    trimmedHistory: HISTORY,
    narration: NARRATION,
    lastStory: HISTORY[1].content as string,
    plannerRecap: 'Earlier: the traveler arrived.',
    turnPlan: planned ? '- Wren shows the crate.' : '',
    activeCharacterGuidance: 'Cast at most two.',
    directorScene: 'Low tide at the Landing.',
    npcCastSize: 1,
    intents: [{ name: 'Wren', text: 'I want the crate opened.' }],
    overflow: ['Harrow'],
    sceneCast: ['Wren'],
    ...cast(SUBJECT),
    ...variant.material,
  };
  const passes = [...planTurn(input).passes, sceneTagsPass];
  return Object.fromEntries(passes.map((pass) => [pass.id, flatten(pass.buildRequest(input, material))]));
}
