import { namesAsStored } from '@/lib/turnParticipants';
import { describe, expect, it } from 'vitest';
import { createPlayReads, type PlayState, type PlayWorld } from '@/lib/playReads';
import { createPlaythroughStore, emptyPlaythrough, type PlaythroughState } from '@/lib/playthroughState';
import type { FoundSkillUse } from '@/lib/skillPass';
import { withoutRepeats } from '@/lib/skillRepeats';
import { resolveSkillUse } from '@/lib/skillUse';
import { actionTotals } from '@/lib/statCodeTurn';
import type { StatResponse } from '@/lib/statRequest';
import type { StatGatesOff } from '@/lib/traitEffects';
import { seedStatBases } from '@/lib/traitRuntime';
import { stat } from '@/test/scriptLandingFixture';
import type { Effect, Entity, GameLocation, PersonaRef, Skill, TurnSkillUse } from '@/types';
import { storeLandTarget } from './landTarget';
import { skillUsesOf, type SkillUseSource } from './skillUseLanding';

const YOU = { kind: 'you' } as const;
const at = (id: string) => ({ kind: 'entity', id }) as const;
const ARIA: PersonaRef = { source: 'world', entityId: 'aria' };
const dock: GameLocation = { id: 'dock', name: 'Dock' };
const mill: GameLocation = { id: 'mill', name: 'Mill' };
const mana = (value: number) => stat({ id: 'mana', name: 'Mana', value, max: 10, baseMax: 10 });
const health = (value: number) => stat({ id: 'health', name: 'Health', value, max: 10, baseMax: 10 });
const seeded = (...stats: ReturnType<typeof stat>[]) => seedStatBases(stats);

const skill = (id: string, over: Partial<Skill> = {}): Skill =>
  ({ id, name: `${id[0].toUpperCase()}${id.slice(1)}`, description: '', target: 'one', rows: [], ...over });
/** Restores 3 Health for 4 Mana, and rests five hours. */
const mend = skill('mend', {
  cost: { statId: 'mana', amount: 4 }, cooldown: 5,
  rows: [{ id: 'r', kind: 'stat', statId: 'health', facet: 'value', amount: 3 }],
});
const ward = skill('ward', { target: 'self', rows: [{ id: 'e', kind: 'effect', effectId: 'blessed' }] });
const gust = skill('gust', { target: 'everyone', rows: [{ id: 'g', kind: 'stat', statId: 'health', facet: 'value', amount: -1 }] });
const blessed: Effect = {
  id: 'blessed', name: 'Blessed', description: '', duration: { kind: 'time', hours: 2 },
  modifiers: [{ id: 'm', kind: 'stat', statId: 'health', facet: 'value', amount: 2 }],
};
const person = (id: string, name: string, over: Partial<Entity> = {}): Entity => ({ id, name, traits: [], ...over });

function setup({ skills = [mend, ward, gust], state = {}, entities, effect = blessed }: { skills?: Skill[]; state?: Partial<PlaythroughState>; entities?: Entity[]; effect?: Effect } = {}) {
  const cast = entities ?? [person('aria', 'Aria', { persona: true }), person('bram', 'Bram'), person('wren', 'Wren'), person('mara', 'Mara')];
  const world: PlayWorld = {
    traits: [], traitGroups: [], locations: [dock, mill], connections: [], playEntities: cast, playStats: [], statGroups: [], options: [], items: [],
    effects: [effect], skills, worldOverview: null, stats: [], worldPlaceholders: [], placeholderGroups: [], placeholders: [],
    placeholderOwners: new Map(), dictionaries: [],
  };
  const store = createPlaythroughStore({
    ...emptyPlaythrough(), currentLocation: dock, gameTime: 10, personaRef: ARIA, metEntities: ['bram', 'wren', 'mara'],
    entityStats: { aria: seeded(mana(6), health(5)), bram: seeded(health(4)), wren: seeded(mana(9), health(4)) }, ...state,
  });
  const readsOf = (play: PlayState) => createPlayReads(play, world, {
    participants: () => namesAsStored,
    libraryPersona: null, session: { placeholders: [], rolls: {} }, verbatimTurns: 1, characterMentions: false,
    switches: { timeContext: false, aiClock: false, startWeatherSet: false },
  });
  const log: string[] = [];
  const uses = skillUsesOf(storeLandTarget(store), readsOf, world, { strangerAliases: () => store.get('strangerAliases') }, {
    log: (line) => log.push(line), systemLog: () => {}, callouts: () => {}, switchRuns: () => {},
  });
  const land = (source: SkillUseSource, sent?: StatGatesOff) =>
    uses.land(source, null, { ...readsOf(store.snapshot()).liveItems(), runtimeItems: [] }, actionTotals(() => {}), sent);
  /** Lands what the pass found in a scene at the dock with Bram and Wren. */
  const story = (found: FoundSkillUse[], over: Partial<Extract<SkillUseSource, { found: unknown }>> = {}) => {
    const present = [{ id: 'bram', name: 'Bram' }, { id: 'wren', name: 'Wren' }];
    return land({ found, scene: { locationId: 'dock', present }, location: dock, owners: present, ...over });
  };
  const valueOf = (id: string, statId: string) => store.get('entityStats')[id]?.find((s) => s.id === statId)?.value;
  return { store, log, land, story, valueOf, uses, readsOf };
}
const found = (user: FoundSkillUse['user'], used: Skill, targets: string[], outcome: FoundSkillUse['outcome'] = { kind: 'rolled', hit: true }): FoundSkillUse =>
  ({ user, skill: used, targets, outcome });
