import type { ReactNode } from 'react';

/** What a season's scene paints: `back` behind the menu's controls, `front` over the menu and under dialogs. */
export interface SceneLayers {
  back: ReactNode;
  front: ReactNode;
}
