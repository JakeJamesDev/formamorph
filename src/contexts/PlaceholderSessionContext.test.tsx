import { describe, it, expect, vi } from 'vitest';
import { act, render } from '@testing-library/react';
import { GameDataProvider, useGameData } from './GameDataContext';
import { PlaceholderSessionProvider, usePlaceholderSession } from './PlaceholderSessionContext';
import { encodePlaceholderToken, resolvePlaceholders } from '@/lib/placeholders';
import { chipFieldWorld } from '@/test/chipFieldWorld';
import type { Entity, PlaceholderRolls, World } from '@/types';

// GameDataProvider enumerates the installed worlds on mount; jsdom has no IndexedDB, and the world under
// test is handed straight to `loadWorldData` rather than read from storage.
vi.mock('@/services/WorldStorageService', () => {
  const stub = { initialize: () => Promise.resolve(), getAllWorldMetadata: () => Promise.resolve([]), getWorldMetadata: () => Promise.resolve(null) };
  return { WorldStorageService: stub, default: stub };
});

const TOWN = { id: 'ph-town', name: 'Town', values: ['Sedge', 'Marrow'] };
const HAIR = { id: 'ph-hair', name: 'Hair', values: ['red', 'black'] };
const tok = (id: string, placementId: string) => encodePlaceholderToken({ id, mode: 'world', placementId });

/** A world whose *names* carry the chips — the case the session exists for. */
const world = (placeholders = [TOWN, HAIR]) => ({
  id: 'w1',
  version: '2.9.2',
  worldOverview: { name: 'Test', description: '', author: '', systemPrompt: '', tags: [] },
  placeholders,
  stats: [],
  locations: [{ id: 'l1', name: `${tok(TOWN.id, 'p1')} Square`, isStarting: true }],
  entities: [{ id: 'e1', name: `${tok(HAIR.id, 'p2')} stranger` }],
  entityGroups: [],
  traits: [],
  traitGroups: [],
  statUpdates: [],
  dictionaries: [],
} as unknown as World);

interface Handle {
  session: ReturnType<typeof usePlaceholderSession>;
  loadWorldData: ReturnType<typeof useGameData>['loadWorldData'];
}

function mount() {
  let handle: Handle | null = null;
  const Probe = () => {
    handle = { session: usePlaceholderSession(), loadWorldData: useGameData().loadWorldData };
    return null;
  };
  render(
    <GameDataProvider>
      <PlaceholderSessionProvider>
        <Probe />
      </PlaceholderSessionProvider>
    </GameDataProvider>,
  );
  const live = () => {
    if (!handle) throw new Error('probe never rendered');
    return handle;
  };
  return {
    live,
    loadWorld: (w: World = world()) => act(() => { live().loadWorldData(w); }),
    begin: (rolls?: PlaceholderRolls) => act(() => { live().session.beginSession(rolls); }),
    setRolls: (rolls: PlaceholderRolls) => act(() => { live().session.setRolls(rolls); }),
    end: () => act(() => { live().session.endSession(); }),
    rolls: () => live().session.rolls,
  };
}

