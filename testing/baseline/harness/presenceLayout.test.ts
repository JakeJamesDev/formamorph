import { describe, expect, it } from 'vitest';
import type { ChipScene } from '@/lib/chipValues/chipScene';
import { positionsIn } from '@/lib/entityPlaces';
import type { Connection, Entity, GameLocation } from '@/types';
import {
  assertOnlyRostersDiffer, fillLayout, LAYOUT_SLOT, layoutTemplate, presenceLine, presenceRoster, renderLayoutA, renderLayoutC, withLoreOf, type PersonPresence,
} from './presenceLayout';
import { joinPresenceLabels, presenceTable, starExamples, type PresenceError } from './presenceScore';

// The square holds the forge; the tavern is one road away; the chapel is far, with no road from the square.
const square: GameLocation = { id: 'square', name: 'Square', aiDescription: 'A cobbled square.' };
const forge: GameLocation = { id: 'forge', name: 'Forge', parentId: 'square', aiDescription: 'A hot forge.' };
const tavern: GameLocation = { id: 'tavern', name: 'Tavern', aiDescription: 'A smoky tavern.' };
const chapel: GameLocation = { id: 'chapel', name: 'Chapel', aiDescription: 'A cold chapel.' };
const connections: Connection[] = [{ id: 'c1', a: 'square', b: 'tavern' }];

const person = (id: string, name: string, over: Partial<Entity> = {}): Entity => ({
  id, name, kind: 'unique', pronouns: 'they/them', aiDescription: `${name} in full. Second sentence.`, aiSummary: `${name} in short.`, ...over,
});
const ana = person('ana', 'Ana', { relationships: [{ targetId: 'eli', label: 'sister' }] });
const ben = person('ben', 'Ben');
const cal = person('cal', 'Cal');
const ivy = person('ivy', 'Ivy');
const dee = person('dee', 'Dee', { knownIn: ['square'] });
const eli = person('eli', 'Eli');
const fay = person('fay', 'Fay', { aliases: ['the Peddler'] });
const gus = person('gus', 'Gus');
const hal = person('hal', 'Hal');
const cast = [ana, ben, cal, ivy, dee, eli, fay, gus, hal];

// Fay has no Position: Away.
const positions = { ana: 'square', ben: 'square', cal: 'forge', ivy: 'tavern', dee: 'chapel', eli: 'chapel', gus: 'chapel', hal: 'chapel' };

const scene = (over: Partial<ChipScene> = {}): ChipScene => ({
  overview: '', stats: [], traits: [], traitGroups: [], persona: null,
  location: square, locations: [square, forge, tavern, chapel], connections, entities: cast,
  presentIds: ['ana', 'ben'], inSceneIds: ['ana'], placesOf: positionsIn({ positions, generics: {}, hides: {} }),
  lore: [], notes: '', time: null, resolve: (t) => t,
  movement: { ben: { follow: 'waiting', strict: false }, cal: { strict: true } },
  ...over,
});
const quiet = { action: 'I look around.', narration: 'The square is still.' };
const byName = (people: readonly PersonPresence[]) => Object.fromEntries(people.map((p) => [p.name, p]));

