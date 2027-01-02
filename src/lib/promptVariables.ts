import { HIGHLIGHT_PALETTE } from './highlightUtils';
import { escapeRegExp } from './utils';
import { WALK_MOVE_CAP } from './locationGraph';
import type { TextOrigin } from './markedText';
import { i18n } from '@/i18n/instance';
import { formatList } from '@/i18n/formatLocale';

/** An optional alternate form a variable's chip can be switched to in Chip Options. `id: null` is the
 *  default form with no token suffix; a non-null id contributes to the token suffix (e.g. `|summary`). */
export interface PromptVariant {
  id: string | null;
  label: string;
  help?: string;
  /** Keep this option out of the chip label's pick list. */
  hideInLabel?: boolean;
  /** For a toggle axis: this stored id means the piece is on, where the axis's other stored ids mean off. */
  on?: boolean;
}

/** A Chip Options row that holds several toggle axes. */
export type PromptVariantRow = 'statDetail' | 'onlyWith' | 'include' | 'strangers';

/** One independent dimension of a variable's variants (e.g. Stats has a `content` axis and a `format`
 *  axis). Each axis renders as its own row in Chip Options. A variable with a single axis can
 *  just use `variants`; multi-axis variables use `axes`. The token suffix is the non-null option ids of
 *  every axis joined by `.` in axis order (e.g. content `descriptions` + format `markdown` →
 *  `<STATS DESCRIPTION|descriptions.markdown>`). Option ids must be unique across a variable's axes and
 *  match `[a-z]+`. */
export interface PromptVariantAxis {
  id: string;
  label: string;
  options: PromptVariant[]; // first entry (id:null) is the default
  /** Render as an independent checkbox (on = its non-null option) rather than a single-select control. */
  toggle?: boolean;
  /** For a toggle axis: the checkbox is on while the axis holds its default (null) option, and clearing it
   *  stores the non-null one, unless that option is marked `on`. The bare token then keeps the piece. */
  onByDefault?: boolean;
  /** For a toggle axis: whether the piece is on while it holds its default (null) option, read from the
   *  chip's other picks. Absent, `onByDefault` decides. */
  onByDefaultWhen?: (selection: Record<string, string | null>) => boolean;
  /** For a toggle axis: stays live under Name content, which sends this piece beside each name. */
  keptInNames?: boolean;
  /** For a toggle axis: the Chip Options row its checkbox sits in. Axes that share a row share a row. */
  row?: PromptVariantRow;
  /** One line for the row, read from the first axis of the row that carries it. */
  rowHelp?: string;
  /** Help shown beside a toggle axis's checkbox. */
  help?: string;
  /** Show the stored choice and take no input. For an axis whose options exist but cannot differ here. */
  readOnly?: boolean;
  /** One line under a read-only axis: why it takes no input, and what unlocks it. */
  readOnlyHelp?: string;
  /** The rendered text this axis's control lights in Chip Options, where the chip's renderer reports it. */
  lights?: TextOrigin;
}

/** The name Chip Options shows for a row of toggle axes. */
export function variantRowLabel(row: PromptVariantRow): string {
  switch (row) {
    case 'statDetail': return i18n.t(($) => $.game.promptVariables.rows.statDetail);
    case 'onlyWith': return i18n.t(($) => $.game.promptVariables.rows.onlyWith);
    case 'include': return i18n.t(($) => $.game.promptVariables.rows.include);
    case 'strangers': return i18n.t(($) => $.game.promptVariables.rows.strangers);
  }
}

/** Registry of the angle-bracket variables that prompt templates can embed. The base `token`
 *  (brackets included) is what lives in the prompt string and what GameViewer substitutes at runtime;
 *  `label` is the friendly text shown on the chip; `color` is its accent (shared with the AI context
 *  viewer's palette); `variants` (when present) are the modes Chip Options offers. Adding a variable
 *  here makes it available to the chip toolbar and the parser. */
export interface PromptVariable {
  token: string; // exact base token, e.g. '<WORLD DESCRIPTION>'
  label: string; // friendly chip label, e.g. 'World'
  color: string; // chip/preview accent, from HIGHLIGHT_PALETTE
  variants?: PromptVariant[]; // single-axis Chip Options modes; first entry is the default/full form
  axes?: PromptVariantAxis[]; // multi-axis Chip Options (takes precedence over `variants`)
  /** Variant ids a released version wrote. They still parse and render as the bare chip; Chip Options never offers them. */
  retiredVariants?: string[];
  /** Offers the prefix/suffix fields: this chip renders one short value that can sit inside a sentence,
   *  rather than a multi-line block. See docs-internal/designs/chip-affixes/design.md. */
  affixable?: boolean;
  /** The app supplies the chip's whole text, so a placement takes no Header, Prepend or Append. */
  wholeText?: boolean;
}

/** Every prompt editor maps to one of these kinds (mirrors the Settings → Output → Turn Extras toggles). */
export type PromptKind = 'narration' | 'thinking' | 'choices' | 'statpick' | 'statupdates' | 'location' | 'movecheck' | 'narratedmove' | 'entitylocation' | 'summary' | 'diary' | 'director' | 'character' | 'storyboard' | 'timepassed' | 'timeopening' | 'weather' | 'scenetags' | 'discover' | 'inventory' | 'itempick' | 'skilluses' | 'itemdescription';

/** Reads one catalog text when a field is read, so the registry follows the UI Language. */
type Text = () => string;

// Text fields are getters, so a spread or copy of an entry below reads them once; build a variant with its own getters instead.
/* eslint-disable no-restricted-syntax -- prompt token syntax, stored option ids, row ids and `lights` origins; every text field reads the catalog */
const SUMMARY_VARIANT: PromptVariant = {
  id: 'summary',
  get label() { return i18n.t(($) => $.game.promptVariables.summary.label); },
  get help() { return i18n.t(($) => $.game.promptVariables.summary.help); },
};

// Location and entity context are each ONE chip with a `scope` axis (current/sub-locations/reachable/…), a
// shared content axis (Full/Summary), and the format axis. `scope: null` = the current location / here.
const LOCATION_SCOPE_AXIS: PromptVariantAxis = {
  id: 'scope',
  get label() { return i18n.t(($) => $.game.promptVariables.scope); },
  options: [
    { id: null, get label() { return i18n.t(($) => $.game.promptVariables.locationScope.current); }, get help() { return i18n.t(($) => $.game.promptVariables.locationScope.currentHelp); } },
    { id: 'sublocations', get label() { return i18n.t(($) => $.game.promptVariables.locationScope.sub); }, get help() { return i18n.t(($) => $.game.promptVariables.locationScope.subHelp); } },
    { id: 'parent', get label() { return i18n.t(($) => $.game.promptVariables.locationScope.parent); }, get help() { return i18n.t(($) => $.game.promptVariables.locationScope.parentHelp); } },
    { id: 'reachable', get label() { return i18n.t(($) => $.game.promptVariables.locationScope.reachable); }, get help() { return i18n.t(($) => $.game.promptVariables.locationScope.reachableHelp); } },
    { id: 'destinations', get label() { return i18n.t(($) => $.game.promptVariables.locationScope.destinations); },
      get help() { return i18n.t(($) => $.game.promptVariables.locationScope.destinationsHelp, { count: WALK_MOVE_CAP }); } },
    { id: 'selected', get label() { return i18n.t(($) => $.game.promptVariables.locationScope.selected); }, get help() { return i18n.t(($) => $.game.promptVariables.locationScope.selectedHelp); } },
  ],
};

