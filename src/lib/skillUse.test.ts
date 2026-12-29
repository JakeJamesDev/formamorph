import { describe, expect, it } from 'vitest';
import { effectEventLine } from '@/lib/modifierSettle';
import { scoped } from '@/lib/scope';
import { cooldownLeft, withCooldown, withoutEndedCooldowns } from '@/lib/skillCooldowns';
import { skillRoll } from '@/lib/skillRoll';
import type { GateInput } from '@/lib/traitGates';
import { settleInventory, type InventorySettleState, type InventorySettleWorld } from '@/lib/inventory/settle';
import { seedStatBases, type TraitRuntimeState, type TraitWorld } from '@/lib/traitRuntime';
import type { SlotOwner } from '@/lib/bodies';
import type {
  AmountScale, Condition, Effect, EntityStatValues, Item, ItemInstance, ModifierCopy, ModifierLedger, PlayerStat, Skill, SkillRow, StatTerm, Trait,
} from '@/types';
import { blockedChanges, heldSkills, landSkillUse, resolveSkillUse, skillUseWrites, usableSkills, type SkillPlay, type SkillUse } from './skillUse';

const YOU: SlotOwner = { kind: 'you' };
const at = (id: string): SlotOwner => ({ kind: 'entity', id });

const stat = (id: string, value: number, max = 10, min = 0): PlayerStat => ({ id, name: id, value, min, max } as PlayerStat);
let r = 0;
const statRow = (statId: string, amount: number, over: Partial<Extract<SkillRow, { kind: 'stat' }>> = {}): SkillRow =>
  ({ id: `r${r++}`, kind: 'stat', statId, facet: 'value', amount, ...over });
const applyRow = (effectId: string, over: object = {}): SkillRow => ({ id: `r${r++}`, kind: 'effect', effectId, ...over });
const removeTag = (tag: string, over: object = {}): SkillRow => ({ id: `r${r++}`, kind: 'removeEffects', pick: { kind: 'tag', tag }, ...over });
const removeEffect = (effectId: string): SkillRow => ({ id: `r${r++}`, kind: 'removeEffects', pick: { kind: 'effect', effectId } });
const skill = (over: Partial<Skill> = {}): Skill => ({ id: 'mend', name: 'Mend', description: '', target: 'self', rows: [], ...over });
const effect = (id: string, over: Partial<Effect> = {}): Effect =>
  ({ id, name: id, description: '', duration: { kind: 'time', hours: 2 }, modifiers: [], ...over });

/** Hero is played; Wren and Bram are present; Mara is elsewhere. */
const HERO_STATS: EntityStatValues = {
  hero: seedStatBases([stat('health', 10), stat('mana', 6)]),
  wren: seedStatBases([stat('health', 4), stat('mana', 3)]),
  bram: seedStatBases([stat('health', 8)]),
};

const gatesFor = (entityStats: EntityStatValues, over: Partial<GateInput> = {}): GateInput => ({
  global: { traits: [], groups: [] }, owners: [], active: scoped([]),
  stats: scoped({}, Object.fromEntries(Object.entries(entityStats).map(([id, stats]) => [id, Object.fromEntries(stats.map((s) => [s.id, s]))]))),
  entities: ['hero', 'wren', 'bram', 'mara'].map((id) => ({ id, name: id })), persona: { source: 'world', entityId: 'hero' }, ...over,
} as GateInput);

function playOf(over: Partial<SkillPlay> = {}): SkillPlay {
  const entityStats = over.entityStats ?? HERO_STATS;
  return {
    skills: [], persona: { source: 'world', entityId: 'hero' }, entities: ['hero', 'wren', 'bram', 'mara'].map((id) => ({ id })),
    present: ['wren', 'bram'], entityStats, cooldowns: {}, now: 10, gates: gatesFor(entityStats),
    grants: { traits: scoped([]), instances: [], ledger: undefined, items: [], effects: [] }, ...over,
  };
}

const ROLL = { seed: 'seed', turn: 3 };
const refusalFor = (one: Skill, play: SkillPlay, user: SlotOwner = YOU, chosen: SlotOwner[] = [user]) => resolveSkillUse({ user, skill: one, chosen }, play, ROLL).refusal;
function oneUse(one: Skill, play = playOf(), user: SlotOwner = YOU, chosen: SlotOwner[] = [user], roll = ROLL): SkillUse {
  const result = resolveSkillUse({ user, skill: one, chosen }, play, roll);
  if (result.refusal) throw new Error(`refused: ${result.refusal.reason}`);
  return result.use;
}
/** The hero's own traits: Hardy raises the health max, and Sickly holds Poison. */
const hardy: Trait = { id: 'hardy', name: 'Hardy', modifiers: [{ id: 'm', kind: 'stat', statId: 'health', facet: 'max', amount: 5 }] };
const sickly: Trait = { id: 'sickly', name: 'Sickly', modifiers: [{ id: 'w', kind: 'effect', effectId: 'poison' }] };
const TRAIT_WORLD: TraitWorld = {
  traits: [], groups: [], global: { traits: [], groups: [] }, persona: { source: 'world', entityId: 'hero' }, entities: ['hero', 'wren', 'bram', 'mara'].map((id) => ({ id, name: id })),
  owners: [{ id: 'hero', name: 'hero', traits: [hardy, sickly], groups: [] }],
};
const traitState = (entityStats: EntityStatValues): TraitRuntimeState => ({ stats: [], traits: [], disabledTraitIds: [], appliedValues: {}, entityStats });
function land(
  use: SkillUse, play: SkillPlay, effects: Effect[] = [], modifiers?: ModifierLedger, over: Partial<InventorySettleWorld> = {},
  state: Partial<InventorySettleState> = {},
) {
  const landed = landSkillUse(
    use, { instances: [], traits: traitState(play.entityStats), ledger: undefined, modifiers, now: play.now, ...state },
    { items: [], effects, traits: TRAIT_WORLD, persona: play.persona, entities: play.entities, ...over },
  );
  return { ...landed, ledger: landed.modifiers, entityStats: landed.traits.entityStats ?? {}, events: landed.changes };
}
const valueOf = (stats: EntityStatValues, holder: string, id: string) => stats[holder].find((s) => s.id === id)!.value;

