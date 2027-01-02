import { beforeAll, describe, expect, it } from 'vitest';
import { defaultRecapUserPrompt } from '@/components/game/GamePrompts';
import { planDirective } from '../sent-prompts';
import type { AuthoredWorld } from '@/lib/chipValues/authoredScene';
import type { GameLocation } from '@/types';
import { rosterMatches, worldContext, type Turn } from '../capturedTurns';
import { capturedInScene, capturedPast, matchSample, offProblems, openingScene, shippedLength, storyCases, type PlanningCase, type Story } from './cases';
import { sampleEntry } from './sample';

const story: Story = {
  id: 'test', world: 'vane-hollow', part: 'main',
  turns: [
    { place: 'The Upper Market', here: ['Moth'], narration: 'You reach the market. Moth pours you a cup of tea.', digest: 'You meet Moth.' },
    { action: 'I drink the tea.', mood: 'slow', narration: 'The tea is strong. Bracken runs in, shouting.', digest: 'Bracken runs in.' },
    { action: 'I ask Bracken about the blackdamp.', mood: 'tense', here: ['Moth', 'Bracken'] },
  ],
};
let cases: PlanningCase[] = [];
beforeAll(async () => { cases = storyCases(await worldContext('vane-hollow', [], null), story); });

const system = (c: PlanningCase) => String(c.off[0].content);
const withSystem = (c: PlanningCase, content: string): PlanningCase => ({ ...c, off: [{ role: 'system', content }, ...c.off.slice(1)] });

describe('storyCases', () => {
  it('takes the tagged turns, each with the story before it', () => {
    expect(cases.map((c) => [c.turn.id, c.turn.mood, c.turn.past.length])).toEqual([['vane-hollow/test#1', 'slow', 1], ['vane-hollow/test#2', 'tense', 2]]);
    expect(cases[1].off.map((m) => m.role)).toEqual(['system', 'user', 'assistant', 'user', 'assistant', 'user']);
    expect(cases[1].off.at(-1)?.content).toContain('I ask Bracken about the blackdamp.');
  });

  it('fires the lore the action names into the prompt and the scene', () => {
    const fired = (c: PlanningCase) => c.scene.lore.map((e) => e.name || e.key[0]);
    expect(fired(cases[1])).toContain('Blackdamp');
    expect(fired(cases[0])).not.toContain('Blackdamp');
    expect(system(cases[1])).toContain(cases[1].scene.lore.find((e) => (e.name || e.key[0]) === 'Blackdamp')!.value);
  });

  it('rejects a story that names someone its world does not hold', async () => {
    const ctx = await worldContext('vane-hollow', [], null);
    expect(() => storyCases(ctx, { ...story, turns: [{ ...story.turns[0], here: ['Nobody'], mood: 'slow' }] })).toThrow('test names Nobody, which vane-hollow does not hold');
  });
});

describe('a story and its world', () => {
  it('stops at a world placeholder the story rolls no value for', async () => {
    const ctx = await worldContext('vane-hollow', [], null);
    const garbed = { ...ctx, data: { ...ctx.data, placeholders: [{ id: 'garb', name: 'Garb', values: [] }] } };
    expect(() => storyCases(garbed, story)).toThrow('test rolls no value for Garb');
  });

  it('lists no lore that describes the player', () => {
    const keys = cases[0].turn.records.map((r) => r.key);
    expect(keys).toContain('d:Blackdamp');
    expect(keys).not.toContain('d:The Surveyor');
  });
});

describe('matchSample', () => {
  const sample = () => ({ note: '', turns: cases.map((c) => sampleEntry(c.turn)) });

  it('gives the cases in file order when every entry still holds', () => {
    const file = sample();
    expect(matchSample({ ...file, turns: [...file.turns].reverse() }, cases)).toEqual([...cases].reverse());
  });

  it('stops when a turn no longer matches its entry', () => {
    const file = sample();
    file.turns[1] = { ...file.turns[1], used: file.turns[1].used.slice(1) };
    expect(() => matchSample(file, cases)).toThrow('vane-hollow/test#2 differs from');
  });

  it('stops when the file and the stories hold different turns', () => {
    const file = sample();
    expect(() => matchSample(file, cases.slice(0, 1))).toThrow('no story holds it');
    expect(() => matchSample({ ...file, turns: file.turns.slice(0, 1) }, cases)).toThrow('the stories hold 2 tagged turns');
  });
});

