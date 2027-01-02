import type { BackgroundPassKind } from '@/lib/backgroundPassQueue/backgroundPassQueue';
import { i18n } from '@/i18n/instance';
import { REQUEST_LABELS } from '@/lib/promptGroups';
import type { AIRequestType, LiveRequestType } from '@/types';

/** The glyphs the status row can show. */
export type StatusGlyphKey =
  | 'compass'
  | 'chartColumnIncreasing'
  | 'bookOpen'
  | 'scroll'
  | 'mapPin'
  | 'hourglass'
  | 'sparkles'
  | 'hammer'
  | 'quill'
  | 'masks'
  | 'split';

/** What the status row shows for one request. */
export interface RequestStatus {
  /** The request this status shows; null for a request with no type. */
  kind: LiveRequestType | null;
  /** The name of the prompt that sends the request. */
  readonly name: string;
  glyph: StatusGlyphKey;
}

/** The name of a request no prompt names. */
const responseName = (): string => i18n.t(($) => $.game.requestStatus.response);

/** A complete record, so a new request type fails typecheck until it gets a name and a glyph. */
export const REQUEST_STATUS: Record<LiveRequestType, RequestStatus> = {
  thinking: { kind: 'thinking', get name() { return REQUEST_LABELS.thinking; }, glyph: 'compass' },
  director: { kind: 'director', get name() { return REQUEST_LABELS.director; }, glyph: 'masks' },
  character: { kind: 'character', get name() { return REQUEST_LABELS.character; }, glyph: 'masks' },
  storyboard: { kind: 'storyboard', get name() { return REQUEST_LABELS.storyboard; }, glyph: 'scroll' },
  narration: { kind: 'narration', get name() { return REQUEST_LABELS.narration; }, glyph: 'quill' },
  choices: { kind: 'choices', get name() { return REQUEST_LABELS.choices; }, glyph: 'split' },
  statPick: { kind: 'statPick', get name() { return REQUEST_LABELS.statPick; }, glyph: 'chartColumnIncreasing' },
  statUpdates: { kind: 'statUpdates', get name() { return REQUEST_LABELS.statUpdates; }, glyph: 'chartColumnIncreasing' },
  locationChange: { kind: 'locationChange', get name() { return REQUEST_LABELS.locationChange; }, glyph: 'mapPin' },
  moveCheck: { kind: 'moveCheck', get name() { return REQUEST_LABELS.moveCheck; }, glyph: 'mapPin' },
  narratedMove: { kind: 'narratedMove', get name() { return REQUEST_LABELS.narratedMove; }, glyph: 'mapPin' },
  entityLocation: { kind: 'entityLocation', get name() { return REQUEST_LABELS.entityLocation; }, glyph: 'mapPin' },
  summary: { kind: 'summary', get name() { return REQUEST_LABELS.summary; }, glyph: 'bookOpen' },
  diary: { kind: 'diary', get name() { return REQUEST_LABELS.diary; }, glyph: 'bookOpen' },
  discoverEntity: { kind: 'discoverEntity', get name() { return REQUEST_LABELS.discoverEntity; }, glyph: 'masks' },
  timePassed: { kind: 'timePassed', get name() { return REQUEST_LABELS.timePassed; }, glyph: 'hourglass' },
  openingTime: { kind: 'openingTime', get name() { return REQUEST_LABELS.openingTime; }, glyph: 'hourglass' },
  weather: { kind: 'weather', get name() { return REQUEST_LABELS.weather; }, glyph: 'sparkles' },
  sceneTags: { kind: 'sceneTags', get name() { return REQUEST_LABELS.sceneTags; }, glyph: 'sparkles' },
  itemPick: { kind: 'itemPick', get name() { return REQUEST_LABELS.itemPick; }, glyph: 'sparkles' },
  inventory: { kind: 'inventory', get name() { return REQUEST_LABELS.inventory; }, glyph: 'sparkles' },
  itemDescription: { kind: 'itemDescription', get name() { return REQUEST_LABELS.itemDescription; }, glyph: 'sparkles' },
  skillUses: { kind: 'skillUses', get name() { return REQUEST_LABELS.skillUses; }, glyph: 'sparkles' },
  descriptionSummary: { kind: 'descriptionSummary', get name() { return responseName(); }, glyph: 'sparkles' },
  playerDescription: { kind: 'playerDescription', get name() { return responseName(); }, glyph: 'sparkles' },
  aiDescription: { kind: 'aiDescription', get name() { return responseName(); }, glyph: 'sparkles' },
  imageTags: { kind: 'imageTags', get name() { return responseName(); }, glyph: 'sparkles' },
  help: { kind: 'help', get name() { return responseName(); }, glyph: 'sparkles' },
};