/** The first turn from 1 on whose roll for `userId` hits, or misses, at `chance`. */
const turnThat = (hits: boolean, chance: number, userId = 'hero', skillId = 'mend') => {
  for (let turn = 1; ; turn += 1) if ((skillRoll({ seed: 'seed', turn, userId, skillId }) < chance) === hits) return turn;
};

describe('the Skills a character holds', () => {
  const skills = [skill({ id: 'a' }), skill({ id: 'b' }), skill({ id: 'c' })];

  it('reads the own list in order, each once, and skips an unknown id', () => {
    const play = playOf({ skills, entities: [{ id: 'hero' }, { id: 'wren', skills: ['c', 'gone', 'a', 'c'] }] });
    expect(heldSkills(at('wren'), play).map((s) => s.id)).toEqual(['c', 'a']);
    expect(heldSkills(YOU, play)).toEqual([]);
  });

  it('joins both played lists under a library persona', () => {
    const play = playOf({
      skills, persona: { source: 'library', entityId: 'heron' },
      entities: [{ id: 'custom', customPersona: true, skills: ['b', 'a'] }, { id: 'heron', skills: ['a'] }],
    });
    expect(heldSkills(YOU, play).map((s) => s.id)).toEqual(['a', 'b']);
    // Either played entity named by id is the player.
    expect(heldSkills(at('heron'), play).map((s) => s.id)).toEqual(['a', 'b']);
  });
});

describe('why a Skill cannot be used', () => {
  const requires = (...all: Condition[]) => [{ all }];
  const manaAtLeast = (value: number, over: object = {}) => ({ kind: 'stat', id: 'mana', operator: '>=', value, unit: 'raw', ...over }) as Condition;

  it('refuses a Combat Skill for Where, and allows an Out of Combat one', () => {
    expect(refusalFor(skill({ where: 'combat' }), playOf())).toEqual({ reason: 'where' });
    expect(refusalFor(skill({ where: 'outOfCombat' }), playOf())).toBeNull();
  });

  it('pays a fractional cost that ends at the min, where the subtraction falls a hair short', () => {
    expect(2.3 - 0.3).toBeLessThan(2);
    const play = playOf({ entityStats: { hero: [stat('mana', 2.3, 10, 2)] } });
    const use = oneUse(skill({ cost: { statId: 'mana', amount: 0.3 } }), play);
    expect(valueOf(land(use, play).entityStats, 'hero', 'mana')).toBe(2);
  });

  it('refuses a cost that would take the stat under its min, and pays one that ends exactly at it', () => {
    const cost = (amount: number) => skill({ cost: { statId: 'mana', amount } });
    const play = playOf({ entityStats: { hero: [stat('mana', 6, 10, 2)] } });
    expect(refusalFor(cost(4.5), play)).toEqual({ reason: 'cost', statId: 'mana' });
    expect(refusalFor(cost(4), play)).toBeNull();
    expect(valueOf(land(oneUse(cost(4), play), play).entityStats, 'hero', 'mana')).toBe(2);
  });

  it('refuses a cost stat the user lacks, or that is switched off, with a diagnostic', () => {
    expect(refusalFor(skill({ cost: { statId: 'mana', amount: 1 } }), playOf(), at('bram')))
      .toEqual({ reason: 'cost', statId: 'mana', diagnostic: 'Skill Mend: bram has no stat mana' });
    const gates = gatesFor(HERO_STATS);
    const off = scoped({}, { ...gates.stats!.owners, hero: { ...gates.stats!.owners.hero, mana: { ...stat('mana', 6), inert: true } } });
    expect(refusalFor(skill({ cost: { statId: 'mana', amount: 1 } }), playOf({ gates: { ...gates, stats: off } })))
      .toEqual({ reason: 'cost', statId: 'mana', diagnostic: 'Skill Mend: the stat mana of hero is off' });
  });

  it('refuses a running cooldown with the time left, and is ready at its exact time', () => {
    const play = (now: number) => playOf({ now, cooldowns: { hero: { mend: 12 } } });
    expect(refusalFor(skill(), play(10.5))).toEqual({ reason: 'cooldown', hoursLeft: 1.5 });
    expect(refusalFor(skill(), play(12))).toBeNull();
    // Another holder's cooldown is its own.
    expect(refusalFor(skill(), play(10.5), at('wren'))).toBeNull();
  });

  it('reads a Condition with no owner on the user, and one with an owner on that owner', () => {
    const own = skill({ requires: requires(manaAtLeast(5)) });
    expect(refusalFor(own, playOf())).toBeNull();
    expect(refusalFor(own, playOf(), at('wren'))).toEqual({ reason: 'condition' });
    const named = skill({ requires: requires(manaAtLeast(5, { owner: { kind: 'entity', id: 'wren' } })) });
    expect(refusalFor(named, playOf())).toEqual({ reason: 'condition' });
  });

  it('reads the player\'s own Condition on either played entity', () => {
    const entityStats = { heron: [stat('health', 5)], custom: [stat('mana', 6)] };
    const persona = { source: 'library' as const, entityId: 'heron' };
    const entities = [{ id: 'custom', name: 'custom', customPersona: true }, { id: 'heron', name: 'heron' }];
    const play = playOf({ persona, entities, entityStats, gates: gatesFor(entityStats, { persona, entities }) });
    expect(refusalFor(skill({ requires: requires(manaAtLeast(5)) }), play)).toBeNull();
    expect(refusalFor(skill({ requires: requires(manaAtLeast(7)) }), play)).toEqual({ reason: 'condition' });
  });

  it('returns the first reason in the fixed order: Where, target, Condition, cooldown, cost', () => {
    const play = playOf({ cooldowns: { hero: { mend: 99 } } });
    const all = skill({ where: 'combat', target: 'enemies', requires: requires(manaAtLeast(99)), cost: { statId: 'mana', amount: 99 } });
    const reasons = [all, { ...all, where: undefined }, { ...all, where: undefined, target: 'self' as const },
      { ...all, where: undefined, target: 'self' as const, requires: undefined }].map((one) => refusalFor(one, play)?.reason);
    expect(reasons).toEqual(['where', 'noTarget', 'condition', 'cooldown']);
    expect(refusalFor(skill({ cost: all.cost }), playOf())?.reason).toBe('cost');
  });

  it('marks each held Skill usable or refused, an All Enemies one with no valid target', () => {
    const skills = [skill({ id: 'a', target: 'one' }), skill({ id: 'b', target: 'enemies' }), skill({ id: 'c', cost: { statId: 'mana', amount: 7 } })];
    const play = playOf({ skills, entities: [{ id: 'hero', skills: ['a', 'b', 'c'] }] });
    expect(usableSkills(YOU, play).map(({ skill: s, refusal }) => [s.id, refusal?.reason ?? null])).toEqual([['a', null], ['b', 'noTarget'], ['c', 'cost']]);
  });
});

