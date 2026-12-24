// The setup-gate rows: Enter World and a new game, each compared to what the row states.
import { describe, expect, it } from 'vitest';
import { playReadsFrom } from '@/lib/gameActions/playReadsFrom';
import { newGameHost } from '@/test/newGameStart/harness';
import { GATE_ROWS, type GateRow } from '@/test/newGameStart/gateRows';
import { entryWorldOf } from '@/test/setupWorld';
import { bindLibraryEntity, blueprintBindWorld } from './blueprintTravel';
import {
  applyPreset, emptyEntryDraft, entryDefaults, entryOpenStartIds, entryStartId, firstEntryDraft, withLibraryDefaults, type EntryTraitWorld,
} from './entryDraft';
import { inPlayOf, traitStateFrom } from './playReads';
import { offeredStartLocations } from './personaPick';
import { scoped } from './scope';
import { setupGates } from './setupGates';
import { activeTraits, settleTraits } from './traitRuntime';
import { activeOwnedTraitIds } from './ownedTraitsInPlay';
import { migrateWorld } from './version';
import type { Entity, PersonaRef, PresetWorldOption } from '@/types';

const personaOf = (row: GateRow): PersonaRef => row.picks.persona?.ref ?? { source: 'none' };

/** The library characters the row's cast holds, the persona first. */
const libraryOfRow = (row: GateRow): Entity[] =>
  [...(row.picks.persona?.libraryEntity ? [row.picks.persona.libraryEntity] : []), ...(row.picks.characters ?? [])];

/** The row's world as Enter World holds it, with `library` as its cast. */
const entryWorldFor = (row: GateRow, library = libraryOfRow(row)): EntryTraitWorld => {
  const world = migrateWorld(structuredClone(row.world));
  const joined = {
    traits: world.traits ?? [], traitGroups: world.traitGroups ?? [], entities: world.entities ?? [], stats: world.stats ?? [],
    statGroups: world.statGroups ?? [], items: world.items ?? [], options: world.options ?? [],
    ...blueprintBindWorld({ placeholders: world.placeholders ?? [], placeholderGroups: world.placeholderGroups }),
  };
  const bound = library.map((entity) => bindLibraryEntity(entity, joined));
  return entryWorldOf(Object.fromEntries(Object.entries({ ...world, library: bound }).filter(([, value]) => value !== undefined)));
};

const played = (row: GateRow) => {
  const ref = personaOf(row);
  return ref.source === 'none' ? null : ref.entityId;
};
const sorted = (ids: readonly string[]) => [...ids].sort();
/** Owned picks without the empty lists. */
const picked = (owned: Readonly<Record<string, readonly string[]>>) =>
  Object.fromEntries(Object.entries(owned).filter(([, ids]) => ids.length).map(([id, ids]) => [id, sorted(ids)]));

/** What Enter World gives for the row: its default picks, the starts it lists and the cast. */
function enterWorld(row: GateRow, library = libraryOfRow(row)) {
  const world = entryWorldFor(row, library);
  const persona = personaOf(row);
  const optionValues = row.picks.options;
  const picks = entryDefaults(world, persona, optionValues);
  const open = entryOpenStartIds(world, { ...emptyEntryDraft(), ...picks, persona, ...(optionValues && { optionValues }) });
  const listed = offeredStartLocations(persona, { worldEntities: world.entities, locations: world.locations });
  const inPlay = setupGates(world, { persona, optionValues, library: world.library, opening: null }).inPlay(scoped(picks.traitIds, picks.ownedTraitIds));
  return {
    traits: sorted(picks.traitIds),
    owned: picked(picks.ownedTraitIds),
    opens: sorted(listed.filter((l) => open.has(l.id)).map((l) => l.id)),
    cast: sorted([...inPlay.entities, ...inPlay.entitiesOn(world.library.filter((e) => e.id !== played(row)))]
      .map((e) => e.id).filter((id) => id !== played(row))),
  };
}

/** The start Enter World shows in the screen's order: the persona pick first, the library persona's data later. */
function screenStart(row: GateRow) {
  const world = entryWorldFor(row);
  const first = firstEntryDraft({ ...world, library: [] }, personaOf(row), { worldEntities: world.entities, locations: world.locations });
  const joined = withLibraryDefaults(first, world);
  return { stored: joined.locationId, shown: entryStartId(world, joined) };
}

const expected = ({ expects }: GateRow) => ({
  traits: sorted(expects.traits), owned: picked(expects.owned ?? {}), opens: sorted(expects.opens), cast: sorted(expects.cast),
});

