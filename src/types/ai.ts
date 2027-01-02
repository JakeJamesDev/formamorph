import type { WorldMetadata } from './world';
import type { EntityHides, EntityPositions, GenericStates, InventoryOwner, InventoryPassOp, ItemInstanceWhere, UniqueStates } from './gameplay';
import type { TurnScriptMemory } from '@/lib/scriptMemory';
import type { ReplayedTrigger, SavedScriptWrites } from '@/lib/statCodeTurn';

/** Sender role of a chat message, matching the OpenAI chat-completion roles. */
export type ChatRole = 'system' | 'user' | 'assistant';

/** A single chat-completion message: who sent it and its text. */
export interface ChatMessage {
  role: ChatRole;
  content: string;
}

/** One function call the model made, as the wire carries it. `arguments` is the raw JSON text. */
export interface ToolCallPart {
  id: string;
  type: 'function';
  function: { name: string; arguments: string };
}

/** The assistant message between tool rounds: what the model wrote, called and thought. The reasoning rides
 *  under the field name the server streamed it in. */
export interface AssistantToolCallMessage {
  role: 'assistant';
  content: string | null;
  tool_calls: ToolCallPart[];
  reasoning?: string;
  reasoning_content?: string;
}

/** A Tool's result, answering one call by id. */
export interface ToolResultMessage {
  role: 'tool';
  tool_call_id: string;
  content: string;
}

/** One piece of a user message that carries images. */
export type UserContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } };

/** A user message with images: the text part first, then one part per image. Wire-only. */
export interface UserPartsMessage {
  role: 'user';
  content: UserContentPart[];
}

/** A message one request states: history text, or this turn's user message with its images. */
export type RequestMessage = ChatMessage | UserPartsMessage;

/** Any message a chat-completions request may carry. Turn history holds only {@link ChatMessage}. */
export type WireMessage = RequestMessage | AssistantToolCallMessage | ToolResultMessage;

/** OpenAI-compatible chat-completion request body. */
export interface ChatCompletionRequest {
  model: string;
  messages: ChatMessage[];
  max_tokens?: number;
  stream?: boolean;
  stop?: string[];
}

/** A streamed chunk (SSE `data:` payload) from an OpenAI-compatible endpoint. */
export interface ChatCompletionChunk {
  choices: Array<{
    delta?: { content?: string };
    finish_reason?: string | null;
  }>;
}

/**
 * Kinds of AI request the game makes (thinking is the optional planning pass; director/character/
 * storyboard are the staged planning pipeline; locationChange is v1.2.0; summary is the lazy per-turn
 * memory digest).
 */
export type AIRequestType =
  | 'thinking'
  | 'director'
  | 'character'
  | 'storyboard'
  | 'narration'
  | 'choices'
  | 'statPick'
  | 'statUpdates'
  | 'locationChange'
  | 'moveCheck'
  | 'narratedMove'
  | 'entityLocation'
  | 'summary'
  | 'diary'
  | 'discoverEntity'
  | 'timePassed'
  | 'openingTime'
  | 'weather'
  | 'sceneTags'
  | 'itemPick'
  | 'skillUses'
  | 'inventory'
  | 'itemDescription'
  | HelperRequestType
  | EditorRequestType
  | RetiredRequestType;

/** Requests the app no longer sends; past usage still names and groups them. */
export type RetiredRequestType = 'milestoneSelect' | 'descriptionBridge';

/** The requests the app sends. */
export type LiveRequestType = Exclude<AIRequestType, RetiredRequestType>;

/** The requests a Tool can be offered to. The picks are not: tools ride on the passes they gate. The Skill pass only
 *  names what the narration shows, and a helper prompt runs outside play. */
export type ToolTargetType = Exclude<AIRequestType, 'statPick' | 'itemPick' | 'skillUses' | HelperRequestType>;

/** The World Editor's description buttons. Their prompts and options are part of the Prompt Preset. */
export type HelperRequestType = 'descriptionSummary' | 'playerDescription' | 'aiDescription';

