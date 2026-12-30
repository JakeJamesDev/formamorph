import type { ComponentType } from 'react';
import type { PlaceholderOwners } from '@/lib/placeholderHomes';
import type { PlacementLetters } from '@/lib/placementLetters';
import type { WorldData } from '@/contexts/authoredWorldStore';
import type { Placeholder } from '@/types';
import type { EditorViewStore } from '@/lib/editorViewState';
import type { ListSearch } from '@/components/listToolbarHooks';
import type { LocationView } from '../../locationViews';
import type { TargetAttribute } from '@/lib/surface/surfaceTargets';

/** The tab state a layout reads besides the world. */
export interface SplitView extends Pick<EditorViewStore, 'get'> {
  search: ListSearch;
  advanced: boolean;
}

/** The world as a layout reads it. */
export interface SplitData {
  world: WorldData;
  /** Every placeholder, scoped ones included. */
  placeholders: Placeholder[];
  placementLetters: PlacementLetters;
  placeholderOwners: PlaceholderOwners;
}

/** A tab's list and detail, which run only while it is open. Each part reads its own values. */
export interface SplitTab {
  Toolbar: ComponentType<{ target?: TargetAttribute }>;
  List: ComponentType;
  Detail: ComponentType;
  /** The buttons frozen under the detail; it draws nothing while the selection has none. */
  Footer?: ComponentType;
  /** The tab's buttons in the list card's footer. */
  Actions?: ComponentType;
  /**
   * What the layout needs from a selection: whether it shows a panel, whether that panel fills the pane, and
   * whose panel the palette covers.
   */
  layout: (id: string, data: SplitData, view: SplitView) => {
    held: boolean; fills: boolean; scopeId?: string;
  };
  /** Whether the list draws its own slot: no scroll around it, and no click beside it clears the selection. */
  ownsSlot?: (locationView: LocationView) => boolean;
}
