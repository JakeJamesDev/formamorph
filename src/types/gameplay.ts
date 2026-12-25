import type { MentionReadingMap } from '@/lib/coref/mentionReadings';
import type { MentionCorrectionMap } from '@/lib/coref/mentionCorrections';
import type { Stat, Trait, TraitRow, Entity, Dictionary, CommunityLink, PlacementWhere, BodyPick, AllowedWeatherKind, SlotRule, WorldOptionValueOf, SupporterCopyMarker, LibrarySupporterCopyMarker } from './world';
import type { ChatMessage } from './ai';
import type { ActionSnapshot, ListedAction, SentActionList } from '@/lib/actionList';
import type { ScriptTell } from '@/lib/scriptTells';
import type { OpeningKey } from '@/lib/drawnOpening';
import type { TurnTextEdits } from '@/lib/turnTextEdits';

/** A director-invented character promoted to a persisted, per-playthrough entity (runtime characters,
 *  Slice 2). Save-only: it rolls back with the turn and is never written to the world export. */
export interface DiscoveredEntity {
  entity: Entity;
  /** The location where the character appeared, so it joins that location's roster. */
  locationId?: string;
  /** The turn that first materialized it, for description generation / provenance. */
  sourceTurnId: string;
  /** The Everywhere Listed entity this follower peeled off from. */
  peeledFrom?: string;
}

/** One image the player attached to an action, already downscaled and re-encoded. */
export interface ImageAttachment {
  id: string;
  mime: string;
  dataUrl: string;
}

/** The bounds one run of a stat's code wrote. Each is absolute; a field the code left alone is absent. */
export type CodeBounds = { min?: number; max?: number; regen?: number };

/** How far stat code has moved each bound over the playthrough. A field code never moved is absent. */
export type CodeBoundDeltas = CodeBounds;

/** The traits a gate cascade turned off, which switch back on once their gate holds again: the global traits'
 *  list, and each entity's by entity id. */
export interface CascadeOffTraitIds {
  global?: string[];
  owners?: Record<string, string[]>;
}


/** Trait stat records by owner: trait id → stat id → delta for global traits; for an entity, entity id → trait id
 *  (or `<trait id>/stats` for what the trait moved on the entity's own stats) → stat id → delta. Loads read them. */
export interface SavedAppliedValues {
  global?: Record<string, Record<string, number>>;
  owners?: Record<string, Record<string, Record<string, number>>>;
}

/** One entity's owned traits during the game: the ids chosen, and the chosen ones switched off. */
export interface OwnedTraitState {
  chosen: string[];
  /** Absent ⇒ none. */
  disabled?: string[];
  /** The traits an item grant holds, an extra source beside the picks (Q52). Absent ⇒ none. */
  granted?: string[];
  /** The granted traits whose gate fails, waiting for it to hold (Q119). Absent ⇒ none. */
  grantedOff?: string[];
  /** Chosen or granted trait id → the rows it applied, kept while it stays in either list. Play reads them in place
   *  of the world's. Absent ⇒ none recorded. */
  modifiers?: Record<string, TraitRow[]>;
}

/** Entity id → its owned trait state. Absent entity ⇒ nothing chosen. */
export type OwnedTraitStates = Record<string, OwnedTraitState>;

/** Entity id → its stats during the game, in authored order. */
export type EntityStatValues = Record<string, PlayerStat[]>;

/** Unique entity id → the location id it stands at during the game. A Generic entity's places come from `GenericStates`. */
export type EntityPositions = Record<string, string>;

/** Entity id → the location id where the player hides it. A Generic entity's entry covers every body there. */
export type EntityHides = Record<string, string>;

/** Where the cast stood when the game opened: each Unique entity's place, and the places each Generic entity's
 *  Generic Entity Instances stood at. */
export interface OpeningPlacement {
  positions: EntityPositions;
  genericPlaces: Record<string, string[]>;
}

/** A Unique entity traveling with the player, or left waiting at its position until `until`. `script`: a
 *  script started it, so Strict and Traversable don't apply. */
export type FollowState =
  | { mode: 'following'; script?: boolean }
  | { mode: 'waiting'; until: number; script?: boolean };

/** What keeps a pulled or script-moved Unique entity off its schedule: a time, or nothing but the next script move. */
export type PositionHold = { until: number } | { untilScriptMove: true };

/** The position engine's saved state for one Unique entity. Times are story minutes (see `storyMinute`). */
export interface UniqueState {
  /** The rolled Start of the Routine it plays. */
  startId: string;
  /** The Routine it plays. Absent = the first (a v3.7.0 save), written only for an entity with two or more. */
  routineId?: string;
  /** Every other Routine's rolled Start, by Routine id: rolled once at new game and kept for swaps (Q4). */
  rolls?: Record<string, string>;
  /** No Routine holds: Away all day on `routineId`'s Start (Q24). */
  nowhere?: true;
  /** The row in force when the engine last ran. Absent = no row. */
  rowId?: string;
  lastRun: number;
  /** Absent = not following. */
  follow?: FollowState;
  hold?: PositionHold;
  /** When the current Wander or Patrol idle runs out. */
  idleEnd?: number;
  /** The Patrol stop last reached, as an index into the row's stops. */
  stop?: number;
}