/** The image tag buttons and the Formaquestion help prompt. No preset rows: they follow the active endpoint. */
export type EditorRequestType = 'imageTags' | 'help';

/** The value type of a Tool parameter; `enum` takes one of the parameter's `options`. */
export type ToolParamType = 'string' | 'number' | 'boolean' | 'enum';

/** One argument the AI passes when it calls a Tool. */
export interface ToolParam {
  name: string;
  type: ToolParamType;
  description: string;
  required: boolean;
  /** The allowed values of an `enum` parameter; empty for the other types. */
  options: string[];
}

/** The world data a Lookup handler searches. `memories` is catalog-only: a user Tool can't store it. */
export type ToolLookupSource = 'entities' | 'locations' | 'dictionary' | 'memories';

/** When a World Tool's script runs: at the call, on each narration sentence after it, or with the After the AI
 *  scripts. */
export type ToolScriptTiming = 'call' | 'output' | 'after';

/** What runs when the AI calls a Tool. */
export type ToolHandler =
  | { kind: 'lookup'; source: ToolLookupSource; param: string; returns: 'full' | 'summary' }
  | { kind: 'template'; body: string }
  | ToolScriptHandler;

/** A Script handler. `timing`, `reply` and `stack` exist on World Tools only; absent `timing` is `call`. `reply`
 *  and `stack` apply to the `output` and `after` timings. */
export interface ToolScriptHandler {
  kind: 'script';
  code: string;
  timing?: ToolScriptTiming;
  /** The text an armed call answers with; blank answers "Done.". */
  reply?: string;
  /** Every call in a turn fires; off, a later call replaces the armed one. */
  stack?: boolean;
}

/** What a help question asks for, which decides what its answer request carries. */
export type Intent = 'Chat' | 'Help' | 'Code' | 'World' | 'Create';

/** A function the AI can call during a request. User Tools live in one global list; built-in Tools are the catalog. */
export interface Tool {
  id: string;
  /** The function name the AI calls. */
  name: string;
  /** What the AI reads to decide when to call the Tool. */
  description: string;
  params: ToolParam[];
  handler: ToolHandler;
  /** The text the AI receives when the handler finds nothing. */
  emptyResult: string;
  /** The prompts that send this Tool. */
  offeredTo: ToolTargetType[];
  /** Formaquestion Tools only: the Intents that send this Tool. Absent reads as Help, Code and World. */
  intents?: Intent[];
  /** Calls allowed per request; absent uses the global default. */
  callLimit?: number;
}

/** Which Tools a prompt preset switches on, keyed by Tool id; a missing id is off. */
export type ToolEnabledMap = Record<string, boolean>;

/** A player's global edit to one catalog Tool: its Availability fields, which replace the shipped ones. */
export type CatalogToolOverride = Pick<Tool, 'offeredTo' | 'callLimit'>;

/** Catalog Tool overrides keyed by catalog Tool id; a missing id uses the shipped Tool. */
export type CatalogToolOverrides = Record<string, CatalogToolOverride>;

/** One stat ask a turn saves: the stat's owner, null for a global stat, and the raw value and max asks. */
export interface TurnStatAsk {
  ownerId: string | null;
  id: string;
  value: number;
  max: number;
}

/** One Skill Use a turn's story made, as it landed. */
export interface TurnSkillUse {
  user: Exclude<ItemInstanceWhere, { kind: 'location' }>;
  skillId: string;
  /** Whom it reached. */
  targets: Exclude<ItemInstanceWhere, { kind: 'location' }>[];
  hit: boolean;
}

/** A name on a stored turn → the id of its character, or null where a load found nobody for it. A name that is not here is
 *  a new one. */
export type CharacterIds = Readonly<Record<string, string | null>>;

/**
 * Structured payload the game stores per turn (mirrors the JSON the app round-trips).
 * `turnId`/`summary` are additive memory-digest fields — absent on pre-digest saves.
 */
