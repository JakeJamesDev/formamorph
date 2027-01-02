import { describe, it, expect } from 'vitest';
import { OPENING_SCENE_CUE } from '@/components/game/GamePrompts';
import { estimateTokens } from '@/lib/memoryUtils';
import { drawNewGameOpening } from '@/lib/newGameOpening';
import { startingLocationIn } from '@/lib/startingLocation';
import { activeDescriptor } from '@/lib/statContext';
import type { Entity, EntityStart, GameLocation, Stat, Trait, TraitGroup, Condition, WorldOption, WorldOptionValues, WorldOverview } from '@/types';
import { PLAYER_START } from '@/lib/playerStart';
import type { PlaceholderPick } from '@/lib/placeholders';
import { buildLens, type LensState } from './lens';
import { phValueId, phValues } from '@/test/placeholderValues';
import { chipFieldWorld } from '@/test/chipFieldWorld';
import {
  buildOpening, EMPTY_OPENING, primeOpeningRolls, rerollOpeningRolls, type OpeningWorld, type OpeningChoice } from './opening';
import { AS_LISTED } from '@/test/asListed';
import { oneRoutine } from '@/test/routines';

// Chip tokens, spelled as the editor inserts them.
const chip = (id: string, mode: 'world' | 'unique', placement: string) => `{{ph:${id}:${mode}:${placement}}}`;

const groups: TraitGroup[] = [{ id: 'g-origin', name: 'Origin', parentId: null, maxPicks: 1 }];

const traits: Trait[] = [
  // The default PC of the exclusive group — replaced when the lens picks a sibling.
  { id: 't-sedge', name: 'Sedge-Born', groupId: 'g-origin', isDefault: true, order: 0, modifiers: [] },
  {
    id: 't-reach', name: 'Reach-Born', groupId: 'g-origin', order: 1,
    modifiers: [{ id: 'r0', kind: 'stat', statId: 's-luck', facet: 'value', amount: -10 }, { id: 'r1', kind: 'stat', statId: 's-nerve', facet: 'max', amount: 60 }],
    placeholderPins: [{ placeholderId: 'ph-hair', value: 'copper' }],
  },
  // An ungrouped default: its pin applies to every fresh game, PC or no PC.
  {
    id: 't-base', name: 'Fen Blood', isDefault: true, modifiers: [],
    placeholderPins: [{ placeholderId: 'ph-coin', value: 'wren' }],
  },
];

const stats: Stat[] = [
  {
    id: 's-nerve', name: 'Nerve', type: 'number', description: '', min: 0, max: 100, value: 40, regen: 0,
    descriptors: [
      { id: 'd1', threshold: 25, description: 'Shaky' },
      { id: 'd2', threshold: 50, description: 'Steady' },
      { id: 'd3', threshold: 100, description: 'Iron' },
    ],
  },
  { id: 's-tide', name: 'Tide Sense', type: 'number', description: '', min: 0, max: 10, regen: 0, descriptors: [],
    enabledWhen: [{ all: [{ kind: 'trait', id: 't-reach' }] }] },
  {
    id: 's-doom', name: 'Doom', type: 'number', description: '', min: 0, max: 100, value: 80, regen: 0,
    descriptors: [{ id: 'd4', threshold: 20, description: 'Faint' }],
  },
  { id: 's-luck', name: 'Luck', type: 'number', description: '', min: 0, max: 20, value: 5, regen: 0, descriptors: [] },
];

const locations: GameLocation[] = [
  {
    id: 'harbor', name: 'Harbor Steps', isStarting: true,
    aiDescription: 'Stone steps climbing out of the fen.',
  },
  { id: 'market', name: 'The Long Market' },
];

const entities: Entity[] = [
  { id: 'e1', name: 'Maren', locations: ['harbor'], aiDescription: `Carries ${chip('ph-gift', 'unique', 'pl-g1')}.` },
  { id: 'e2', name: 'Tobin', locations: ['harbor'], aiDescription: `Hides ${chip('ph-gift', 'unique', 'pl-g2')}.` },
];

const world = (over: Partial<OpeningWorld> = {}): OpeningWorld => ({
  worldOverview: {
    name: 'Sedge Landing', description: '',
    systemPrompt: `The fens. Hair: ${chip('ph-hair', 'world', 'pl-h1')}. Coin: ${chip('ph-coin', 'world', 'pl-c1')}.`,
  } as WorldOverview,
  stats,
  locations,
  entities,
  traits,
  traitGroups: groups,
  statUpdates: [],
  dictionaries: [{
    id: 'b1', name: 'Book', entries: [
      { id: 'd-fen', name: 'The Fen', key: ['fen'], value: 'The fen remembers every debt.' },
      { id: 'd-dragon', name: 'Dragons', key: ['dragon'], value: 'Dragons are long gone.' },
    ],
  }],
  placeholders: [
    { id: 'ph-hair', name: 'Hair Color', values: phValues(['ash', 'copper', 'jet']) },
    { id: 'ph-coin', name: 'Coin Bird', values: phValues(['gull', 'wren']), weights: { [phValueId('gull')]: 3, [phValueId('wren')]: 1 } },
    { id: 'ph-gift', name: 'Gift', values: phValues(['knife', 'ribbon', 'shell']) },
  ],
  ...over,
});

const lensAt = (w: OpeningWorld, state: Partial<LensState> = {}) =>
  buildLens(w, { personaId: null, pickedTraitId: null, locationId: null, ...state });

// A deterministic chooser: always the first value, so a re-mint is observable against a `pick` that
// chose the last.
const pickFirst: PlaceholderPick = (values) => values[0].text;
const pickLast: PlaceholderPick = (values) => values[values.length - 1].text;

const openingFor = (w: OpeningWorld, pickedTraitId: string | null = null) => {
  const rolls = primeOpeningRolls(w, {}, pickFirst);
  return buildOpening(w, lensAt(w, { pickedTraitId }), rolls);
};

describe('activeDescriptor band edges', () => {
  const stat = stats[0]; // Nerve: 25 Shaky / 50 Steady / 100 Iron over 0..100
  it('picks the band whose threshold the value sits exactly on', () => {
    expect(activeDescriptor(stat, 25)?.description).toBe('Shaky');
  });
  it('moves to the next band just past the edge', () => {
    expect(activeDescriptor(stat, 26)?.description).toBe('Steady');
  });
  it('is undefined above every band', () => {
    expect(activeDescriptor({ ...stat, descriptors: [{ id: 'd4', threshold: 20, description: 'Faint' }] }, 80)).toBeUndefined();
  });
  it('treats a zero-width range as 0%', () => {
    expect(activeDescriptor({ ...stat, min: 5, max: 5 }, 5)?.description).toBe('Shaky');
  });
});