/** Unique entity id → its position engine state. */
export type UniqueStates = Record<string, UniqueState>;

/** Where one Start of a Generic entity stands, and its schedule state. Times are story minutes. */
export interface GenericEntityInstanceState {
  /** Absent while an Away row holds it. */
  position?: string;
  /** The row in force when the engine last ran. Absent = no row. */
  rowId?: string;
  lastRun: number;
  /** When the current Wander or Patrol idle runs out. */
  idleEnd?: number;
  /** The Patrol stop last reached, as an index into the row's stops. */
  stop?: number;
}

/** Generic entity id → Start id → that Generic Entity Instance's state. */
export type GenericStates = Record<string, Record<string, GenericEntityInstanceState>>;

/** Entity id → stat id → what one turn moved that stat's value. Unmoved stats are absent. */
export type EntityStatChanges = Record<string, Record<string, number>>;

/** Entity id → the owned trait ids picked at the entry step. */
export type OwnedTraitPicks = Record<string, string[]>;

/** A stat during gameplay — a definition Stat whose live `value` is always a number.
 *
 *  `min`, `max` and `regen` are *effective* bounds, derived from the `base*` fields plus the active traits'
 *  contributions plus `modifierDelta` plus `codeDelta`. Everything outside the trait runtime — the panel, stat
 *  code, morph bindings — reads only the effective numbers; the rest is bookkeeping. All of it is optional so
 *  a save written before bounds were derived still loads, its bases reconstructed at load time. */
export type PlayerStat = Omit<Stat, 'value'> & {
  value: number;
  /** The author's own floor, which no layer may dig below. */
  baseMin?: number;
  /** The authored max with every Instant cap move, the AI's included, folded in. */
  baseMax?: number;
  baseRegen?: number;
  /** How far stat code has moved each bound. Kept apart from the bases, since a code bound is set outright and the
   *  min's floor reads the authored base. */
  codeDelta?: CodeBoundDeltas;
  /** What the Modifier copies the holder holds add to each bound, recomputed on every Modifier change. */
  modifierDelta?: CodeBounds;
};

/** A global stat as an older save stores it, with each code-set bound as an absolute number in `codeBounds`. */
export type LegacyCodeBoundsStat = PlayerStat & { codeBounds?: CodeBounds };

/** One row of the live scene list (the Entities tab): who is physically present this turn. `name` is the
 *  real entity name (resolves the portrait) or an ad-hoc/invented name. `alias` is how the player currently
 *  knows a not-yet-named character; it is shown instead of `name` while `revealed` is false. `revealed`
 *  flips true once the real name has appeared in the narration. */
export interface SceneEntity {
  name: string;
  alias?: string;
  revealed: boolean;
}

/** A choice is a single plaintext action line. */
export type Choice = string;

/** One entry in the play log; `repeat` counts consecutive identical entries collapsed into one.
 *
 *  `kind` separates things that happened in the story from things that happened to the app: only a
 *  world entry gets an in-world timestamp, because stamping "Game saved" with a story date claims the
 *  save dialog happened at seven in the evening. Absent on pre-split saves, where everything was stamped
 *  anyway — so undefined reads as `world` and those saves render unchanged. */
export interface LogEntry {
  text: string;
  gameTime: number;
  repeat: number;
  kind?: 'world' | 'system';
}

/** A VRM hair variant: its morph shapekey and whether length is adjustable. */
export interface HairTypeDef {
  shapekey: string;
  canChangeLength: boolean;
}

/** The player character's appearance customization applied to the VRM model. */
export interface CharacterData {
  /** Chosen morph influences, body and head keys alike, keyed by the model's morph name. The value is the absolute morph
   *  influence written to three.js (0 = off, 1 = the model's authored full shape); the customization
   *  slider's range is only a UI clamp, so it can change without touching this stored meaning. Auto-derived
   *  per model, so any morph the model exposes is adjustable — nothing is hardcoded to a fixed field. */
  bodyMorphs: Record<string, number>;
  /** Colors are present only if the player actually changed them; otherwise the model keeps its own. */
  hairColor?: string;
  eyeColor?: string;
  skinColor?: string;
  /** Colors for extra materials (clothing, accessories, …), keyed by material name. */
  extraColors?: Record<string, string>;
  currentHairStyle: string;
  hairLength: number;
  hairTypes?: Record<string, HairTypeDef>;
  /** The Avatar the player chose for this save. Null = no choice. Absent only on a save made before
   *  per-entity Avatars, which the game-load remap converts (see lib/legacyVrm). */
  chosenVrm?: ChosenVrm | null;
}

/** A save's chosen Avatar: a world store entry or a library record. `legacy` marks a choice a save made
 *  before per-entity Avatars, which replaces the whole played-side result. */
export interface ChosenVrm {
  pick: { kind: 'world' | 'library'; id: string };
  legacy?: true;
}

