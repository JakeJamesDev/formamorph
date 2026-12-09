/** The gates of a playthrough at one moment, and the Stat Enabled gates a turn lands under. */
import type { Daypart, Entity, ItemInstance, Item, PersonaRef, Trait, TraitGroup, WeatherKind, WorldOption, WorldOptionValues } from '@/types';
import type { OpeningKey } from './drawnOpening';
import { inPlayOwners } from './ownedTraitsInPlay';
import type { OwnerId } from './scope';
import { refreshChosenTraits, statsOffFor, type StatGatesOff } from './traitEffects';
import type { GateInput } from './traitGates';
import { traitGateInput, type GateStatState } from './traitRuntime';

/** What a gate reads that play moves. */
export interface GateMoment extends Pick<GateStatState, 'stats' | 'entityStats' | 'ownedTraits'> {
  /** The chosen traits as a save holds them. */
  traits: Trait[];
  disabledTraitIds: string[];
  daypart: Daypart;
  weather: WeatherKind;
  itemInstances: readonly ItemInstance[];
  optionValues: WorldOptionValues;
}

/** What a gate reads that the world and the persona pick hold fixed. */
export interface GateWorld {
  traits: Trait[];
  traitGroups: TraitGroup[];
  entities: Entity[];
  items: Item[];
  options: WorldOption[];
  persona: PersonaRef | null | undefined;
  opening: OpeningKey | null | undefined;
  /** The library and runtime entities. Absent, none. */
  others?: readonly Entity[];
  library?: Parameters<typeof inPlayOwners>[2];
}

/** The gate input of play at `moment`. */
export function playGateInput(moment: GateMoment, world: GateWorld): GateInput {
  const { traits, traitGroups, entities, items, options, persona, opening, others = [], library } = world;
  return traitGateInput(
    {
      traits: refreshChosenTraits(moment.traits, traits), disabledTraitIds: moment.disabledTraitIds, ownedTraits: moment.ownedTraits,
      stats: moment.stats, entityStats: moment.entityStats,
    },
    {
      traits, groups: traitGroups, entities: [...entities, ...others], persona: persona ?? { source: 'none' },
      daypart: moment.daypart, weather: moment.weather, opening,
      ...(items.length ? { items } : {}), itemInstances: moment.itemInstances, options, optionValues: moment.optionValues,
      ...inPlayOwners({ traits, traitGroups, entities }, persona ?? undefined, library, moment.ownedTraits),
    },
  );
}

/** The Stat Enabled gates one turn lands under (Q36). */
export interface TurnStatGates {
  /** The player's stats whose gate failed when the turn's results landed. */
  player: ReadonlySet<string>;
  /** The gates the turn was sent with, which its entity stats read. */
  sent: StatGatesOff;
}

/** Whether an entity's stat is live under the gates `turn` was sent with. */
export const entityStatLive = (turn: TurnStatGates, owner: string, statId: string): boolean =>
  !statsOffFor(turn.sent, owner).has(statId);

/** Whether a stat is live under `turn`'s gates: a global stat as the results landed, an entity's as the turn was sent. */
export const statLiveUnder = (turn: TurnStatGates) => (owner: OwnerId, statId: string): boolean =>
  (owner === null ? !turn.player.has(statId) : entityStatLive(turn, owner, statId));