describe('buildOpening stats', () => {
  it('shows each enabled stat at its fresh-game starting value with its active descriptor', () => {
    const nerve = openingFor(world()).stats.find((s) => s.id === 's-nerve');
    expect(nerve?.value).toBe(40);
    expect(nerve?.descriptor).toBe('Steady');
  });

  it('flags a stat whose start sits above every band — the contradiction class', () => {
    const opening = openingFor(world());
    expect(opening.stats.find((s) => s.id === 's-doom')?.uncovered).toBe(true);
    expect(opening.stats.find((s) => s.id === 's-nerve')?.uncovered).toBe(false);
  });

  it('never flags a stat with no bands at all', () => {
    expect(openingFor(world()).stats.find((s) => s.id === 's-luck')?.uncovered).toBe(false);
  });

  it('leaves out a stat whose gate fails and names it, until the PC it is gated on is picked', () => {
    const without = openingFor(world());
    expect(without.stats.map((s) => s.id)).not.toContain('s-tide');
    expect(without.disabledStats).toEqual(['Tide Sense']);
    const withPc = openingFor(world(), 't-reach');
    expect(withPc.stats.map((s) => s.id)).toContain('s-tide');
    expect(withPc.disabledStats).toEqual([]);
  });

  it('applies the PC trait starting deltas, clamp included, and reports the shift', () => {
    const luck = openingFor(world(), 't-reach').stats.find((s) => s.id === 's-luck');
    // Authored start 5, delta −10, floor 0: the clamp swallows half — the real fresh-game number.
    expect(luck?.value).toBe(0);
    expect(luck?.traitShift).toBe(-5);
  });

  it('derives bounds from the active traits, and leaves raw bands where the author put them', () => {
    const nerve = openingFor(world(), 't-reach').stats.find((s) => s.id === 's-nerve');
    expect(nerve?.max).toBe(160);
    // Raw thresholds are stat values: a trait raising the ceiling to 160 moves nothing, so 40 is Steady
    // exactly as it is on the authored range.
    expect(nerve?.descriptor).toBe('Steady');
  });

  it('rescales a percent-threshold stat against the derived bounds', () => {
    const proportional = world({
      stats: stats.map((s) => (s.id === 's-nerve' ? { ...s, thresholdUnit: 'percent' as const } : s)),
    });
    const nerve = openingFor(proportional, 't-reach').stats.find((s) => s.id === 's-nerve');
    expect(nerve?.max).toBe(160);
    // 40 of 0..160 is exactly 25% — the Shaky band's edge, a different band than the authored range gives.
    expect(nerve?.descriptor).toBe('Shaky');
  });
});

describe('buildOpening traits', () => {
  it('lists the defaults when no PC is chosen', () => {
    expect(openingFor(world()).traits.map((t) => t.id)).toEqual(['t-sedge', 't-base']);
  });

  it('substitutes the PC for its exclusive-group default, in authored order', () => {
    const opening = openingFor(world(), 't-reach');
    expect(opening.traits.map((t) => t.id)).toEqual(['t-reach', 't-base']);
  });

  it('names each trait’s pins', () => {
    const reach = openingFor(world(), 't-reach').traits.find((t) => t.id === 't-reach');
    expect(reach?.pins).toEqual([{ placeholder: 'Hair Color', value: 'copper' }]);
  });
});

describe('opening rolls', () => {
  it('primes every wildcard placement a fresh game would roll', () => {
    const rolls = primeOpeningRolls(world(), {}, pickFirst);
    expect(rolls.world).toEqual({ 'ph-hair': 'ash', 'ph-coin': 'gull' });
    expect(rolls.unique).toEqual({ 'pl-g1': 'knife', 'pl-g2': 'knife' });
  });

  it('reports each value’s chance from the weights math', () => {
    const coin = openingFor(world()).rolls.find((r) => r.placeholderId === 'ph-coin');
    expect(coin?.chances).toEqual([
      { value: 'gull', chance: 75 },
      { value: 'wren', chance: 25 },
    ]);
  });

  it('shows the collision odds where several unique chips share a pool', () => {
    const gift = openingFor(world()).rolls.find((r) => r.placeholderId === 'ph-gift');
    expect(gift?.uniqueValues).toEqual(['knife', 'knife']);
    // Two independent draws from three uniform values: P(match) = 1/3.
    expect(gift?.collisionChance).toBeCloseTo(100 / 3, 5);
  });

  it('marks pinned placeholders instead of offering their roll', () => {
    const opening = openingFor(world(), 't-reach');
    expect(opening.rolls.find((r) => r.placeholderId === 'ph-hair')?.pinnedValue).toBe('copper');
    // The ungrouped default's pin applies to every fresh game, with or without a PC.
    expect(openingFor(world()).rolls.find((r) => r.placeholderId === 'ph-coin')?.pinnedValue).toBe('wren');
  });

  // The fresh game opens at the starting location with its stats settled, so those two sources pin too.
  const pinnedStart = (): OpeningWorld => world({
    locations: [{ ...locations[0], placeholderPins: [{ placeholderId: 'ph-hair', value: 'jet' }] }, locations[1]],
    stats: [
      { ...stats[0], descriptors: [
        { id: 'd1', threshold: 25, description: 'Shaky' },
        { id: 'd2', threshold: 50, description: 'Steady', placeholderPins: [{ placeholderId: 'ph-coin', value: 'gull' }] },
        { id: 'd3', threshold: 100, description: 'Iron' },
      ] },
      ...stats.slice(1),
    ],
  });

  it('pins through the starting location, over the PC’s own pin', () => {
    const hair = (pc: string | null) => openingFor(pinnedStart(), pc).rolls.find((r) => r.placeholderId === 'ph-hair');
    expect(hair(null)?.pinnedValue).toBe('jet');
    expect(hair('t-reach')?.pinnedValue).toBe('jet');
  });

  it('pins through the band the settled starting value lands in, over the default trait’s pin', () => {
    // Nerve starts at 40, inside Steady (≤ 50), whose pin outranks Fen Blood's.
    expect(openingFor(pinnedStart()).rolls.find((r) => r.placeholderId === 'ph-coin')?.pinnedValue).toBe('gull');
    // Reach-Born raises Nerve's max, not its start, so the band holds; Sedge-Born's world is unchanged too.
    expect(openingFor(pinnedStart(), 't-reach').rolls.find((r) => r.placeholderId === 'ph-coin')?.pinnedValue).toBe('gull');
  });

  it('keeps the roll under a location pin on reroll, like the roll under a trait pin', () => {
    const w = pinnedStart();
    const before = primeOpeningRolls(w, {}, pickFirst);
    const after = rerollOpeningRolls(w, lensAt(w), before, pickLast);
    expect(after.world?.['ph-hair']).toBe('ash');
    expect(after.unique).toEqual({ 'pl-g1': 'shell', 'pl-g2': 'shell' });
  });

  it('draws a fresh value for a placeholder a value pin held, once the reroll moves the pinner off that value', () => {
    const w = world({
      worldOverview: { name: 'Sedge Landing', description: '', systemPrompt: `Town: ${chip('ph-town', 'world', 'pl-t')}.` } as WorldOverview,
      placeholders: [
        { id: 'ph-town', name: 'Town', values: phValues(['Sedge', 'Marrow']) },
        { id: 'ph-region', name: 'Region', values: [
          { id: 'v:North', text: 'North', pins: [{ placeholderId: 'ph-town', value: 'Marrow' }] }, { id: 'v:South', text: 'South' },
        ] },
      ],
    });
    const before = primeOpeningRolls(w, {}, pickFirst);
    expect(buildOpening(w, lensAt(w), before).rolls.find((r) => r.placeholderId === 'ph-town')?.pinnedValue).toBe('Marrow');
    // Region rerolls to South, which pins nothing, so Town's roll is drawn fresh rather than kept from under a pin that is gone.
    const after = rerollOpeningRolls(w, lensAt(w), before, pickLast);
    expect(after.world).toEqual({ 'ph-town': 'Marrow', 'ph-region': 'South' });
  });

  it('rerolls only the unpinned placeholders', () => {
    const w = world();
    const before = primeOpeningRolls(w, {}, pickFirst);
    const after = rerollOpeningRolls(w, lensAt(w, { personaId: null, pickedTraitId: 't-reach' }), before, pickLast);
    // Pinned (ph-hair by the PC, ph-coin by the default) keep their frozen roll underneath the pin…
    expect(after.world?.['ph-hair']).toBe('ash');
    expect(after.world?.['ph-coin']).toBe('gull');
    // …while the unpinned unique placements draw fresh.
    expect(after.unique).toEqual({ 'pl-g1': 'shell', 'pl-g2': 'shell' });
  });
});