describe('whom a use reaches out of combat', () => {
  const targets = (target: Skill['target'], user: SlotOwner = YOU, chosen: SlotOwner[] = []) => {
    const result = resolveSkillUse({ user, skill: skill({ target }), chosen }, playOf(), ROLL);
    return result.refusal ? result.refusal.reason : result.use.targets;
  };

  it('Self is the user', () => {
    expect(targets('self', at('wren'), [YOU])).toEqual([at('wren')]);
  });

  it('One is the first chosen target who is present, the user included', () => {
    expect(targets('one', YOU, [at('mara'), at('bram'), at('wren')])).toEqual([at('bram')]);
    expect(targets('one', at('wren'), [at('hero')])).toEqual([YOU]);
    expect(targets('one', at('mara'), [at('mara')])).toEqual([at('mara')]);
    expect(targets('one', YOU, [at('mara')])).toBe('noTarget');
    expect(targets('one')).toBe('noTarget');
  });

  it('All Allies is the player alone, and that user alone for anyone else', () => {
    expect(targets('allies')).toEqual([YOU]);
    expect(targets('allies', at('wren'))).toEqual([at('wren')]);
  });

  it('Everyone is the player and every entity present, each once', () => {
    expect(targets('everyone', at('wren'))).toEqual([YOU, at('wren'), at('bram')]);
    const play = playOf({ present: ['hero', 'wren'] });
    expect(oneUse(skill({ target: 'everyone' }), play).targets).toEqual([YOU, at('wren')]);
  });

  it('All Enemies is refused', () => {
    expect(targets('enemies')).toBe('noTarget');
  });
});

describe('a hit and a miss', () => {
  const full = skill({
    successChance: 50, target: 'one', cost: { statId: 'mana', amount: 2 }, cooldown: 4,
    rows: [statRow('health', -3), applyRow('burn'), removeTag('ward')],
    scripts: [{ id: 's', timing: 'used', code: 'log("x")' }],
  });

  it('a miss pays the cost, starts the cooldown and queues the script, and lands no rows', () => {
    const play = playOf();
    const use = oneUse(full, play, YOU, [at('wren')], { seed: 'seed', turn: turnThat(false, 50) });
    expect(use).toMatchObject({
      hit: false, removals: [], applications: [], instants: [], runsScript: true, cooldown: { holderId: 'hero', skillId: 'mend', readyAt: 14 },
    });
    const landed = land(use, play, [effect('burn')]);
    expect(valueOf(landed.entityStats, 'hero', 'mana')).toBe(4);
    expect(landed.entityStats.wren).toBe(play.entityStats.wren);
    expect(landed.ledger).toEqual({});
  });

  it('a hit lands the rows on the target, with the user as the Effect\'s source', () => {
    const play = playOf();
    const use = oneUse(full, play, YOU, [at('wren')], { seed: 'seed', turn: turnThat(true, 50) });
    const landed = land(use, play, [effect('burn')]);
    expect(valueOf(landed.entityStats, 'wren', 'health')).toBe(1);
    expect(landed.ledger.wren).toMatchObject([{ origin: { kind: 'effect', effectId: 'burn' }, from: 'hero', startedAt: 10, endsAt: 12 }]);
  });

  it('always hits with no chance set, and never at 0', () => {
    for (let turn = 1; turn <= 200; turn += 1) {
      expect(oneUse(skill(), playOf(), YOU, [], { seed: 'seed', turn }).hit).toBe(true);
      expect(oneUse(skill({ successChance: 0 }), playOf(), YOU, [], { seed: 'seed', turn }).hit).toBe(false);
    }
  });

  it('a script with no code queues nothing', () => {
    expect(oneUse(skill({ scripts: [{ id: 's', timing: 'used', code: ' ' }] })).runsScript).toBe(false);
  });
});