const ENTITY_SCOPE_AXIS: PromptVariantAxis = {
  id: 'scope',
  get label() { return i18n.t(($) => $.game.promptVariables.scope); },
  options: [
    { id: null, get label() { return i18n.t(($) => $.game.promptVariables.entityScope.here); }, get help() { return i18n.t(($) => $.game.promptVariables.entityScope.hereHelp); } },
    { id: 'sublocations', get label() { return i18n.t(($) => $.game.promptVariables.entityScope.inSub); }, get help() { return i18n.t(($) => $.game.promptVariables.entityScope.inSubHelp); } },
    { id: 'reachable', get label() { return i18n.t(($) => $.game.promptVariables.entityScope.reachable); }, get help() { return i18n.t(($) => $.game.promptVariables.entityScope.reachableHelp); } },
    { id: 'known', get label() { return i18n.t(($) => $.game.promptVariables.entityScope.known); }, get help() { return i18n.t(($) => $.game.promptVariables.entityScope.knownHelp); } },
    { id: 'inscene', get label() { return i18n.t(($) => $.game.promptVariables.entityScope.inScene); }, get help() { return i18n.t(($) => $.game.promptVariables.entityScope.inSceneHelp); } },
    { id: 'selected', get label() { return i18n.t(($) => $.game.promptVariables.entityScope.selected); }, get help() { return i18n.t(($) => $.game.promptVariables.entityScope.selectedHelp); } },
    { id: 'roster', get label() { return i18n.t(($) => $.game.promptVariables.entityScope.roster); }, get help() { return i18n.t(($) => $.game.promptVariables.entityScope.rosterHelp); } },
    { id: 'involved', get label() { return i18n.t(($) => $.game.promptVariables.entityScope.involved); }, get help() { return i18n.t(($) => $.game.promptVariables.entityScope.involvedHelp); } },
  ],
};

const CONTENT_AXIS: PromptVariantAxis = {
  id: 'content',
  get label() { return i18n.t(($) => $.game.promptVariables.content.label); },
  lights: 'content',
  options: [
    { id: null, get label() { return i18n.t(($) => $.game.promptVariables.content.full); }, get help() { return i18n.t(($) => $.game.promptVariables.content.fullHelp); } },
    SUMMARY_VARIANT,
    { id: 'name', get label() { return i18n.t(($) => $.game.promptVariables.content.name); }, get help() { return i18n.t(($) => $.game.promptVariables.content.nameHelp); } },
  ],
};

// The persona is one entity, so its content axis speaks of one person rather than of each item in a list.
const PERSONA_CONTENT_AXIS: PromptVariantAxis = {
  id: 'content',
  get label() { return i18n.t(($) => $.game.promptVariables.content.label); },
  lights: 'content',
  options: [
    { id: null, get label() { return i18n.t(($) => $.game.promptVariables.content.full); }, get help() { return i18n.t(($) => $.game.promptVariables.personaContent.fullHelp); } },
    SUMMARY_VARIANT,
    { id: 'name', get label() { return i18n.t(($) => $.game.promptVariables.content.name); }, get help() { return i18n.t(($) => $.game.promptVariables.personaContent.nameHelp); } },
  ],
};

// Shared "how the block is shaped" axis (mirrors the Default/Simple presets): Simple = plain text; Default =
// markdown. The labels-style preset strips this axis back to plain (see sectionStyle `stripChipFormat`).
const FORMAT_AXIS: PromptVariantAxis = {
  id: 'format',
  get label() { return i18n.t(($) => $.game.promptVariables.format.label); },
  options: [
    { id: null, get label() { return i18n.t(($) => $.game.promptVariables.format.simple); }, get help() { return i18n.t(($) => $.game.promptVariables.format.simpleHelp); } },
    { id: 'markdown', get label() { return i18n.t(($) => $.game.promptVariables.format.markdown); }, get help() { return i18n.t(($) => $.game.promptVariables.format.markdownHelp); } },
    { id: 'xml', get label() { return i18n.t(($) => $.game.promptVariables.format.xml); }, get help() { return i18n.t(($) => $.game.promptVariables.format.xmlHelp); } },
  ],
};

const statDetailRowHelp: Text = () => i18n.t(($) => $.game.promptVariables.statDetail.rowHelp);
// One wording for each piece on the Stats, Entities and Persona chips, so the three read the same everywhere.
const rangeLabel: Text = () => i18n.t(($) => $.game.promptVariables.statDetail.range);
const rangeHelp: Text = () => i18n.t(($) => $.game.promptVariables.statDetail.rangeHelp);
const descriptorLabel: Text = () => i18n.t(($) => $.game.promptVariables.statDetail.descriptor);
const descriptorHelp: Text = () => i18n.t(($) => $.game.promptVariables.statDetail.descriptorHelp);
const descriptionLabel: Text = () => i18n.t(($) => $.game.promptVariables.statDetail.description);
const descriptionHelp: Text = () => i18n.t(($) => $.game.promptVariables.statDetail.descriptionHelp);

/** A toggle axis whose label, help and row help read the catalog when read. `named` keeps the stored
 *  option in the chip label's pick list. */
function toggleAxis(
  id: string, label: Text, stored: string, help: Text,
  extra: Omit<Partial<PromptVariantAxis>, 'label' | 'help' | 'rowHelp' | 'options'> = {}, rowHelp?: Text, named = false,
): PromptVariantAxis {
  const axis: PromptVariantAxis = {
    id, toggle: true, ...extra,
    get label() { return label(); },
    get help() { return help(); },
    options: [
      { id: null, get label() { return label(); } },
      { id: stored, get label() { return label(); }, ...(named ? {} : { hideInLabel: true }) },
    ],
  };
  if (rowHelp) Object.defineProperty(axis, 'rowHelp', { get: rowHelp, enumerable: true, configurable: true });
  return axis;
}

// Stats content is three independent pieces (each a checkbox), plus the shared format axis. The stat's Name
// is always present; with every piece off a stat sends its name only. The ids are `numbers` (Range),
// `descriptions` (Descriptor) and `meaning` (Description).
const STAT_VALUES_AXIS = toggleAxis('numbers', rangeLabel, 'numbers', rangeHelp, { lights: 'range', row: 'statDetail' }, statDetailRowHelp, true);
const STAT_STATUS_AXIS = toggleAxis('descriptions', descriptorLabel, 'descriptions', descriptorHelp, { lights: 'descriptor', row: 'statDetail' }, undefined, true);
const STAT_MEANING_AXIS = toggleAxis('meaning', descriptionLabel, 'meaning', descriptionHelp, { lights: 'meaning', row: 'statDetail' }, undefined, true);

const onlyWithStatsLabel: Text = () => i18n.t(($) => $.game.promptVariables.onlyWith.stats);
const onlyWithTraitsLabel: Text = () => i18n.t(($) => $.game.promptVariables.onlyWith.traits);
const includeTraitsLabel: Text = () => i18n.t(($) => $.game.promptVariables.include.traits);

// Only With: keep only the entities that own a picked kind. Off by default; picks read as or.
const ONLY_WITH_STATS_AXIS = toggleAxis('withstats', onlyWithStatsLabel, 'withstats',
  () => i18n.t(($) => $.game.promptVariables.onlyWith.statsHelp), { row: 'onlyWith', lights: 'ownsStats' },
  () => i18n.t(($) => $.game.promptVariables.onlyWith.rowHelp));
const ONLY_WITH_TRAITS_AXIS = toggleAxis('withtraits', onlyWithTraitsLabel, 'withtraits',
  () => i18n.t(($) => $.game.promptVariables.onlyWith.traitsHelp), { row: 'onlyWith', lights: 'ownsTraits' });