const MISS = { kind: 'rolled', hit: false } as const;

describe('a story\'s Skill Use', () => {
  it('lands a hit: the cost, the change on its target and a pending cooldown, with a line that names them', () => {
    const t = setup();
    const result = t.story([found(YOU, mend, ['Bram'])]);
    expect([t.valueOf('aria', 'mana'), t.valueOf('bram', 'health')]).toEqual([2, 7]);
    expect(result.kept).toEqual([{ user: YOU, skillId: 'mend', targets: [at('bram')], hit: true }]);
    expect(result.cooldowns).toEqual([{ holderId: 'aria', skillId: 'mend', hours: 5 }]);
    expect(t.log[0]).toBe('You used Mend on Bram');
    expect(t.log.slice(1).join('\n')).toMatch(/Mend.*Mana -4[\s\S]*Mend.*Health \+3/);
    expect(result.landed?.state.entityStats?.bram[0].value).toBe(7);
  });

  it('charges a miss and rests it, and changes nothing on its target', () => {
    const t = setup();
    const result = t.story([found(at('wren'), mend, ['Bram'], MISS)]);
    expect([t.valueOf('wren', 'mana'), t.valueOf('bram', 'health')]).toEqual([5, 4]);
    expect(result.cooldowns).toHaveLength(1);
    // The cost is all a miss moved, so it is all a stat pass cannot repeat.
    expect(result.landed?.changes).toEqual({ moves: [{ ownerId: 'wren', id: 'mana', value: -4, max: 0 }], blocked: [] });
    expect(t.log[0]).toBe('Wren used Mend on Bram, but it missed');
  });

  it('lands with no second check: a cooldown, a cost and a Condition that fail by now do not stop it', () => {
    const gated: Skill = { ...mend, requires: [{ all: [{ kind: 'stat', id: 'health', operator: '>=', value: 9, unit: 'raw' }] }] };
    const t = setup({ skills: [gated], state: { entityStats: { aria: seeded(mana(1), health(5)), bram: seeded(health(4)) }, skillCooldowns: { aria: { mend: 99 } } } });
    // The same use asked fresh is refused, so the landing is what skips the checks.
    expect(resolveSkillUse({ user: YOU, skill: gated, chosen: [at('bram')] }, { ...t.readsOf(t.store.snapshot()).skillPlay(['bram']), cooldowns: {} }, { seed: 's', turn: 1 }).refusal?.reason).toBe('condition');
    expect(t.story([found(YOU, gated, ['Bram'])]).kept).toHaveLength(1);
    expect([t.valueOf('aria', 'mana'), t.valueOf('bram', 'health')]).toEqual([0, 7]);
  });

  it('logs a stat its target lacks by name, and says nothing of a Hidden one', () => {
    const defined = [person('aria', 'Aria', { persona: true, stats: [health(5)] }), person('bram', 'Bram'), person('wren', 'Wren')];
    const t = setup({ entities: defined, state: { entityStats: { aria: seeded(health(5)), wren: seeded(health(4)) } } });
    t.story([found(at('wren'), gust, [])]);
    expect(t.log.filter((line) => line.includes('no stat'))).toEqual(['Skill Gust: Bram has no stat Health']);

    const secret = setup({
      entities: [person('aria', 'Aria', { persona: true, stats: [{ ...health(5), hidden: true }] }), ...defined.slice(1)],
      state: { entityStats: { wren: seeded(health(4)) } },
    });
    secret.story([found(at('wren'), gust, [])]);
    expect(secret.log).toEqual(['Wren used Gust on all entities here', 'Gust: Health -1']);
  });

  it('lands two uses that overspend one stat, which stops at its min', () => {
    const second = { ...mend, id: 'salve', name: 'Salve' };
    const t = setup({ skills: [mend, second] });
    expect(t.story([found(YOU, mend, ['Bram']), found(YOU, second, ['Wren'])]).kept).toHaveLength(2);
    expect([t.valueOf('aria', 'mana'), t.valueOf('bram', 'health'), t.valueOf('wren', 'health')]).toEqual([0, 7, 7]);
  });

  it('stops the stat pass from landing the change of an Effect a stronger copy refused', () => {
    const strong = { ...ward, id: 'bless', rows: [{ id: 'e', kind: 'effect', effectId: 'blessed', power: 3 }] } satisfies Skill;
    const t = setup({ skills: [strong, ward] });
    t.story([found(YOU, strong, [])]);
    expect(t.valueOf('aria', 'health')).toBe(10);
    const { landed } = t.story([found(YOU, ward, [])]);
    expect(landed?.changes).toEqual({ moves: [], blocked: [{ ownerId: 'aria', id: 'health', facet: 'value', direction: 'raise' }] });
    const update = (value: number) => ({ updates: [{ ownerId: 'aria', id: 'health', value, max: 0 }] }) as unknown as StatResponse;
    expect(withoutRepeats(update(2), landed!.changes).updates).toEqual([]);
    // A change the other way is the story's own.
    expect(withoutRepeats(update(-2), landed!.changes).updates).toHaveLength(1);
  });

  const raise = { ownerId: 'aria', id: 'health', facet: 'value', direction: 'raise' };
  it.each<[string, Partial<Effect>, number]>([
    ['renewed at the same power', {}, 10],
    ['extended at the same power', { stackMode: 'extend' }, 10],
    ['swapped for its oldest copy at Max Copies', { stackMode: 'stack', maxCopies: 1 }, 10],
    ['started again as its last copy runs out', {}, 12],
  ])('stops the stat pass from landing the change of an Effect %s', (_, over, laterAt) => {
    const t = setup({ effect: { ...blessed, ...over } });
    // The first use moves Health itself, so its own move is what stops a repeat.
    expect(t.story([found(YOU, ward, [])]).landed?.changes).toEqual({ moves: [{ ownerId: 'aria', id: 'health', value: 2, max: 0 }], blocked: [] });
    t.store.set('gameTime', laterAt);
    const { landed } = t.story([found(YOU, ward, [])]);
    expect(t.valueOf('aria', 'health')).toBe(7);
    expect(landed?.changes).toEqual({ moves: [], blocked: [raise] });
  });

  it('leaves a stronger renewal and a copy added below Max Copies to their own moves', () => {
    const strong = { ...ward, id: 'bless', rows: [{ id: 'e', kind: 'effect', effectId: 'blessed', power: 2 }] } satisfies Skill;
    const upgrade = setup({ skills: [strong, ward] });
    upgrade.story([found(YOU, ward, [])]);
    expect(upgrade.story([found(YOU, strong, [])]).landed?.changes.blocked).toEqual([]);
    const stacked = setup({ effect: { ...blessed, stackMode: 'stack', maxCopies: 2 } });
    stacked.story([found(YOU, ward, [])]);
    expect(stacked.story([found(YOU, ward, [])]).landed?.changes).toEqual({ moves: [{ ownerId: 'aria', id: 'health', value: 2, max: 0 }], blocked: [] });
  });

  it('applies the Effect of a Self Skill to its user, whoever the reply names', () => {
    const t = setup();
    expect(t.story([found(at('wren'), ward, ['Bram'])]).kept[0].targets).toEqual([at('wren')]);
    expect(t.store.get('modifiers').wren?.map((copy) => copy.origin)).toEqual([{ kind: 'effect', effectId: 'blessed' }]);
    expect(t.log[0]).toBe('Wren used Ward');
  });

  it('writes nothing for an empty list', () => {
    const t = setup();
    const before = t.store.snapshot();
    expect(t.story([])).toEqual({ kept: [], cooldowns: [], landed: null });
    expect(t.store.snapshot()).toEqual(before);
  });
});