/** The stored payload of a library VRM: the file itself plus what we know about it. The `id`, display name,
 *  and library timestamps live on the wrapping record, as with dictionaries and characters. */
export interface VrmData {
  type: string;
  blob: Blob;
  size: number;
  /** The shown portrait as a data URL: the variant `thumbnailSource` picks, else whichever exists. */
  thumbnail?: string;
  /** Which variant the card shows. Absent means `file`. */
  thumbnailSource?: AvatarThumbnailSource;
  /** The file's embedded image, card-sized. `null` when the file has none; absent until the file is read. */
  fileThumbnail?: string | null;
  /** The rendered head-and-shoulders portrait, cached after its first render. */
  generatedThumbnail?: string;
  /** Absent on records stored before the library read metadata; resolved lazily, then kept. */
  license?: VrmLicense;
  /** Content hash for duplicate detection. Absent on records stored before hashing existed. */
  hash?: string;
  /** Set once a thumbnail render has been attempted and produced nothing, so it isn't retried every view. */
  thumbnailFailed?: boolean;
}

/**
 * A VRM's embedded rights metadata, normalized across the two incompatible VRM meta schemas (0.0's
 * `licenseName`/`commercialUssageName` enums and 1.0's booleans). Every field is optional because VRM 0.0
 * makes them all optional and a plain `.glb` carries none — absent means unknown, never "permitted".
 */
export interface VrmLicense {
  /** `null` when the file carries no VRM meta at all, i.e. a plain glTF. */
  metaVersion: '0' | '1' | null;
  title?: string;
  authors?: string[];
  /** VRM 0.0's license enum, e.g. `CC_BY_NC`. VRM 1.0 has no equivalent and leaves this unset. */
  licenseName?: string;
  licenseUrl?: string;
  allowRedistribution?: boolean;
  commercialUse?: 'allow' | 'disallow' | 'personalNonProfit' | 'personalProfit' | 'corporation';
  creditRequired?: boolean;
  /** VRM 1.0 only, read from `creditNotation`. */
  creditNotation?: 'required' | 'unnecessary';
  /** VRM 1.0 only, read from `otherLicenseUrl`. `null` is kept as read: it is not an absent field, and the gate refuses it. */
  otherLicenseUrl?: string | null;
  /** VRM 1.0 only: the four expression flags. Always present (even as `undefined`) once normalized by current
   *  code, so a record missing `allowExcessivelySexualUsage` entirely predates them — see `ModelStorageService`. */
  allowExcessivelySexualUsage?: boolean;
  allowExcessivelyViolentUsage?: boolean;
  allowPoliticalOrReligiousUsage?: boolean;
  allowAntisocialOrHateUsage?: boolean;
  /** VRM 1.0 only, read from `avatarPermission`. */
  avatarPermission?: 'onlyAuthor' | 'explicitlyLicensedPerson' | 'everyone';
  /** VRM 1.0 only, read from `modification`. Unset for VRM 0.0, which has no equivalent concept. */
  modification?: 'prohibited' | 'allowModification' | 'allowModificationRedistribution';
}

/** Where an Avatar's card image comes from: the file's embedded image, or the rendered portrait. */
export type AvatarThumbnailSource = 'file' | 'generated';

/** Lightweight preview record for the model library grid and the character-model picker. Carries no blob, so
 *  the grid can render without holding every model's bytes. */
export interface ModelMetadata extends CommunityLink {
  id: string;
  name: string;
  type: string;
  size: number;
  thumbnail?: string;
  thumbnailSource?: AvatarThumbnailSource;
  /** Whether the file carries an embedded image. Absent until the file has been read. */
  hasFileThumbnail?: boolean;
  license?: VrmLicense;
  createdAt?: string;
  lastAccessed?: string;
  /** Local-only: the Avatar came with content saved from a Supporter Copy, so it never leaves the app. */
  supporterCopy?: LibrarySupporterCopyMarker;
}

/** An Avatar listing's stored content, fetched back on download. Matches the server's `contentData` shape
 *  exactly (see the community-avatar-uploads spec) — the `license` field is informational, never trusted
 *  for enforcement, which already happened at publish time. `id` is never sent by the server; it's here
 *  only so the download flow's `{ ...content, id }` fits `useLibraryDownload`'s generic constraint. */
export interface AvatarListingContent {
  id?: string;
  vrm: string;
  license?: VrmLicense;
  hash?: string;
}

/** What an Item Instance is an instance of: an authored item, or a runtime item the Inventory pass made. */
export type ItemRef = { kind: 'item'; itemId: string } | { kind: 'runtime'; runtimeItemId: string };

/** An item the Inventory pass named that the world does not define: Stackable and Consumable, no effects (Q56).
 *  Absent `slotRule` = it can't be equipped; present, it is Either of. */
export interface RuntimeItem {
  id: string;
  name: string;
  description?: string;
  slotRule?: SlotRule;
}

export type InventoryPassOpKind = 'gain' | 'lose' | 'transfer' | 'equip' | 'unequip' | 'use' | 'change' | 'reveal' | 'pay' | 'buy';