describe('offProblems', () => {
  it('passes the Off request the app builds', () => {
    expect(cases.flatMap(offProblems)).toEqual([]);
  });

  it('reports a plan directive', () => {
    const c = cases[1];
    expect(offProblems({ ...c, off: [...c.off, { role: 'user', content: planDirective('1. Bracken falls.') }] })).toEqual([`${c.turn.id} carries a plan directive`]);
  });

  it('reports an entity block the shipped chip does not render', () => {
    const c = cases[1];
    expect(offProblems(withSystem(c, system(c).replace('- **Moth**', '- **Moth the Innkeeper**')))).toEqual([`${c.turn.id} has an entity block the shipped chip does not render`]);
  });

  it('reports an entity block rendered for another cast in the scene', () => {
    const c = cases[1];
    expect(offProblems({ ...c, scene: { ...c.scene, presentIds: c.scene.presentIds.slice(0, 1), inSceneIds: c.scene.inSceneIds.slice(0, 1) } })).toEqual([`${c.turn.id} has an entity block the shipped chip does not render`]);
  });

  it('matches no roster when the shipped chip renders no entity block', () => {
    const { scene } = cases[1];
    expect(rosterMatches({ ...scene, entities: [], presentIds: [], inSceneIds: [] }, '## Guidelines\n- Write.')).toBe(false);
  });

  it('reports a request without the latest narration', () => {
    const c = cases[1];
    expect(offProblems({ ...c, off: c.off.filter((m) => !String(m.content).includes('Bracken runs in, shouting')) })).toEqual([`${c.turn.id} leaves out the latest narration`]);
  });
});

describe('openingScene', () => {
  it('holds a gated default trait only where its gate opens', () => {
    const trait = (id: string, requires?: string) => ({
      id, name: id, isDefault: true, modifiers: [], aiDescription: `${id} text`, ...(requires && { requires: [{ all: [{ kind: 'trait', id: requires, name: requires }] }] }),
    });
    const place = { id: 'mill', name: 'Mill' } as GameLocation;
    // Only the fields the trait gates read.
    const world = {
      locations: [place], connections: [], traits: [], traitGroups: [], dictionaries: [], stats: [], statGroups: [], placeholders: [],
      entities: [{ id: 'tobin', name: 'Tobin', locations: ['mill'], traits: [trait('human'), trait('stubborn', 'human'), trait('keen', 'elf'), { ...trait('elf'), isDefault: false }], traitGroups: [] }],
    } as unknown as AuthoredWorld;
    expect(openingScene(world, place, {}).ownedTraits).toEqual({ tobin: ['human', 'stubborn'] });
  });
});

describe('captured turns', () => {
  const turn = (n: number, messages: Turn['messages'], over: Partial<Turn> = {}): Turn => ({
    world: 'vane-hollow', script: 'names', turn: n, action: `Action ${n}`, messages, params: {}, actions: new Map(), narrations: new Map(), digests: new Map(), need: null, labelSource: null, ...over,
  });
  const recap = (body: string): Turn['messages'] => [{ role: 'system', content: '' }, { role: 'user', content: defaultRecapUserPrompt }, { role: 'assistant', content: body }];
  const opening = turn(1, [{ role: 'system', content: '' }, { role: 'user', content: 'START GAME' }, { role: 'assistant', content: 'You arrive.' }]);

  it('reads the opening from the first request, and its digest from the first recap', () => {
    const later = turn(3, recap('You came by cart.\n\nYou met Moth.\n\nNow you are at Market, with Moth present; the scene is already underway.'), {
      actions: new Map([[1, 'Action 1'], [2, 'Action 2']]), narrations: new Map([[1, 'Moth waves.'], [2, '  ']]), digests: new Map([[1, 'You met Moth.']]),
    });
    expect(capturedPast([opening, later], later)).toEqual([
      { action: 'START GAME', narration: 'You arrive.', digest: 'You came by cart.' },
      { action: 'Action 1', narration: 'Moth waves.', digest: 'You met Moth.' },
      { action: 'Action 2', narration: null, digest: null },
    ]);
  });

  it('takes who is in the scene from the recap, and everyone here without one', () => {
    const people = [{ id: 'moth', name: 'Moth' }, { id: 'pip', name: 'Pip' }];
    const here = { hereIds: ['moth', 'pip'] };
    expect(capturedInScene(turn(3, recap('So far.\n\nNow you are at Market, with Pip present; the scene is already underway.')), here, people)).toEqual(['pip']);
    expect(capturedInScene(turn(3, recap('So far.\n\nNow you are at Market; the scene is already underway.')), here, people)).toEqual([]);
    expect(capturedInScene(opening, here, people)).toEqual(['moth', 'pip']);
  });

  it('gives a captured prompt the length line of the shipped reply limit', () => {
    expect(shippedLength('- Write at most 6 short paragraphs.')).toBe('- Write at most 12 short paragraphs.');
    expect(() => shippedLength('- Write well.')).toThrow('no length line');
  });
});
