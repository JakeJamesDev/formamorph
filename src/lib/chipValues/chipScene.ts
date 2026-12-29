import type {
  Effect, ModifierLedger,
  Connection, Currency, DictionaryEntry, Entity, GameLocation, Item, ItemInstance, PersonaRef, Placement, RuntimeItem, Placeholder, PlayerStat, Trait, TraitGroup,
  WeatherKind,
} from '@/types';
import type { slotsInForce } from '../bodies';
import type { OwnedStatsInForce, OwnedTraitsInForce, StrangerLabels } from '../locationContext';
import type { MovementStates } from '../movementTag';
import type { OwnerStatPart, StatPlacement } from '../statContext';
import type { ResolvedPersona } from '../persona';
import type { ResolveEntityText } from '../resolveWorldNames';
import type { PlacesOf } from '../entityPlaces';
import type { WorldCalendar } from '../gameClock';
import type { SelectedRecord } from '../contextSelection';

/** The slice each owner's Body in force resolves from. */
export interface SceneEquipment {
  world: Parameters<typeof slotsInForce>[0];
  persona?: PersonaRef;
}

/** A turn's Context Selection as the chips read it: a per-turn value, like the activated lore. */
export interface ChipSelection {
  /** The selected records in selection order. The entity and location records render; the others are ignored. */
  records: readonly SelectedRecord[];
  /** The selected lore, as runtime entries. */
  lore: readonly DictionaryEntry[];
  /** Adds one line for each entity and place the broad scopes list but the selection skips. */
  oneLiners?: boolean;
}

/** The text of one turn the `roster` and `involved` scopes scan for names. */
export interface SceneMention {
  action: string;
  narration: string;
  /** Characters the turn renamed, as they read before, so the text can name them so. None when absent. */
  former?: readonly Entity[];
}

/** The story clock as the Time chip reads it: the hours elapsed since the opening, on the world's calendar. */
export interface ChipSceneTime {
  elapsed: number;
  calendar?: WorldCalendar;
}

/**
 * One moment, as a plain value, that every scene-derived chip takes its value from. Play builds one from
 * the playthrough, the editor from the authored world, the Settings preview from a sample world. Nothing
 * here reads live state: a stat-code box that moves the world before a turn produces a second scene.
 */
export interface ChipScene {
  /** The world's overview text, as the World Description chip sends it. */
  overview: string;
  /** The stats with their current values. */
  stats: PlayerStat[];
  /** Where the stats sit. A flat list when absent. */
  statPlacement?: StatPlacement;
  /** The switched-on stats of each entity the player plays as, at their current values, each placed by its
   *  owner. Every part renders in the persona's block; with no persona, they follow `stats` in the Stats chip.
   *  None when absent. */
  playedStats?: readonly OwnerStatPart[];
  /** Each entity the player plays as, its text resolved and its links expanded. One besides the persona joins
   *  the persona's block with its owned traits. None when absent. */
  playedEntities?: readonly Entity[];
  /** The traits in force. An adapter that holds per-trait pins resolves those before it builds the scene. */
  traits: Trait[];
  traitGroups: TraitGroup[];
  /** Each entity's owned traits in force, the persona's included. None when absent. */
  ownedTraits?: OwnedTraitsInForce;
  /** Each entity's switched-on stats at their current values. None when absent. */
  ownedStats?: OwnedStatsInForce;
  persona: ResolvedPersona | null;
  /** The played entity's name, which a chip Header reads as the Persona Name. Nobody plays when absent or null. */
  playerName?: string | null;
  /** Where the scene is, or nowhere: a world with no locations, or a start not yet resolved. */
  location: GameLocation | null;
  locations: GameLocation[];
  connections: Connection[];
  /** The travel gate from `location`: the destinations chip leaves out what it refuses (Q54). All open when absent. */
  canEnter?: (id: string) => boolean;
  /** The roster every entity scope draws from. */
  entities: Entity[];
  /** Who is at the location: the Here scope, and whom the lower scopes leave out. */
  presentIds: string[];
  /** Where each of the scene's cast stands, which the Sub-locations and Reachable scopes read. */
  placesOf: PlacesOf;
  /** Who has taken part in the scene: the In Scene scope. */
  inSceneIds: string[];
  /** The world's authored items. None when absent. */
  items?: readonly Item[];
  /** Every Item Instance in play. None when absent. */
  itemInstances?: readonly ItemInstance[];
  /** The runtime items the Inventory pass made. None when absent. */
  runtimeItems?: readonly RuntimeItem[];
  /** The world's authored Effects. None when absent. */
  effects?: readonly Effect[];
  /** The Modifier copies each holder holds. None when absent. */
  modifierLedger?: ModifierLedger;
  /** The story clock's `gameTime`, which timed Modifiers end against; set while `time` is null too. 0 when absent. */
  gameTime?: number;
  /** The world's Currencies. None when absent. */
  currencies?: readonly Currency[];
  /** The world's Placements, which say whose balance the author set. None when absent. */
  placements?: readonly Placement[];
  /** What each owner's slots in force read: the Bodies, the slots, the Body picks, and the played persona. No
   *  slots when absent. */
  equipment?: SceneEquipment;
  /** The lore entries to render, each carrying its position. */
  lore: DictionaryEntry[];
  /** This turn's Context Selection, which the `selected` scopes render. Each renders the scopes it replaces
   *  when absent. */
  selection?: ChipSelection | null;
  /** This turn's action and the last narration: whom they name joins the `roster` scope. Nobody is named when absent. */
  mention?: SceneMention | null;
  /** The player's notes; blank when there are none. */
  notes: string;
  /** The story clock, or none while the clock is off or its opening hour is unknown. */
  time: ChipSceneTime | null;
  /** The World Weather, or none while the world allows Clear alone or page one is about to read it. */
  weather?: WeatherKind | null;
  /** Placeholder resolution, applied to every value before it reaches a prompt. */
  resolve: (text: string) => string;
  /** An entity's own text with that entity as the Entity Name; `resolve` reads it when absent. */
  resolveEntity?: ResolveEntityText;
  /** The world's shared placeholders, which a Tool script reads by name. None when absent. */
  placeholders?: readonly Placeholder[];
  /** The roster the Sub-locations and Reachable scopes list; `entities` when absent. Play passes the
   *  authored cast, since a runtime character belongs where it was invented and the outer scopes never
   *  list one. */
  outerScopeEntities?: Entity[];
  /** Participant names that match nobody in the roster. They join the In Scene Name content only. */
  inSceneNames?: string[];
  /** The label each unmet stranger's roster block prints, by entity id. None when absent. */
  strangerLabels?: StrangerLabels;
  /** Each Unique entity's follow state and Strict row, which the Movement tags read. No tags when absent. */
  movement?: MovementStates;
}