/** What a use leaves of a runtime item (Q10). */
export type InventoryUseAfter = 'kept' | 'used up';

/** One operation as the Inventory pass names it. `owner` holds the item now; `to` receives it (gain, transfer).
 *  `state` is the new State (change), absent when the reply named none; `after` is what a use leaves, absent when
 *  the reply named neither word. `target` is the other item a use acts on, absent when it named none. `slot` is the
 *  slot name an equip goes in, absent when it named none. `fitsSlot` is the slot name a new item is worn or wielded in,
 *  absent when it named none. `price` and `currency` are the money a pay or buy moves, as
 *  the reply stated them; a pay names no item. On a buy, `owner` is the seller and `to` the buyer. */
export interface InventoryPassOp {
  op: InventoryPassOpKind;
  item: string;
  quantity: number;
  owner: string;
  to: string;
  state?: string;
  after?: InventoryUseAfter;
  target?: string;
  slot?: string;
  fitsSlot?: string;
  price?: string;
  currency?: string;
}

/** An entity the Inventory pass can name as an owner. */
export interface InventoryOwner {
  id: string;
  name: string;
}

/** Where an Item Instance is: owned by the played Persona or an entity, or lying at a location. */
export type ItemInstanceWhere = PlacementWhere;

export type ItemInstanceVisibility = 'visible' | 'hidden';

/** State one Item Instance keeps of its own. */
export interface ItemInstanceState {
  /** Uses left. Absent = full, or the item has no Uses. */
  uses?: number;
  /** The instance's current State word. Absent = none. */
  state?: string;
  /** Shows the item's unidentified face to the player. Apart from visibility (Q15). */
  unidentified?: true;
}

/** One item in play: a stack of `quantity` instances of an item in one place. */
export interface ItemInstance {
  id: string;
  item: ItemRef;
  where: ItemInstanceWhere;
  quantity: number;
  /** The slot it is equipped in and when, as a rising order. Absent = carried. */
  equipped?: { slotId: string; order: number };
  visibility: ItemInstanceVisibility;
  /** Absent = none. */
  state?: ItemInstanceState;
}

/** One While Owned or While Equipped source in force on an owner, as a save before Modifiers stores it. Load turns
 *  it into a held Modifier copy. */
export interface AppliedItemEffect {
  /** The entity whose own stats it moves. */
  ownerId: string;
  itemId: string;
  timing: 'owned' | 'equipped';
  /** Stat id → value delta, cap carry included. Reversal negates this. */
  values: Record<string, number>;
  /** Every Item Instance behind it is hidden, so its log lines name no item. */
  hidden?: boolean;
  /** Every Item Instance behind it is unidentified, so its log lines use the unidentified face. */
  unidentified?: boolean;
}

/** One running timed After Use row, as a save before Effects stores it. Load turns it into an Effect Copy. */
export interface TimedItemEffect {
  /** A stat row moves the owner's stats; a trait row grants a trait. */
  row: 'stat' | 'trait';
  /** The entity whose own stats or trait tree it acts on. */
  ownerId: string;
  itemId: string;
  rowId: string;
  /** The `gameTime` it ends at. A second use moves it (Q64). */
  endsAt: number;
  /** Stat rows: stat id → value delta. Expiry negates this. */
  values?: Record<string, number>;
  /** The use came from a hidden Item Instance, so its lines name no item. */
  hidden?: boolean;
  /** The use came from an unidentified Item Instance, so its lines use the unidentified face. */
  unidentified?: boolean;
}

/** The first-obtain bookkeeping of item rows. */
export interface ItemEffectLedger {
  /** Stat owner id → the items whose On First Obtain rows it got. */
  firstObtained?: Record<string, string[]>;
  /** Trait owner id → the traits Instant On First Obtain and After Use rows grant it for good (Q121). */
  firstObtainTraits?: Record<string, string[]>;
}

/** The item ledger as a save before Modifiers stores it. Load moves `applied` and `timed` into the Modifier ledger. */
export interface LegacyItemEffectLedger extends ItemEffectLedger {
  /** Source key → what it applied. */
  applied?: Record<string, AppliedItemEffect>;
  /** `<owner id>:<item id>:<row id>` → a running timed After Use row. */
  timed?: Record<string, TimedItemEffect>;
}

/** What a held copy lasts as long as: an item, once per owner While Owned or per Item Instance While Equipped; or a
 *  trait, `ownerId` null for a global trait. */
export type HeldSource =
  | ({ itemId: string } & ({ when: 'owned' } | { when: 'equipped'; instanceId: string }))
  | { when: 'trait'; ownerId: string | null; traitId: string };

/** An item's held source. */
export type HeldItemSource = Extract<HeldSource, { itemId: string }>;

/** What made a Modifier copy: a named Effect's application (an Effect Copy), held while `held` holds when set; a
 *  timed plain item row's application; an item's While Owned or While Equipped stat rows; or a trait's rows while
 *  the trait holds, `ownerId` null for a global trait. */
