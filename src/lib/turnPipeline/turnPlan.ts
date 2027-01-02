import type { WorldCalendar } from '@/lib/gameClock';
import type { AIRequestType, ChatMessage, Entity, GameLocation, ImageAttachment, RequestMessage, WeatherKind } from '@/types';
import type { AnatomyRun, RequestAnatomy } from '@/lib/requestAnatomy';
import type { ThinkingMode } from '@/contexts/SettingsContext';
import type { StatRequestSnapshot, StatRequestTarget } from '@/lib/statRequest';
import type { StatText } from '@/lib/statTextPrompts';
import type { TokenValues } from '@/lib/promptValues';
import type { ResponseSchema } from '@/lib/aiRequest/responseSchema';
import type { PromptAttachmentsMap } from '@/lib/promptAttachments';
import type { EntityMoveReply } from '@/lib/entityFollowing';
import type { ToldAction } from '@/lib/actionList';
import type { SkillOutcomeTable } from '@/lib/skillOutcomes';
import type { SkillScene, SkillStats } from '@/lib/skillPass';
import type { FitCallback } from '@/lib/hostedAi/hostedFit';

/**
 * The Turn Plan: what one turn will ask the model, decided before any request is sent.
 *
 * A turn is a fixed set of **passes** — the narration and everything staged around it. Each pass is a
 * data record (id, due-check, request builder, response parser) rather than a branch of control flow, so
 * "which passes run this turn" is answerable by calling {@link planTurn} and reading the result. A record
 * carries no turn state, so any scheduler can drive the same definitions.
 */

/** Every pass one turn can dispatch. */
export type TurnPassId =
  | 'locationAuto'
  | 'entityLocationAuto'
  | 'thinking'
  | 'director'
  | 'character'
  | 'storyboard'
  | 'narration'
  | 'narratedMove'
  | 'choices'
  | 'statPick'
  | 'statUpdates'
  | 'locationSuggest'
  | 'entityLocationSuggest'
  | 'summary'
  | 'timePassed'
  | 'openingTime'
  | 'weather'
  | 'diary'
  | 'discoverEntity'
  | 'sceneTags'
  | 'itemPick'
  | 'inventory'
  | 'skillUses'
  | 'itemDescription';

/** Where a pass sits relative to the narration. Passes run in stage order, then in plan order. */
export type TurnStage = 'preNarration' | 'planning' | 'narration' | 'narratedMove' | 'postNarration';

/** The concurrency knob: whether the post-narration passes are dispatched together or one at a time. */
export type TurnConcurrency = 'serial' | 'parallel';

/** The settings-derived booleans a turn's shape depends on. */
export interface TurnSettings {
  thinkingMode: ThinkingMode;
  /** The Concurrent Turn Requests setting — becomes {@link TurnPlan.concurrency}. */
  concurrentTurnRequests: boolean;
  choicesEnabled: boolean;
  statUpdatesEnabled: boolean;
  /** The world's own Stat Updates prompt runs, which the preset's Stat Pick does not read. */
  worldStatPrompt: boolean;
  /** Live stats the request could hold: the player's and every entity's that can be present. With none, the
   *  stat pass would only invent names that match nothing. */
  statCount: number;
  locationChangeEnabled: boolean;
  locationAutoApply: boolean;
  /** The Entity Movement setting, which governs the entity location requests. */
  entityMovement: boolean;
  aiClock: boolean;
  memoryDigests: boolean;
  characterDiaries: boolean;
  /** The Describe New Characters setting, which governs the discovery pass. */
  describeCharacters: boolean;
  /** The world has authored items or the game has Item Instances (Q37). */
  inventoryDue: boolean;
  /** The inventory endpoint refused a response schema before, so the pass sends its text request alone. */
  inventoryTextPass: boolean;
  /** The slots the Inventory pass can give a new item, by name. Empty in a world with no Bodies. */
  inventorySlots: readonly string[];
  /** The world has Skills, so the story can use one. */
  skillUsesDue: boolean;
  /** The Skill pass endpoint refused a response schema before, so the pass sends its text request alone. */
  skillUsesTextPass: boolean;
  /** The entity location endpoint refused a response schema before, so the request sends its text form alone. */
  entityLocationTextPass: boolean;
  /** The clock endpoint refused a response schema before, so the clock pass sends its text request alone. */
  clockTextPass: boolean;
  /** The weather endpoint refused a response schema before, so the Weather Pass sends its text request alone. */
  weatherTextPass: boolean;
  /** The Image Attachments setting. Off, no pass includes the action's images. */
  imageAttachments: boolean;
  /** The active preset's Include Attachments flags. An absent prompt takes its default. */
  promptAttachments: PromptAttachmentsMap;
  /** Narration language or style; anything but English appends a language directive to some prompts. */
  language: string;
  /** The Strip Links And Images setting. On, the diary entries and digests a pass reads lose their
   *  markdown links and images (see lib/stripLinksAndImages). */
  stripLinksAndImages: boolean;
}

