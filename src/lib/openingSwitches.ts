import { ownedTrait, switchPlayerTrait, withoutCascadeOff, type TraitRuntimeState, type TraitWorld } from '@/lib/traitRuntime';
import { pickedOn } from '@/lib/ownedTraitsInPlay';

/** One trait that changed before the first send; `ownerId` is null for a global trait. */
export interface PlayerSwitch {
  ownerId: string | null;
  traitId: string;
  enabled: boolean;
}

type SwitchedState = Pick<TraitRuntimeState, 'traits' | 'disabledTraitIds' | 'ownedTraits' | 'cascadeOffTraitIds'>;

const globalOn = ({ traits, disabledTraitIds }: SwitchedState) => traits.map((t) => t.id).filter((id) => !disabledTraitIds.includes(id));

/** The default traits `before` holds for an owner with no picks in `picked`. A persona switched to before the first
 *  send got these from the hand-over, so they are part of its start. */
export function heldDefaults(
  before: Pick<TraitRuntimeState, 'ownedTraits'>, picked: Readonly<Record<string, readonly string[]>>, world: TraitWorld,
): Record<string, string[]> {
  return Object.fromEntries(Object.entries(before.ownedTraits ?? {}).flatMap(([ownerId, owned]) => {
    const held = picked[ownerId] ? [] : owned.chosen.filter((id) => ownedTrait(world, id, ownerId)?.trait.isDefault);
    return held.length ? [[ownerId, held]] : [];
  }));
}

/** The switches that turn `start` into `before`, script switches included. A trait a gate turned off stays with the
 *  gates, unless `start` does not hold it: the player switched that one on. */
export function playerSwitches(before: SwitchedState, start: SwitchedState): PlayerSwitch[] {
  const offByGate = before.cascadeOffTraitIds;
  const between = (
    ownerId: string | null, off: readonly string[], cascaded: readonly string[], on: readonly string[], had: readonly string[],
    holds: readonly string[],
  ) => [
    ...off.filter((id) => !cascaded.includes(id)).map((traitId) => ({ ownerId, traitId, enabled: false })),
    ...[...on.filter((id) => !had.includes(id)), ...cascaded.filter((id) => !holds.includes(id))]
      .map((traitId) => ({ ownerId, traitId, enabled: true })),
  ];
  return [
    ...between(null, before.disabledTraitIds, offByGate?.global ?? [], globalOn(before), globalOn(start), start.traits.map((t) => t.id)),
    ...Object.entries(before.ownedTraits ?? {}).flatMap(([ownerId, owned]) => {
      const had = start.ownedTraits?.[ownerId];
      return between(ownerId, owned.disabled ?? [], offByGate?.owners?.[ownerId] ?? [], pickedOn(owned), had ? pickedOn(had) : [], had?.chosen ?? []);
    }),
  ];
}

/** `state` with the player's switches, by the trait panel's rule and with no log, save that a locked trait switches on
 *  and waits for its gate. A trait without Player Can Toggle was not the player's switch, so the start decides it.
 *  `applied` are the switches that changed something. */
export function applyPlayerSwitches(
  state: TraitRuntimeState, switches: readonly PlayerSwitch[], world: TraitWorld,
): { state: TraitRuntimeState; applied: PlayerSwitch[] } {
  const toggles = ({ ownerId, traitId }: PlayerSwitch) => !!(ownerId === null
    ? world.traits.find((t) => t.id === traitId)
    : ownedTrait(world, traitId, ownerId)?.trait)?.playerToggle;
  let next = state;
  const done: PlayerSwitch[] = [];
  // Offs first. A refused switch is tried again after another applies, since a trait can wait on another.
  let waiting = switches.filter(toggles).sort((a, b) => Number(a.enabled) - Number(b.enabled));
  for (let applied = true; applied;) {
    applied = false;
    waiting = waiting.filter((s) => {
      const switched = switchPlayerTrait(next, s.traitId, s.enabled, world, undefined, s.ownerId, true);
      if (!switched) return true;
      next = switched.state;
      applied = true;
      done.push(s);
      return false;
    });
  }
  // A trait a gate already holds off must not come back when the gate opens.
  for (const s of waiting) if (!s.enabled) next = withoutCascadeOff(next, s.traitId, s.ownerId ?? undefined);
  return { state: next, applied: done };
}
