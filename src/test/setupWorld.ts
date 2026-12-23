import type { EntryTraitWorld } from '@/lib/entryDraft';
import { setupGates } from '@/lib/setupGates';
import type { GateActive } from '@/lib/traitGates';
import type { PersonaRef } from '@/types';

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