export interface AITurnResult {
  narration: string;
  /** The choices the player sees: the AI's, with the After the AI scripts' edits applied. */
  choices: string[];
  /** The AI's own choices, when an After the AI script changed the list `choices` holds. Absent, `choices` is the
   *  AI's list. A stats re-roll starts the scripts' edits from it (Q18). */
  aiChoices?: string[];
  stat_changes: Array<Record<string, number>>;
  /** The stat tracker's asks this turn, by owner and stat: the ones Regenerate Choices replays (Q28). Absent ⇒ none,
   *  or a turn saved before the field, which replays `stat_changes`. */
  statAsks?: TurnStatAsk[];
  /** Stable per-turn id (`randomUUID()`); powers the digest async-apply guard. */
  turnId?: string;
  /** Lazily-generated memory digest (a short condensed retelling) for this turn. */
  summary?: string;
  /** Names of the entities that took part in this turn (from the narration parse, plus staged ad-hoc
   *  characters confirmed by the narration). Drives the choices filter and participation rehydration. */
  entities?: string[];
  /** The character each name on this turn means, which a rename or a delete leaves as it is. Absent on saves written
   *  before the field. */
  characterIds?: CharacterIds;
  /** The ids of the entities the player hid when this turn's narration was requested, which the narration naming
   *  does not make participants. Absent when none were, and on saves written before the field. */
  hiddenEntityIds?: string[];
  /** How much the story turns on this turn, 1-3: a weight stored by an older save, or set by a player
   *  rewrite. Ranks the digest band, so consumers rank-normalize it. Absent means neutral, never zero. */
  importance?: number;
  /** Lazily-generated per-character diary: character name → that character's first-person entry about
   *  this turn. Written for each participant as turns age out; a character's full diary is these across
   *  turns. Absent on pre-diary saves. */
  diaries?: Record<string, string>;
  /** The lines scripts added to this turn's memory with `memories.append`, in call order. Read after `summary`. */
  codeMemory?: string[];
  /** The lines scripts added to entities' diaries with `diary`, by entity name, in call order. Read after
   *  that name's `diaries` entry. */
  codeDiaries?: Record<string, string[]>;
  /** What the turn's scripts wrote to memory, as a stat re-roll needs it to make that memory again. On every
   *  turn from its first stored text. Absent on saves written before the record, whose re-rolls keep the turn's memory. */
  scriptMemory?: TurnScriptMemory;
  /** The location this turn took place at, so a runtime-discovered character joins the right roster. */
  locationId?: string;
  /** The player's notes as they were for this turn — frozen from the live scratchpad when the turn commits,
   *  so paging back shows (and can edit) that turn's notes. Absent on pre-per-turn-notes saves → the view
   *  falls back to the snapshot's global `playerNotes`. */
  notes?: string;
  /** In-world hours this turn consumed, as measured by the clock pass ('timePassed'). Absent on saves
   *  written before the clock, and whenever the pass was off or failed — absent reads as the flat one
   *  hour the game has always charged, never as zero. */
  timeDelta?: number;
  /** The hours the turn's After the AI stat code ran with, before During AI Output and After the AI scripts
   *  moved the clock, which a re-roll charges. Absent when it equals `timeDelta`, and on saves written before
   *  the field; absent reads as `timeDelta`. */
  timeDeltaBeforeCode?: number;
  /** The net clock edits since the previous turn's end, signed, which the stamps add to `timeDelta`. Regen, stat
   *  code and re-rolls read `timeDelta` alone. Absent reads as zero. */
  clockOffset?: number;
  /** The booru tag line this turn's scene images were generated from, kept so the player's edits survive a
   *  reload and a saved scene stays reproducible without carrying its pixels. Absent until a scene image is
   *  made. The images themselves are deliberately NOT here — see lib/sceneImages. */
  sceneTags?: string;
  /** Whether the planner put the player in this turn's picture, so the scene cast knows to draw the persona.
   *  Absent when no planner ran and on saves written before the flag; absent reads as in frame. */
  playerInFrame?: boolean;
  /** A reasoning model's (or inline-thinking) private scratchpad for this turn, shown as a collapsible aside
   *  above the narration. `ms` is the think duration. Absent when the model didn't reason / on pre-2.1.0 saves. */
  reasoning?: { text: string; ms: number };
  /** The turn's Script World Tool calls, in call order, which a stat re-roll replays (Q39). Absent when the
   *  AI called none. */
  toolCalls?: TurnToolCall[];
  /** What each During AI Output script and Tool call wrote, in run order, which a stat re-roll lays on again in place
   *  of a run (Q10). Absent when none wrote, and on saves written before the field, whose re-rolls land no such write. */
  outputWrites?: ReplayedTrigger[];
  /** What the Inventory pass returned, which a stat re-roll replays. Absent when it changed nothing. */
  inventoryOps?: InventoryPassOp[];
  /** The owners present when the pass landed (Q62), which the re-roll validates against. Set with `inventoryOps`. */
  inventoryOwners?: InventoryOwner[];
  /** Where the pass landed, which the re-roll validates against. Set with `inventoryOps`; absent when it had no location. */
  inventoryLocationId?: string;
  /** The Skill Uses the story made, in landing order, which a stat re-roll lands again. Absent when it made none. */
  skillUses?: TurnSkillUse[];
  /** Where the player stood when the turn was sent, which a re-roll's before box reads. Absent when it equals
   *  `locationId`, and on saves written before the field. */
  startLocationId?: string;
  /** Where the turn's After the AI scripts stood, when a script's own move then set `locationId`. Absent when it
   *  equals `locationId`, and on saves written before the field. */
  scriptLocationId?: string;
  /** The cast the After the AI and item scripts read, as its difference from the cast in the page's snapshot.
   *  Absent when there is none, and on saves written before the field. */
  scriptBook?: SavedScriptBook;
}

