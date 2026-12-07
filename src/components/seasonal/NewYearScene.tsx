import type { Countdown } from '@/lib/newYearCountdown';
import { BallDrop } from './BallDrop';
import type { SceneLayers } from './sceneLayers';
import { Drifts, Snowfall } from './Snow';
import { Treeline } from './WinterBase';
import { YearSign } from './YearSign';

/** The New Year scene's two layers: the winter base and the year sign behind the menu, the ball over it. */
export function newYearScene({ countdown: { text, drop }, motion }: { countdown: Countdown; motion: boolean }): SceneLayers {
  return {
    back: (
      <>
        <Treeline />
        <YearSign text={text} motion={motion} />
        <Drifts depth={1} motion={motion} />
      </>
    ),
    front: (
      <>
        <BallDrop text={text} drop={drop} motion={motion} />
        <Snowfall motion={motion} />
      </>
    ),
    capDepth: 1,
  };
}