/** The prompt texts a turn renders — the active preset's, already placeholder-resolved. */
export interface TurnPrompts {
  locationChange: string;
  locationChangeUser: string;
  /** Blank sends no check, so Player Move: Narration always goes out. */
  moveCheck: string;
  moveCheckUser: string;
  narratedMove: string;
  narratedMoveUser: string;
  entityLocation: string;
  entityLocationUser: string;
  thinking: string;
  thinkingUser: string;
  director: string;
  directorUser: string;
  character: string;
  characterUser: string;
  storyboard: string;
  storyboardUser: string;
  narrationUser: string;
  oocDirective: string;
  /** The message with the told panel actions in the narration request. */
  actionList: string;
  /** The message with the player's own Effects in the narration request. */
  effects: string;
  /** The message with the Skills in the narration request. */
  skills: string;
  /** The message that asks for a plan ahead of the narration, in the Inline mode only. */
  inlinePlan: string;
  /** The message with the turn plan in the narration request. */
  turnPlan: string;
  /** The text the opening turn's legacy "START GAME" sentinel resolves to: the session's drawn opening
   *  (see lib/openings). */
  openingCue: string;
  choices: string;
  choicesUser: string;
  statPick: string;
  statPickUser: string;
  statUpdates: string;
  statUpdatesUser: string;
  /** The built-in preset's text pass prompts. */
  statText: StatText;
  summary: string;
  summaryUser: string;
  timePassed: string;
  timePassedUser: string;
  openingTime: string;
  openingTimeUser: string;
  weather: string;
  weatherUser: string;
  diary: string;
  diaryUser: string;
  discoverEntity: string;
  discoverEntityUser: string;
  sceneTags: string;
  sceneTagsUser: string;
  inventory: string;
  inventoryUser: string;
  itemPick: string;
  itemPickUser: string;
  skillUses: string;
  skillUsesUser: string;
  /** Empty sends no request, so a new item keeps no description. */
  itemDescription: string;
  itemDescriptionUser: string;
}

/** Everything the planner decides from. Plain values only — no React, no clock, no globals. */
export interface TurnPlanInput {
  /** The player's action, verbatim. On the opening turn this is the (editable) opening cue. */
  action: string;
  /** False on the opening turn, which is simply any action taken before the game has started. */
  isGameStarted: boolean;
  /** Places navigable from the current location. With none, the router's reply cannot produce a move. */
  destinationCount: number;
  /** Locations in the world; one place means there is nowhere to suggest moving to. */
  locationCount: number;
  hasCurrentLocation: boolean;
  /** The story's start hour is already set, by the drawn Opening or the world's Default Time. The opening
   *  turn then leaves out the opening-time pass. */
  startHourSet?: boolean;
  /** The world's weather while it can change; absent otherwise, which leaves the Weather Pass out. */
  weather?: TurnWeatherInput;
  /** An Opening Narration's resolved text: page one as authored. The turn sends nothing before its
   *  post-narration stage. Blank counts as absent. */
  writtenNarration?: string;
  /** The images the player attached to the action, in attach order. */
  attachments?: ImageAttachment[];
  /** The panel actions this send tells the AI: shown entries only, oldest first. Absent ⇒ none. */
  toldActions?: ToldAction[];
  /** The world's calendar, which a told clock correction reads its daypart from. */
  calendar?: WorldCalendar;
  settings: TurnSettings;
  prompts: TurnPrompts;
}