describe('PlaceholderSessionProvider', () => {
  it('rolls nothing until a session opens, so the library and world details stay unrolled', () => {
    const h = mount();
    h.loadWorld();
    expect(h.rolls()).toEqual({});
  });

  it('rolls every Wildcard in a name once the session opens', () => {
    const h = mount();
    h.loadWorld();
    h.begin();
    // Both chips live in names, which is what the old game-start priming could not reach in time.
    expect(TOWN.values).toContain(h.rolls().world?.[TOWN.id]);
    expect(HAIR.values).toContain(h.rolls().world?.[HAIR.id]);
  });

  it('rolls a Wildcard that appears only in the Introduction readme', () => {
    // The Introduction is shown at the top of the enter-world flow, so a placement it alone carries has to
    // be primed with the rest — resolving from an unprimed roll draws a new value on every render.
    const w = world();
    (w.worldOverview as { introReadme?: string }).introReadme = `Welcome to ${encodePlaceholderToken({ id: TOWN.id, mode: 'unique', placementId: 'intro-1' })}.`;
    const h = mount();
    h.loadWorld(w);
    h.begin();
    expect(TOWN.values).toContain(h.rolls().unique?.['intro-1']);
  });

  it('rolls a Wildcard that appears only in an opening', () => {
    // An opening is resolved into the input box at Start Game, so a placement it alone carries has to be
    // primed with the rest — resolving from an unprimed roll draws a new value on every render.
    const w = world();
    w.worldOverview.openings = [
      { id: 'o1', text: 'Plain.', kind: 'action' },
      { id: 'o2', text: `You wake in ${encodePlaceholderToken({ id: TOWN.id, mode: 'unique', placementId: 'cue-1' })}.`, kind: 'action' },
    ];
    const h = mount();
    h.loadWorld(w);
    h.begin();
    expect(TOWN.values).toContain(h.rolls().unique?.['cue-1']);
  });

  it('rolls a Wildcard that appears only in a custom prompt', () => {
    // A custom prompt is sent every turn, so an unprimed placement would send a new value each time.
    const w = world();
    w.worldOverview.promptOverrides = {
      choicesPrompt: `Offer replies set in ${encodePlaceholderToken({ id: TOWN.id, mode: 'unique', placementId: 'prompt-1' })}.`,
    };
    const h = mount();
    h.loadWorld(w);
    h.begin();
    expect(TOWN.values).toContain(h.rolls().unique?.['prompt-1']);
  });

  it('rolls a Wildcard that appears only in a stat description or descriptor', () => {
    // Both texts reach the player and the AI resolved, so a chip only they carry has to be primed too.
    const w = world();
    w.stats = [{
      id: 's1', name: 'Favor', type: 'number', min: 0, max: 100, regen: 0,
      description: `Standing in ${encodePlaceholderToken({ id: TOWN.id, mode: 'unique', placementId: 'meaning-1' })}`,
      descriptors: [{
        id: 'b1', threshold: 50,
        description: `Shunned in ${encodePlaceholderToken({ id: TOWN.id, mode: 'unique', placementId: 'band-1' })}`,
      }],
    }];
    const h = mount();
    h.loadWorld(w);
    h.begin();
    expect(TOWN.values).toContain(h.rolls().unique?.['meaning-1']);
    expect(TOWN.values).toContain(h.rolls().unique?.['band-1']);
  });

  it('rolls an item’s own Wildcard once for the playthrough, from its name and descriptions (Q42)', () => {
    const GLOW = { id: 'ph-glow', name: 'Glow', values: [{ id: 'g1', text: 'amber' }, { id: 'g2', text: 'green' }] };
    const w = world();
    w.items = [{
      id: 'lamp', name: `${tok(GLOW.id, 'item-name')} Lamp`, playerDescription: `It burns ${tok(GLOW.id, 'item-desc')}.`,
      placeholders: [GLOW], modifiers: [], equipRequires: [],
    }];
    const h = mount();
    h.loadWorld(w);
    h.begin();
    const rolled = h.rolls().world?.[GLOW.id];
    expect(['g1', 'g2', 'amber', 'green']).toContain(rolled);
    // A world chip has one roll per playthrough, so every Item Instance reads the same value.
    h.begin();
    expect(h.rolls().world?.[GLOW.id]).toBe(rolled);
  });

  it('keeps its rolls when the session is reopened on the way into the game view', () => {
    const h = mount();
    h.loadWorld();
    h.begin();
    const drawn = h.rolls().world?.[TOWN.id];
    // The enter-world flow opens the session; the handoff to the game view opens it again. If that second
    // call re-rolled, the name on the picker would not be the name in the game.
    h.begin();
    expect(h.rolls().world?.[TOWN.id]).toBe(drawn);
  });

  it('never re-rolls a resumed save, and tops up a placement the save predates', () => {
    const h = mount();
    h.loadWorld();
    // A save written before Hair was authored: it froze Town and knows nothing about Hair.
    h.begin({ world: { [TOWN.id]: 'Marrow' }, unique: {} });
    expect(h.rolls().world?.[TOWN.id]).toBe('Marrow');
    expect(HAIR.values).toContain(h.rolls().world?.[HAIR.id]);
  });

  it('tops up a save that lands after priming has already run', () => {
    const h = mount();
    h.loadWorld();
    // The cold-load path: the session opens empty because App has only the save id, and the save's own
    // rolls arrive from GameplayContext's restore a beat later — after this first priming pass.
    h.begin();
    h.setRolls({ world: { [TOWN.id]: 'Marrow' }, unique: {} });

    // The restored value is authoritative...
    expect(h.rolls().world?.[TOWN.id]).toBe('Marrow');
    // ...and the placement the save predates still gets one, rather than resolving to nothing all game.
    expect(HAIR.values).toContain(h.rolls().world?.[HAIR.id]);
  });

  it('rolls a Wildcard reached only through another placeholder’s value', () => {
    // A value that is exactly one chip is a structural child, so the character's own roll is not the last
    // one a render needs. A nested key priming misses is drawn again on every render.
    const CHARACTER = { id: 'ph-char', name: 'Character', values: [tok(HAIR.id, 'v-hair')] };
    const w = world([TOWN, HAIR, CHARACTER]);
    w.entities[0].name = `${tok(CHARACTER.id, 'p3')} stranger`;
    const h = mount();
    h.loadWorld(w);
    h.begin();
    expect(HAIR.values).toContain(h.rolls().world?.[HAIR.id]);
  });

  it('rolls a Wildcard reached only through a trait’s pin', () => {
    // A pin masks a roll with text of its own, and that text is chip-capable. A chip there is read whenever
    // the trait is on, so its roll has to exist before the first render that shows it.
    const w = world();
    w.traits = [{
      id: 't1', name: 'Charmed', modifiers: [],
      placeholderPins: [{
        placeholderId: TOWN.id,
        value: `${encodePlaceholderToken({ id: HAIR.id, mode: 'unique', placementId: 'pin-1' })} Hollow`,
      }],
    }];
    const h = mount();
    h.loadWorld(w);
    h.begin();
    expect(HAIR.values).toContain(h.rolls().unique?.['pin-1']);
  });

  it('drops its rolls when the session ends, so the next entry draws again', () => {
    const h = mount();
    h.loadWorld();
    h.begin();
    h.end();
    expect(h.rolls()).toEqual({});
  });

  it('does not carry a roll from one world into the next', () => {
    const h = mount();
    h.loadWorld();
    h.begin();
    h.end();
    h.loadWorld(world([{ id: 'ph-other', name: 'Other', values: ['a', 'b'] }]));
    h.begin();
    expect(h.rolls().world?.[TOWN.id]).toBeUndefined();
  });
});

