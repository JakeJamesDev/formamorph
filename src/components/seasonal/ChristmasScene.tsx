import type { ActiveSeason } from '@/lib/seasonSchedule';
import type { SceneLayers } from './sceneLayers';
import { FeatureTree, Garland } from './Lights';
import { Presents } from './Presents';
import { Drifts, Snowfall } from './Snow';
import { useWindowSize } from './useWindowSize';
import { Treeline } from './WinterBase';

export type ChristmasProps = Omit<Extract<ActiveSeason, { season: 'christmas' }>, 'season'> & { motion: boolean };

function DecoratedTree({ motion }: { motion: boolean }) {
  const { width, height } = useWindowSize();
  return <FeatureTree width={width} height={height} motion={motion} />;
}

function PresentsInSnow({ depth, motion }: { depth: number; motion: boolean }) {
  const { width, height } = useWindowSize();
  return <Presents width={width} height={height} depth={depth} motion={motion} />;
}

function TopGarland({ motion }: { motion: boolean }) {
  return <Garland width={useWindowSize().width} motion={motion} />;
}

/** The Christmas scene's two layers. */
export function christmasScene({ depth, presents, motion }: ChristmasProps): SceneLayers {
  return {
    back: (
      <>
        <Treeline />
        <DecoratedTree motion={motion} />
        {presents && <PresentsInSnow depth={depth} motion={motion} />}
        <Drifts depth={depth} motion={motion} />
      </>
    ),
    front: <><Snowfall motion={motion} /><TopGarland motion={motion} /></>,
    capDepth: depth,
  };
}