/** The entries of a cast book that differ from a snapshot's, null for an entry the book lacks. Each part is absent
 *  when nothing in it differs. */
export interface SavedScriptBook {
  positions?: { [id: string]: EntityPositions[string] | null };
  uniques?: { [id: string]: UniqueStates[string] | null };
  generics?: { [id: string]: GenericStates[string] | null };
  hides?: { [id: string]: EntityHides[string] | null };
}

/** One Script World Tool call a turn made. */
export interface TurnToolCall {
  toolId: string;
  args: Record<string, unknown>;
  timing: ToolScriptTiming;
  /** What an On Call script wrote, which a re-roll lays on again in place of a run (Q41). Absent on the other
   *  timings and when the script failed. */
  writes?: SavedScriptWrites;
}

/** The server's rename demand on a flagged account. */
export interface UsernameRename {
  required: boolean;
  /** A cleaned name that is valid and free right now, or null when none is. */
  suggestion: string | null;
}

/** Why the server stopped mailing an account's address: a hard bounce, or a spam report. */
export type EmailMarker = 'bounce' | 'complaint';

/** An authenticated account as returned by the auth server; extra server fields pass through the index signature. */
export interface AuthUser {
  username: string;
  /** Set while the address is marked undeliverable; null or absent otherwise. */
  emailMarker?: EmailMarker | null;
  /** When a timed suspension ends, as a server timestamp; null or absent for none. */
  suspendedUntil?: string | null;
  /** Set when the name breaks the username rule and must change; null or absent otherwise. */
  usernameRename?: UsernameRename | null;
  [key: string]: unknown;
}

/** Auth server reply carrying the session `token` and, on success, the user. */
export interface AuthResponse {
  token: string;
  user?: AuthUser;
  message?: string;
}

/** Result of a paginated remote-worlds fetch (see WorldStorageService.fetchRemoteWorlds). */
export interface RemoteWorldsResponse {
  success: boolean;
  data?: WorldMetadata[];
  total?: number;
  error?: string;
}
