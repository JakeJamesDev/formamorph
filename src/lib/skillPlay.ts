/** The one place that builds a {@link SkillPlay} from game state. Pure. */
import type { SkillPlay } from '@/lib/skillUse';
import { traitGateInput, type TraitRuntimeState, type TraitWorld } from '@/lib/traitRuntime';

export type SkillPlayInput = Omit<SkillPlay, 'gates'> & {
  traits: TraitRuntimeState;
  /** The trait world in play, with its `statGatesOff` and Item Instances. */
  gateWorld: TraitWorld;
};

/** The game a Skill Use reads. `present` and `now` are inputs, since a turn sets both before the store holds them. */
export const skillPlayOf = ({ traits, gateWorld, ...play }: SkillPlayInput): SkillPlay =>
  ({ ...play, gates: traitGateInput(traits, gateWorld) });