/** What the Weather Pass reads beside the narration. */
export interface TurnWeatherInput {
  /** The World Weather at the turn's start. */
  current: WeatherKind;
  /** The kinds the pass may answer with: the allowed kinds, without Bright Sun outside daylight. */
  offered: WeatherKind[];
  /** The drawn Opening or the world's Default Weather set the start weather, so the opening turn leaves the
   *  pass out. */
  startWeatherSet: boolean;
}

/** One being a fan-out pass is about: a cast member, a diarist, or a newly narrated name. */
export interface TurnPassSubject {
  name: string;
  /** Where the director placed them this turn. */
  stance?: string;
  /** The defined entity this name resolves to; absent for an ad-hoc, planner-invented name. */
  entity?: Entity;
  /** The character's own stats field, as the narration's Entities chip renders it this turn. Absent for none. */
  stats?: string;
  /** The character's own diary entries, oldest first, as the motivation pass is fed them. */
  diary?: string[];
  /** What the story showed of a noted character after their first passage, oldest first. Only a rewrite
   *  of the note carries it. */
  laterMaterial?: string[];
  /** The replies an entity location request offers this subject, in offer order. */
  moves?: EntityMoveReply[];
  /** The places an entity location request offers this subject to walk to, after `moves`. */
  destinations?: GameLocation[];
  /** The story minute an entity location request reads: its time line and when each wait ends. */
  moveClock?: number;
}

/**
 * What a turn produces as it runs, read by the request builders. Fields are filled in stage order: a
 * post-narration pass sees the narration, a planning pass does not.
 */