export type ModifierOrigin =
  | { kind: 'effect'; effectId: string; held?: HeldSource & { rowId: string } }
  | { kind: 'row'; itemId: string; rowId: string }
  | ({ kind: 'held' } & HeldItemSource)
  | { kind: 'trait'; ownerId: string | null; traitId: string };

/** One Modifier copy held by one holder, from its start until its end, its source's end, or for good. */
export interface ModifierCopy {
  copyId: string;
  origin: ModifierOrigin;
  /** The `gameTime` it started at. */
  startedAt: number;
  /** The `gameTime` it ends at. Absent = Permanent, or while its held source holds. */
  endsAt?: number;
  /** Multiplies its Effect's stat amounts. Absent = 1. */
  power?: number;
  /** The holder that applied it. Absent = the world. */
  from?: string;
  /** How many re-applications Refresh or Extend accepted. Absent = none. */
  renewals?: number;
  /** Stat id → value delta it moved. Its end negates this. */
  values: Record<string, number>;
  /** The item whose use applied it. Absent = no item. */
  itemId?: string;
  /** The applying Item Instance was hidden, so the copy goes by "An item". */
  hidden?: boolean;
  /** The applying Item Instance was unidentified, so the copy goes by the item's unidentified face. */
  unidentified?: boolean;
}

/** Holder id → the Modifier copies it holds. A holder is a stat owner, as the item ledger keys them, or
 *  `GLOBAL_STATS_HOLDER` for the global stats. */
export type ModifierLedger = Record<string, ModifierCopy[]>;

/** Holder id → Skill id → the `gameTime` that holder can use the Skill again at. Holders are the Modifier ledger's. */
export type SkillCooldowns = Record<string, Record<string, number>>;

/** One active trait with a Body pick or a look pin: global (`ownerId` null) or an entity owner's. */
export interface BodyTraitOn {
  ownerId: string | null;
  traitId: string;
}

/** One Body or look source in force: a trait, an item's held Body row on the owner it holds for (by slot owner key),
 *  or a Modifier copy with the Body it sets, kept so the Body before its end reads after the copy is gone.
 *  `renewals` counts a copy's accepted re-applications, so one moves it last. */
export type BodySourceOn =
  | ({ kind: 'trait' } & BodyTraitOn)
  | { kind: 'item'; owner: string; source: HeldItemSource; rowId: string }
  | { kind: 'copy'; holderId: string; copyId: string; pick: BodyPick; renewals?: number };

/** The Body state play keeps beyond the authored picks. */
export interface BodyRuntime {
  /** The Body and look sources in force, oldest first. The last one with a Body an owner holds wins. Absent ⇒ none. */
  sourcesOn?: BodySourceOn[];
  /** Each owner's base Body a script or an Instant row wrote, by owner key (the empty string is the played Persona). Absent ⇒ the authored picks. */
  base?: Record<string, BodyPick>;
}

/** An entity's or Generic Entity Instance's script-set media, by Media Entry id. */
export interface EntityMediaOverride {
  image?: string;
  sound?: string;
}

/** A location's script-set media, by Media Entry id. */
export interface LocationMediaOverride {
  image?: string;
  ambience?: string;
}

/** One Layer's script-set values. Absent fields read the rules or the authored value (Q10). */
export interface LayerSetting {
  /** The shown Variant's image entry id. One the Layer no longer holds reads as unset (Q32). */
  variant?: string;
  /** 0 to 1. */
  opacity?: number;
  /** A lowercase `#rrggbb` color (Q34). */
  tint?: string;
}

/** One subject's Layer settings: Layered Image entry id → Layer id → its setting. */
export type LayerSettings = Record<string, Record<string, LayerSetting>>;

/** The Layer settings scripts set, by subject, keyed as the media overrides are. */
export interface MediaLayerSettings {
  /** Entity id → its settings; the empty key is the played persona. */
  entities?: Record<string, LayerSettings>;
  /** Generic entity id → Start id → that Generic Entity Instance's settings, which beat the entity's field by field. */
  instances?: Record<string, Record<string, LayerSettings>>;
  locations?: Record<string, LayerSettings>;
  /** Item Instance id → its settings. */
  items?: Record<string, LayerSettings>;
}

/** The Media Entries scripts set, by owner. An id the Media List lacks reads as unset (Q19). */
export interface MediaOverrides {
  /** The Layer settings scripts set. Absent ⇒ none. */
  layers?: MediaLayerSettings;
  /** Entity id → its override; the empty key is the played persona. */
  entities?: Record<string, EntityMediaOverride>;
  /** Generic entity id → Start id → that Generic Entity Instance's override, which beats the entity's (Q50). */
  instances?: Record<string, Record<string, EntityMediaOverride>>;
  /** Location id → its override. */
  locations?: Record<string, LocationMediaOverride>;
  /** Item Instance id → its image's entry id (Q49). */
  items?: Record<string, string>;
  /** World music's entry id. */
  music?: string;
}

