import type { ReactNode } from 'react';

/** What a season's scene paints: `back` behind the menu's controls, `front` over the menu and under dialogs. */
export interface SceneLayers {
  back: ReactNode;
  front: ReactNode;
  /** The snow depth the menu's capped surfaces wear, 0 to 1; absent when the season has no caps. */
  capDepth?: number;
}
