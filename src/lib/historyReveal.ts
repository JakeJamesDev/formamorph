import {
  touchedIds, type RecordSliceName, type SliceEdit, type SliceName, type Step, type StepOrigin, type WorldSlices,
} from '@/lib/editorHistory';
import type { FindingSection } from '@/lib/testBench/rules';
import { scriptEntryKey } from '@/lib/worldScripts';
import type { PresenceReveal } from '@/lib/entityPicking';
import type { Dictionary, DictionaryEntry, Entity } from '@/types';
import { everyStart } from '@/lib/entityKind';

/** The World Editor tabs a Step can reveal. */
export type RevealTab = FindingSection | 'openings';

/** Where the editor goes after an undo or redo. */
export interface RevealTarget {
  tab: RevealTab;
  /** The record to select. Absent when the tab only opens. */
  id?: string;
  /** The world no longer holds the record. The tab opens and its list drops the stale selection. */
  gone?: boolean;
  /** The id names a connection, which the Locations Canvas selects. */
  connection?: boolean;
  /** The records an Origin restores when it holds more than one, `id` first. */
  ids?: string[];
  /** The panel sub-tab to show, from the Origin. */
  subTab?: string;
  /** The Locations view to show, from the Origin. */
  view?: string;
  /** The field to pulse, from the Origin. */
  field?: string;
  /** An entity edit made on a location's Presence tab: the entity to select there, in the mode the Step changed. */
  presenceEntity?: PresenceReveal;
}

// Stat updates have no tab, so a Step that only touches them reveals nothing.
const sliceTabs: Partial<Record<SliceName, RevealTab>> = {
  worldOverview: 'overview',
  stats: 'stats',
  statGroups: 'stats',
  locations: 'locations',
  connections: 'locations',
  entities: 'entities',
  entityGroups: 'entities',
  items: 'items',
  itemGroups: 'items',
  traits: 'traits',
  traitGroups: 'traits',
  dictionaries: 'dictionary',
  placeholders: 'placeholders',
  placeholderGroups: 'placeholders',
  scripts: 'scripts',
  tools: 'tools',
  effects: 'effects',
  effectGroups: 'effects',
  skills: 'skills',
  skillGroups: 'skills',
  options: 'options',
};

const entriesById = (book: Dictionary | undefined) =>
  new Map((book?.entries ?? []).map((entry): [string, DictionaryEntry] => [entry.id, entry]));

/** A book's entries are part of its record, so an entry edit names the entry that still stands, else the book. */
function dictionaryRecordId(bookId: string, before: Dictionary[], after: Dictionary[], world: WorldSlices): string {
  const was = entriesById(before.find((book) => book.id === bookId));
  const became = entriesById(after.find((book) => book.id === bookId));
  const standing = entriesById(world.dictionaries.find((book) => book.id === bookId));
  const changed = [...became.keys(), ...was.keys()].filter((id) => was.get(id) !== became.get(id));
  return changed.find((id) => standing.has(id)) ?? bookId;
}

const addsOrRemoves = (edit: SliceEdit) => edit.slice !== 'worldOverview'
  && (edit.beforeOrder.some((id) => !edit.afterOrder.includes(id)) || edit.afterOrder.some((id) => !edit.beforeOrder.includes(id)));

/** The edits that led the author's action first: the keyed slice, then the ones that add or remove records,
 *  which a cascade (a trait removal rewriting entities) rides behind. Slice order breaks the tie. */
function leadingEdits(step: Step): SliceEdit[] {
  const rank = (edit: SliceEdit) => (edit.slice === step.key?.slice ? 0 : addsOrRemoves(edit) ? 1 : 2);
  return [...step.edits].sort((a, b) => rank(a) - rank(b));
}

/**
 * The tab and record a Step touched, read against the world as the move left it. The edit that led the
 * action decides, and its first touched record. A reorder touches no record, so its tab only opens.
 */
export function revealTarget(step: Step, world: WorldSlices): RevealTarget | null {
  for (const edit of leadingEdits(step)) {
    const tab = sliceTabs[edit.slice];
    if (!tab) continue;
    if (edit.slice === 'worldOverview') return { tab };
    const [touched] = touchedIds(edit);
    if (touched === undefined) return { tab };
    const present = (world[edit.slice as RecordSliceName] as { id: string }[]).some((record) => record.id === touched);
    // The Scripts tab keys a row by its home and the script's id.
    const id = edit.slice === 'dictionaries' && present ? dictionaryRecordId(touched, edit.before, edit.after, world)
      : edit.slice === 'scripts' ? scriptEntryKey({ kind: 'world' }, touched)
        : touched;
    return {
      tab, id,
      ...(present ? {} : { gone: true }),
      ...(edit.slice === 'connections' ? { connection: true } : {}),
    };
  }
  return null;
}