/** One saved snapshot of a play session (see GameplayContext.saveCurrentGameState). */
export interface GameState {
  globalStats: PlayerStat[];
  globalTraits: Trait[];
  /** Ids of chosen global traits the player has switched off during the game. They stay in `globalTraits` so
   *  the switch can go back on; everything trait-driven reads the difference. Absent ⇒ all active. */
  disabledTraitIds?: string[];
  /** The traits a gate cascade turned off, which switch back on once their gate holds again. Absent ⇒ none. */
  cascadeOffTraitIds?: CascadeOffTraitIds;
  /** Each entity's owned traits. Absent ⇒ none. */
  ownedTraits?: OwnedTraitStates;
  /** Each entity's stat values, by entity id. Absent ⇒ none. */
  entityStats?: EntityStatValues;
  /** Where each positioned entity stands, by entity id. Absent ⇒ none. */
  entityPositions?: EntityPositions;
  /** The position engine's state per Unique entity, runtime characters included. Absent ⇒ none. */
  uniqueStates?: UniqueStates;
  /** The position engine's state per Generic entity, one record per Start. Absent ⇒ none. */
  genericStates?: GenericStates;
  /** The entities the player hides, each with where. Absent ⇒ none. */
  entityHides?: EntityHides;
  /** The ids of the entities the player has met, in the order they met. Absent ⇒ none. */
  metEntities?: string[];
  /** The owners whose start has been given: played or in the cast at New Game, or played since. Absent ⇒ a save from
   *  before the record, read as the owners the persona on load and the saved picks account for. */
  seededOwnerIds?: string[];
  /** The library personas this playthrough has played, so a load keeps a departed one's items, stats and picks.
   *  Absent ⇒ only the persona on load. */
  playedLibraryPersonaIds?: string[];
  /** The latest alias each stranger was seen under, by entity id. Absent ⇒ none. */
  strangerAliases?: Record<string, string>;
  /** What this turn moved each entity stat, AI, regen and code together. Absent ⇒ none. */
  entityStatChanges?: EntityStatChanges;
  /** Every Item Instance in play. A new game seeds them; an older save never gains any. Absent ⇒ none. */
  itemInstances?: ItemInstance[];
  /** The runtime items the Inventory pass made. Absent ⇒ none. */
  runtimeItems?: RuntimeItem[];
  /** What item effects have applied. Absent ⇒ none. */
  itemEffects?: ItemEffectLedger;
  /** The Modifier copies each holder holds. Absent ⇒ none. */
  modifiers?: ModifierLedger;
  /** The Skill cooldowns still running. Absent ⇒ none. */
  skillCooldowns?: SkillCooldowns;
  /** Body state beyond the authored picks. Absent ⇒ none. */
  bodies?: BodyRuntime;
  /** Absent ⇒ none. */
  codePins?: CodePins;
  /** Absent ⇒ none. */
  loreToggles?: LoreToggles;
  /** The Media Entries scripts set in place of the authored media. Absent ⇒ none. */
  mediaOverrides?: MediaOverrides;
  /** The playthrough's World Option values. An Option missing here reads its default. Absent ⇒ every default. */
  worldOptionValues?: WorldOptionValues;
  /** The live scene list — who is physically present this turn, with alias/reveal state for the tab. Legacy
   *  saves stored a bare `string[]` of names; those are normalized to `{ name, revealed: true }` on load. */
  visibleEntities: SceneEntity[];
  /** Director-invented characters promoted to persisted entities this playthrough (runtime characters). */
  discoveredEntities?: DiscoveredEntity[];
  /** Names the player deleted from the discovered cast. Removal alone would be whack-a-mole — the next
   *  turn naming them re-promotes them — so a deletion is remembered and blocks every discovery path.
   *  Absent on saves written before the feature, which correctly reads as "nothing suppressed". */
  suppressedCharacterNames?: string[];
  logEntries: LogEntry[];
  gameplayText: string;
  locationId?: string;
  gameTime: number;
  /** Hour of day the story opened at, as read from the first narration by the opening-time pass. Every
   *  clock reading is `gameTime` measured from here, so a midnight ritual no longer reports as morning.
   *  Absent whenever the pass was off, failed, or the save predates it — absent reads as the shipped
   *  `DEFAULT_START_HOUR`, which is exactly how the game behaved before. Never re-asked for an existing
   *  save: a retroactive answer would shift every memory stamp already written. */
  startHour?: number;
  /** The World Weather. Absent reads as Clear. */
  weather?: AllowedWeatherKind;
  /** Where the player began, resolved once at New Game: the place of every Start at `PLAYER_START`. */
  playerStartLocationId?: string;
  /** Where the cast stood when the game opened, which a redraw of page one reads. Absent, the redraw reads the
   *  Sample Placement at the page-one start. */
  openingPlacement?: OpeningPlacement;
  /** A snapshot's own copy of the flat chat history. Live `currentState` carries it in memory, but it is
   *  stripped from persisted snapshots — the canonical history lives once at `SaveObject.messageHistory`.
   *  Absent on migrated/persisted snapshots; present on the in-memory current state. */
  fullMessageHistory?: ChatMessage[];
  characterData: CharacterData | null;
  choices: Choice[];
  isGameStarted: boolean;
  timestamp: string;
  worldName: string | null;
  playerNotes: string;
  previousStateIndex: number | null;
  stateVersion: number;
  /** Present only in legacy nested saves; flattened by the conversion worker. */
  gameStates?: GameState[];
}