describe.each(GATE_ROWS)('$name', (row) => {
  it('gives Enter World the picks, starts and cast', () => {
    expect(enterWorld(row)).toEqual(expected(row));
  });

  it.runIf(row.expects.preselects !== undefined)('preselects the start once the persona loads', () => {
    const start = row.expects.preselects;
    // A closed own start counts as none (D8), so nothing is stored to return later.
    expect(screenStart(row)).toEqual({ stored: start, shown: start });
  });

  const starts = row.expects.opens.length ? row.expects.opens : [undefined];
  it.each(starts)('starts a new game at %s with those picks', (locationId) => {
    const host = newGameHost(row.world);
    host.newGame.start({
      ...row.picks, traits: row.expects.traits, ownedTraits: row.expects.owned ?? {}, ...(locationId && { locationId }),
    });
    const state = host.playStore.snapshot();
    expect(state.currentLocation?.id).toBe(locationId ?? row.expects.lands);
    expect(sorted(activeTraits(state.globalTraits, state.disabledTraitIds).map((t) => t.id))).toEqual(sorted(row.expects.traits));
    expect(picked(activeOwnedTraitIds(state.ownedTraits))).toEqual(picked(row.expects.owned ?? {}));
    host.rendered();
    const { playWorld, libraryPersona: { libraryPersona } } = host.play.read();
    const { gates } = host.play;
    const inPlay = inPlayOf({ ...state, personaRef: personaOf(row) }, playWorld, { libraryPersona, gates });
    const added = inPlay.entitiesOn(state.discoveredEntities.map((d) => d.entity));
    expect(sorted([...inPlay.entities, ...added].map((e) => e.id).filter((id) => id !== played(row))))
      .toEqual(sorted(row.expects.cast));
    // The next page settles the gates again, over play's own binding of the library characters.
    const at = playReadsFrom(state, host.play, { runningTurn: { current: null } });
    const next = settleTraits(traitStateFrom(state, state.globalStats, state.globalTraits), at.gatedWorld()).state;
    expect(picked(activeOwnedTraitIds(next.ownedTraits ?? {}))).toEqual(picked(row.expects.owned ?? {}));
  });
});

it.each([['ownStartOpenOnlyToPersona', 'loft'], ['ownStartClosedOnlyToPersona', null]])(
  'gives the first draft, Quick Start and a Preset of %s its starting location (Q9)', (name, locationId) => {
    const row = GATE_ROWS.find((r) => r.name === name)!;
    const world = entryWorldFor(row);
    const persona = personaOf(row);
    const places = { worldEntities: world.entities, locations: world.locations };
    const first = firstEntryDraft(world, persona, places);
    expect(first.locationId).toBe(locationId);
    // Quick Start reads the first draft with the cast joined to it.
    expect(entryStartId(world, withLibraryDefaults(first, world))).toBe(locationId);
    // A Preset's persona row, from a draft that still plays no persona.
    const preset: PresetWorldOption = {
      id: 'p', name: 'p', type: 'preset', mode: 'overlay',
      values: [{ id: 'v', name: 'v', description: '', rows: [{ kind: 'persona', entityId: persona.source === 'none' ? '' : persona.entityId }] }],
    };
    const applied = applyPreset(emptyEntryDraft(), world, preset, 'v', {
      ...places, openLocationIds: (draft) => entryOpenStartIds(world, draft),
    })!;
    expect(applied.draft.locationId).toBe(locationId);
  });

it('reads a changed copy of an added character, not the answer kept for the first', () => {
  const row = GATE_ROWS.find((r) => r.name === 'addedCharacterGatedTrait')!;
  const [guest] = libraryOfRow(row);
  const world = entryWorldFor(row);
  const changed: Entity = { ...guest, traits: guest.traits!.map((t) => ({ ...t, isDefault: false })) };
  expect(entryDefaults(world, { source: 'none' }).ownedTraitIds.odette).toEqual(['alert']);
  expect(entryDefaults({ ...world, library: [changed] }, { source: 'none' }).ownedTraitIds.odette ?? []).toEqual([]);
  // The same world object, asked with the changed copy.
  const asked = (library: Entity[]) =>
    setupGates(world, { persona: { source: 'none' }, optionValues: undefined, library, opening: null }).defaultPicks().owners.odette ?? [];
  expect(asked([guest])).toEqual(['alert']);
  expect(asked([changed])).toEqual([]);
});

it('builds no starting items and no setup stats for a world with no gates', () => {
  const gated = entryWorldFor(GATE_ROWS.find((r) => r.name === 'itemOwned')!);
  const open = { ...gated, traits: [], entities: [], locations: gated.locations.map((l) => ({ ...l, enabledWhen: undefined })) };
  const ask = (world: EntryTraitWorld) =>
    setupGates(world, { persona: { source: 'none' }, optionValues: undefined, library: [], opening: null }).gate();
  expect(ask(gated).itemInstances).toHaveLength(1);
  expect(ask(open).itemInstances).toBeUndefined();
  expect(ask(open).statsOf).toBeUndefined();
});