describe('presenceRoster', () => {
  it('gives each presence value with its place and Movement tag', () => {
    const people = byName(presenceRoster(scene(), quiet));
    expect(people.Ana).toMatchObject({ presence: 'inScene', place: null, tag: null });
    expect(people.Ben).toMatchObject({ presence: 'here', place: null, tag: 'waiting here' });
    expect(people.Cal).toMatchObject({ presence: 'nearby', place: 'Forge', tag: 'stays there' });
    expect(people.Ivy).toMatchObject({ presence: 'nearby', place: 'Tavern', tag: null });
    expect(people.Dee).toMatchObject({ presence: 'elsewhere', place: 'Chapel', reasons: ['known'] });
  });

  it('lists the Elsewhere set: Known Here, relationship pulls and names in the action or last narration, never the whole cast', () => {
    const people = byName(presenceRoster(scene(), { action: 'I ask about the Peddler.', narration: 'Someone mutters about Gus.' }));
    expect(people.Eli).toMatchObject({ presence: 'elsewhere', place: 'Chapel', reasons: ['pulled'] });
    expect(people.Fay).toMatchObject({ presence: 'away', place: null, reasons: ['mentioned'] });
    expect(people.Gus).toMatchObject({ presence: 'elsewhere', place: 'Chapel', reasons: ['mentioned'] });
    expect(people.Hal).toBeUndefined();
    expect(byName(presenceRoster(scene(), quiet)).Gus).toBeUndefined();
  });

  it('keeps a mentioned person at the player\'s place or nearby where they stand', () => {
    const people = byName(presenceRoster(scene(), { action: 'I wave to Ben and Ivy.', narration: '' }));
    expect(people.Ben).toMatchObject({ presence: 'here', reasons: [] });
    expect(people.Ivy).toMatchObject({ presence: 'nearby', reasons: [] });
  });

  it('orders the roster by presence', () => {
    const order = presenceRoster(scene(), { action: 'Fay?', narration: '' }).map((p) => p.presence);
    expect(order).toEqual(['inScene', 'here', 'nearby', 'nearby', 'elsewhere', 'elsewhere', 'away']);
  });

  it('tags a follower here and a Strict person at the player\'s place', () => {
    const people = byName(presenceRoster(scene({ movement: { ana: { follow: 'following', strict: true }, ben: { strict: true } } }), quiet));
    expect(people.Ana.tag).toBe('following the player');
    expect(people.Ben.tag).toBe('stays here');
  });
});

