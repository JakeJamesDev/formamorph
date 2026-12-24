import type { EntryTraitWorld } from '@/lib/entryDraft';
import type { OpeningKey } from '@/lib/drawnOpening';
import { inPlayWorldData } from '@/lib/inPlayWorld';
import { setupGates, setupWorldOf, type SetupWorld } from '@/lib/setupGates';
import type { GateActive } from '@/lib/traitGates';
import type { Connection, Entity, GameLocation, PersonaRef, WorldOptionValues } from '@/types';

/** An entry world holding `parts`, every other list empty. */
export const entryWorldOf = (parts: Partial<EntryTraitWorld>): EntryTraitWorld => ({
  worldOverview: undefined, entities: [], locations: [], connections: [], traits: [], traitGroups: [], stats: [],
  statGroups: [], items: [], placements: [], slots: [], bodies: [], options: [], library: [], ...parts,
});

/** The open start ids for `parts` under `persona` and `picks`; absent picks are the defaults. */
export function openStartsOf(parts: Partial<EntryTraitWorld>, persona: PersonaRef = { source: 'none' }, picks?: GateActive): string[] {
  const world = entryWorldOf(parts);
  return [...setupGates(world, { persona, optionValues: undefined, library: world.library, opening: null }).openStartIds(picks)];
}

/** A world slice a new game starts from, with the Test Bench's Opening pick. */
type SetupWorldParts = Partial<Omit<SetupWorld, 'connections'>> & { connections?: Connection[]; benchOpening?: OpeningKey | null };

/** A new game's setup of `world`. A played id among `library` is a library persona. */
export function setupAt(
  world: SetupWorldParts, playing: string | null = null, optionValues?: WorldOptionValues, library: readonly Entity[] = [],
) {
  const source = library.some((e) => e.id === playing) ? 'library' : 'world';
  const persona: PersonaRef = playing ? { source, entityId: playing } : { source: 'none' };
  return setupGates(setupWorldOf(world), { persona, optionValues, library, opening: world.benchOpening ?? null });
}

/** `world` as a new game starts it: what its gates switch off is left out. Absent `picks` are the defaults. */
export const inPlayWorldAt = <W extends SetupWorldParts & { entities: Entity[]; locations: GameLocation[] }>(
  world: W, playing: string | null = null, optionValues?: WorldOptionValues, picks?: GateActive,
): W => inPlayWorldData(world, setupAt(world, playing, optionValues).inPlay(picks));