const PERSONA_ONLY_WITH_STATS_AXIS = toggleAxis('withstats', onlyWithStatsLabel, 'withstats',
  () => i18n.t(($) => $.game.promptVariables.onlyWith.personaStatsHelp), { row: 'onlyWith', lights: 'ownsStats' },
  () => i18n.t(($) => $.game.promptVariables.onlyWith.personaRowHelp));
const PERSONA_ONLY_WITH_TRAITS_AXIS = toggleAxis('withtraits', onlyWithTraitsLabel, 'withtraits',
  () => i18n.t(($) => $.game.promptVariables.onlyWith.personaTraitsHelp), { row: 'onlyWith', lights: 'ownsTraits' });
// Include Traits and the Stat Detail pieces are on by default, so each stored id is the off state.
const INCLUDE_TRAITS_AXIS = toggleAxis('traits', includeTraitsLabel, 'notraits',
  () => i18n.t(($) => $.game.promptVariables.include.traitsHelp), { onByDefault: true, row: 'include', lights: 'traits' },
  () => i18n.t(($) => $.game.promptVariables.include.rowHelp));
const PERSONA_INCLUDE_TRAITS_AXIS = toggleAxis('traits', includeTraitsLabel, 'notraits',
  () => i18n.t(($) => $.game.promptVariables.include.personaTraitsHelp), { onByDefault: true, row: 'include', lights: 'traits' },
  () => i18n.t(($) => $.game.promptVariables.include.personaRowHelp));
const ROSTER_STAT_DETAIL_AXES: PromptVariantAxis[] = [
  toggleAxis('range', rangeLabel, 'norange', rangeHelp, { onByDefault: true, row: 'statDetail', lights: 'range' }, statDetailRowHelp),
  toggleAxis('descriptor', descriptorLabel, 'nodescriptor', descriptorHelp, { onByDefault: true, row: 'statDetail', lights: 'descriptor' }),
  toggleAxis('description', descriptionLabel, 'nodescription', descriptionHelp, { onByDefault: true, row: 'statDetail', lights: 'meaning' }),
];

const STATS_PIECE_OPTIONS: PromptVariant[] = [
  { id: null, get label() { return i18n.t(($) => $.game.promptVariables.include.stats); } },
  { id: 'nostats', get label() { return i18n.t(($) => $.game.promptVariables.include.noStats); } },
];

/** The Entities scopes besides Here that list stats unless the chip switches them off. */
const STATS_ON_SCOPES = new Set(['inscene', 'selected', 'roster', 'involved']);

// The Entities chip's stats piece: null is the scope's default (on for `STATS_ON_SCOPES`), `nostats` stores off, `stats` on.
const ENTITY_STATS_AXIS: PromptVariantAxis = {
  id: 'stats', toggle: true, onByDefault: true, row: 'include', lights: 'stats',
  get label() { return i18n.t(($) => $.game.promptVariables.include.stats); },
  onByDefaultWhen: (selection) => selection.scope == null || STATS_ON_SCOPES.has(selection.scope),
  get help() { return i18n.t(($) => $.game.promptVariables.include.statsHelp); },
  options: [...STATS_PIECE_OPTIONS, { id: 'stats', get label() { return i18n.t(($) => $.game.promptVariables.include.stats); }, hideInLabel: true, on: true }],
};

// The Entities chip's movement piece: on in a bare token, `nomovement` turns it off.
const ENTITY_MOVEMENT_AXIS = toggleAxis('movement', () => i18n.t(($) => $.game.promptVariables.include.movement), 'nomovement',
  () => i18n.t(($) => $.game.promptVariables.include.movementHelp), { onByDefault: true, keptInNames: true, row: 'include', lights: 'movement' });

// The Entities chip's presence piece: off in a bare token, `presence` gives each entry its Presence line.
const ENTITY_PRESENCE_AXIS = toggleAxis('presence', () => i18n.t(($) => $.game.promptVariables.include.presence), 'presence',
  () => i18n.t(($) => $.game.promptVariables.include.presenceHelp), { keptInNames: true, row: 'include' });

// The Entities chip's stranger piece: off in a bare token, `knownname` heads each unmet stranger with its label.
const ENTITY_KNOWN_NAME_AXIS = toggleAxis('knownname', () => i18n.t(($) => $.game.promptVariables.strangers.knownNameOnly), 'knownname',
  () => i18n.t(($) => $.game.promptVariables.strangers.knownNameOnlyHelp), { keptInNames: true, row: 'strangers' });

// The Persona chip's stats piece: on in a bare token, `nostats` turns it off.
const PERSONA_STATS_AXIS: PromptVariantAxis = {
  id: 'stats', toggle: true, onByDefault: true, row: 'include', lights: 'stats',
  get label() { return i18n.t(($) => $.game.promptVariables.include.stats); },
  get help() { return i18n.t(($) => $.game.promptVariables.include.personaStatsHelp); },
  options: STATS_PIECE_OPTIONS,
};