describe('the roll', () => {
  const source = { seed: 'seed', turn: 3, userId: 'hero', skillId: 'mend' };

  it('is the same for the same playthrough, turn, user and Skill', () => {
    expect(skillRoll({ ...source })).toBe(skillRoll(source));
  });

  it('spreads evenly, and changing any one of the four gives an independent roll', () => {
    const others = [
      (n: number) => ({ ...source, seed: `s${n}`, turn: n }), (n: number) => ({ ...source, turn: n + 1 }),
      (n: number) => ({ ...source, turn: n, userId: 'wren' }), (n: number) => ({ ...source, turn: n, skillId: 'menb' }),
    ];
    const COUNT = 4000;
    for (const other of others) {
      let low = 0;
      let bothLow = 0;
      for (let turn = 0; turn < COUNT; turn += 1) {
        const [a, b] = [skillRoll({ ...source, turn }), skillRoll(other(turn))];
        expect(b).toBeGreaterThanOrEqual(0);
        expect(b).toBeLessThan(100);
        if (b < 30) low += 1;
        if (a < 30 && b < 30) bothLow += 1;
      }
      // Four standard deviations or more either side of 30% and 9%.
      expect(low / COUNT).toBeGreaterThan(0.27);
      expect(low / COUNT).toBeLessThan(0.33);
      expect(bothLow / COUNT).toBeGreaterThan(0.07);
      expect(bothLow / COUNT).toBeLessThan(0.11);
    }
  });

  it('never runs two parts together', () => {
    expect(skillRoll({ ...source, userId: 'ab', skillId: 'c' })).not.toBe(skillRoll({ ...source, userId: 'a', skillId: 'bc' }));
  });
});

describe('the order a use lands in', () => {
  it('takes the cost before a heal, so a heal of at least its cost ends full', () => {
    const play = playOf();
    const landed = land(oneUse(skill({ cost: { statId: 'health', amount: 3 }, rows: [statRow('health', 5)] }), play), play);
    expect(valueOf(landed.entityStats, 'hero', 'health')).toBe(10);
    expect(landed.log).toEqual(['Mend: health -3', 'Mend: health +3']);
  });

  it('removes before it applies, so a cure keeps the Effect its own Skill applies', () => {
    const play = playOf();
    const effects = [effect('poison', { tags: ['toxin'] }), effect('antidote', { tags: ['toxin'] })];
    const held = { hero: [copy('c1', 'poison')] };
    const landed = land(oneUse(skill({ rows: [applyRow('antidote'), removeTag('toxin')] }), play), play, effects, held);
    expect(landed.ledger.hero.map((c) => c.origin)).toEqual([{ kind: 'effect', effectId: 'antidote' }]);
    expect(landed.events.filter((e) => e.kind === 'ended').map((e) => e.effectName)).toEqual(['poison']);
  });

  it('moves the max before the value, whatever the row order', () => {
    const play = playOf();
    const landed = land(oneUse(skill({ rows: [statRow('health', 5), statRow('health', 5, { facet: 'max' })] }), play), play);
    expect(landed.entityStats.hero.find((s) => s.id === 'health')).toMatchObject({ value: 15, max: 15, baseMax: 15 });
  });

  it('applies Effects before the stat rows', () => {
    const play = playOf();
    const roomy = effect('roomy', { modifiers: [{ id: 'm', kind: 'stat', statId: 'health', facet: 'max', amount: 5 }] });
    const landed = land(oneUse(skill({ rows: [statRow('health', 5), applyRow('roomy')] }), play), play, [roomy]);
    expect(valueOf(landed.entityStats, 'hero', 'health')).toBe(15);
  });

  it('counts the max a trait from the same use raises, held or for good', () => {
    const play = playOf();
    for (const duration of [{ kind: 'time', hours: 2 }, { kind: 'instant' }] as Effect['duration'][]) {
      const bolster = effect('bolster', { duration, modifiers: [{ id: 'm', kind: 'trait', traitId: 'hardy' }] });
      const landed = land(oneUse(skill({ rows: [statRow('health', 5), applyRow('bolster')] }), play), play, [bolster]);
      expect(landed.entityStats.hero.find((s) => s.id === 'health')).toMatchObject({ value: 15, max: 15 });
    }
  });
});

const copy = (copyId: string, effectId: string, over: Partial<ModifierCopy> = {}): ModifierCopy =>
  ({ copyId, origin: { kind: 'effect', effectId }, startedAt: 0, values: {}, ...over });