describe('the assembled first prompt', () => {
  it('sends the opening cue as the user turn, framed as play frames it', () => {
    const opening = openingFor(world());
    expect(opening.user).toContain(OPENING_SCENE_CUE);
  });

  it('holds an entity where the picked trait’s Routine starts it', () => {
    const stands = (place: string) => [{ id: `s-${place}`, place, weight: 1, schedule: [] }];
    const warden: Entity = {
      id: 'warden', name: 'Tide Warden', kind: 'unique', aiDescription: 'Keeps the tide bell.',
      routines: [
        { id: 'r-reach', name: 'Reach', requires: [{ all: [{ kind: 'trait', id: 't-reach' }] }], starts: stands('harbor') },
        { id: 'r-other', name: 'Other', starts: stands('market') },
      ],
    };
    const w = world({ entities: [...entities, warden] });
    const prompt = (pickedTraitId: string | null) => {
      const { system, user } = openingFor(w, pickedTraitId);
      return `${system}\n${user}`;
    };
    expect(prompt('t-reach')).toContain('Keeps the tide bell.');
    expect(prompt(null)).not.toContain('Keeps the tide bell.');
  });

  it('sends the world’s first drawable opening, chips and all resolved', () => {
    const cue = `You wake with ${chip('ph-hair', 'world', 'pl-h9')} hair and the tide already climbing.`;
    const w = world({
      worldOverview: {
        name: 'Sedge Landing', description: '', author: '', thumbnail: null, bgm: null, systemPrompt: '',
        tags: [],
        openings: [{ id: 'o0', text: 'Benched.', kind: 'action' }, { id: 'o1', text: cue, kind: 'action' }],
        openingWeights: { o0: 0 },
      },
    });
    const opening = openingFor(w);

    expect(opening.user).toContain('You wake with ash hair and the tide already climbing.');
    expect(opening.user).not.toContain(OPENING_SCENE_CUE);
  });

  it('keeps the shipped cue for a world whose openings are blank', () => {
    const ov = (over: Partial<WorldOverview>) =>
      world({ worldOverview: { name: 'W', description: '', systemPrompt: '', ...over } as WorldOverview });
    expect(openingFor(ov({ openings: [{ id: 'o1', text: '   ', kind: 'action' }] })).user).toContain(OPENING_SCENE_CUE);
  });

  it('resolves chips through the active traits’ pins', () => {
    const opening = openingFor(world(), 't-reach');
    expect(opening.system).toContain('Hair: copper.');
    expect(opening.system).toContain('Coin: wren.');
  });

  it('tells the model the descriptor the starting value lands on', () => {
    expect(openingFor(world()).system).toContain('Steady');
  });

  it('runs the real turn-one lore scan: fired entries in, silent ones out', () => {
    const opening = openingFor(world());
    expect(opening.system).toContain('The fen remembers every debt.');
    expect(opening.system).not.toContain('Dragons are long gone.');
  });

  it('totals the whole first prompt', () => {
    const opening = openingFor(world());
    expect(opening.totalTokens).toBe(estimateTokens(opening.system.length + opening.user.length));
    expect(opening.totalTokens).toBeGreaterThan(0);
  });
});

describe('the fresh game’s stage', () => {
  it('opens at the flagged starting location', () => {
    const opening = openingFor(world());
    expect(opening.location?.id).toBe('harbor');
    expect(opening.startCount).toBe(1);
  });

  it('counts the random pool when several locations are flagged', () => {
    const twoStarts = world({ locations: locations.map((l) => ({ ...l, isStarting: true })) });
    expect(openingFor(twoStarts).startCount).toBe(2);
  });

  it('falls back to any location when none is flagged, and says how wide the pool is', () => {
    const noStart = world({ locations: locations.map((l) => ({ ...l, isStarting: false })) });
    const opening = openingFor(noStart);
    expect(opening.location?.id).toBe('harbor');
    expect(opening.startCount).toBe(2);
  });
});

describe('the Entity Name chip on turn one', () => {
  // Tobin's name holds a chip, which resolves before it fills the Entity Name chip.
  const w = () => world({
    worldOverview: { name: 'Sedge Landing', description: '', systemPrompt: '' } as WorldOverview,
    entities: [{
      id: 'e2', name: `${chip('ph-hair', 'world', 'pl-h1')} Tobin`, locations: ['harbor'],
      aiDescription: '{{char}} mends nets.',
      openings: [{ id: 'o-nets', text: '{{char}} nods at {{user}}.', kind: 'action' }],
    }],
  });

  it('names the owner of an entity row', () => {
    expect(openingFor(w()).pool[0].text).toBe('ash Tobin nods at you.');
  });

  it('names each entity in its own text in the first prompt', () => {
    expect(openingFor(w()).system).toContain('ash Tobin mends nets.');
  });
});

describe('the stranger label on turn one', () => {
  const stranger: Entity = { id: 'e-stranger', name: 'Tobin', strangerName: 'the net mender', locations: ['harbor'], aiDescription: 'Mends nets.' };
  const wren: Entity = { id: 'e-wren', name: 'Wren', persona: true, locations: ['market'] };
  const first = (entity: Entity, personaId: string | null) => {
    const w = world({ entities: [entity, wren] });
    // Wren starts at the market on its own; the author picks the harbor, where the stranger stands.
    return buildOpening(w, lensAt(w, { personaId }), primeOpeningRolls(w, {}, pickFirst), { startLocationId: 'harbor' }).system;
  };

  it('prints an unmet stranger under its label in the first prompt', () => {
    expect(first(stranger, 'e-wren')).toMatch(/stranger[ _]name.{0,6}the net mender/);
  });

  it('prints a stranger the persona knows without its label', () => {
    const known = { ...stranger, relationships: [{ targetId: 'e-wren', label: 'kin' }] };
    expect(first(known, 'e-wren')).not.toContain('the net mender');
  });
});

describe('the opening pool', () => {
  const ov = (over: Partial<WorldOverview> = {}) =>
    ({ name: 'Sedge Landing', description: '', systemPrompt: '', ...over }) as WorldOverview;
  // Two starts; Maren waits at the market only, with one row of each kind.
  const pooled = (over: Partial<WorldOverview> = {}) => world({
    worldOverview: ov({
      openings: [
        { id: 'o-bench', text: 'Benched.', kind: 'action' },
        { id: 'o-wake', text: `You wake with ${chip('ph-hair', 'world', 'pl-h9')} hair.`, kind: 'action' },
        { id: 'o-rain', text: 'Rain on the steps.', kind: 'narration' },
      ],
      openingWeights: { 'o-bench': 0, 'o-rain': 3 },
      ...over,
    }),
    locations: locations.map((l) => ({ ...l, isStarting: true })),
    entities: [{
      id: 'e-maren', name: 'Maren', locations: ['market'],
      openings: [{ id: 'o-stall', text: 'Maren waves you over.', kind: 'narration' }],
    }],
  });
  const at = (w: OpeningWorld, startLocationId: string | null, openingKey: string | null = null) =>
    buildOpening(w, lensAt(w), primeOpeningRolls(w, {}, pickFirst), { startLocationId, openingKey });

  it('lists the pool for the chosen start, with each row’s share of it', () => {
    const w = pooled();
    const harbor = at(w, 'harbor');
    expect(harbor.location?.id).toBe('harbor');
    expect(harbor.pool.map((r) => [r.ownerName, r.text, r.kind, r.chance])).toEqual([
      [null, 'You wake with ash hair.', 'action', 25],
      [null, 'Rain on the steps.', 'narration', 75],
    ]);

    const market = at(w, 'market');
    expect(market.location?.id).toBe('market');
    expect(market.pool.map((r) => [r.ownerName, r.chance])).toEqual([[null, 20], [null, 60], ['Maren', 20]]);
  });

  it('draws from the cast the Sample Placement puts at the chosen start', () => {
    const stall = (id: string, name: string, starts: EntityStart[]): Entity => ({
      id, name, kind: 'unique', routines: oneRoutine(starts, []), openings: [{ id: `o-${id}`, text: `${name} is here.`, kind: 'narration' }],
    });
    const w = pooled();
    const sample = world({
      ...w,
      entities: [
        // Begins at the market; a row names the harbor, which its stored list holds but no path reaches.
        { ...stall('e-runner', 'Runner', [{ id: 'r1', place: 'market', weight: 1, schedule: [
          { id: 'r1-day', time: 'allDay', action: { kind: 'stay', place: 'harbor' } },
        ] }]), locations: ['market', 'harbor'] },
        stall('e-urchin', 'Urchin', [{ id: 'u1', place: PLAYER_START, weight: 1, schedule: [] }]),
      ],
    });
    expect(at(sample, 'market').pool.map((r) => r.ownerName)).toEqual([null, null, 'Runner', 'Urchin']);
    expect(at(sample, 'harbor').pool.map((r) => r.ownerName)).toEqual([null, null, 'Urchin']);
  });

  it('renders the user macro as the draw does', () => {
    const w = pooled({ openings: [{ id: 'o-greet', text: '{{user}} steps off the boat.', kind: 'narration' }] });
    expect(at(w, 'harbor').opening.text).toBe('You steps off the boat.');
  });

  it('offers every start a new game may begin in', () => {
    expect(at(pooled(), null).starts).toEqual([
      { id: 'harbor', name: 'Harbor Steps', closed: null }, { id: 'market', name: 'The Long Market', closed: null },
    ]);
  });

  it('shows the first drawable row by default', () => {
    const opening = at(pooled(), 'harbor');
    expect(opening.selectedKey).toBe(opening.pool[0].key);
    expect(opening.opening).toEqual({ kind: 'action', text: 'You wake with ash hair.' });
    expect(opening.user).toContain('You wake with ash hair.');
  });

  it('falls back to the first row when the chosen one is not in this start’s pool', () => {
    const w = pooled();
    const stall = at(w, 'market').pool[2].key;
    expect(at(w, 'harbor', stall).selectedKey).toBe(at(w, 'harbor').pool[0].key);
  });

  it('shows an Opening Narration as page one, with no narration prompt', () => {
    const w = pooled();
    const stall = at(w, 'market').pool[2].key;
    const opening = at(w, 'market', stall);
    expect(opening.opening).toEqual({ kind: 'narration', text: 'Maren waves you over.' });
    expect(opening.system).toBe('');
    expect(opening.user).toBe('');
    expect(opening.totalTokens).toBe(0);
  });

  it('assembles the turn-one prompt for a chosen Opening Action', () => {
    const w = pooled();
    const wake = at(w, 'harbor').pool[0].key;
    const opening = at(w, 'harbor', wake);
    expect(opening.opening.kind).toBe('action');
    expect(opening.user).toContain('You wake with ash hair.');
    expect(opening.system).not.toBe('');
  });

  it('shows the default Opening Action for an empty pool', () => {
    const opening = at(pooled({ openings: [], openingWeights: undefined }), 'harbor');
    expect(opening.pool).toEqual([]);
    expect(opening.opening).toEqual({ kind: 'action', text: OPENING_SCENE_CUE });
  });
});