// Each variable gets a fixed palette slot so its color is stable everywhere (chip + preview, every prompt).
const WORLD: PromptVariable = { token: '<WORLD DESCRIPTION>', get label() { return i18n.t(($) => $.game.promptVariables.chips.world); }, color: HIGHLIGHT_PALETTE[0], affixable: true };
const STATS: PromptVariable = { token: '<STATS DESCRIPTION>', get label() { return i18n.t(($) => $.game.promptVariables.chips.stats); }, color: HIGHLIGHT_PALETTE[1], axes: [STAT_VALUES_AXIS, STAT_STATUS_AXIS, STAT_MEANING_AXIS, FORMAT_AXIS] };
// Traits have no AI summary, so the chip's Content row offers Description and Name only.
const TRAITS_CONTENT_AXIS: PromptVariantAxis = {
  id: 'content',
  get label() { return i18n.t(($) => $.game.promptVariables.content.label); },
  options: [
    { id: null, get label() { return i18n.t(($) => $.game.promptVariables.traitsContent.description); }, get help() { return i18n.t(($) => $.game.promptVariables.traitsContent.descriptionHelp); } },
    { id: 'name', get label() { return i18n.t(($) => $.game.promptVariables.content.name); }, get help() { return i18n.t(($) => $.game.promptVariables.traitsContent.nameHelp); } },
  ],
};
const TRAITS: PromptVariable = { token: '<TRAITS DESCRIPTION>', get label() { return i18n.t(($) => $.game.promptVariables.chips.traits); }, color: HIGHLIGHT_PALETTE[2], axes: [TRAITS_CONTENT_AXIS, FORMAT_AXIS] };
const LOCATION: PromptVariable = { token: '<LOCATION>', get label() { return i18n.t(($) => $.game.promptVariables.chips.location); }, color: HIGHLIGHT_PALETTE[3], axes: [LOCATION_SCOPE_AXIS, CONTENT_AXIS, FORMAT_AXIS], affixable: true };
// The entity the player plays. Affixable so a placement can carry its own heading, which then disappears
// with the value when no persona is set.
const PERSONA: PromptVariable = { token: '<PERSONA>', get label() { return i18n.t(($) => $.game.promptVariables.chips.persona); }, color: HIGHLIGHT_PALETTE[17], axes: [
  PERSONA_ONLY_WITH_STATS_AXIS, PERSONA_ONLY_WITH_TRAITS_AXIS, PERSONA_CONTENT_AXIS, PERSONA_INCLUDE_TRAITS_AXIS, PERSONA_STATS_AXIS,
  ...ROSTER_STAT_DETAIL_AXES, FORMAT_AXIS,
], affixable: true };
// What each present owner has and what lies at the location (see lib/inventoryContext).
const INVENTORY: PromptVariable = { token: '<INVENTORY>', get label() { return i18n.t(($) => $.game.promptVariables.chips.inventory); }, color: HIGHLIGHT_PALETTE[16], axes: [FORMAT_AXIS] };
// The told Effects the player and each In Scene entity are under (see lib/effectsContext).
const EFFECTS: PromptVariable = { token: '<EFFECTS>', get label() { return i18n.t(($) => $.game.promptVariables.chips.effects); }, color: HIGHLIGHT_PALETTE[15], axes: [FORMAT_AXIS] };
const NOTES: PromptVariable = { token: '<NOTES>', get label() { return i18n.t(($) => $.game.promptVariables.chips.notes); }, color: HIGHLIGHT_PALETTE[4], affixable: true };
const LENGTH: PromptVariable = { token: '<LENGTH GUIDANCE>', get label() { return i18n.t(($) => $.game.promptVariables.chips.lengthGuidance); }, color: HIGHLIGHT_PALETTE[5] };
const MARKDOWN: PromptVariable = {
  token: '<MARKDOWN GUIDANCE>',
  get label() { return i18n.t(($) => $.game.promptVariables.chips.markdownGuidance); },
  color: HIGHLIGHT_PALETTE[6],
  retiredVariants: ['definitions'],
};
// Director prompt only: expands to the cast-size guidance derived from the Limit Active Characters setting.
const ACTIVE_CHARACTER: PromptVariable = { token: '<ACTIVE CHARACTER GUIDANCE>', get label() { return i18n.t(($) => $.game.promptVariables.chips.activeCharacterGuidance); }, color: HIGHLIGHT_PALETTE[13] };
// Entities are one chip whose `scope` axis picks here / sub-locations / reachable siblings.
const ENTITIES: PromptVariable = { token: '<ENTITIES>', get label() { return i18n.t(($) => $.game.promptVariables.chips.entities); }, color: HIGHLIGHT_PALETTE[8], axes: [
  ENTITY_SCOPE_AXIS, ONLY_WITH_STATS_AXIS, ONLY_WITH_TRAITS_AXIS, CONTENT_AXIS, INCLUDE_TRAITS_AXIS, ENTITY_STATS_AXIS, ENTITY_MOVEMENT_AXIS, ENTITY_PRESENCE_AXIS, ENTITY_KNOWN_NAME_AXIS, ...ROSTER_STAT_DETAIL_AXES, FORMAT_AXIS,
], affixable: true };
// The activated-dictionary lore for the turn — supplied by GameViewer per turn (narration prompt only). The
// `before` variant renders the early "## Background Lore" block; the default renders the late "## Foreground Lore".
// The `selected` scope renders the turn's Context Selection lore in place of the keyword-triggered lore.
const DICTIONARY: PromptVariable = {
  token: '<DICTIONARY>',
  get label() { return i18n.t(($) => $.game.promptVariables.chips.dictionary); },
  color: HIGHLIGHT_PALETTE[11],
  affixable: true,
  axes: [
    // Unlabeled, so Chip Options names the row Mode; `variant` is the id stored tokens decode under.
    { id: 'variant', label: '', options: [
      { id: null, get label() { return i18n.t(($) => $.game.promptVariables.dictionary.foreground); }, get help() { return i18n.t(($) => $.game.promptVariables.dictionary.foregroundHelp); } },
      { id: 'before', get label() { return i18n.t(($) => $.game.promptVariables.dictionary.background); }, get help() { return i18n.t(($) => $.game.promptVariables.dictionary.backgroundHelp); } },
    ] },
    { id: 'scope', get label() { return i18n.t(($) => $.game.promptVariables.scope); }, options: [
      { id: null, get label() { return i18n.t(($) => $.game.promptVariables.dictionary.triggered); }, get help() { return i18n.t(($) => $.game.promptVariables.dictionary.triggeredHelp); } },
      { id: 'selected', get label() { return i18n.t(($) => $.game.promptVariables.dictionary.selected); }, get help() { return i18n.t(($) => $.game.promptVariables.dictionary.selectedHelp); } },
    ] },
  ],
};
// Runtime value-token for the staged character pass — the name of the character whose motivation is being written.
const CHARACTER: PromptVariable = { token: '<CHARACTER NAME>', get label() { return i18n.t(($) => $.game.promptVariables.chips.character); }, color: HIGHLIGHT_PALETTE[7] };

// Runtime value-tokens for the aux requests' user-message templates (the player's action + the turn's
// game text), distinct from the world/context tokens above.
const PLAYER_ACTION: PromptVariable = { token: '<PLAYER ACTION>', get label() { return i18n.t(($) => $.game.promptVariables.chips.playerAction); }, color: HIGHLIGHT_PALETTE[9] };
const NARRATION: PromptVariable = { token: '<NARRATION>', get label() { return i18n.t(($) => $.game.promptVariables.chips.narration); }, color: HIGHLIGHT_PALETTE[10] };
// What a World Editor button writes about: the image tag prompt's guidance, or how a description prompt names
// the subject. Registered here so the shared parser knows them; no game prompt's toolbar offers them.
export const SUBJECT: PromptVariable = { token: '<SUBJECT>', get label() { return i18n.t(($) => $.game.promptVariables.chips.subject); }, color: HIGHLIGHT_PALETTE[12] };
export const SUBJECT_DETAILS: PromptVariable = { token: '<SUBJECT DETAILS>', get label() { return i18n.t(($) => $.game.promptVariables.chips.subjectDetails); }, color: HIGHLIGHT_PALETTE[3] };

// Not `format`: the labels-style preset strips an axis with that id.
const TIME_CLOCK_AXIS: PromptVariantAxis = {
  id: 'clock',
  get label() { return i18n.t(($) => $.game.promptVariables.time.format); },
  options: [
    { id: null, get label() { return i18n.t(($) => $.game.promptVariables.time.timeOfDay); }, get help() { return i18n.t(($) => $.game.promptVariables.time.timeOfDayHelp); } },
    { id: 'hours', get label() { return i18n.t(($) => $.game.promptVariables.time.hours24); }, get help() { return i18n.t(($) => $.game.promptVariables.time.hours24Help); } },
    { id: 'ampm', get label() { return i18n.t(($) => $.game.promptVariables.time.hours12); }, get help() { return i18n.t(($) => $.game.promptVariables.time.hours12Help); } },
  ],
};
const TIME_DAY_AXIS: PromptVariantAxis = {
  id: 'day', toggle: true, onByDefault: true,
  get label() { return i18n.t(($) => $.game.promptVariables.time.includeDay); },
  get help() { return i18n.t(($) => $.game.promptVariables.time.includeDayHelp); },
  options: [
    { id: null, get label() { return i18n.t(($) => $.game.promptVariables.time.includeDay); } },
    { id: 'noday', get label() { return i18n.t(($) => $.game.promptVariables.time.noDay); } },
  ],
};

// The story's own clock — "Day 3, evening" — as a plain inline value. Renders the uniform placeholder while
// Time in Memory is off, so an affixed placement simply disappears rather than needing its own switch.
const TIME: PromptVariable = {
  token: '<TIME>', get label() { return i18n.t(($) => $.game.promptVariables.chips.time); }, color: HIGHLIGHT_PALETTE[10], affixable: true, axes: [TIME_CLOCK_AXIS, TIME_DAY_AXIS],
};