/** One of the visuals an entity can show: its Avatar, its 3D model, or its image. */
export type EntityVisualKind = 'avatar' | 'model' | 'image';

/** Which visual the player would rather open an entity on, keyed by entity id. No entry, or a visual the
 *  entity lacks, means the first it has of Avatar, 3D model, image. */
export type EntityVisualPreference = Record<string, EntityVisualKind>;

/**
 * How the player has the Traits tab arranged right now. Held in Gameplay rather than in the panel, because
 * switching tabs (and switching panels on mobile) unmounts it — and a filter or a fold that evaporates on
 * every glance at the stats is worse than no filter at all. Never saved: it lasts the session.
 */
export interface TraitsPanelView {
  /** The filter box's text. */
  query: string;
  /** The section list `open` was seeded for; a change means a different world or turn, so it re-seeds. */
  keys: string | null;
  /** Sections currently unfolded. Seeded to the ones holding an enabled trait. */
  open: ReadonlySet<string>;
  /** Sections whose "Disabled (N)" block is unfolded. */
  openDisabled: ReadonlySet<string>;
  /** Traits showing their stat-change list. */
  expanded: ReadonlySet<string>;
}

/** What a new game was set up with. Ids only: the content is read live from the world, and an id it lacks is skipped. */
export interface OpeningSetup {
  /** The global traits picked. */
  traits: string[];
  /** The owned traits picked, by entity id. */
  ownedTraits: OwnedTraitPicks;
  options: WorldOptionValues;
  /** The ids the start minted, in order, which a later settle of the same start gives again. */
  mintedIds: string[];
  /** How many log entries the start wrote. */
  startLogLines: number;
}

/** The state from just before page one was sent, without what a turn restore leaves live. */
export interface OpeningBefore {
  state: Omit<GameState, 'discoveredEntities' | 'suppressedCharacterNames' | 'fullMessageHistory' | 'playerNotes' | 'characterData'>;
  persona: PersonaRef | null;
}

/** How a playthrough opened, which a regenerate of page one reads. */
export interface OpeningRecord {
  /** Written by a new game's start alone. Absent ⇒ a save from before the record. */
  setup?: OpeningSetup;
  /** Written by every send from an empty history. Absent ⇒ no such send since the record exists. */
  before?: OpeningBefore;
}

