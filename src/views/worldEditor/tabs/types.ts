import type { ComponentType } from 'react';
import type { useGameData } from '@/contexts/GameDataContext';
import type { EditorViewStore } from '@/lib/editorViewState';
import type { TargetAttribute } from '@/lib/surface/surfaceTargets';

/** A tab whose list and detail run only while it is open. Each part reads its own values. */
export interface SplitTab {
  Toolbar: ComponentType<{ target?: TargetAttribute }>;
  List: ComponentType;
  Detail: ComponentType;
  /** The tab's buttons in the list card's footer. */
  Actions?: ComponentType;
  /** The buttons frozen under the detail; it draws nothing while the selection has none. */
  Footer?: ComponentType;
  /**
   * What the layout needs from a selection: whether it shows a panel, whether that panel fills the pane, and
   * whose panel the palette covers.
   */
  layout: (id: string, data: ReturnType<typeof useGameData>, view: Pick<EditorViewStore, 'get'>) => {
    held: boolean; fills: boolean; scopeId?: string;
  };
}