// The World Weather as one line, with a Sheltered note. Renders the uniform placeholder while the world
// allows Clear alone, so its placement disappears.
const WEATHER: PromptVariable = { token: '<WEATHER>', get label() { return i18n.t(($) => $.game.promptVariables.chips.weather); }, color: HIGHLIGHT_PALETTE[16], affixable: true };

// Scene-image tag pass only: the characters the composer has put in frame, so the action tags describe
// those people and no others. A value token like <NARRATION> — never a context block.
const IN_FRAME: PromptVariable = { token: '<IN FRAME>', get label() { return i18n.t(($) => $.game.promptVariables.chips.inFrame); }, color: HIGHLIGHT_PALETTE[8] };

// Character-note pass only: two headed blocks, each rendering its own header or nothing. The later
// material is empty on a first note, so a first note and a rewrite share one template.
const FIRST_PASSAGE: PromptVariable = { token: '<FIRST PASSAGE>', get label() { return i18n.t(($) => $.game.promptVariables.chips.firstPassage); }, color: HIGHLIGHT_PALETTE[10] };
const LATER_MATERIAL: PromptVariable = { token: '<LATER MATERIAL>', get label() { return i18n.t(($) => $.game.promptVariables.chips.laterMaterial); }, color: HIGHLIGHT_PALETTE[12] };

// Entity location request only, and parsed only: the reply lists are part of the Reply Format chip, and these
// chips render nothing.
const MOVE_OPTIONS: PromptVariable = { token: '<MOVE OPTIONS>', get label() { return i18n.t(($) => $.game.promptVariables.chips.moveOptions); }, color: HIGHLIGHT_PALETTE[8] };
const MOVE_STATE: PromptVariable = { token: '<MOVE STATE>', get label() { return i18n.t(($) => $.game.promptVariables.chips.moveState); }, color: HIGHLIGHT_PALETTE[7] };

// The AI Language setting, as the directive the prompt actually carries (lib/languages `languageDirective`).
// Placement is the author's: the default templates put it last, where recency makes a small model honor it,
// and an author who knows their model better can move it. Renders nothing at all for English or a blank
// value, so the chip costs those prompts neither a line nor a blank one.
const LANGUAGE: PromptVariable = { token: '<LANGUAGE>', get label() { return i18n.t(($) => $.game.promptVariables.chips.language); }, color: HIGHLIGHT_PALETTE[14] };

/** The Reply Format chip's token. */
export const REPLY_FORMAT_CHIP = '<REPLY FORMAT>';
// A Locked Chip: the lines the pass's reader needs. Each request fills it with its own, the JSON request and its
// plain-text fallback included, so one template serves both.
const REPLY_FORMAT: PromptVariable = { token: REPLY_FORMAT_CHIP, get label() { return i18n.t(($) => $.game.promptVariables.chips.replyFormat); }, color: HIGHLIGHT_PALETTE[12], wholeText: true };

/** The tokens of the Locked Chips that hold live data inside an editable note (see lib/lockedChips). */
export const ITEM_EFFECTS_CHIP = '<ITEM EFFECTS>';
export const SKILL_EFFECTS_CHIP = '<SKILL EFFECTS>';
export const EQUIPMENT_SLOTS_CHIP = '<EQUIPMENT SLOTS>';
// The stat requests fill the first two and the Inventory request the third. Each is empty when its request has no such data.
const ITEM_EFFECTS: PromptVariable = { token: ITEM_EFFECTS_CHIP, get label() { return i18n.t(($) => $.game.promptVariables.chips.itemEffects); }, color: HIGHLIGHT_PALETTE[13], affixable: true };
const SKILL_EFFECTS: PromptVariable = { token: SKILL_EFFECTS_CHIP, get label() { return i18n.t(($) => $.game.promptVariables.chips.skillEffects); }, color: HIGHLIGHT_PALETTE[14], affixable: true };
const EQUIPMENT_SLOTS: PromptVariable = { token: EQUIPMENT_SLOTS_CHIP, get label() { return i18n.t(($) => $.game.promptVariables.chips.equipmentSlots); }, color: HIGHLIGHT_PALETTE[6], affixable: true };

/** The tokens of the Locked Chips in the narration's messages. Skills is also in the
 *  planning prompts' user messages and the Skill Updates prompt. */
export const SKILLS_CHIP = '<SKILLS>';
export const TURN_PLAN_CHIP = '<TURN PLAN>';
export const LISTED_ACTIONS_CHIP = '<LISTED ACTIONS>';
export const HELD_EFFECTS_CHIP = '<HELD EFFECTS>';
// Each request fills Skills in its own form: how every Skill would turn out, or the names a reply picks from.
const SKILLS: PromptVariable = { token: SKILLS_CHIP, get label() { return i18n.t(($) => $.game.promptVariables.chips.skills); }, color: HIGHLIGHT_PALETTE[14], affixable: true };
const TURN_PLAN: PromptVariable = { token: TURN_PLAN_CHIP, get label() { return i18n.t(($) => $.game.promptVariables.chips.turnPlan); }, color: HIGHLIGHT_PALETTE[11], affixable: true };
const LISTED_ACTIONS: PromptVariable = { token: LISTED_ACTIONS_CHIP, get label() { return i18n.t(($) => $.game.promptVariables.chips.listedActions); }, color: HIGHLIGHT_PALETTE[8], affixable: true };
const HELD_EFFECTS: PromptVariable = { token: HELD_EFFECTS_CHIP, get label() { return i18n.t(($) => $.game.promptVariables.chips.heldEffects); }, color: HIGHLIGHT_PALETTE[15], affixable: true };

/** The tokens of the chips in the Planning, Character, Storyboard and Diary user messages. */
export const RECAP_CHIP = '<STORY RECAP>';
export const LAST_NARRATION_CHIP = '<LAST NARRATION>';
export const CHARACTER_IDENTITY_CHIP = '<CHARACTER IDENTITY>';
export const CHARACTER_STATS_CHIP = '<CHARACTER STATS>';
export const CHARACTER_DIARY_CHIP = '<CHARACTER DIARY>';
export const CHARACTER_STANCE_CHIP = '<CHARACTER STANCE>';
export const DIRECTOR_SCENE_CHIP = '<DIRECTOR SCENE>';
export const INTENTIONS_CHIP = '<CHARACTER INTENTIONS>';
export const OTHERS_PRESENT_CHIP = '<OTHERS PRESENT>';
const RECAP: PromptVariable = { token: RECAP_CHIP, get label() { return i18n.t(($) => $.game.promptVariables.chips.recap); }, color: HIGHLIGHT_PALETTE[11], affixable: true };
const LAST_NARRATION: PromptVariable = { token: LAST_NARRATION_CHIP, get label() { return i18n.t(($) => $.game.promptVariables.chips.lastNarration); }, color: HIGHLIGHT_PALETTE[10], affixable: true };
// Each request fills the identity in its own locked form, which says another thing for a character the Director introduced.
const CHARACTER_IDENTITY: PromptVariable = { token: CHARACTER_IDENTITY_CHIP, get label() { return i18n.t(($) => $.game.promptVariables.chips.characterIdentity); }, color: HIGHLIGHT_PALETTE[17], affixable: true };
const CHARACTER_STATS: PromptVariable = { token: CHARACTER_STATS_CHIP, get label() { return i18n.t(($) => $.game.promptVariables.chips.characterStats); }, color: HIGHLIGHT_PALETTE[1], affixable: true };
const CHARACTER_DIARY: PromptVariable = { token: CHARACTER_DIARY_CHIP, get label() { return i18n.t(($) => $.game.promptVariables.chips.characterDiary); }, color: HIGHLIGHT_PALETTE[4], affixable: true };
const CHARACTER_STANCE: PromptVariable = { token: CHARACTER_STANCE_CHIP, get label() { return i18n.t(($) => $.game.promptVariables.chips.characterStance); }, color: HIGHLIGHT_PALETTE[13], affixable: true };
const DIRECTOR_SCENE: PromptVariable = { token: DIRECTOR_SCENE_CHIP, get label() { return i18n.t(($) => $.game.promptVariables.chips.directorScene); }, color: HIGHLIGHT_PALETTE[3], affixable: true };
const INTENTIONS: PromptVariable = { token: INTENTIONS_CHIP, get label() { return i18n.t(($) => $.game.promptVariables.chips.intentions); }, color: HIGHLIGHT_PALETTE[12], affixable: true };
const OTHERS_PRESENT: PromptVariable = { token: OTHERS_PRESENT_CHIP, get label() { return i18n.t(($) => $.game.promptVariables.chips.othersPresent); }, color: HIGHLIGHT_PALETTE[8], affixable: true };

