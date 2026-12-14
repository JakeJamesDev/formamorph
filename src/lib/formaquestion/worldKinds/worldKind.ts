/** The record each kind of world item has: the one place that says how Formaquestion names, reads and opens it. */
import type { SurfaceIdName, SurfaceLedgerName } from '@/components/ui/surface';
import type { RevealTab } from '@/lib/historyReveal';
import type { Entity } from '@/types';
import type { OverviewPlace } from '@/views/overviewPanelTabs';
import type { PageContext, WorldPage } from './pageContext';

/** Where the editor shows one item of a kind. */
export interface FocusPlaces {
  /** The kind in a sentence: "stat Courage". None for a shared page, which the screen line does not name. */
  noun: string | null;
  /** The tab ledgers of the panels that show one item. */
  ledgers: readonly SurfaceLedgerName[];
  /** The tabs that show one item with no tab strip of its own, each with the tab of the item's page it shows, if any. */
  tabs: Partial<Record<SurfaceIdName, string | null>>;
}

/** What an opener can do in the World Editor. */
export interface EditorSteps {
  entities(): readonly Entity[];
  /** Opens a placeholder under its owner's Placeholders tab, or on the Placeholders screen. */
  openPlaceholder(id: string): void;
  /** Shows the tabs Simple mode hides, for this visit. */
  showAdvanced(): void;
  /** Opens the tab with the item selected. */
  select(tab: RevealTab, id: string): void;
  /** Opens an entity with one of its own stats or traits selected. */
  selectOwned(kind: 'stat' | 'trait', entityId: string, id: string): void;
  overviewPlace: OverviewPlace;
  showOverview(place: OverviewPlace): void;
}

/** Opens a stat or trait on its own tab, or under the entity that owns it. */
export const openOwned = (kind: 'stat' | 'trait') => (id: string, editor: EditorSteps): void => {
  const list = `${kind}s` as const;
  const owner = editor.entities().find((entity) => entity[list]?.some((own) => own.id === id));
  if (!owner) return editor.select(list, id);
  editor.showAdvanced();
  editor.selectOwned(kind, owner.id, id);
};

export interface WorldKind<Focus extends FocusPlaces = FocusPlaces> {
  /** The type name in a pick line and a source link. */
  name: string;
  /** The item panel's tabs, in the editor's order. Empty for a kind whose panel has no tabs. */
  tabs: readonly { value: string; label: string }[];
  focus: Focus;
  /** The pages of the world's items of the kind, in pick-list order. An entity's own stats and traits follow the entity. */
  pages(page: PageContext): WorldPage[];
  /** Opens the item in the World Editor. */
  open(id: string, editor: EditorSteps): void;
}