export interface TurnMaterial {
  statRequest?: StatRequestSnapshot;
  /** The stats the Stat Pick named: empty skips the stat pass, null is a reply it could not read. Absent when
   *  no pick answered. */
  statPick?: StatRequestTarget[] | null;
  /** The changes the Item Pick named: empty skips the Inventory pass, null is a reply it could not read. Absent
   *  when no pick answered. */
  itemPick?: unknown[] | null;
  /** The stat request and its readings over only the `picked` stats, as the stat pass sends them after a pick. */
  pickedStatRequest?: (picked: readonly StatRequestTarget[]) => Pick<TurnMaterial, 'statRequest' | 'statCtx'>;
  /** The present items whose stat effects the game applies, which the stat request names (Q53). */
  statItemNames?: string[];
  /** The context values the stat pass renders from: `ctx` over a scene whose stats carry their request keys.
   *  The stat pass reads `ctx` when absent. */
  statCtx?: TokenValues;
  /** The player's action verbatim — what the location router and the narration are fed. */
  action: string;
  /** The action every other consumer sees ("START GAME" on the opening turn). */
  effectiveAction: string;
  turnId: string;
  /** Context values scoped to this turn's location (after any auto-resolved move). */
  ctx: TokenValues;
  /** Context values scoped to the location the turn began in — what the digest and diary passes see. */
  baseCtx: TokenValues;
  /** Entity chips narrowed to who is actually in the scene, for the choices pass. */
  sceneEntityTokens: TokenValues;
  /** Names the location router may answer with. */
  destinations: string[];
  /** The names in `destinations` more than one move away, which the router matches only on an exact reply.
   *  Absent: every destination is one move away. */
  farDestinations?: string[];
  /** The name of the location the turn began in. A reply that names it moves nobody. */
  here?: string;
  /** The player already moved this turn, before the narration. */
  moved?: boolean;
  /**
   * The assembled narration system prompt. Built by the caller: the dictionary scan, banded history and
   * notes fallback that produce it are the narration request's own assembly, not a turn decision.
   */
  narrationSystemPrompt: string;
  /** Request Anatomy runs over `narrationSystemPrompt`. Empty leaves the system prompt unlabeled. */
  narrationSystemPromptRuns: AnatomyRun[];
  /** The player's own Effects lines from the narration's scene. Absent or empty ⇒ none. */
  playerEffects?: string;
  /** How each Skill of the player and everyone present turns out this turn. Absent or empty ⇒ no Skills block. */
  skillOutcomes?: SkillOutcomeTable;
  /** Where the outcomes were rolled, and who was there. Set with `skillOutcomes`. */
  skillScene?: SkillScene;
  /** The Skills whose stat changes the game lands itself, which the stat requests name. */
  skillStats?: readonly SkillStats[];
  /** A preview's wider list for the Skill rows; the asked stats without it. */
  skillRowStats?: readonly Pick<StatRequestTarget, 'id' | 'plainName'>[];
  /** The trimmed history the narration rides on; this turn's user message is appended to it. */
  trimmedHistory: ChatMessage[];
  /** Request Anatomy runs, one list per entry of `trimmedHistory`. Empty leaves the history unlabeled. */
  historyRuns: AnatomyRun[][];
  /** Rebuilds the history smaller when the narration is over its window. */
  refitHistory?: FitCallback<Pick<TurnMaterial, 'trimmedHistory' | 'historyRuns'>>;
  /** The narration text this turn produced; empty before the narration pass has answered. */
  narration: string;
  /** The last narration the planning stages recap from. */
  lastStory: string;
  /** Digested older turns riding ahead of the precall planner's recap. Empty when banding is off. */
  plannerRecap: string;
  /** Rebuilds the planner band smaller when the planner is over its window. */
  refitPlanner?: FitCallback<Pick<TurnMaterial, 'plannerRecap' | 'lastStory'>>;
  /** The plan the thinking/staged stages produced, injected into the narration. Empty when none ran. */
  turnPlan: string;
  /** The `<ACTIVE CHARACTER GUIDANCE>` value the staged stages render with. */
  activeCharacterGuidance: string;
  /** The director's scene staging, once the director has answered. */
  directorScene: string;
  /** How many beings other than the player the director cast; zero leaves nothing to reconcile. */
  npcCastSize: number;
  /** What each chosen character intends, in cast order — the storyboarder's input. */
  intents: { name: string; text: string }[];
  /** Cast members beyond the active-character cap, named to the storyboarder but not asked. */
  overflow: string[];
  /** Who the scene-tag pass has in frame, in narration order, already capped to what a booru model holds
   *  apart. Empty draws an empty scene. */
  sceneCast: string[];
  /** Who each fan-out pass runs for. A pass with no entry, or an empty one, sends nothing. */
  subjects?: Partial<Record<TurnPassId, TurnPassSubject[]>>;
  /** The being this request is about, for a fan-out pass. */
  subject?: TurnPassSubject;
}

/** The values a turn knows before any pass has answered. Everything else is derived mid-run. */
export type TurnMaterialSeed = Pick<TurnMaterial, 'action' | 'effectiveAction' | 'turnId' | 'baseCtx' | 'destinations' | 'farDestinations' | 'here'>;

/** A turn's starting material: what the caller knows up front, with every derived field at its empty value. */
export function emptyTurnMaterial(seed: TurnMaterialSeed): TurnMaterial {
  return {
    ...seed,
    ctx: {},
    sceneEntityTokens: {},
    narrationSystemPrompt: "",
    narrationSystemPromptRuns: [],
    trimmedHistory: [],
    historyRuns: [],
    narration: "",
    lastStory: "",
    plannerRecap: "",
    turnPlan: "",
    activeCharacterGuidance: "",
    directorScene: "",
    npcCastSize: 0,
    intents: [],
    overflow: [],
    sceneCast: [],
  };
}