/** The name of the item that the Item Descriptions request describes. */
export const ITEM_CHIP = '<ITEM>';
const ITEM: PromptVariable = { token: ITEM_CHIP, get label() { return i18n.t(($) => $.game.promptVariables.chips.item); }, color: HIGHLIGHT_PALETTE[7], affixable: true };
/** The text that the image tag request writes tags for, in its user message. */
export const SUBJECT_DESCRIPTION: PromptVariable = { token: '<SUBJECT DESCRIPTION>', get label() { return i18n.t(($) => $.game.promptVariables.chips.subjectDescription); }, color: HIGHLIGHT_PALETTE[10], affixable: true };
/* eslint-enable no-restricted-syntax */

/** The chips each of the narration's messages after the user message offers: the one that holds its data. */
export const SKILLS_MESSAGE_VARIABLES: PromptVariable[] = [SKILLS];
export const TURN_PLAN_MESSAGE_VARIABLES: PromptVariable[] = [TURN_PLAN];
export const ACTION_LIST_MESSAGE_VARIABLES: PromptVariable[] = [LISTED_ACTIONS];
export const EFFECTS_MESSAGE_VARIABLES: PromptVariable[] = [HELD_EFFECTS];

/** The chips the now-line message offers. All ordinary chips: the wording that used to be welded into
 *  bespoke `<SCENE …>` tokens now lives in each placement's prefix/suffix, so it can be reworded. */
export const NOW_LINE_VARIABLES: PromptVariable[] = [LOCATION, ENTITIES, TIME, NOTES];

/** All known variables — used by the parser to recognize any token regardless of which prompt it's in. */
export const ALL_PROMPT_VARIABLES: PromptVariable[] = [
  WORLD, STATS, TRAITS, PERSONA, LOCATION, ENTITIES, INVENTORY, EFFECTS, NOTES, DICTIONARY, LENGTH, MARKDOWN, ACTIVE_CHARACTER, PLAYER_ACTION, NARRATION, CHARACTER, SUBJECT, SUBJECT_DETAILS,
  TIME, WEATHER, IN_FRAME, LANGUAGE, FIRST_PASSAGE, LATER_MATERIAL, MOVE_OPTIONS, MOVE_STATE, REPLY_FORMAT,
  ITEM_EFFECTS, SKILL_EFFECTS, EQUIPMENT_SLOTS, SKILLS, TURN_PLAN, LISTED_ACTIONS, HELD_EFFECTS,
  RECAP, LAST_NARRATION, CHARACTER_IDENTITY, CHARACTER_STATS, CHARACTER_DIARY, CHARACTER_STANCE, DIRECTOR_SCENE, INTENTIONS, OTHERS_PRESENT,
  ITEM, SUBJECT_DESCRIPTION,
];

/** The context chips every system prompt can reference; GameViewer substitutes them uniformly. */
const CONTEXT_VARS: PromptVariable[] = [WORLD, STATS, TRAITS, PERSONA, LOCATION, ENTITIES, INVENTORY, EFFECTS, NOTES, TIME, WEATHER];

/** Which variables each prompt's toolbar offers. Every kind gets the shared context chips (even when its
 *  default text doesn't use them); some add their own extras (narration's length/markdown, character's name). */
export const PROMPT_KIND_VARIABLES: Record<PromptKind, PromptVariable[]> = {
  narration: [...CONTEXT_VARS, DICTIONARY, LENGTH, MARKDOWN, LANGUAGE],
  thinking: [...CONTEXT_VARS],
  // The two prompts the player reads the output of, and so the two the language directive is worded for.
  choices: [...CONTEXT_VARS, LANGUAGE],
  statpick: [...CONTEXT_VARS, REPLY_FORMAT, ITEM_EFFECTS, SKILL_EFFECTS],
  itempick: [...CONTEXT_VARS, REPLY_FORMAT],
  statupdates: [...CONTEXT_VARS, ITEM_EFFECTS, SKILL_EFFECTS],
  location: [...CONTEXT_VARS],
  movecheck: [...CONTEXT_VARS],
  narratedmove: [...CONTEXT_VARS],
  entitylocation: [...CONTEXT_VARS],
  summary: [...CONTEXT_VARS],
  diary: [...CONTEXT_VARS],
  director: [...CONTEXT_VARS, ACTIVE_CHARACTER],
  character: [CHARACTER, ...CONTEXT_VARS],
  storyboard: [...CONTEXT_VARS],
  timepassed: [...CONTEXT_VARS],
  timeopening: [...CONTEXT_VARS],
  weather: [...CONTEXT_VARS],
  scenetags: [...CONTEXT_VARS],
  discover: [...CONTEXT_VARS],
  inventory: [...CONTEXT_VARS, EQUIPMENT_SLOTS],
  skilluses: [...CONTEXT_VARS, SKILLS],
  itemdescription: [...CONTEXT_VARS],
};

/** Variables offered by the editable user-message templates (the per-turn runtime values the code
 *  substitutes). Narration's template is just the action by default — its chip list is deliberately
 *  minimal, since anything added there rides the prompt's highest-recency slot. */
export const PROMPT_KIND_USER_VARIABLES: Partial<Record<PromptKind, PromptVariable[]>> = {
  narration: [PLAYER_ACTION, SKILLS, TURN_PLAN],
  thinking: [RECAP, LAST_NARRATION, PLAYER_ACTION, SKILLS],
  choices: [PLAYER_ACTION, NARRATION],
  statpick: [NARRATION],
  itempick: [PLAYER_ACTION, NARRATION],
  statupdates: [PLAYER_ACTION, NARRATION],
  location: [PLAYER_ACTION],
  movecheck: [PLAYER_ACTION, NARRATION],
  narratedmove: [PLAYER_ACTION, NARRATION],
  entitylocation: [PLAYER_ACTION, NARRATION, REPLY_FORMAT],
  summary: [PLAYER_ACTION, NARRATION],
  diary: [CHARACTER, CHARACTER_IDENTITY, NARRATION],
  director: [PLAYER_ACTION, NARRATION, SKILLS],
  character: [
    CHARACTER, CHARACTER_IDENTITY, CHARACTER_STATS, CHARACTER_DIARY, LAST_NARRATION, CHARACTER_STANCE, DIRECTOR_SCENE, PLAYER_ACTION, SKILLS,
  ],
  storyboard: [LAST_NARRATION, DIRECTOR_SCENE, INTENTIONS, OTHERS_PRESENT, PLAYER_ACTION, SKILLS],
  timepassed: [PLAYER_ACTION, NARRATION, REPLY_FORMAT],
  timeopening: [PLAYER_ACTION, NARRATION],
  weather: [PLAYER_ACTION, NARRATION, REPLY_FORMAT],
  // The tag pass reads the prose of this turn and who the composer put in frame. The player's action is
  // deliberately absent: what was attempted is not what the picture shows.
  scenetags: [NARRATION, IN_FRAME],
  discover: [CHARACTER, FIRST_PASSAGE, LATER_MATERIAL],
  inventory: [PLAYER_ACTION, NARRATION, REPLY_FORMAT],
  skilluses: [PLAYER_ACTION, NARRATION, REPLY_FORMAT],
  itemdescription: [NARRATION, ITEM],
};