/** The mode of a Presence edit: Known In when the Step changed that field, else Routine. */
function presenceEntityOf(step: Step): PresenceReveal | undefined {
  const edit = step.edits.find((e) => e.slice === 'entities');
  if (edit?.slice !== 'entities') return undefined;
  const [entityId] = touchedIds(edit);
  if (entityId === undefined) return undefined;
  const was = edit.before.find((e) => e.id === entityId);
  const became = edit.after.find((e) => e.id === entityId);
  // An entity added or removed by the Step changed no field of its own.
  const changedKnownIn = !!was && !!became && JSON.stringify(was.knownIn) !== JSON.stringify(became.knownIn);
  const startId = changedKnownIn ? undefined : changedStartId(step, was, became);
  return { entityId, mode: changedKnownIn ? 'knownIn' : 'locations', ...(startId ? { startId } : {}) };
}

/** The Start a Step changed: the one its Origin field names, else the first whose data differs. */
function changedStartId(step: Step, was: Entity | undefined, became: Entity | undefined): string | undefined {
  const starts = became ? everyStart(became) : was ? everyStart(was) : [];
  const named = /^starts\/([^/]+)/.exec(step.origin?.field ?? '')?.[1];
  if (named && starts.some((s) => s.id === named)) return named;
  return starts.find((s) => JSON.stringify(s) !== JSON.stringify(was && everyStart(was).find((w) => w.id === s.id)))?.id;
}

/** What the editor shows after the move's commit. */
export interface RevealPlace {
  /** Whether the editor mode shows the tab. */
  shows(tab: string): boolean;
  /** Whether the tab's list holds the record. */
  holds(tab: RevealTab, id: string): boolean;
}

// The Media and Openings tabs own no slice: their edits reveal them through their Origin.
// eslint-disable-next-line no-restricted-syntax -- tab ids
const REVEAL_TABS = new Set<string>([...Object.values(sliceTabs), 'media', 'openings']);
const isRevealTab = (tab: string): tab is RevealTab => REVEAL_TABS.has(tab);

/** The Origin's sub-view and field, which belong to whichever target sits on the Origin's tab. */
const subView = ({ subTab, view, field }: StepOrigin): Pick<RevealTarget, 'subTab' | 'view' | 'field'> => ({
  ...(subTab !== undefined ? { subTab } : {}),
  ...(view !== undefined ? { view } : {}),
  ...(field !== undefined ? { field } : {}),
});

/**
 * Where one Step returns the author. A Step made through a mirror returns to its Origin tab and the records
 * of its selection that still stand; one made on the touched record's own tab, or whose Origin the editor
 * can't show, reveals the touched record. The Origin's sub-view and field apply on either kind of tab, and
 * only where the Origin tab is the one shown.
 */
function revealStep(step: Step, world: WorldSlices, place: RevealPlace): RevealTarget | null {
  const target = revealTarget(step, world);
  const fallback = target && place.shows(target.tab) ? target : null;
  const { origin } = step;
  if (!origin || !isRevealTab(origin.tab) || !place.shows(origin.tab)) return fallback;
  if (origin.tab === target?.tab) {
    // Only the canvas selects a connection, so one edited in the list view reveals the open location there.
    if (fallback?.connection && origin.view === 'list') {
      const open = origin.ids?.find((id) => place.holds(origin.tab as RevealTab, id));
      return { tab: origin.tab, ...(open !== undefined ? { id: open } : {}), ...subView(origin) };
    }
    return fallback && { ...fallback, ...subView(origin) };
  }
  if (!origin.ids?.length) return { tab: origin.tab, ...subView(origin) };
  const { tab } = origin;
  const standing = origin.ids.filter((id) => place.holds(tab, id));
  // A gone card leaves the gallery, which is what the Media tab shows.
  if (!standing.length) return tab === 'media' ? { tab } : fallback;
  // An entity edit made on a location's Presence tab returns there and asks for the entity's row (Q31).
  const presenceEntity = tab === 'locations' && origin.subTab === 'presence' ? presenceEntityOf(step) : undefined;
  return {
    tab, id: standing[0], ...(standing.length > 1 ? { ids: standing } : {}), ...subView(origin),
    ...(presenceEntity ? { presenceEntity } : {}),
  };
}

/** Where a move over one or more Steps returns the author: the Step nearest where the cursor lands, else the next one in. */
export function revealForMove(moved: Step[], world: WorldSlices, place: RevealPlace): RevealTarget | null {
  for (let i = moved.length - 1; i >= 0; i -= 1) {
    const target = revealStep(moved[i], world, place);
    if (target) return target;
  }
  return null;
}