describe('safety', () => {
  it('never edits the world', () => {
    const w = world();
    const snapshot = JSON.stringify(w);
    const rolls = primeOpeningRolls(w, {}, pickFirst);
    buildOpening(w, lensAt(w, { personaId: null, pickedTraitId: 't-reach' }), rolls);
    rerollOpeningRolls(w, lensAt(w, { personaId: null, pickedTraitId: 't-reach' }), rolls, pickLast);
    expect(JSON.stringify(w)).toBe(snapshot);
  });

  it('survives a malformed world', () => {
    const bare = {} as OpeningWorld;
    expect(() => buildOpening(bare, buildLens(bare, { personaId: null, pickedTraitId: null, locationId: null }), {})).not.toThrow();
  });

  it('has an empty shape for the closed tab', () => {
    expect(EMPTY_OPENING.stats).toEqual([]);
    expect(EMPTY_OPENING.totalTokens).toBe(0);
  });
});

describe('opening display of nested chips', () => {
  // A wildcard whose first value is a chip of Hair Color: the roll that lands on it draws the hair beneath.
  const nested = (): OpeningWorld => world({
    worldOverview: {
      name: 'Sedge Landing', description: '',
      systemPrompt: `Look: ${chip('ph-look', 'world', 'pl-l1')}. Hair: ${chip('ph-hair', 'world', 'pl-h1')}.`,
    } as WorldOverview,
    placeholders: [
      { id: 'ph-hair', name: 'Hair Color', values: phValues(['ash', 'copper', 'jet']) },
      { id: 'ph-look', name: 'Look', values: phValues([chip('ph-hair', 'world', 'v-1'), 'bald', `bald as ${chip('ph-hair', 'world', 'v-2')}`]) },
    ],
    entities: [],
  });

  it('shows a drawn value resolved, never as the token it stores', () => {
    const look = openingFor(nested()).rolls.find((r) => r.placeholderId === 'ph-look');
    expect(look?.worldValue).toBe('ash');
  });

  it('labels an un-drawn reference option by the placeholder it names, marked as a reference', () => {
    const look = openingFor(nested()).rolls.find((r) => r.placeholderId === 'ph-look');
    expect(look?.chances.map((c) => ({ ...c, chance: Math.round(c.chance) }))).toEqual([
      { value: 'Hair Color', chance: 33, reference: 'ph-hair' },
      { value: 'bald', chance: 33 },
      { value: 'bald as {ash|copper|jet}', chance: 33 },
    ]);
  });

  it('resolves a pinned value and a trait’s pin line through the same rolls', () => {
    const w = nested();
    w.traits = [{
      id: 't-look', name: 'Looker', isDefault: true, modifiers: [],
      placeholderPins: [{ placeholderId: 'ph-look', value: `${chip('ph-hair', 'world', 'v-3')} tresses` }],
    }];
    const opening = openingFor(w);
    expect(opening.rolls.find((r) => r.placeholderId === 'ph-look')?.pinnedValue).toBe('ash tresses');
    expect(opening.traits[0].pins).toEqual([{ placeholder: 'Look', value: 'ash tresses' }]);
  });
});

describe('a pin carrying a Unique chip', () => {
  // ph-coin is placed in the system prompt; the default trait pins it to text carrying a Unique chip of
  // ph-gift, a placement no world text holds. That chip is read on every render the pin shows.
  const pinned = (): OpeningWorld => world({
    entities: [entities[0]],
    traits: [{
      id: 't-charm', name: 'Charmed', isDefault: true, modifiers: [],
      placeholderPins: [{ placeholderId: 'ph-coin', value: `${chip('ph-gift', 'unique', 'pin-u1')} charm` }],
    }],
  });

  it('primes the chip, so every read of the instrument shows the same pinned text', () => {
    const w = pinned();
    const rolls = primeOpeningRolls(w, {}, pickFirst);
    expect(rolls.unique?.['pin-u1']).toBe('knife');
    for (let i = 0; i < 20; i++) {
      expect(buildOpening(w, lensAt(w), rolls).traits[0].pins)
        .toEqual([{ placeholder: 'Coin Bird', value: 'knife charm' }]);
    }
  });

  it('rerolls the chip with the other unpinned wildcards', () => {
    const w = pinned();
    const after = rerollOpeningRolls(w, lensAt(w), primeOpeningRolls(w, {}, pickFirst), pickLast);
    expect(after.unique?.['pin-u1']).toBe('shell');
    expect(buildOpening(w, lensAt(w), after).traits[0].pins).toEqual([{ placeholder: 'Coin Bird', value: 'shell charm' }]);
  });

  it('keeps the chip’s frozen roll across a reroll while a second trait pins its placeholder', () => {
    const w = pinned();
    w.traits = [...w.traits!, {
      id: 't-gift', name: 'Gifted', isDefault: true, modifiers: [],
      placeholderPins: [{ placeholderId: 'ph-gift', value: 'coin' }],
    }];
    const before = primeOpeningRolls(w, {}, pickFirst);
    expect(before.unique?.['pin-u1']).toBe('knife');
    // Masked by the Gifted pin, so the reroll leaves it alone — the value the pin hides is not lost.
    expect(rerollOpeningRolls(w, lensAt(w), before, pickLast).unique?.['pin-u1']).toBe('knife');
  });
});