describe('a refused Skill the story used', () => {
  it('lands nothing and tells the player why, by the Skills tab\'s own reason', () => {
    const t = setup();
    const result = t.story([found(YOU, mend, ['Bram'], { kind: 'refused', refusal: { reason: 'cost', statId: 'mana' } })]);
    expect(result).toEqual({ kept: [], cooldowns: [], landed: null });
    expect([t.valueOf('aria', 'mana'), t.valueOf('bram', 'health')]).toEqual([6, 4]);
    expect(t.log).toHaveLength(1);
    expect(t.log[0]).toMatch(/^You couldn't use Mend: /);
  });

  it('names no stat, number or Condition for anyone else', () => {
    const t = setup();
    t.story([
      found(at('wren'), mend, [], { kind: 'refused', refusal: { reason: 'cost', statId: 'mana' } }),
      found(at('wren'), ward, [], { kind: 'refused', refusal: { reason: 'cooldown', hoursLeft: 4 } }),
      found(at('wren'), gust, [], { kind: 'refused', refusal: { reason: 'noTarget' } }),
    ]);
    expect(t.log).toEqual(["Wren couldn't use Mend: Can't pay", "Wren couldn't use Ward: Not ready", "Wren couldn't use Gust: Not possible now"]);
  });
});

describe('whom a Skill Use reaches', () => {
  const targetsOf = (used: Skill, names: string[], over: Parameters<ReturnType<typeof setup>['story']>[1] = {}, options: Parameters<typeof setup>[0] = {}) => {
    const t = setup(options);
    return { ...t, kept: t.story([found(YOU, used, names)], over).kept[0]?.targets };
  };

  it('takes the first valid target a One Skill names', () => {
    expect(targetsOf(mend, ['the moon', 'Dock', 'Wren', 'Bram']).kept).toEqual([at('wren')]);
  });

  it('charges nothing and logs why when a One Skill names no one here', () => {
    const t = targetsOf(mend, ['Mara']);
    expect(t.kept).toBeUndefined();
    expect(t.valueOf('aria', 'mana')).toBe(6);
    expect(t.log).toEqual(["You couldn't use Mend: No target here"]);
  });

  it('reaches whoever arrived this turn, and one the turn discovered', () => {
    const arrived = [{ id: 'mara', name: 'Mara' }, { id: 'new-1', name: 'Tobin' }];
    expect(targetsOf(mend, ['Mara'], { owners: arrived }).kept).toEqual([at('mara')]);
    const t = targetsOf(mend, ['Tobin'], { owners: arrived });
    expect(t.kept).toEqual([at('new-1')]);
    expect(t.log[0]).toBe('You used Mend on Tobin');
  });

  it('knows a stranger by the label the narrator read, and logs it by that label', () => {
    const label = 'the hooded ferryman';
    const t = targetsOf(mend, [label], { scene: { locationId: 'dock', present: [{ id: 'bram', name: label }] }, owners: [] }, {
      state: { metEntities: [] },
      entities: [person('aria', 'Aria', { persona: true }), person('bram', 'Bram', { strangerName: label })],
    });
    expect(t.kept).toEqual([at('bram')]);
    expect(t.log.join('\n')).not.toContain('Bram');
  });

  it('still reaches someone who was there for the roll after the player walked on', () => {
    expect(targetsOf(mend, ['Bram'], { location: mill, owners: [{ id: 'mara', name: 'Mara' }] }).kept).toEqual([at('bram')]);
  });

  it('lets a One Skill reach someone at the place the player walked to', () => {
    expect(targetsOf(mend, ['Mara'], { location: mill, owners: [{ id: 'mara', name: 'Mara' }] }).kept).toEqual([at('mara')]);
  });

  it('reaches everyone at the place of the roll: those there, and arrivals only while the player stayed', () => {
    const owners = [{ id: 'mara', name: 'Mara' }];
    const ids = (kept: TurnSkillUse['targets'] | undefined) => kept?.map((who) => (who.kind === 'you' ? 'you' : who.id));
    expect(ids(targetsOf(gust, [], { owners }).kept)).toEqual(expect.arrayContaining(['bram', 'wren', 'mara']));
    const moved = ids(targetsOf(gust, ['Mara'], { owners, location: mill }).kept);
    expect(moved).toEqual(expect.arrayContaining(['bram', 'wren']));
    expect(moved).not.toContain('mara');
  });
});

describe('a Skill Use whose amount reads a stat', () => {
  /** Restores the user's Mana times 0.5 in Health, for 4 Mana. */
  const channel: Skill = {
    ...mend, id: 'channel', name: 'Channel',
    rows: [{
      id: 'r', kind: 'stat', statId: 'health', facet: 'value', amount: 0,
      scale: { direction: 'raise', terms: [{ id: 't', of: 'user', statId: 'mana', part: 'value', multiplier: 0.5 }] },
    }],
  };
  const use = (target: string): TurnSkillUse => ({ user: YOU, skillId: 'channel', targets: [at(target)], hit: true });

  it('reads one starting stat for every use of a story turn', () => {
    const t = setup({ skills: [channel] });
    t.story([found(YOU, channel, ['Bram']), found(YOU, channel, ['Wren'])]);
    expect([t.valueOf('bram', 'health'), t.valueOf('wren', 'health'), t.valueOf('aria', 'mana')]).toEqual([7, 7, 0]);
  });

  it('reads what the last one left for uses that land one at a time', () => {
    const t = setup({ skills: [channel] });
    t.land({ stored: [use('bram')] });
    t.land({ stored: [use('wren')] });
    expect([t.valueOf('bram', 'health'), t.valueOf('wren', 'health')]).toEqual([7, 5]);
  });

  it('reads the stat switches the turn was sent with, and the ones as they stand without them', () => {
    const manaOff = { global: new Set<string>(), owners: { aria: new Set(['mana']) } };
    const stored = [use('bram')];
    const healed = (sent?: typeof manaOff) => {
      const t = setup({ skills: [channel] });
      t.land({ stored }, sent);
      return t.valueOf('bram', 'health');
    };
    expect([healed(manaOff), healed()]).toEqual([4, 7]);
  });

  it('reads the sent switches for what a live turn found too, and for a choices rerun', () => {
    const manaOff = { global: new Set<string>(), owners: { aria: new Set(['mana']) } };
    const live = setup({ skills: [channel] });
    live.land({ found: [found(YOU, channel, ['Bram'])], scene: { locationId: 'dock', present: [{ id: 'bram', name: 'Bram' }] }, location: dock, owners: [] }, manaOff);
    expect(live.valueOf('bram', 'health')).toBe(4);
    const t = setup({ skills: [channel] });
    const over = t.uses.over([use('bram')], null, { ...t.readsOf(t.store.snapshot()).liveItems(), runtimeItems: [] }, { sent: manaOff });
    expect(over?.state.entityStats?.bram[0].value).toBe(4);
  });
});

describe('a saved turn\'s Skill Uses', () => {
  const STORED: TurnSkillUse[] = [{ user: YOU, skillId: 'mend', targets: [at('mara')], hit: false }, { user: at('wren'), skillId: 'mend', targets: [at('bram')], hit: true }];

  it('land as they were kept: same outcome and target, no roll and no check of who is here', () => {
    const t = setup();
    expect(t.land({ stored: STORED }).kept).toEqual(STORED);
    expect([t.valueOf('aria', 'mana'), t.valueOf('wren', 'mana'), t.valueOf('bram', 'health')]).toEqual([2, 5, 7]);
  });

  it('skip one whose Skill the world lost, and say nothing about it', () => {
    const t = setup();
    expect(t.land({ stored: [{ ...STORED[0], skillId: 'gone' }, STORED[1]] }).kept).toEqual([STORED[1]]);
    expect(t.log.filter((line) => line.includes('used'))).toEqual(['Wren used Mend on Bram']);
  });

  it('settle over a base with nothing committed, for a choices rerun', () => {
    const t = setup();
    const before = t.store.snapshot();
    const settled = t.uses.over(STORED, null, { ...t.readsOf(before).liveItems(), runtimeItems: [] });
    expect(settled?.state.entityStats?.bram[0].value).toBe(7);
    expect(t.store.snapshot()).toEqual(before);
    expect(t.log).toEqual([]);
  });
});