const ring: Item = { id: 'ring', name: 'Ring', equipRequires: [], modifiers: [{ id: 'w', kind: 'effect', effectId: 'poison', when: 'equipped' }] };
const worn: ItemInstance = { id: 'i', item: { kind: 'item', itemId: 'ring' }, where: { kind: 'you' }, quantity: 1, visibility: 'visible', equipped: { slotId: 'finger', order: 0 } };

describe('Remove Effects', () => {
  const effects = [effect('poison', { tags: ['toxin'] }), effect('venom', { tags: ['Toxin'] }), effect('blessed')];
  const play = playOf();
  const world = { items: [ring], effects, traits: TRAIT_WORLD, persona: play.persona, entities: play.entities };
  /** The hero wears the Ring and is Sickly from the start, then gains timed and open-ended copies. */
  const started = settleInventory(
    { instances: [worn], traits: { ...traitState(HERO_STATS), ownedTraits: { hero: { chosen: ['sickly'] } } }, ledger: undefined, now: 0 }, world,
  );
  const heldCopies = started.modifiers.hero;
  const loose = [copy('timed', 'poison', { endsAt: 20 }), copy('open', 'poison'), copy('other', 'venom'), copy('kept', 'blessed')];
  const left = (row: SkillRow) => {
    const { instances, traits, ledger, modifiers } = started;
    const landed = land(
      oneUse(skill({ rows: [row] }), play), play, effects, { hero: [...modifiers.hero, ...loose], wren: [copy('hers', 'poison')] },
      { items: [ring] }, { instances, traits, ledger },
    );
    // The same copies, not new ones the settle started in their place.
    expect(landed.ledger.hero.filter((c) => heldCopies.some((h) => h.copyId === c.copyId))).toEqual(heldCopies);
    expect(heldCopies).toHaveLength(2);
    return Object.fromEntries(Object.entries(landed.ledger).map(([id, copies]) => [id, copies.map((c) => c.copyId).filter((id) => !heldCopies.some((h) => h.copyId === id))]));
  };

  it('ends every timed and open-ended copy of one Effect on its target, and leaves those an item or a trait holds', () => {
    expect(left(removeEffect('poison'))).toEqual({ hero: ['other', 'kept'], wren: ['hers'] });
  });

  it('ends the copies of every Effect with the tag', () => {
    expect(left(removeTag('toxin'))).toEqual({ hero: ['kept'], wren: ['hers'] });
  });
});

describe('the rows on their holders', () => {
  it('lands a target row on each target, and a User row on the user once', () => {
    const play = playOf();
    const use = oneUse(skill({ target: 'everyone', rows: [statRow('health', -1), statRow('mana', 1, { on: 'user' }), applyRow('bond', { on: 'user' })] }), play);
    const landed = land(use, play, [effect('bond', { stackMode: 'stack' })]);
    expect(['hero', 'wren', 'bram'].map((id) => valueOf(landed.entityStats, id, 'health'))).toEqual([9, 3, 7]);
    expect(valueOf(landed.entityStats, 'hero', 'mana')).toBe(7);
    expect(landed.ledger).toEqual({ hero: [expect.objectContaining({ from: 'hero' })] });
  });

  it('carries an Apply Effect row\'s duration and power', () => {
    const play = playOf();
    const landed = land(oneUse(skill({ rows: [applyRow('burn', { duration: { kind: 'time', hours: 9 }, power: 2 })] }), play), play, [effect('burn')]);
    expect(landed.ledger.hero).toMatchObject([{ endsAt: 19, power: 2 }]);
  });

  it('skips a row on a stat its target lacks, with a diagnostic, and lands the rest', () => {
    const play = playOf();
    const landed = land(oneUse(skill({ target: 'one', rows: [statRow('mana', -1), statRow('health', -1)] }), play, YOU, [at('bram')]), play);
    expect(landed.log).toEqual(['Mend: health -1', 'Skill Mend: bram has no stat mana']);
    expect(landed.notes).toEqual(['Skill Mend: bram has no stat mana']);
    expect(valueOf(landed.entityStats, 'bram', 'health')).toBe(7);
  });

  it('sends each of the player\'s stats to the played entity that owns it, and the rest to one holder', () => {
    const entityStats = { heron: [stat('health', 5)], custom: [stat('mana', 6)] };
    const play = playOf({
      persona: { source: 'library', entityId: 'heron' }, entities: [{ id: 'custom', customPersona: true }, { id: 'heron' }], entityStats, gates: gatesFor(entityStats),
    });
    const use = oneUse(skill({ cost: { statId: 'mana', amount: 1 }, cooldown: 1, rows: [statRow('health', 1), statRow('mana', 3)] }), play);
    const landed = land(use, play);
    expect([valueOf(landed.entityStats, 'heron', 'health'), valueOf(landed.entityStats, 'custom', 'mana')]).toEqual([6, 8]);
    expect(use).toMatchObject({ userId: 'heron', cooldown: { holderId: 'heron' } });
  });

  it('names the Skill as the source of each change', () => {
    const play = playOf();
    const { events } = land(oneUse(skill({ rows: [statRow('health', -2)] }), play), play);
    expect(events).toMatchObject([{ kind: 'change', effectName: 'Mend', source: { kind: 'skill', name: 'Mend' } }]);
    expect(effectEventLine(events[0])).toBe('Mend: health -2');
  });
});