const VAR_BY_BASE = new Map(ALL_PROMPT_VARIABLES.map((v) => [v.token, v]));

/** A variable's variant axes, normalizing a single-axis `variants` list into one unnamed axis. */
export function variableAxes(variable: PromptVariable): PromptVariantAxis[] {
  if (variable.axes) return variable.axes;
  if (variable.variants) return [{ id: 'variant', label: '', options: variable.variants }];
  return [];
}

/** Every non-null option id of a variable's axes, in axis order. */
export function variableOptionIds(variable: PromptVariable): string[] {
  return variableAxes(variable).flatMap((axis) => axis.options.flatMap((o) => (o.id ? [o.id] : [])));
}

/** Split a token's combined id into a per-axis selection (`{ content: 'descriptions', format: 'markdown' }`),
 *  each axis defaulting to null. Parts are matched to axes by id, so order in the token doesn't matter; a
 *  later part on an axis wins over an earlier one. */
export function decodeVariant(variable: PromptVariable, id: string | null): Record<string, string | null> {
  const axes = variableAxes(variable);
  const selection: Record<string, string | null> = {};
  for (const axis of axes) selection[axis.id] = null;
  if (id) {
    for (const part of id.split('.')) {
      const axis = axes.find((a) => a.options.some((o) => o.id === part));
      if (axis) selection[axis.id] = part;
    }
  }
  return selection;
}

/** Inverse of `decodeVariant`: the combined id for a per-axis selection (non-null ids joined by `.` in
 *  axis order), or null when every axis is at its default. */
export function encodeVariant(variable: PromptVariable, selection: Record<string, string | null>): string | null {
  const ids = variableAxes(variable)
    .map((axis) => selection[axis.id])
    .filter((v): v is string => v != null);
  return ids.length ? ids.join('.') : null;
}

/** Whether a toggle axis's piece is on while it holds its default (null) option. */
function toggleDefaultOn(axis: PromptVariantAxis, selection: Record<string, string | null>): boolean {
  return axis.onByDefaultWhen ? axis.onByDefaultWhen(selection) : !!axis.onByDefault;
}

/** Whether a toggle axis's piece is on under a selection. A stored id is the piece on, unless the axis is
 *  on by default and the id is not marked `on`. */
export function toggleIsOn(axis: PromptVariantAxis, selection: Record<string, string | null>): boolean {
  const stored = selection[axis.id] ?? null;
  if (stored === null) return toggleDefaultOn(axis, selection);
  return axis.options.find((o) => o.id === stored)?.on ?? !axis.onByDefault;
}

/** The option id that makes a toggle axis's piece `on` under a selection: null when that is the default. */
export function toggleOptionFor(axis: PromptVariantAxis, selection: Record<string, string | null>, on: boolean): string | null {
  if (on === toggleDefaultOn(axis, selection)) return null;
  const stored = axis.options.filter((o) => o.id != null && (o.on ?? !axis.onByDefault) === on);
  return stored[0]?.id ?? null;
}

/** Resets each scope-dependent toggle whose stored id says what its default now says, such as an Entities
 *  `stats` id after the scope moves to one where stats are on by default. The render is unchanged. */
export function dropRedundantToggles(variable: PromptVariable, selection: Record<string, string | null>): Record<string, string | null> {
  const next = { ...selection };
  for (const axis of variableAxes(variable)) {
    if (axis.toggle && axis.onByDefaultWhen && next[axis.id] != null && toggleIsOn(axis, next) === toggleDefaultOn(axis, next)) {
      next[axis.id] = null;
    }
  }
  return next;
}

/** A chip key's variable and the per-axis selection its id spells, or undefined when its variable cannot
 *  spell it: an unknown base, an affix, or an id outside the variable's own axes or out of axis order. */
export function decodeChipKey(key: string): { variable: PromptVariable; selection: Record<string, string | null> } | undefined {
  const variable = variableForToken(key);
  if (!variable) return undefined;
  if (key === variable.token) return { variable, selection: decodeVariant(variable, null) };
  const stem = `${variable.token.slice(0, -1)}|`;
  if (!key.startsWith(stem) || !key.endsWith('>')) return undefined;
  const id = key.slice(stem.length, -1);
  const selection = decodeVariant(variable, id);
  return encodeVariant(variable, selection) === id ? { variable, selection } : undefined;
}

/** The canonical spelling of a variant id on `variable`: its ids decoded and re-encoded in axis order. */
function canonicalVariant(variable: PromptVariable, id: string | null): string | null {
  return id && encodeVariant(variable, decodeVariant(variable, id));
}

/**
 * The token grammar, shared by the template parser, the style downcast and the chip editor:
 *
 *     `<BASE [|variantId] [|pre="…"] [|post="…"] [|format=markdown|xml] [|header="…"]>`
 *
 * The variant id is any `.`-joined run of the base's own option ids, in any order. An id the base does not
 * know, another base's included, fails the match.
 *
 * Affixes are the connective words around a chip used inside a sentence ("Now you are at X, inside Y"),
 * and they render only when the chip has a value — see `renderPromptTemplate`. They live in the token
 * rather than a side table because a preset is a plain string that gets copied, shared and style-downcast,
 * so the wording has to travel with it. Design: docs-internal/designs/chip-affixes/design.md.
 *
 * Quotes delimit the affix, which keeps leading/trailing spaces visible in the raw text and makes `>` and
 * `|` harmless inside one. An affix that holds a `"` takes the second spelling, `prejson="…"` or
 * `postjson="…"`, whose body is a JSON string's. It has its own name because `pre="…"` is literal: a
 * backslash in a stored affix is that character, never an escape.
 *
 * The order is fixed and empty affixes are never written. Anything else — reordered, unquoted, `pre=""` —
 * simply fails to match and stays literal text, exactly as an unknown variant id does. That is what makes
 * `serialize(parse(x)) === x` hold by construction rather than by care.
 */
