import type { Countdown } from '@/lib/newYearCountdown';
import { BallDrop } from './BallDrop';
import { MidnightShow, type ShowRun } from './MidnightShow';
import type { SceneLayers } from './sceneLayers';
import { Drifts, Snowfall } from './Snow';
import { Treeline } from './WinterBase';
import { YearSign } from './YearSign';

/** The New Year scene's two layers: the winter base and the year sign behind the menu, the ball and the show over it. */
export function newYearScene({ countdown: { text, drop }, motion, show }: {
  countdown: Countdown; motion: boolean; show: ShowRun | null;
}): SceneLayers {
  const fast = show !== null;
  return {
    back: (
      <>
        <Treeline />
        <YearSign text={text} motion={motion} fast={fast} />
        <Drifts depth={1} motion={motion} />
      </>
    ),
    front: (
      <>
        <BallDrop text={text} drop={drop} motion={motion} fast={fast} />
        <Snowfall motion={motion} />
        {show && <MidnightShow show={show} />}
      </>
    ),
    capDepth: 1,
  };
}