describe('a Skill\'s weaker dose of a held Effect', () => {
  it('logs that it was too weak', () => {
    const might = effect('might', { name: 'Might' });
    const world = { items: [], effects: [might], traits: TRAIT_WORLD };
    const landAt = (power: number, state: Parameters<typeof landSkillUse>[1]) => landSkillUse(
      oneUse(skill({ rows: [applyRow('might', { power })] })), state, world,
    );
    const first = landAt(2, { instances: [], traits: traitState(HERO_STATS), ledger: undefined, modifiers: {}, now: 0 });
    const second = landAt(1, { instances: [], traits: first.traits, ledger: first.ledger, modifiers: first.modifiers, now: 1 });
    expect(second.log).toEqual(['Might was too weak to apply']);
  });
});

describe('a stat row that scales', () => {
  const term = (of: StatTerm['of'], statId: string, multiplier = 1, part: StatTerm['part'] = 'value'): StatTerm => ({ id: `t${r++}`, of, statId, part, multiplier });
  const scaled = (statId: string, terms: StatTerm[], over: Partial<Extract<SkillRow, { kind: 'stat' }>> = {}, scale: Partial<AmountScale> = {}) =>
    statRow(statId, 0, { scale: { direction: 'raise', terms, ...scale }, ...over });
  /** Each holder's Health, Mana and Rage after `rows` land from `user` on everyone they reach. */
  const after = (rows: SkillRow[], play: SkillPlay, over: Partial<Skill> = {}, user: SlotOwner = YOU, chosen: SlotOwner[] = [user]) =>
    land(oneUse(skill({ rows, ...over }), play, user, chosen), play);
  const ROOMY: EntityStatValues = {
    hero: seedStatBases([stat('health', 50, 100), stat('mana', 6, 20), stat('rage', 0, 100)]),
    wren: seedStatBases([stat('health', 40, 100), stat('mana', 3, 20), stat('rage', 0, 100)]),
    bram: seedStatBases([stat('health', 80, 100), stat('rage', 0, 100)]),
  };
  const roomy = playOf({ entityStats: ROOMY });
  /** The hero's Mana is switched off, and Doom is a Global Stat. */
  const manaOff = (): GateInput => {
    const gates = gatesFor(ROOMY);
    const { hero, ...others } = gates.stats!.owners;
    const doom = { name: 'doom', value: 9, min: 0, max: 9 };
    return { ...gates, stats: { global: { doom }, owners: { ...others, hero: { ...hero, mana: { ...hero.mana, inert: true } } } } };
  };

  it('reads the user’s stat from before the cost', () => {
    const { entityStats } = after([scaled('rage', [term('user', 'mana', 10)])], roomy, { cost: { statId: 'mana', amount: 4 } });
    expect([valueOf(entityStats, 'hero', 'mana'), valueOf(entityStats, 'hero', 'rage')]).toEqual([2, 60]);
  });

  it('feeds no row into a later one', () => {
    const { entityStats } = after([scaled('health', [term('user', 'mana', 5)]), scaled('rage', [term('user', 'health')])], roomy);
    expect([valueOf(entityStats, 'hero', 'health'), valueOf(entityStats, 'hero', 'rage')]).toEqual([80, 50]);
  });

  it('gives each target its own result, the user among them', () => {
    const { entityStats } = after([scaled('health', [term('target', 'health', 0.5), term('user', 'mana')], {}, { direction: 'lower' })], roomy, { target: 'everyone' });
    expect(['hero', 'wren', 'bram'].map((id) => valueOf(entityStats, id, 'health'))).toEqual([50 - 31, 40 - 26, 80 - 46]);
  });

  it('lands an On the User row once per target when a term reads the target, and once without one', () => {
    const drain = (terms: StatTerm[], scale?: Partial<AmountScale>) => valueOf(after([scaled('rage', terms, { on: 'user' }, scale)], roomy, { target: 'everyone' }).entityStats, 'hero', 'rage');
    expect(drain([term('target', 'health', 0.1)])).toBe(5 + 4 + 8);
    // Each result rounds and meets its limits before they add up: 3.5, 2.8 and 5.6 here.
    expect(drain([term('target', 'health', 0.07)])).toBe(4 + 3 + 6);
    expect(drain([term('target', 'health', 0.1)], { atMost: 6 })).toBe(5 + 4 + 6);
    expect(drain([term('user', 'health', 0.1)])).toBe(5);
  });

  it('moves a max by a scaled amount too', () => {
    const { entityStats } = after([scaled('health', [term('user', 'mana')], { facet: 'max' })], roomy);
    expect(entityStats.hero.find(({ id }) => id === 'health')?.max).toBe(106);
  });

  it('counts a stat that is missing, switched off or global as 0, with no line about it', () => {
    const play = playOf({ entityStats: ROOMY, gates: manaOff() });
    for (const statId of ['mana', 'gone', 'doom']) {
      const { entityStats, log } = after([statRow('rage', 7, { scale: { direction: 'raise', terms: [term('user', statId, 10)] } })], play);
      expect(valueOf(entityStats, 'hero', 'rage')).toBe(7);
      expect(log.join('\n')).not.toMatch(/no stat|switched off/);
    }
  });

  it('reads the switches it is given over the ones as they stand', () => {
    const rage = (play: SkillPlay) => valueOf(after([scaled('rage', [term('user', 'mana', 10)])], play).entityStats, 'hero', 'rage');
    expect(rage(playOf({ entityStats: ROOMY, gates: manaOff() }))).toBe(0);
    expect(rage(playOf({ entityStats: ROOMY, gates: manaOff(), termStatsOff: { global: new Set(), owners: {} } }))).toBe(60);
    expect(rage(playOf({ entityStats: ROOMY, termStatsOff: { global: new Set(), owners: { hero: new Set(['mana']) } } }))).toBe(0);
  });

  it('writes nothing for a result of 0, and says nothing of a stat the target lacks', () => {
    const terms = [term('user', 'gone')];
    const zero = oneUse(skill({ rows: [scaled('mana', terms)] }), roomy, YOU, [at('bram')]);
    expect(zero.instants).toEqual([]);
    const lines = (row: SkillRow) => after([row], roomy, { target: 'one' }, YOU, [at('bram')]).log.filter((line) => line.includes('no stat'));
    expect(lines(scaled('mana', terms))).toEqual([]);
    // A result that is not 0, and a plain 0, both still say the stat is not there.
    expect(lines(scaled('mana', [term('user', 'health')]))).toHaveLength(1);
    expect(lines(statRow('mana', 0))).toHaveLength(1);
  });

  it('scales nothing on a miss', () => {
    const { use } = resolveSkillUse({ user: YOU, skill: skill({ rows: [scaled('rage', [term('user', 'mana')])] }), outcome: 'miss' }, roomy, ROLL) as { use: SkillUse };
    expect(use.instants).toEqual([]);
  });

  it('reports each result of 0 with its holder, stat and direction, and no other result', () => {
    const gone = [term('user', 'gone')];
    const rows = [
      scaled('health', gone, {}, { direction: 'lower' }), scaled('mana', gone, { on: 'user', facet: 'max' }),
      scaled('health', [term('user', 'mana')]), statRow('health', 0),
    ];
    const blocked = (outcome: 'hit' | 'miss') => {
      const { use } = resolveSkillUse({ user: YOU, skill: skill({ target: 'one', rows }), chosen: [at('bram')], outcome }, roomy, ROLL) as { use: SkillUse };
      return blockedChanges(use);
    };
    expect(blocked('hit')).toEqual([
      { ownerId: 'bram', id: 'health', facet: 'value', direction: 'lower' }, { ownerId: 'hero', id: 'mana', facet: 'max', direction: 'raise' },
    ]);
    expect(blocked('miss')).toEqual([]);
  });

  it('reports only the target whose result is 0', () => {
    const wound = scaled('health', [term('target', 'health')], { amount: -5 }, { direction: 'lower' });
    const use = oneUse(skill({ target: 'everyone', rows: [wound] }), playOf());
    // Health is 10, 4 and 8, so only Wren's comes out at 0.
    expect(blockedChanges(use).map(({ ownerId }) => ownerId)).toEqual(['wren']);
  });
});