describe('the play Rolls over every Chip Field', () => {
  const shared = chipFieldWorld();
  // `placeholder.value` sits in a value that pins, so play reads it; a reworded value rolls only when drawn.
  const placed = [...shared.texts, ...shared.pinTexts, ...shared.values.filter((v) => v.field === 'placeholder.value')];
  // The fixture is a RuleWorld; the load adds what a stored world also has.
  const sharedWorld = () => structuredClone({ id: 'chips', version: '3.0.0', ...shared.world }) as unknown as World;
  const open = (rolls?: PlaceholderRolls) => {
    const h = mount();
    h.loadWorld(sharedWorld());
    h.begin(rolls);
    return h;
  };

  /** The distinct texts twenty reads of one field's chip give. */
  const reads = (h: ReturnType<typeof open>, id: string) => new Set(Array.from({ length: 20 }, () =>
    resolvePlaceholders(tok(id, `at ${id}`), { placeholders: h.live().session.placeholders, rolls: h.rolls() })));

  it('holds one value for the Chip of every field', () => {
    const h = open();
    expect(shared.texts.filter(({ id }) => reads(h, id).size !== 1).map((p) => p.field)).toEqual([]);
  });

  it.each(shared.pinTexts)('holds one value for the Chip in the $field', ({ id }) => {
    expect(reads(open(), id).size).toBe(1);
  });

  it('holds one value for the Chip in a placeholder value that play reads', () => {
    expect(reads(open(), 'ph placeholder.value').size).toBe(1);
  });

  it('rolls the copy’s reworded Chip that a stat band Pin on a Blueprint reads for its owner', () => {
    const w = sharedWorld();
    w.entities![0].stats![0].descriptors[0].placeholderPins = [{ placeholderId: 'bp', valueId: 'v:robe', value: 'robe' }];
    const h = mount();
    h.loadWorld(w);
    h.begin();
    expect(h.rolls().world?.['ph copy.reworded']).toBeDefined();
  });

  it('gives a save that lacks them the missing Rolls and keeps the ones it has', () => {
    const kept = { 'ph trait.name': 'trait.name two', 'ph location.name': 'location.name two' };
    const h = open({ world: kept, unique: {} });
    expect(h.rolls().world).toMatchObject(kept);
    expect(placed.filter(({ id }) => h.rolls().world?.[id] === undefined).map((p) => p.field)).toEqual([]);
  });

  it('rolls a library character’s own stat at Enter World', () => {
    const h = open();
    const owned = 'ph library stat';
    const pinned = 'ph library pin';
    const pool = [owned, pinned].map((id) => ({ id, name: id, values: [{ id: 'a', text: 'one' }, { id: 'b', text: 'two' }] }));
    // Only the fields the draw reads.
    const character = {
      id: 'lib', name: 'Wren',
      placeholders: pool,
      stats: [{ id: 'lib-stat', name: tok(owned, 'at lib'), type: 'number', description: '', min: 0, max: 1, regen: 0,
        descriptors: [{ id: 'b', threshold: 50, description: '', placeholderPins: [{ placeholderId: owned, value: tok(pinned, 'at pin') }] }] }],
    } as unknown as Entity;
    let drawn: PlaceholderRolls = {};
    act(() => { drawn = h.live().session.setLibraryAdditions([character], []); });
    expect(['one', 'two']).toContain(drawn.world?.[owned]);
    expect(['one', 'two']).toContain(drawn.world?.[pinned]);
  });

  it('rolls the library persona’s copy of a Blueprint that the Custom Persona entity reads', () => {
    const w = sharedWorld();
    w.entities![0].customPersona = true;
    w.entities![0].playerDescription = tok('bp', 'at custom');
    const h = mount();
    h.loadWorld(w);
    h.begin();
    // Only the fields the draw reads.
    const persona = {
      id: 'lib', name: 'Wren',
      placeholders: [{ id: 'lib-garb', name: 'Garb', blueprintId: 'bp', values: [] }],
    } as unknown as Entity;
    act(() => { h.live().session.setPersona(persona); });
    expect(h.rolls().world?.['lib-garb']).toBeDefined();
  });

  it('rolls a Blueprint Chip in a linked stat through each linking owner’s copy', () => {
    const w = sharedWorld();
    const linked = w.stats.find((s) => s.id === 'original')!;
    linked.name = tok('bp', 'at linked stat');
    const h = mount();
    h.loadWorld(w);
    h.begin();
    expect(h.rolls().world?.copy).toBeDefined();
  });
});