// Longest-first so a short base can't mask a longer one.
const BY_BASE_LENGTH = [...ALL_PROMPT_VARIABLES].sort((a, b) => b.token.length - a.token.length);
const baseSource = (variable: PromptVariable) => escapeRegExp(variable.token.slice(0, -1)); // drop trailing '>'
const TOKEN_BASES = BY_BASE_LENGTH.map(baseSource).join('|');
const OPTION_IDS = new Map(ALL_PROMPT_VARIABLES.map((v) => [v, new Set([...variableOptionIds(v), ...(v.retiredVariants ?? [])])]));
/** A base followed by an optional run of its own option ids. */
function baseWithVariant(variable: PromptVariable): string {
  const ids = [...OPTION_IDS.get(variable)!].join('|');
  return ids ? `${baseSource(variable)}(?:\\|(?:${ids})(?:\\.(?:${ids}))*)?` : baseSource(variable);
}
// `[^"]+` (not `*`): an empty affix has no canonical spelling, so `pre=""` must not parse.
const AFFIX_BODY = '"([^"]+)"';
// A Header, and an affix that holds a quote, use JSON string escaping.
/* eslint-disable no-restricted-syntax, i18next/no-literal-string -- regex source for the token grammar */
const JSON_CHAR = '(?:[^"\\\\\\x00-\\x1f]|\\\\(?:["\\\\/bfnrt]|u[0-9a-fA-F]{4}))';
const HEADER_BODY = `"(${JSON_CHAR}*)"`;
const affixSource = (name: 'pre' | 'post') => `(?:\\|(?:${name}=${AFFIX_BODY}|${name}json="(${JSON_CHAR}+)"))?`;
const TOKEN_TAIL = `${affixSource('pre')}${affixSource('post')}(?:\\|format=(markdown|xml))?(?:\\|header=${HEADER_BODY})?>`;
/* eslint-enable no-restricted-syntax, i18next/no-literal-string */
export const TOKEN_PATTERN = `(?:${BY_BASE_LENGTH.map(baseWithVariant).join('|')})${TOKEN_TAIL}`;

/** A token taken apart. `key` is the token WITHOUT affixes, its variant in axis order — the string the
 *  renderer looks a value up by. */
export interface TokenParts {
  base: string;
  variantId: string | null;
  pre: string;
  post: string;
  header?: string;
  /** Header-only selection; omitted for Simple and kept separate from body lookup keys. */
  headerFormat?: 'markdown' | 'xml';
  key: string;
}

// Anchored twin of the parser's regex; the variant run is captured loosely and checked against its base's ids.
const TOKEN_EXACT = new RegExp(`^(${TOKEN_BASES})(?:\\|([a-z]+(?:\\.[a-z]+)*))?${TOKEN_TAIL}$`);

/** Take a token apart, or null when it isn't a canonical token. The key spells the variant in axis order. */
export function splitToken(token: string): TokenParts | null {
  const m = TOKEN_EXACT.exec(token);
  if (!m) return null;
  const base = `${m[1]}>`;
  const variantId = m[2] ?? null;
  const variable = VAR_BY_BASE.get(base)!;
  const known = OPTION_IDS.get(variable)!;
  if (variantId && !variantId.split('.').every((part) => known.has(part))) return null;
  const [literalPre, escapedPre, literalPost, escapedPost, format, header] = m.slice(3) as (string | undefined)[];
  return { base, variantId, pre: literalPre ?? unescapeJson(escapedPre), post: literalPost ?? unescapeJson(escapedPost),
    key: withVariant(base, canonicalVariant(variable, variantId)),
    ...(format === 'markdown' || format === 'xml' ? { headerFormat: format } : {}),
    ...(header !== undefined ? { header: unescapeJson(header) } : {}) };
}

function unescapeJson(body = ''): string {
  return JSON.parse(`"${body}"`) as string;
}

/* eslint-disable i18next/no-literal-string -- prompt token syntax */
/** One affix as the token spells it: as it is, or JSON-escaped when it holds the quote that would end it. */
function affixPart(name: 'pre' | 'post', text: string | undefined): string {
  if (!text) return '';
  return text.includes('"') ? `|${name}json=${JSON.stringify(text)}` : `|${name}="${text}"`;
}

/** Build a canonical token from its pieces. Empty affixes are omitted, so there is exactly one spelling
 *  of any given token — the property the round-trip guarantee rests on. */
export function joinToken(parts: { base: string; variantId?: string | null; pre?: string; post?: string; header?: string; headerFormat?: 'markdown' | 'xml' }): string {
  const inner = parts.base.slice(0, -1);
  const variant = parts.variantId ? `|${parts.variantId}` : '';
  const header = parts.header ? `|header=${JSON.stringify(parts.header)}` : '';
  const format = parts.headerFormat ? `|format=${parts.headerFormat}` : '';
  return `${inner}${variant}${affixPart('pre', parts.pre)}${affixPart('post', parts.post)}${format}${header}>`;
}
/* eslint-enable i18next/no-literal-string */

/** The base token (`<…>`) of a possibly-variant token, e.g. `<LOCATION|summary>` → `<LOCATION>`. */
export function baseToken(token: string): string {
  const pipe = token.indexOf('|');
  return pipe === -1 ? token : `${token.slice(0, pipe)}>`;
}

/** The variant id of a token (`<LOCATION|list>` → `'list'`), or null for the default/full form. Affixes
 *  are not part of the variant, so an affixed token reports the same id as a bare one. */
export function tokenVariant(token: string): string | null {
  const parts = splitToken(token);
  if (parts) return parts.variantId;
  // Not canonical (a hand-built token in a test or a legacy call) — fall back to the pre-affix reading.
  const match = token.match(/\|([^>]+)>$/);
  return match ? match[1] : null;
}

/** Re-apply a variant to a base token: `<LOCATION>`, `'list'` → `<LOCATION|list>` (null → base unchanged).
 *  Affix-free by definition; callers that must preserve affixes use `joinToken`. */
export function withVariant(base: string, variantId: string | null): string {
  return variantId ? `${base.slice(0, -1)}|${variantId}>` : base;
}

/** The registry entry for a token (by its base), or undefined if unknown. */
export function variableForToken(token: string): PromptVariable | undefined {
  return VAR_BY_BASE.get(baseToken(token));
}

/** The chip label for a token, or the bare token (brackets stripped) if it's somehow unknown. */
export function labelForToken(token: string): string {
  return variableForToken(token)?.label ?? baseToken(token).replace(/^<|>$/g, '');
}

/** The label(s) of a token's active, non-default variant selections, joined as a list (`<LOCATION|list>` →
 *  `'List'`, `<STATS DESCRIPTION|descriptions.markdown>` → `'Words, Default'`), or null when all axes are
 *  at their default. */
export function variantLabelForToken(token: string): string | null {
  const variable = variableForToken(token);
  if (!variable) return null;
  const selection = decodeVariant(variable, tokenVariant(token));
  const labels = variableAxes(variable)
    .flatMap((axis) => {
      const chosen = selection[axis.id];
      const opt = chosen != null ? axis.options.find((o) => o.id === chosen) : undefined;
      return opt && !opt.hideInLabel ? [opt.label] : [];
    });
  return labels.length ? formatList(labels, 'unit') : null;
}

const ONLY_WITH_AXIS_IDS = new Set([ONLY_WITH_STATS_AXIS.id, ONLY_WITH_TRAITS_AXIS.id]);

/** What a token's Only With picks read as (`Only With Stats or Traits`), or null while no pick is on. The
 *  chip face shows a glyph with this text as its tooltip; the label never names the picks. */
export function onlyWithForToken(token: string): string | null {
  const variable = variableForToken(token);
  if (!variable) return null;
  const selection = decodeVariant(variable, tokenVariant(token));
  const picks = variableAxes(variable)
    .filter((axis) => ONLY_WITH_AXIS_IDS.has(axis.id) && selection[axis.id] != null)
    .map((axis) => axis.label);
  return picks.length ? i18n.t(($) => $.game.promptVariables.onlyWithTip, { kinds: formatList(picks, 'disjunction') }) : null;
}

/** The affix-free key a chip is identified by — the same string Chip Values look a value up by, so
 *  one placement's wording never makes it a different chip. Falls back to the token itself for a family
 *  that does not parse here (placeholders). */
export function chipTokenKey(token: string): string {
  return splitToken(token)?.key ?? token;
}

/** The accent color for a token, or undefined for an unknown token. */
export function colorForToken(token: string): string | undefined {
  return variableForToken(token)?.color;
}