describe('a blueprint chip in the PC’s trait text', () => {
  const garb = { id: 'garb', name: 'Garb', values: phValues(['tabard', 'robe']) };
  // The Custom Persona entity's copy rewords tabard.
  const newcomer: Entity = {
    id: 'cp', name: 'Newcomer', customPersona: true,
    placeholders: [{
      id: 'cp-garb', name: 'Garb', values: [], blueprintId: 'garb',
      valueOverrides: { [phValueId('tabard')]: { text: { value: 'rags', blueprint: 'tabard' } } },
    }],
  };
  const garbed = () => {
    const w = world();
    return world({
      traits: traits.map((t) => (t.id === 't-sedge' ? { ...t, name: `${chip('garb', 'world', 'pl-garb')} Sedge-Born` } : t)),
      entities: [...entities, newcomer],
      placeholders: [...w.placeholders!, garb],
    });
  };

  it('primes the player’s copy as Enter World does, beside the blueprint', () => {
    const rolls = primeOpeningRolls(garbed(), {}, pickFirst);
    expect(rolls.world?.['cp-garb']).toBe('rags');
    expect(rolls.world?.garb).toBe('tabard');
  });

  it('reads a cast entity’s linked trait through that entity’s own copy', () => {
    const vow: Trait = { id: 't-vow', name: 'Vow', groupId: 'g-bp', isDefault: true, modifiers: [], aiDescription: `Wears ${chip('garb', 'world', 'pl-vow')}.` };
    const maren: Entity = {
      ...entities[0],
      placeholders: [{
        id: 'maren-garb', name: 'Garb', values: [], blueprintId: 'garb',
        valueOverrides: { [phValueId('tabard')]: { text: { value: 'mail', blueprint: 'tabard' } }, [phValueId('robe')]: { removed: true } },
      }],
      traitLinks: [{ id: 'l-vow', originalId: 't-vow', kind: 'trait', originalName: 'Vow', groupId: null }],
    };
    const w = garbed();
    const linked = world({
      ...w, traits: [...w.traits, vow], traitGroups: [...groups, { id: 'g-bp', name: 'Blueprints', parentId: null, system: 'blueprints' }],
      entities: [maren, entities[1], newcomer],
    });
    expect(openingFor(linked).system).toContain('Wears mail.');
  });

  it('names the PC’s traits through the player’s copy', () => {
    const opening = openingFor(garbed(), 't-sedge');
    expect(opening.traits.find((t) => t.id === 't-sedge')?.name).toBe('{rags|robe} Sedge-Born');
  });
});

describe('the persona pick', () => {
  const ov = { name: 'Sedge Landing', description: '', systemPrompt: '' } as WorldOverview;
  const row = (id: string, text: string, self?: boolean) => ({ id, text, kind: 'narration' as const, ...(self ? { self } : {}) });
  // Wren and Sable are personas; Wren has Self rows. The Custom Persona entity carries its own. Maren waits at the harbor.
  const cast = (): Entity[] => [
    { id: 'e-maren', name: 'Maren', locations: ['harbor'], openings: [row('o-maren', 'Maren waves.')] },
    {
      id: 'e-wren', name: 'Wren', persona: true,
      openings: [row('o-wren', 'You are Wren.', true), row('o-wren-other', 'Wren waves.')],
    },
    { id: 'e-sable', name: 'Sable', persona: true, openings: [row('o-sable', 'Sable waves.')] },
  ];
  const custom = (): Entity => ({
    id: 'e-custom', name: 'Newcomer', customPersona: true, personaOnly: true,
    openings: [row('o-custom', 'You arrive as yourself.', true)],
  });
  const staged = (over: Partial<OpeningWorld> = {}) => world({
    worldOverview: { ...ov, openings: [row('o-world', 'The fen wakes.')] },
    locations: [
      { ...locations[0], openings: [row('o-harbor', 'Gulls over the steps.')] },
      { ...locations[1], isStarting: true, openings: [row('o-market', 'Stalls open.')] },
    ],
    entities: cast(),
    ...over,
  });
  const at = (w: OpeningWorld, { personaId = null, ...choice }: OpeningChoice & { personaId?: string | null }) =>
    buildOpening(w, lensAt(w, { personaId }), primeOpeningRolls(w, {}, pickFirst), { startLocationId: 'harbor', ...choice });
  const texts = (o: ReturnType<typeof at>) => o.pool.map((r) => r.text);

  it('replaces the pool with the persona’s Self rows, owned by the persona', () => {
    const opening = at(staged(), { personaId: 'e-wren' });
    expect(opening.pool.map((r) => [r.ownerName, r.text, r.self, r.chance])).toEqual([['Wren', 'You are Wren.', true, 100]]);
    expect(opening.opening).toEqual({ kind: 'narration', text: 'You are Wren.' });
  });

  it('falls through to the location pool for a persona with no Self rows', () => {
    expect(texts(at(staged(), { personaId: 'e-sable' }))).toEqual(['The fen wakes.', 'Gulls over the steps.', 'Maren waves.']);
  });

  it('draws the Custom Persona entity’s Self rows under None', () => {
    const w = staged({ entities: [...cast(), custom()] });
    const opening = at(w, {});
    expect(opening.pool.map((r) => [r.ownerName, r.text, r.self])).toEqual([['Newcomer', 'You arrive as yourself.', true]]);
    expect(at(w, { personaId: null }).pool).toEqual(opening.pool);
  });

  it('keeps a persona’s own Self rows over the Custom Persona entity’s', () => {
    const w = staged({ entities: [...cast(), custom()] });
    expect(texts(at(w, { personaId: 'e-wren' }))).toEqual(['You are Wren.']);
  });

  it('starts under None at the Custom Persona’s own start place, not the pool’s first', () => {
    // Harbor is the flagged first location; the Custom Persona lists the unflagged market.
    const w = staged({
      locations: [
        { ...locations[0], isStarting: true, openings: [row('o-harbor', 'Gulls over the steps.')] },
        { ...locations[1], isStarting: false, openings: [row('o-market', 'Stalls open.')] },
      ],
      entities: [...cast(), { ...custom(), openings: [], locations: ['market'] }],
    });
    const opening = at(w, { startLocationId: undefined });
    expect(opening.pool.map((r) => r.locationName)).toContain('The Long Market');
    expect(opening.pool.map((r) => r.locationName)).not.toContain('Harbor Steps');
  });

  it('adds the location’s rows at the picked start and not at another', () => {
    const w = staged();
    const harbor = at(w, { startLocationId: 'harbor' }).pool;
    expect(harbor.map((r) => [r.locationName, r.text])).toEqual([
      [null, 'The fen wakes.'], ['Harbor Steps', 'Gulls over the steps.'], [null, 'Maren waves.'],
    ]);
    const market = at(w, { startLocationId: 'market' }).pool;
    expect(market.map((r) => [r.locationName, r.text])).toEqual([[null, 'The fen wakes.'], ['The Long Market', 'Stalls open.']]);
  });

  it('never joins location rows to a persona’s Self pool', () => {
    expect(texts(at(staged(), { personaId: 'e-wren', startLocationId: 'market' }))).toEqual(['You are Wren.']);
  });

  it('names the lens persona', () => {
    expect(at(staged({ entities: [...cast(), custom()] }), { personaId: 'e-sable' }).personaName).toBe('Sable');
  });

  it('adds the persona’s own locations to the start pool and starts on the first it finds', () => {
    const entities = cast().map((e) => (e.id === 'e-wren' ? { ...e, locations: ['harbor', 'market'] } : e));
    const w = staged({ entities, locations: locations.map((l) => ({ ...l, isStarting: l.id === 'market' })) });
    const opening = buildOpening(w, lensAt(w, { personaId: 'e-wren' }), primeOpeningRolls(w, {}, pickFirst));
    expect(opening.starts.map((s) => s.id)).toEqual(['harbor', 'market']);
    expect(opening.location?.id).toBe('market');
  });

  it('reads a pick that names no persona as None', () => {
    const w = staged({ entities: [...cast(), custom()] });
    const opening = at(w, { personaId: 'e-gone' });
    expect(buildLens(w, { personaId: 'e-gone', locationId: null }).persona).toBeNull();
    expect(texts(opening)).toEqual(['You arrive as yourself.']);
  });

  it('names the persona as the Entity Name of its own row', () => {
    const w = staged({ entities: [{ ...cast()[1], openings: [row('o-wren', '{{char}} steps ashore.', true)] }] });
    expect(at(w, { personaId: 'e-wren' }).opening.text).toBe('Wren steps ashore.');
  });

  it('names the persona as the Persona Name of its own row', () => {
    const w = staged({ entities: [{ ...cast()[1], openings: [row('o-wren', '{{user}} steps ashore.', true)] }] });
    expect(at(w, { personaId: 'e-wren' }).opening.text).toBe('Wren steps ashore.');
  });

  it('names the Custom Persona entity as the Persona Name under None', () => {
    const w = staged({ entities: [{ ...custom(), openings: [row('o-custom', '{{user}} arrives.', true)] }] });
    expect(at(w, {}).opening.text).toBe('Newcomer arrives.');
  });

  it('reads the Persona Name as "you" when the world has no persona to play', () => {
    const w = staged({ worldOverview: { ...ov, openings: [row('o-world', '{{user}} wake.')] } });
    expect(at(w, {}).opening.text).toBe('You wake.');
  });

  // The Bench reads the pool play draws from: every row a sweep of new-game draws can land on is a row
  // the Bench lists, and no other. Row texts are unique and weights equal, so text names a row and the
  // sweep reaches every one.
  it.each([
    ['a persona with Self rows', { source: 'world', entityId: 'e-wren' } as const, 'e-wren'],
    ['a persona with none', { source: 'world', entityId: 'e-sable' } as const, 'e-sable'],
    ['None', { source: 'none' } as const, null],
  ])('lists exactly what play draws for %s', (_label, ref, personaId) => {
    const w = staged({ entities: [...cast(), custom()] });
    for (const start of ['harbor', 'market']) {
      const drawn = new Set<string>();
      for (let i = 0; i < 50; i++) {
        drawn.add(drawNewGameOpening({
          placesOf: AS_LISTED,
          pick: { ref }, worldEntities: w.entities ?? [], overview: w.worldOverview, locations: w.locations,
          startingLocationId: start, picked: [], random: () => i / 50,
        }).draw.opening.text);
      }
      expect(new Set(texts(at(w, { personaId, startLocationId: start })))).toEqual(drawn);
    }
  });
});