/** A request with no type. */
export const FALLBACK_STATUS: RequestStatus = { kind: null, get name() { return responseName(); }, glyph: 'sparkles' };

/** A Tool round. */
// eslint-disable-next-line no-restricted-syntax -- a glyph id
export const TOOL_GLYPH: StatusGlyphKey = 'hammer';

/** The running turn request's status. */
export function requestStatus(type: AIRequestType | null | undefined): RequestStatus {
  return type && Object.hasOwn(REQUEST_STATUS, type) ? REQUEST_STATUS[type as LiveRequestType] : FALLBACK_STATUS;
}

/** The status row's label for a turn request. */
export function requestLabel(status: RequestStatus): string {
  switch (status.kind) {
    case 'thinking': return i18n.t(($) => $.game.requestStatus.generating.thinking);
    case 'director': return i18n.t(($) => $.game.requestStatus.generating.director);
    case 'character': return i18n.t(($) => $.game.requestStatus.generating.character);
    case 'storyboard': return i18n.t(($) => $.game.requestStatus.generating.storyboard);
    case 'narration': return i18n.t(($) => $.game.requestStatus.generating.narration);
    case 'choices': return i18n.t(($) => $.game.requestStatus.generating.choices);
    case 'statPick': return i18n.t(($) => $.game.requestStatus.generating.statPick);
    case 'statUpdates': return i18n.t(($) => $.game.requestStatus.generating.statUpdates);
    case 'locationChange': return i18n.t(($) => $.game.requestStatus.generating.locationChange);
    case 'moveCheck': return i18n.t(($) => $.game.requestStatus.generating.moveCheck);
    case 'narratedMove': return i18n.t(($) => $.game.requestStatus.generating.narratedMove);
    case 'entityLocation': return i18n.t(($) => $.game.requestStatus.generating.entityLocation);
    case 'summary': return i18n.t(($) => $.game.requestStatus.generating.summary);
    case 'diary': return i18n.t(($) => $.game.requestStatus.generating.diary);
    case 'discoverEntity': return i18n.t(($) => $.game.requestStatus.generating.discoverEntity);
    case 'timePassed': return i18n.t(($) => $.game.requestStatus.generating.timePassed);
    case 'openingTime': return i18n.t(($) => $.game.requestStatus.generating.openingTime);
    case 'weather': return i18n.t(($) => $.game.requestStatus.generating.weather);
    case 'sceneTags': return i18n.t(($) => $.game.requestStatus.generating.sceneTags);
    case 'itemPick': return i18n.t(($) => $.game.requestStatus.generating.itemPick);
    case 'inventory': return i18n.t(($) => $.game.requestStatus.generating.inventory);
    case 'itemDescription': return i18n.t(($) => $.game.requestStatus.generating.itemDescription);
    case 'skillUses': return i18n.t(($) => $.game.requestStatus.generating.skillUses);
    case 'descriptionSummary':
    case 'playerDescription':
    case 'aiDescription':
    case 'imageTags':
    case 'help':
    case null:
      return i18n.t(($) => $.game.requestStatus.generating.response);
  }
}

/** A running turn held by a script's question to the player. */
export const WAITING_FOR_ANSWER_STATUS: { readonly label: string; glyph: StatusGlyphKey } = {
  get label() { return i18n.t(($) => $.game.requestStatus.waitingForAnswer); },
  glyph: 'hourglass',
};

/** Each background pass's label and glyph, in display precedence: the first running pass shows. */
export const BACKGROUND_PASS_STATUS: Record<BackgroundPassKind, { readonly label: string; glyph: StatusGlyphKey }> = {
  digest: { get label() { return i18n.t(($) => $.game.backgroundPass.digest); }, glyph: REQUEST_STATUS.summary.glyph },
  diary: { get label() { return i18n.t(($) => $.game.backgroundPass.diary); }, glyph: REQUEST_STATUS.diary.glyph },
  discover: { get label() { return i18n.t(($) => $.game.backgroundPass.discover); }, glyph: REQUEST_STATUS.discoverEntity.glyph },
  describeItem: { get label() { return i18n.t(($) => $.game.backgroundPass.describeItem); }, glyph: REQUEST_STATUS.itemDescription.glyph },
};
