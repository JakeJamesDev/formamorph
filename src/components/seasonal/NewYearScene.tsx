import type { ActiveSeason } from '@/lib/seasonSchedule';
import type { SceneLayers } from './sceneLayers';
import { Drifts, Snowfall } from './Snow';
import { Treeline } from './WinterBase';
import { YearSign } from './YearSign';

export type NewYearProps = Omit<Extract<ActiveSeason, { season: 'newYear' }>, 'season'> & { motion: boolean };

/** The New Year scene's two layers: the winter base at full depth and the year sign, the old year on December 31. */
export function newYearScene({ year, eve, motion }: NewYearProps): SceneLayers {
  return {
    back: (
      <>
        <Treeline />
        <YearSign text={String(eve ? year - 1 : year)} motion={motion} />
        <Drifts depth={1} motion={motion} />
      </>
    ),
    front: <Snowfall motion={motion} />,
    capDepth: 1,
  };
}
