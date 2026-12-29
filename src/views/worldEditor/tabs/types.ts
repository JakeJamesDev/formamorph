import type { ComponentType } from 'react';
import type { useGameData } from '@/contexts/GameDataContext';
import type { TargetAttribute } from '@/lib/surface/surfaceTargets';

/** A tab whose list and detail run only while it is open. Each part reads its own values. */
export interface SplitTab {
  Toolbar: ComponentType<{ target?: TargetAttribute }>;
  List: ComponentType;
  Detail: ComponentType;
  /** The tab's buttons in the list card's footer. */
  Actions?: ComponentType;
  /** What the layout needs from a selection: whether it shows a panel, and whether that panel fills the pane. */
  layout: (id: string, data: ReturnType<typeof useGameData>) => { held: boolean; fills: boolean };
}
