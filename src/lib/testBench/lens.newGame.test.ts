// The Test Bench's default picks and cast against Enter World and the setup-gate rows.
import { describe, expect, it } from 'vitest';
import { bundledWorldText } from '@/test/bundledWorldFiles';
import { GATE_ROWS } from '@/test/newGameStart/gateRows';
import { entryWorldOf } from '@/test/setupWorld';
import { entryDefaults, entryGateInput, emptyEntryDraft, withSettledEntry } from '@/lib/entryDraft';
import { scoped } from '@/lib/scope';
import { switchTrait } from '@/lib/traitGates';
import { migrateWorld } from '@/lib/version';
import type { Stat, Trait, TraitGroup, World } from '@/types';
import { buildLens, lensActiveTraits, lensInPlayWorld, lensPicks, lensSetup, type LensWorld } from './lens';

type BenchWorld = Parameters<typeof lensInPlayWorld>[0];

/** A migrated world holds every slice the Bench reads. */
const benchWorld = (raw: World) => migrateWorld(structuredClone(raw)) as unknown as BenchWorld;

const sorted = (ids: readonly string[]) => [...ids].sort();
const picked = (owned: Readonly<Record<string, readonly string[]>>) =>
  Object.fromEntries(Object.entries(owned).filter(([, ids]) => ids.length).map(([id, ids]) => [id, sorted(ids)]));

const rowsWithoutLibrary = GATE_ROWS.filter(({ picks }) => !picks.characters && picks.persona?.ref.source !== 'library');

describe.each(rowsWithoutLibrary)('the Bench under $name', ({ world: raw, picks, expects }) => {
  it('starts with the picks, open starts and cast the row states', () => {
    const world = benchWorld(raw);
    const ref = picks.persona?.ref;
    const personaId = ref?.source === 'world' ? ref.entityId : null;
    const lens = buildLens(world, { personaId, locationId: null, optionValues: picks.options });
    const bench = lensPicks(world, { personaId, optionValues: picks.options });
    expect(sorted(bench.global)).toEqual(sorted(expects.traits));
    expect(picked(bench.owners)).toEqual(picked(expects.owned ?? {}));
    const { setup, picks: held } = lensSetup(world, lens);
    const open = setup.openStartIds(held);
    const listed = world.locations.filter((l) => l.isStarting || expects.opens.includes(l.id)).map((l) => l.id);
    expect(sorted(listed.filter((id) => open.has(id)))).toEqual(sorted(expects.opens));
    expect(sorted(lensInPlayWorld(world, lens).entities.map((e) => e.id).filter((id) => id !== personaId)))
      .toEqual(sorted(expects.cast));
  });
});

describe('Emberwatch', () => {
  const world = benchWorld(JSON.parse(bundledWorldText('emberwatch')) as World);
  const lucky = world.traits!.find((t) => t.name === 'Lucky Step')!;
  const personas = world.entities.filter((e) => e.persona && !e.customPersona);

  it.each(personas.map((e) => [e.name, e.id]))('gives %s the default picks of Enter World, Lucky Step off', (_name, id) => {
    const bench = lensPicks(world, { personaId: id });
    const entry = entryDefaults(entryWorldOf(world), { source: 'world', entityId: id });
    expect(bench.global).not.toContain(lucky.id);
    expect(sorted(bench.global)).toEqual(sorted(entry.traitIds));
    expect(picked(bench.owners)).toEqual(picked(entry.ownedTraitIds));
  });
});

describe('a picked trait (D9)', () => {
  const sealed: Trait = { id: 'sealed', name: 'Sealed', modifiers: [] };
  const oath: Trait = { id: 'oath', name: 'Oath', groupId: 'g', modifiers: [], requires: [{ all: [{ kind: 'trait', id: 'sealed' }] }] };
  const vow: Trait = { id: 'vow', name: 'Vow', groupId: 'g', modifiers: [], isDefault: true };
  const bare: Trait = { id: 'bare', name: 'Bare', modifiers: [], isDefault: true, requires: [{ all: [{ kind: 'trait', id: 'oath', not: true }] }] };
  const groups: TraitGroup[] = [{ id: 'g', name: 'Words', parentId: null, maxPicks: 1 }];
  const word: Stat = {
    id: 'word', name: 'Word', type: 'number', description: '', min: 0, max: 10, regen: 0, descriptors: [],
    enabledWhen: [{ all: [{ kind: 'trait', id: 'oath' }] }],
  };
  const world = { traits: [sealed, oath, vow, bare], traitGroups: groups, locations: [], placeholders: [], stats: [word] } as LensWorld;
  const lens = buildLens(world, { personaId: null, locationId: null, pickedTraitId: 'oath' });

  it('stays on when its requirement fails, and the gates read it as on', () => {
    expect(lensActiveTraits(world, lens).map((t) => t.id)).toEqual(['oath']);
    expect(lens.statEnabled.word).toBe(true);
  });

  it('leaves the other picks as Enter World leaves them after that switch', () => {
    const open = entryWorldOf({ traits: [sealed, { ...oath, requires: [] }, vow, bare], traitGroups: groups });
    const draft = { ...emptyEntryDraft(), ...entryDefaults(open, { source: 'none' }) };
    const result = switchTrait(entryGateInput(open, draft), null, 'oath')!;
    const after = withSettledEntry(draft, result, open);
    expect(lensPicks(world, { personaId: null, pickedTraitId: 'oath' })).toEqual(scoped(after.traitIds, after.ownedTraitIds));
  });
});