describe('entity stats at game start', () => {
  const ov = { name: 'Sedge Landing', description: '', systemPrompt: '' } as WorldOverview;
  const stat = (id: string, over: Partial<Stat> = {}): Stat => ({
    id, name: id, type: 'number', description: '', min: 0, max: 100, value: 20, regen: 0, descriptors: [], thresholdUnit: 'raw', ...over,
  });
  // Trust runs 0..100 from 20 with +1 regen and two raw bands: Wary up to 30, Warm up to 150.
  const trust = stat('s-trust', {
    name: 'Trust', regen: 1,
    descriptors: [{ id: 'b1', threshold: 30, description: 'Wary' }, { id: 'b2', threshold: 150, description: 'Warm' }],
  });
  // Hardy is a default owned trait: it raises Trust's max, start and regen. Stoic is optional, so a fresh game skips it.
  const hardy: Trait = {
    id: 't-hardy', name: 'Hardy', isDefault: true,
    modifiers: [{ id: 'r0', kind: 'stat', statId: 's-trust', facet: 'max', amount: 50 }, { id: 'r1', kind: 'stat', statId: 's-trust', facet: 'value', amount: 15 }, { id: 'r2', kind: 'stat', statId: 's-trust', facet: 'regen', amount: 2 }],
  };
  const stoic: Trait = { id: 't-stoic', name: 'Stoic', modifiers: [{ id: 'r0', kind: 'stat', statId: 's-trust', facet: 'value', amount: 40 }] };
  // Calm is a default owned trait that Nerve's Enabled gate reads on its holder.
  const calm: Trait = { id: 't-calm', name: 'Calm', isDefault: true, modifiers: [] };

  const maren = (over: Partial<Entity> = {}): Entity => ({
    id: 'e1', name: 'Maren', locations: ['harbor'],
    stats: [trust], traits: [hardy, stoic], ...over,
  });
  const staged = (entities: Entity[], rest: Partial<OpeningWorld> = {}) => world({ worldOverview: ov, entities, ...rest });
  const marenOf = (w: OpeningWorld) => openingFor(w).entityStats.find((e) => e.id === 'e1');

  it('lists each entity that owns stats, with starting value, derived bounds, regen and band', () => {
    const w = staged([maren({ traits: [] }), { id: 'e2', name: 'Tobin', locations: ['harbor'] }]);
    const opening = openingFor(w);
    expect(opening.entityStats.map((e) => e.name)).toEqual(['Maren']);
    expect(opening.entityStats[0].stats).toEqual([expect.objectContaining({
      id: 's-trust', name: 'Trust', value: 20, min: 0, max: 100, regen: 1, descriptor: 'Wary', uncovered: false,
    })]);
  });

  it('applies the entity’s default traits to its derived bounds, start, regen and band', () => {
    const [row] = marenOf(staged([maren()]))!.stats;
    expect(row).toMatchObject({ value: 35, min: 0, max: 150, regen: 3, traitShift: 15, descriptor: 'Warm' });
  });

  it('gates a default trait on the entity’s own stat at its authored start, as Enter World does', () => {
    const gatedOn = (value: number) => maren({ traits: [{ ...hardy, requires: [{ all: [{ kind: 'stat', id: 's-trust', operator: '>=', value, unit: 'raw' }] }] }] });
    expect(marenOf(staged([gatedOn(20)]))!.stats[0]).toMatchObject({ value: 35, max: 150 });
    expect(marenOf(staged([gatedOn(25)]))!.stats[0]).toMatchObject({ value: 20, max: 100 });
  });

  it('gates a default trait on a World Option at the lens’s pick, else the default (Q25)', () => {
    const lit: WorldOption = { id: 'lit', name: 'Lanterns Lit', type: 'boolean', shownToPlayer: false, midGame: false, default: false };
    const w = staged([maren({ traits: [{ ...hardy, requires: [{ all: [{ kind: 'option', id: 'lit' }] }] }] })], { options: [lit] });
    const trustWith = (optionValues?: WorldOptionValues) =>
      buildOpening(w, lensAt(w, optionValues ? { optionValues } : {}), primeOpeningRolls(w, {}, pickFirst)).entityStats[0].stats[0];
    expect(trustWith()).toMatchObject({ value: 20, max: 100 });
    expect(trustWith({ lit: true })).toMatchObject({ value: 35, max: 150 });
    expect(trustWith({ lit: false })).toMatchObject({ value: 20, max: 100 });
  });

  it('leaves out a trait a fresh game does not pick', () => {
    const [row] = marenOf(staged([maren({ traits: [stoic] })]))!.stats;
    expect(row).toMatchObject({ value: 20, max: 100, traitShift: 0 });
  });

  it('moves a global stat through an entity’s default global row, as play opens it (ticket 02 persona ruling)', () => {
    const lucky: Trait = { id: 't-lucky', name: 'Lucky', isDefault: true, modifiers: [{ id: 'r0', kind: 'stat', statId: 's-luck', facet: 'value', amount: 3 }] };
    const luckOf = (opening: ReturnType<typeof openingFor>) => opening.stats.find((s) => s.id === 's-luck')!.value;
    const base = luckOf(openingFor(staged([maren({ traits: [] })])));
    expect(luckOf(openingFor(staged([maren({ traits: [lucky] })])))).toBe(base + 3);
    const wren = staged([maren({ id: 'e-wren', name: 'Wren', persona: true, personaOnly: true, traits: [lucky] })]);
    expect(luckOf(atPersona(wren, 'e-wren'))).toBe(base + 3);
  });

  it('never lets an entity’s trait move the player’s stats', () => {
    const base = openingFor(staged([maren({ traits: [] })])).stats;
    const withTrait = openingFor(staged([maren()])).stats;
    expect(withTrait).toEqual(base);
  });

  it('keeps one entity’s stats apart from another’s, even for a shared stat id', () => {
    const tobin: Entity = { id: 'e2', name: 'Tobin', locations: ['harbor'], stats: [trust] };
    const opening = openingFor(staged([maren(), tobin]));
    const value = (id: string) => opening.entityStats.find((e) => e.id === id)!.stats[0].value;
    expect([value('e1'), value('e2')]).toEqual([35, 20]);
  });

  it('switches an entity stat on through its own trait, and names a stat that stays off', () => {
    const nerve = stat('s-own-nerve', { name: 'Nerve', enabledWhen: [{ all: [{ kind: 'trait', id: 't-calm' }] }] });
    const on = marenOf(staged([maren({ stats: [trust, nerve], traits: [calm] })]))!;
    expect(on.stats.map((s) => s.name)).toEqual(['Trust', 'Nerve']);
    expect(on.disabledStats).toEqual([]);
    const off = marenOf(staged([maren({ stats: [trust, nerve], traits: [] })]))!;
    expect(off.stats.map((s) => s.name)).toEqual(['Trust']);
    expect(off.disabledStats).toEqual(['Nerve']);
  });

  // Maren links Resolve, a Blueprint stat the world keeps in its Blueprints group.
  const linking = (traits?: Trait[]) => staged([maren({
    stats: undefined, traits,
    statLinks: [{ id: 'l1', originalId: 's-resolve', kind: 'stat', originalName: 'Resolve', groupId: null, order: 0 }],
  })], {
    stats: [...stats, stat('s-resolve', { name: 'Resolve', value: 40, max: 80, groupId: 'sg-bp' })],
    statGroups: [{ id: 'sg-bp', name: 'Blueprints', parentId: null, system: 'blueprints' }],
  });

  it('reads a linked Blueprint stat as the entity’s own, and keeps Blueprints off the player', () => {
    const opening = openingFor(linking());
    expect(opening.entityStats[0].stats).toEqual([expect.objectContaining({ id: 's-resolve', name: 'Resolve', value: 40, max: 80 })]);
    expect(opening.stats.map((s) => s.id)).not.toContain('s-resolve');
  });

  it('moves a linked stat with a trait change that names its Blueprint', () => {
    const boost: Trait = { id: 't-boost', name: 'Boost', isDefault: true, modifiers: [{ id: 'r0', kind: 'stat', statId: 's-resolve', facet: 'max', amount: 20 }] };
    expect(openingFor(linking([boost])).entityStats[0].stats[0]).toMatchObject({ id: 's-resolve', max: 100 });
  });

  it('shows the bands’ coverage gap for an entity stat as it does for a player stat', () => {
    const doomed = stat('s-doom2', { name: 'Doom', value: 80, descriptors: [{ id: 'd', threshold: 20, description: 'Faint' }] });
    const [row] = marenOf(staged([maren({ stats: [doomed], traits: [] })]))!.stats;
    expect(row).toMatchObject({ descriptor: null, uncovered: true });
  });

  // Play seeds every authored entity but runs only the cast and the player's own entity.
  const only = () => maren({ persona: true, personaOnly: true });
  const custom = () => maren({ id: 'e-custom', name: 'Newcomer', customPersona: true, personaOnly: true });
  const atPersona = (w: OpeningWorld, personaId: string | null) =>
    buildOpening(w, lensAt(w, { personaId }), primeOpeningRolls(w, {}, pickFirst));

  it('leaves out a persona-only entity while nobody plays it', () => {
    expect(openingFor(staged([only()])).entityStats).toEqual([]);
  });

  it('lists a persona-only entity once its persona is picked, with its own traits applied', () => {
    const [row] = atPersona(staged([only()]), 'e1').entityStats;
    expect(row).toMatchObject({ id: 'e1' });
    expect(row.stats[0]).toMatchObject({ value: 35, max: 150 });
  });

  it('lists the Custom Persona entity’s stats under None, and drops them once a world persona is picked', () => {
    const w = staged([custom(), maren({ id: 'e-wren', name: 'Wren', persona: true, traits: [] })]);
    // Wren is not persona-only, so she is in the cast under None and plays herself under her pick.
    expect(openingFor(w).entityStats.map((e) => e.id)).toEqual(['e-custom', 'e-wren']);
    expect(atPersona(w, 'e-wren').entityStats.map((e) => e.id)).toEqual(['e-wren']);
  });

  it('applies a persona trait picked as the lens PC to the persona’s own stats (Q33)', () => {
    const knight: Trait = { id: 't-knight', name: 'Knight', groupId: 'cg', modifiers: [{ id: 'r0', kind: 'stat', statId: 's-trust', facet: 'value', amount: 5 }] };
    const scout: Trait = { id: 't-scout', name: 'Scout', groupId: 'cg', modifiers: [] };
    const w = staged([maren({
      id: 'e-custom', name: 'Newcomer', customPersona: true, stats: [trust], traits: [knight, scout],
      traitGroups: [{ id: 'cg', name: 'Class', parentId: null, maxPicks: 1 }],
    })]);
    const trustOf = (pc: string) => openingFor(w, pc).entityStats.find((e) => e.id === 'e-custom')!.stats[0].value;
    expect([trustOf('t-knight'), trustOf('t-scout')]).toEqual([25, 20]);
  });

  it('names the entity through the active pins, as the rest of the instrument does', () => {
    const w = staged([maren({ name: chip('ph-hair', 'world', 'pl-e1') })]);
    const opening = buildOpening(w, lensAt(w, { personaId: null, pickedTraitId: 't-reach' }), primeOpeningRolls(w, {}, pickFirst));
    expect(opening.entityStats[0].name).toBe('copper');
  });

  it('never edits the world', () => {
    const w = staged([maren()]);
    const snapshot = JSON.stringify(w);
    openingFor(w);
    expect(JSON.stringify(w)).toBe(snapshot);
  });

  it('has none for the closed tab', () => {
    expect(EMPTY_OPENING.entityStats).toEqual([]);
  });
});