describe('an Apply Effect row that scales', () => {
  const term = (of: StatTerm['of'], statId: string, multiplier = 1, part: StatTerm['part'] = 'value'): StatTerm => ({ id: `t${r++}`, of, statId, part, multiplier });
  const scaled = (terms: StatTerm[], over: object = {}, limits: object = {}) => applyRow('might', { scale: { terms, ...limits }, ...over });
  const might = (over: Partial<Effect> = {}) => effect('might', { name: 'Might', ...over });
  /** Who holds Might at what power after `rows` land from the hero; 1 is the power a copy doesn't store. */
  const powers = (rows: SkillRow[], over: Partial<Skill> = {}, play = playOf()) => {
    const landed = land(oneUse(skill({ rows, ...over }), play), play, [might()]);
    return Object.fromEntries(Object.entries(landed.ledger).map(([id, copies]) => [id, copies.map((copy) => copy.power ?? 1)]));
  };

  it('applies the equation’s power unrounded, from a base of 1 when the row has none', () => {
    // The hero's Mana is 6.
    expect(powers([scaled([term('user', 'mana', 0.25)])])).toEqual({ hero: [2.5] });
    expect(powers([scaled([term('user', 'mana', 0.25)], { power: -0.25 })])).toEqual({ hero: [1.25] });
    expect(powers([scaled([term('user', 'mana', 0.25)], {}, { atLeast: 3.5 })])).toEqual({ hero: [3.5] });
    expect(powers([scaled([term('user', 'mana', 0.25)], {}, { atMost: 1.75 })])).toEqual({ hero: [1.75] });
  });

  it('leaves a held copy at the power it started with when the stat behind it rises', () => {
    const play = playOf();
    const first = land(oneUse(skill({ rows: [scaled([term('user', 'mana', 0.25)])] }), play), play, [might()]);
    const raised = land(oneUse(skill({ rows: [statRow('mana', 4)] }), play), play, [might()], first.ledger);
    expect(valueOf(raised.entityStats, 'hero', 'mana')).toBe(10);
    expect(raised.ledger.hero).toMatchObject([{ power: 2.5 }]);
  });

  it('gives each target its own power', () => {
    // Health is 10, 4 and 8.
    expect(powers([scaled([term('target', 'health', 0.5)])], { target: 'everyone' })).toEqual({ hero: [6], wren: [3], bram: [5] });
  });

  it.each([['Refresh', {}], ['Extend', { stackMode: 'extend' }], ['Stack', { stackMode: 'stack' }]] as const)(
    'applies an On the User row once at its strongest result under %s, in either target order', (_label, mode) => {
    const play = playOf();
    const one = skill({ target: 'everyone', rows: [scaled([term('target', 'health', 0.5)], { on: 'user' })] });
    for (const targets of [[at('wren'), at('bram')], [at('bram'), at('wren')]]) {
      const use = skillUseWrites({ user: YOU, skill: one, targets, hit: true }, play);
      const landed = land({ ...use, roll: 0 }, play, [might(mode)]);
      expect(landed.ledger).toEqual({ hero: [expect.objectContaining({ power: 5 })] });
      expect(landed.ledger.hero[0].renewals).toBeUndefined();
      expect(landed.log).toEqual([expect.stringContaining('Might')]);
    }
  });

  it('drops an application at power 0 and logs it once for each holder', () => {
    const play = playOf();
    // A base below 0 and a stat no one has: without the scale this would read as full power.
    const row = () => scaled([term('user', 'gone')], { power: -2 });
    const use = oneUse(skill({ target: 'everyone', rows: [row(), row()] }), play);
    const landed = land(use, play, [might()]);
    expect(use.applications).toEqual([]);
    expect(landed.ledger).toEqual({});
    expect(landed.log).toEqual(Array(3).fill('Might was too weak to apply'));
    expect(landed.events.map((event) => event.holderId)).toEqual(['hero', 'wren', 'bram']);
  });

  it('drops an On the User row only when every target’s result is 0', () => {
    const play = playOf();
    const drain = (base: number) => land(
      oneUse(skill({ target: 'everyone', rows: [scaled([term('target', 'health')], { on: 'user', power: base })] }), play), play, [might()],
    );
    // Only the hero's 10 clears a base of -9.
    expect(drain(-9).ledger.hero).toHaveLength(1);
    expect(drain(-9).log).not.toContain('Might was too weak to apply');
    expect(drain(-10).ledger).toEqual({});
    expect(drain(-10).log).toEqual(['Might was too weak to apply']);
  });

  it('reports the value and max rows of an Effect dropped at power 0, for each holder', () => {
    const row = (facet: 'value' | 'max' | 'min' | 'regen', amount: number, statId = 'health') => ({ id: `m${r++}`, kind: 'stat' as const, statId, facet, amount });
    const burn = might({ modifiers: [row('value', -5), row('max', 2), row('regen', -1), row('min', -1), row('value', 0, 'mana')] });
    const rowsOf = (terms: StatTerm[], outcome: 'hit' | 'miss' = 'hit') => {
      const one = skill({ target: 'everyone', rows: [scaled(terms, { power: 0 })] });
      const { use } = resolveSkillUse({ user: YOU, skill: one, outcome }, playOf({ present: ['bram'] }), ROLL) as { use: SkillUse };
      return blockedChanges(use, [burn]);
    };
    expect(rowsOf([term('user', 'gone')])).toEqual(['hero', 'bram'].flatMap((ownerId) => [
      { ownerId, id: 'health', facet: 'value', direction: 'lower' }, { ownerId, id: 'health', facet: 'max', direction: 'raise' },
    ]));
    expect(rowsOf([term('user', 'mana')])).toEqual([]);
    expect(rowsOf([term('user', 'gone')], 'miss')).toEqual([]);
  });

  it('keeps a Hidden Effect’s drop out of the player’s log, and names a dropped one by its filled text', () => {
    const play = playOf();
    const use = oneUse(skill({ rows: [scaled([term('user', 'gone')], { power: 0 })] }), play);
    expect(land(use, play, [might({ hidden: true })]).log).toEqual([]);
    expect(land(use, play, [might({ name: '{kind} Might' })], undefined, { resolve: (text) => text.replace('{kind}', 'Dire') }).log)
      .toEqual(['Dire Might was too weak to apply']);
  });
});