/** One request, exactly as the request adapter receives it. A pass builds text only; the runner adds the
 *  turn's images to the passes that include them. */
export interface TurnPassRequest<TMessage extends RequestMessage = RequestMessage> {
  statRequest?: StatRequestSnapshot;
  /** A schema the reply must follow. */
  responseSchema?: ResponseSchema;
  /** What the request sends instead, with no schema, when the endpoint refuses the schema. */
  textFallback?: Pick<TurnPassRequest<TMessage>, 'systemPrompt' | 'messages' | 'maxTokens' | 'anatomy'>;
  type: AIRequestType;
  systemPrompt: string;
  messages: TMessage[];
  /** The cap the pass asks for; null means the request type's own default applies downstream. */
  maxTokens: number | null;
  /**
   * The Request Anatomy sidecar: which runs of `systemPrompt` and `messages` are authored prompt text and
   * which are assembled context. Inspection only — the request layer builds its body from `systemPrompt`
   * and `messages` alone, so nothing here can reach an endpoint. Absent means unlabeled.
   */
  anatomy?: RequestAnatomy;
  silent: boolean;
  /** The turn a silent request summarizes; absent on foreground passes. */
  attachTurnId?: string;
  /** Suppress this request's own status label, so a batch can show one steady label instead of a race. */
  quiet: boolean;
  /** Rebuilds the request with a smaller trimmable part when it is over its window. */
  fit?: FitCallback<Pick<TurnPassRequest<TMessage>, 'systemPrompt' | 'messages' | 'anatomy'>>;
  /** A yes/no request sent first. A no answers the pass with an empty reply, and this request is not sent. */
  check?: TurnPassRequest<TMessage>;
}

/**
 * One pass as data. `isDue` is the pass's eligibility rule; `buildRequest` and `parseResponse` are its
 * two ends. Fan-out passes ({@link fanOut}) run once per subject, and a due fan-out pass with no
 * subjects sends nothing.
 */
export interface TurnPassRecord<TParsed = unknown> {
  id: TurnPassId;
  type: AIRequestType;
  stage: TurnStage;
  fanOut: boolean;
  isDue(input: TurnPlanInput): boolean;
  /**
   * A second gate, read once the turn is under way: a pass can be due by its settings and still have
   * nothing to ask about. Absent means always ready.
   */
  isReady?(material: TurnMaterial): boolean;
  /**
   * The pass whose answer this one reads. In a batch it is built once that pass settles, with its answer folded
   * in; the stage's other passes do not wait.
   */
  after?: TurnPassId;
  /**
   * Sent in the same dispatch as its stage's other passes when the concurrency is parallel, after them when
   * it is serial. A failed request is dropped instead of ending the turn.
   */
  companion?: boolean;
  buildRequest(input: TurnPlanInput, material: TurnMaterial): TurnPassRequest<ChatMessage>;
  parseResponse(raw: string, material: TurnMaterial): TParsed;
  /** What the pass's own answer adds to the material, folded in before the caller's advance. */
  fold?(parsed: TParsed): Partial<TurnMaterial>;
}

/** The plan for one turn: its shape, its concurrency, and the passes it will dispatch in order. */
export interface TurnPlan {
  /** The inputs this plan was made from, so the runner can build each pass's request. */
  input: TurnPlanInput;
  isOpeningTurn: boolean;
  /** The action every consumer but the narration sees. */
  effectiveAction: string;
  concurrency: TurnConcurrency;
  /** True when the narration user message carries the inline `<think>` directive. */
  inlineThinking: boolean;
  /** The authored page one this turn plays in place of a narration request; null when the model writes it. */
  writtenNarration: string | null;
  /** The due passes, in dispatch order. */
  passes: TurnPassRecord[];
  /** The images this turn carries: the action's own, or none when the turn may not send them. */
  attachments: ImageAttachment[];
  /** The passes whose final request includes {@link attachments}. */
  attachmentPasses: TurnPassId[];
}