/** Versioned save-file envelope persisted to IndexedDB (version 2). */
export interface SaveObject {
  currentState: GameState;
  stateHistory: GameState[];
  /** The single canonical flat chat history for the whole save. Snapshots no longer each embed a copy
   *  (that was O(N²) on disk); the live narration/rollback path slices this. Absent on pre-2.2 saves →
   *  `migrateSave` hoists it from the current snapshot's `fullMessageHistory`. */
  messageHistory?: ChatMessage[];
  /** Legacy envelopes used the numeric `2` (≙ v1.2); current saves stamp the `APP_VERSION` string. */
  version: string | number;
  /** v2.x: the dictionary set chosen at world entry (reordered/toggled books, plus any added library
   *  dictionaries). Absent on older saves → loaders keep the world's current dictionaries. */
  dictionaries?: Dictionary[];
  /** Stable id of the world this save belongs to (`WorldOverview.id`), for grouping saves into per-world
   *  folders. Absent on saves written before folders — those fall back to matching by `worldName`. */
  worldId?: string;
  /** Frozen placeholder rolls for this playthrough (see lib/placeholders). `world` keys by placeholder id
   *  (one shared value across every World chip); `unique` keys by placement id (a per-spot value). Written
   *  lazily on first resolution; absent ⇒ nothing rolled yet. Variables need no roll. */
  placeholderRolls?: PlaceholderRolls;
  /** The player's memory pins, keyed by turn id: 'keep' protects that turn's memory from trimming, 'drop'
   *  forgets it. Absent (or empty) ⇒ no pins. */
  memoryPins?: Record<string, 'keep' | 'drop'>;
  /** Which of an entity's two pictures the player would rather look at, keyed by entity id. Only set for
   *  entities carrying both an image and a 3D model, and only where the player asked; an entity with no
   *  entry falls back to the image. A viewing preference rather than story state, so it sits on the
   *  envelope beside the memory maps and does not rewind with an undo. */
  entityVisualPreference?: EntityVisualPreference;
  /** The player's changes to AI-written turn text (lib/turnTextEdits), keyed by turn id or written memory id.
   *  The turn's own text is never overwritten, so clearing a change restores the original. Absent ⇒ none. */
  turnTextEdits?: TurnTextEdits;
  /** Scene images by turn id (data URLs), written only when the player opts in on the Save dialog — one
   *  image is over a megabyte. Kept out of the messages on purpose: everything that walks the history
   *  parses those, and a megabyte in one made the narration reveal crawl (see lib/sceneImages). */
  sceneImages?: Record<string, string[]>;
  /** The images the player attached to actions, by turn id. Always written when there are any, so a save
   *  is self-contained. Absent ⇒ none. Out of the messages for the same reason as `sceneImages`. */
  actionAttachments?: Record<string, ImageAttachment[]>;
  /** What scripts told and showed the player with `player.tell` and `player.show`, by turn id, in call order,
   *  each with its script's timing. Never sent in a request. Absent ⇒ none. */
  scriptTells?: Record<string, ScriptTell[]>;
  /** Each turn's Mention Reading by turn id, with the model that made it and a hash of the narration it read.
   *  Never sent in a request. Absent ⇒ none. */
  mentionReadings?: MentionReadingMap;
  /** The player's corrections to those readings by turn id, with a hash of the narration their spans index
   *  into. Never sent in a request. Absent ⇒ none. */
  mentionCorrections?: MentionCorrectionMap;
  /** The Action List each turn was sent with, by turn id. Only the newest turn's entries keep their
   *  snapshots, whose states carry no `fullMessageHistory`. Absent ⇒ none. */
  sentActions?: Record<string, SentActionList<ActionSnapshot>>;
  /** The live Action List, with one snapshot per repeat. Snapshot states carry no `fullMessageHistory`.
   *  Absent ⇒ empty. */
  actionList?: ListedAction<ActionSnapshot>[];
  /** The opening turn's `turn.action`: the Opening Action the player sent, or empty for an Opening Narration.
   *  History holds the "START GAME" stand-in instead. Absent ⇒ a page-one re-roll reads the drawn opening. */
  openingAction?: string;
  /** The Drawn Opening's key, set at New Game and on a page-one re-roll that draws another row. Read live
   *  against the cast in play, so a deleted Opening reads as none. Absent ⇒ none, as for the default opening. */
  drawnOpening?: OpeningKey;
  /** The Playthrough Seed, which the cast's opening places and every Skill Use's roll come from. Absent ⇒ a load makes one. */
  playthroughSeed?: string;
  /** The setup picks and the state from before page one. Absent ⇒ neither was recorded. */
  openingRecord?: OpeningRecord;
  /** v2.x memory editing: memories the player wrote by hand. `anchorTurn` is the message-history length
   *  at creation, which places the note chronologically among the digests. Never judged by the selector —
   *  a player-written memory rides until deleted. Absent (or empty) on older saves ⇒ none. A named memory adds
   *  its `name` and its `revisions`, and its `text` and `anchorTurn` mirror the newest revision. */
  memoryNotes?: Array<{
    id: string; text: string; anchorTurn: number;
    name?: string; revisions?: Array<{ turnId?: string; text: string; anchorTurn: number; removed?: true }>;
  }>;
  /** Who the player plays in this playthrough (see lib/persona). Sits beside `dictionaries` and does not
   *  rewind with an undo. Absent on saves written before personas ⇒ no persona. */
  persona?: PersonaRef;
}

/** A save's persona choice: a world entity, a library entity, or an explicit None. Content is read live
 *  from its source by id, never copied into the save. With a Custom Persona entity, None plays that
 *  entity: the entered name replaces the entity's, and the entered description follows its own. */
export type PersonaRef =
  | { source: 'world'; entityId: string }
  | { source: 'library'; entityId: string }
  | { source: 'none'; name?: string; description?: string };

/** Placeholder id → what stat code pinned it to: one text, or the list an Object pin holds. Masks the roll
 *  and every authored pin until code unpins it. */
export type CodePins = Readonly<Record<string, string | readonly string[]>>;

/** What scripts set on one dictionary entry in play. A field left out reads as the book's copy. */
export interface LoreEntryToggle {
  enabled?: boolean;
  constant?: boolean;
}

/** Option id → the value the playthrough holds for it. */
export type WorldOptionValues = Readonly<Record<string, WorldOptionValueOf>>;

/** Book id → what scripts set on that book and its entries, by entry id. The save's books stay as entered. */
export type LoreToggles = Readonly<Record<string, {
  enabled?: boolean;
  entries?: Readonly<Record<string, LoreEntryToggle>>;
}>>;

/** Per-playthrough Wildcard rolls, frozen in the save. */
export interface PlaceholderRolls {
  world?: Record<string, string>;
  unique?: Record<string, string>;
}

/** A save as persisted in IndexedDB: the envelope plus the stable record `id` (store keyPath) and the
 *  save's display `name`. `id` is device-local — stripped from the exported `.json`, re-minted on import. */
export interface SaveRecord extends SaveObject {
  id: string;
  name: string;
  /** Device-local: marks one of the world's rolling autosaves (as many as Autosaves Kept). Like `id`, it's
   *  stripped from the exported `.json` — a downloaded autosave re-imports as an ordinary manual save. */
  isAutosave?: boolean;
  /** Device-local: the save holds a Supporter Copy's books, so it never exports. Stripped like `id`. */
  supporterCopy?: SupporterCopyMarker;
}

/** v1.2.0: client-side community-browser hide preferences (persisted in localStorage). */
export interface HiddenWorldsPrefs {
  worldIds: string[];
  tags: string[];
}