describe('the start list', () => {
  const sworn: Condition = { kind: 'trait', id: 't-sworn' };
  const requirements = (condition: Condition) => [{ all: [condition] }];
  const oath: Trait = { id: 't-sworn', name: 'Sworn', modifiers: [] };
  const flag = (id: string, over: Partial<GameLocation> = {}): GameLocation => ({ id, name: id, isStarting: true, ...over });
  const spot = (id: string, over: Partial<GameLocation> = {}): GameLocation => ({ id, name: id, ...over });
  const starts = (places: GameLocation[], choice: OpeningChoice = {}, over: Partial<OpeningWorld> = {}, lens: Partial<LensState> = {}) => {
    const w = world({ locations: places, entities: [], traits: [oath], traitGroups: [], stats: [], ...over });
    const opening = buildOpening(w, lensAt(w, lens), {}, choice);
    return { opening, rows: opening.starts.map((s) => [s.id, s.closed]), at: opening.location?.id };
  };

  it('closes an off or locked start with the failed Condition, hidden ones included, never the Locked text', () => {
    // A player never sees a Condition on a Hidden trait; its own gate keeps this one off.
    const veil: Trait = { id: 't-veil', name: 'Veil', mode: 'hidden', requires: requirements(sworn), modifiers: [] };
    const veiled: Condition = { kind: 'trait', id: 't-veil' };
    const list = starts([
      flag('harbor'),
      flag('locked', { unlockedWhen: requirements(veiled), lockedText: 'No entry.' }),
      flag('off', { enabledWhen: requirements(veiled) }),
    ], {}, { traits: [oath, veil] });
    expect(list.rows).toEqual([['harbor', null], ['locked', 'Requires: Veil is active.'], ['off', 'Requires: Veil is active.']]);
    expect(list.opening.startCount).toBe(1);
  });

  it('names only the Conditions that fail', () => {
    const list = starts(
      [flag('harbor'), flag('vault', { unlockedWhen: [{ all: [sworn, { kind: 'trait', id: 't-held' }] }] })],
      {}, { traits: [oath, { id: 't-held', name: 'Held', isDefault: true, modifiers: [] }] },
    );
    expect(list.rows).toEqual([['harbor', null], ['vault', 'Requires: Sworn is active.']]);
  });

  it('opens on the persona’s later own start when its first one is closed', () => {
    const persona: Entity = {
      id: 'scout', name: 'Scout', persona: true, kind: 'unique',
      routines: oneRoutine([
        { id: 'a', place: 'loft', weight: 1, schedule: [] }, { id: 'b', place: 'attic', weight: 1, schedule: [] },
      ]),
    };
    const list = starts(
      [flag('harbor'), spot('loft', { enabledWhen: requirements(sworn) }), spot('attic')], {}, { entities: [persona] }, { personaId: 'scout' },
    );
    expect(list.at).toBe('attic');
  });

  it('names the parent that closes a start', () => {
    const list = starts([flag('harbor'), spot('Keep', { unlockedWhen: requirements(sworn) }), flag('vault', { parentId: 'Keep' })]);
    expect(list.rows).toEqual([['harbor', null], ['vault', 'Parent location Keep requires: Sworn is active.']]);
  });

  it('gives the off reason over the lock, and the start’s own gate over its parent’s', () => {
    const night: Condition = { kind: 'time', dayparts: ['night'] };
    const rain: Condition = { kind: 'weather', kinds: ['rain'] };
    const list = starts([
      flag('harbor'),
      spot('Keep', { enabledWhen: requirements(night) }),
      flag('under', { parentId: 'Keep', unlockedWhen: requirements(sworn) }),
      flag('both', { parentId: 'Keep', enabledWhen: requirements(rain) }),
    ]);
    expect(list.opening.starts[1].closed).toMatch(/^Parent location Keep requires: .*[Nn]ight/);
    expect(list.opening.starts[2].closed).toMatch(/^Requires: .*[Rr]ain/);
  });

  it('lists only the persona’s own start when none is flagged', () => {
    const persona: Entity = {
      id: 'scout', name: 'Scout', persona: true, kind: 'unique',
      routines: oneRoutine([{ id: 'r', place: 'loft', weight: 1, schedule: [] }]),
    };
    const list = starts([spot('harbor'), spot('loft')], {}, { entities: [persona] }, { personaId: 'scout' });
    expect(list.rows).toEqual([['loft', null]]);
    expect(list.at).toBe('loft');
  });

  it('lists every location when none is flagged and there is no own start', () => {
    const list = starts([spot('harbor'), spot('loft'), spot('vault', { unlockedWhen: requirements(sworn) })]);
    expect(list.rows).toEqual([['harbor', null], ['loft', null], ['vault', 'Requires: Sworn is active.']]);
    expect(list.opening.startCount).toBe(2);
  });

  it('opens on the first usable start when the persona’s own is closed', () => {
    const persona: Entity = {
      id: 'scout', name: 'Scout', persona: true, kind: 'unique',
      routines: oneRoutine([{ id: 'r', place: 'loft', weight: 1, schedule: [] }]),
    };
    const list = starts(
      [flag('harbor'), spot('loft', { enabledWhen: requirements(sworn) })], {}, { entities: [persona] }, { personaId: 'scout' },
    );
    expect(list.at).toBe('harbor');
    expect(list.opening.startCount).toBe(1);
  });

  it('adds the first open location in tree order when every listed start is closed', () => {
    const list = starts([
      spot('cellar', { parentId: 'yard' }), spot('hall'), spot('yard'), flag('vault', { unlockedWhen: requirements(sworn) }),
    ]);
    expect(list.rows).toEqual([['hall', null], ['vault', 'Requires: Sworn is active.']]);
    expect(list.at).toBe('hall');
    expect(list.opening.startCount).toBe(1);
  });

  it('adds every open location when none is flagged and the persona’s own start is closed', () => {
    const persona: Entity = {
      id: 'scout', name: 'Scout', persona: true, kind: 'unique',
      routines: oneRoutine([{ id: 'r', place: 'vault', weight: 1, schedule: [] }]),
    };
    const list = starts(
      [spot('harbor'), spot('loft'), spot('vault', { unlockedWhen: requirements(sworn) })], {}, { entities: [persona] }, { personaId: 'scout' },
    );
    expect(list.rows).toEqual([['harbor', null], ['loft', null], ['vault', 'Requires: Sworn is active.']]);
    expect(list.opening.startCount).toBe(2);
  });

  it('keeps every start the game draws from usable when no location is open', () => {
    const list = starts([flag('a', { unlockedWhen: requirements(sworn) }), flag('b', { enabledWhen: requirements(sworn) })]);
    expect(list.rows).toEqual([['a', null], ['b', null]]);
  });

  it('follows the game to the starts it falls back to when every listed start is closed', () => {
    const draws = Array.from({ length: 6 }, (_, i) => (i + 0.5) / 6);
    const parents: Record<string, string> = { cellar: 'yard' };
    const ids = ['cellar', 'hall', 'yard'];
    let compared = 0;
    for (let bits = 0; bits < 64; bits++) {
      const gated = ids.filter((_, i) => bits & (1 << i));
      const flagged = ids.filter((_, i) => bits & (8 << i));
      const isOpen = (id: string) => !gated.includes(id) && !gated.includes(parents[id]);
      const places = ids.map((id) => spot(id, {
        parentId: parents[id], isStarting: flagged.includes(id), ...(gated.includes(id) && { unlockedWhen: requirements(sworn) }),
      }));
      for (const own of [null, ...ids]) {
        const offered = own ? [...flagged, own] : flagged.length ? flagged : ids;
        if (offered.some(isOpen)) continue;
        const scout = { id: 'scout', name: 'Scout', persona: true, kind: 'unique',
          routines: oneRoutine([{ id: 'r', place: own ?? '', weight: 1, schedule: [] }]) } satisfies Entity;
        const list = starts(places, {}, { entities: own ? [scout] : [] }, { personaId: own && 'scout' });
        const usable = list.rows.filter(([, closed]) => closed === null).map(([id]) => id);
        const drawn = new Set(draws.map((r) => startingLocationIn(places, isOpen, null, () => r)?.id));
        expect({ gated, flagged, own, usable: usable.sort() }).toEqual({ gated, flagged, own, usable: [...drawn].sort() });
        compared++;
      }
    }
    expect(compared).toBe(103);
  });

  it('leaves a pick that is closed, and returns to it when a lens Option opens it', () => {
    const places = [flag('harbor'), flag('vault', { enabledWhen: requirements({ kind: 'option', id: 'gate' }) })];
    const options: WorldOption[] = [{ id: 'gate', name: 'Gate', type: 'boolean', default: false, shownToPlayer: true, midGame: false }];
    const pick = { startLocationId: 'vault' };
    expect(starts(places, pick, { options }).at).toBe('harbor');
    const open = starts(places, pick, { options }, { optionValues: { gate: true } });
    expect(open.at).toBe('vault');
    expect(open.opening.startCount).toBe(2);
  });
});

describe('the opening Rolls over every Chip Field', () => {
  const shared = chipFieldWorld();
  const rows = [...shared.texts, ...shared.pinTexts, ...shared.values.filter((v) => v.field === 'placeholder.value')];

  const primed = primeOpeningRolls(shared.world);
  const rerolled = rerollOpeningRolls(
    shared.world, buildLens(shared.world, { personaId: null, pickedTraitId: null, locationId: null }), primed,
  );

  it.each(rows)('rolls $field, and again on a reroll', ({ id }) => {
    expect(primed.world?.[id]).toBeDefined();
    expect(rerolled.world?.[id]).toBeDefined();
  });
});