describe('cooldowns', () => {
  it('reads the hours left per holder and Skill, ready at the exact time', () => {
    const held = withCooldown({ wren: { mend: 5 } }, { holderId: 'hero', skillId: 'mend', readyAt: 14 });
    expect(held).toEqual({ wren: { mend: 5 }, hero: { mend: 14 } });
    expect([cooldownLeft(held, 'hero', 'mend', 13), cooldownLeft(held, 'hero', 'mend', 14), cooldownLeft(held, 'hero', 'other', 0)]).toEqual([1, 0, 0]);
  });

  it('drops the ended ones and a holder left with none, and keeps the map when none ended', () => {
    const held = { hero: { a: 10, b: 12 }, wren: { a: 10 } };
    expect(withoutEndedCooldowns(held, 10)).toEqual({ hero: { b: 12 } });
    expect(withoutEndedCooldowns(held, 9.99)).toBe(held);
  });

  it('is ready when the clock reaches the time in steps that add up a hair short', () => {
    let now = 10;
    for (let step = 0; step < 6; step += 1) now += 10 / 60;
    expect(now).toBeLessThan(11);
    expect(cooldownLeft({ hero: { mend: 11 } }, 'hero', 'mend', now)).toBe(0);
    expect(withoutEndedCooldowns({ hero: { mend: 11 } }, now)).toEqual({});
  });
});