describe('the layouts', () => {
  const people = presenceRoster(scene(), { action: 'Fay?', narration: '' });

  it('reads each presence value on arm A\'s line', () => {
    expect(people.map(presenceLine)).toEqual([
      'In scene', 'Here (quiet), waiting here', 'Nearby (Forge), stays there', 'Nearby (Tavern)', 'Elsewhere (Chapel)', 'Elsewhere (Chapel)', 'Away, cannot appear',
    ]);
  });

  it('reads in scene and here as one Here value when merged, with no quiet label', () => {
    expect(people.map((p) => presenceLine(p, { mergeHere: true })).slice(0, 2)).toEqual(['Here', 'Here, waiting here']);
    const h = renderLayoutA(scene(), people, { mergeHere: true });
    expect(h).toContain('- **Ana**\n  - **pronouns:** they/them\n  - **description:** Ana in full. Second sentence.\n');
    expect(h).toContain('  - **presence:** Here, waiting here\n');
    expect(h).not.toMatch(/quiet|In scene|taking part/);
  });

  it('renders in scene and here in full, nearby as a summary, and the rest as one line with the place', () => {
    const a = renderLayoutA(scene(), people);
    expect(a).toContain('- **Ana**\n  - **pronouns:** they/them\n  - **description:** Ana in full. Second sentence.\n');
    expect(a).toContain('  - **presence:** Here (quiet), waiting here\n');
    expect(a).toContain('  - **summary:** Cal in short.\n');
    expect(a).toContain('- **Dee** (they/them): Dee in short.\n  - **presence:** Elsewhere (Chapel)\n');
    expect(a).toContain('- **Fay** (they/them): Fay in short.\n  - **presence:** Away, cannot appear\n');
    expect(a).not.toContain('**movement:**');
  });

  it('groups arm C by presence and leaves empty groups out', () => {
    const c = renderLayoutC(scene(), people.filter((p) => p.presence !== 'here'));
    expect([...c.matchAll(/^## (.+)$/gm)].map((m) => m[1])).toEqual(['Entities in the Scene', 'Entities Nearby', 'Entities Elsewhere', 'Entities Away']);
    expect(c).toContain('- **Cal**\n');
    expect(c).toContain('  - **where:** Forge, stays there\n');
    expect(c).toContain('  - **where:** Chapel\n\n## Entities Away\n');
    expect(c.endsWith('- **Fay** (they/them): Fay in short.\n')).toBe(true);
  });

  it('replaces exactly the four roster chips of the template', () => {
    const template = 'A<ENTITIES|x|header="Entities in the Current Location">B<ENTITIES|y|header="Entities in Sublocations">C<ENTITIES|z|header="Entities in Reachable Locations">D<ENTITIES|known|header="Entities Known Here">E<ENTITIES|inscene|header="In Scene">';
    expect(layoutTemplate(template)).toBe(`A${LAYOUT_SLOT}BCDE<ENTITIES|inscene|header="In Scene">`);
    expect(() => layoutTemplate('no rosters')).toThrow();
    expect(fillLayout(`x${LAYOUT_SLOT}y`, 'L')).toBe('xLy');
  });

  it('accepts an arm that differs from control only in its roster blocks', () => {
    const control = 'Pre\n## Place\np\n\n## Entities in Sublocations\ns\n\n## Output\no\n';
    expect(() => assertOnlyRostersDiffer('Pre\n## Place\np\n\n## Entities\na\n\n## Entities Away\nw\n\n## Output\no\n', control)).not.toThrow();
    expect(() => assertOnlyRostersDiffer('Pre\n## Place\nq\n\n## Entities\na\n\n## Output\no\n', control)).toThrow();
    expect(() => assertOnlyRostersDiffer('Pre\n## Output\no\n\n## Place\np\n\n', control)).toThrow();
  });

  it('carries control\'s lore blocks into an arm', () => {
    const control = 'Pre\n## Background Lore\nold\n\n## Place\np\n\n## Foreground Lore\nfore\n\n## Output\no\n';
    const arm = 'Pre\n## Place\np\n\n## Foreground Lore\nother\n\n## Output\no\n';
    expect(withLoreOf(arm, control)).toBe(control);
  });
});

describe('presence scoring', () => {
  const err = (kind: PresenceError['kind'], who = 'X'): PresenceError => ({ kind, person: who, quote: '' });

  it('joins labels and refuses a missing, doubled or unknown label', () => {
    expect(joinPresenceLabels(['n1'], [{ id: 'n1', errors: [err('arrives')] }]).get('n1')).toHaveLength(1);
    expect(() => joinPresenceLabels(['n1', 'n2'], [{ id: 'n1', errors: [] }])).toThrow(/no label/);
    expect(() => joinPresenceLabels(['n1'], [{ id: 'n1', errors: [] }, { id: 'n1', errors: [] }])).toThrow(/twice/);
    expect(() => joinPresenceLabels(['n1'], [{ id: 'n1', errors: [{ ...err('arrives'), kind: 'teleports' as PresenceError['kind'] }] }])).toThrow(/unknown/);
  });

  it('reports the bar against control: fewer errors and tokens at most 10% over', () => {
    const rows = [
      { case: 'k', arm: 'control', run: 1, errors: [err('arrives'), err('whereIs')], promptTokens: 1000 },
      { case: 'k', arm: 'layout-a', run: 1, errors: [err('arrives')], promptTokens: 1100 },
      { case: 'k', arm: 'layout-c', run: 1, errors: [err('arrives'), err('strictMoves')], promptTokens: 1101 },
    ];
    const { bar, byKind, byCase } = presenceTable(rows);
    expect(bar).toEqual([
      { arm: 'layout-a', fewerErrors: true, tokensOverControl: '10.0%', tokensWithinAllowance: true },
      { arm: 'layout-c', fewerErrors: false, tokensOverControl: '10.1%', tokensWithinAllowance: false },
    ]);
    expect(byKind.find((k) => k.kind === 'arrives')).toMatchObject({ control: 1, 'layout-a': 1, 'layout-c': 1 });
    expect(byCase).toEqual([{ case: 'k', control: 2, 'layout-a': 1, 'layout-c': 2 }]);
  });

  it('stars one example per case and arm: the most errors, the earliest run on a tie', () => {
    const stars = starExamples([
      { case: 'k', record: 'k r1', arm: 'a', run: 1, errors: [] },
      { case: 'k', record: 'k r2', arm: 'a', run: 2, errors: [err('arrives', 'Hob')] },
      { case: 'k', record: 'k r3', arm: 'a', run: 3, errors: [err('arrives')] },
      { case: 'k', record: 'k r2', arm: 'b', run: 2, errors: [] },
      { case: 'k', record: 'k r1', arm: 'b', run: 1, errors: [] },
    ]);
    expect(stars).toEqual([
      { case: 'k r2', arm: 'a', note: '1 presence errors: arrives (Hob)' },
      { case: 'k r1', arm: 'b', note: 'no presence errors' },
    ]);
  });
});
