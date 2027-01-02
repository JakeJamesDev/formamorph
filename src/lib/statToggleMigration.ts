/**
 * Stat Availability moves onto the stat: each stat's `enabled: false` and every trait's and Option's stat toggles
 * become the stat's Enabled Requirements, ANDed with any Requirements it already has. Raw JSON. Idempotent: a migrated world holds
 * neither old field.
 *
 * Per stat: a default-on stat gets one row of every "off" toggle as a Not clause, plus one row per "on" toggle, and
 * none with no "off" toggle. A default-off stat gets one row per "on" toggle, its "off" toggles dropped, and one
 * never-holding row with no "on" toggle. Traits that fought over a stat therefore leave it on.
 */
import { blueprintsSubtreeIds, groupsBelow } from './blueprintGroups';

type Raw = Record<string, unknown>;

const isRecord = (value: unknown): value is Raw => !!value && typeof value === 'object' && !Array.isArray(value);
const listOf = (record: Raw, key: string): unknown[] => (Array.isArray(record[key]) ? record[key] as unknown[] : []);
const recordsOf = (record: Raw, key: string): Raw[] => listOf(record, key).filter(isRecord);

/** A Condition that never holds: an Opening Condition with no Opening. */
const NEVER: Raw = { kind: 'opening', openings: [] };

/** The toggles one stat collected: each "on" and "off" toggle's source as a positive Condition. */
interface Pulls { on: Raw[]; off: Raw[] }

/** One stat's Enabled Requirements from its default and its toggles. */
function requirementsFrom(defaultOn: boolean, { on, off }: Pulls): Raw[] {
  const single = on.map((condition) => ({ all: [condition] }));
  if (!defaultOn) return single.length ? single : [{ all: [NEVER] }];
  return off.length ? [{ all: off.map(negated) }, ...single] : [];
}

/** `condition` with its Not flipped. */
function negated(condition: Raw): Raw {
  if (!condition.not) return { ...condition, not: true };
  const { not: _not, ...rest } = condition;
  return rest;
}

/* eslint-disable i18next/no-literal-string -- world record field names this migration reads, code */
/** Two gates ANDed: every pair of Requirements joined. Either one empty is always on. */
function bothHold(a: Raw[], b: Raw[]): Raw[] {
  if (!a.length) return b;
  if (!b.length) return a;
  return a.flatMap((x) => b.map((y) => ({ all: [...listOf(x, 'all'), ...listOf(y, 'all')] })));
}
/* eslint-enable i18next/no-literal-string */

const sameCondition = (a: Raw, b: Raw) => JSON.stringify(a) === JSON.stringify(b);
const pushOnce = (list: Raw[], condition: Raw) => { if (!list.some((c) => sameCondition(c, condition))) list.push(condition); };

/** Collects toggles per stat object, then writes each stat's rows. */
class Gates {
  private pulls = new Map<Raw, Pulls>();

  pull(stat: Raw | undefined, condition: Raw, enabled: unknown): void {
    if (!stat || typeof enabled !== 'boolean') return;
    let pulls = this.pulls.get(stat);
    if (!pulls) this.pulls.set(stat, (pulls = { on: [], off: [] }));
    pushOnce(enabled ? pulls.on : pulls.off, condition);
  }

  /** What `keys` pulled, joined. */
  pullsOf(...keys: Raw[]): Pulls {
    const out: Pulls = { on: [], off: [] };
    for (const pulls of keys.map((key) => this.pulls.get(key))) {
      for (const c of pulls?.on ?? []) pushOnce(out.on, c);
      for (const c of pulls?.off ?? []) pushOnce(out.off, c);
    }
    return out;
  }

  /** `stat` with its Enabled Requirements written and its `enabled` default gone; the same stat when it has neither. */
  settle(stat: Raw): Raw {
    if (!this.pulls.has(stat) && !('enabled' in stat)) return stat;
    const { enabled, enabledWhen: _old, ...bare } = stat;
    const requirements = bothHold(recordsOf(stat, 'enabledWhen'), requirementsFrom(enabled !== false, this.pullsOf(stat)));
    return requirements.length ? { ...bare, enabledWhen: requirements } : bare;
  }
}

/** One entity's Link override of a Blueprint stat's `enabled`, which becomes its own Enabled Requirements override. */
interface LinkSlot {
  /** The key its own toggles pull onto. */
  key: Raw;
  original: Raw;
  value: boolean;
}

/** `link` with each `enabled` override replaced by an `enabledWhen` override: the Blueprint stat's old Requirements ANDed
 *  with the rows the Link's own default and every toggle reaching it make. */
function settleLink(link: Raw, slots: Map<string, LinkSlot>, gates: Gates, settledOriginal: (id: unknown) => Raw | undefined): Raw {
  if (!isRecord(link.overrides)) return link;
  let changed = false;
  const overrides = Object.fromEntries(Object.entries(link.overrides).map(([statId, fields]) => {
    if (!isRecord(fields) || !('enabled' in fields)) return [statId, fields];
    changed = true;
    const { enabled, ...rest } = fields;
    if (!isRecord(enabled)) return [statId, rest];
    const slot = slots.get(`${String(link.id)}|${statId}`);
    const none: Pulls = { on: [], off: [] };
    // Off-world, or with its original gone, the Link keeps only its own default.
    const value = slot
      ? bothHold(recordsOf(slot.original, 'enabledWhen'), requirementsFrom(slot.value, gates.pullsOf(slot.original, slot.key)))
      : requirementsFrom(enabled.value !== false, none);
    const settled = settledOriginal(statId);
    const blueprint = settled ? recordsOf(settled, 'enabledWhen') : requirementsFrom(enabled.blueprint !== false, none);
    return [statId, { ...rest, enabledWhen: { value, blueprint } }];
  }));
  return changed ? { ...link, overrides } : link;
}

/** A trait Condition on `trait`, read from `owner` (absent = the stat's holder). */
const hasTrait = (trait: Raw, owner?: Raw): Raw => ({
  kind: 'trait', id: trait.id, ...(typeof trait.name === 'string' && { name: trait.name }), ...(owner && { owner }),
});

const entityOwner = (entity: Raw): Raw => ({ kind: 'entity', id: entity.id, ...(typeof entity.name === 'string' && { name: entity.name }) });

const byId = (list: Raw[]) => new Map(list.map((item) => [item.id, item]));

/** `record` without its stat-toggle keys. */
function withoutToggles(record: Raw, ...keys: string[]): Raw {
  if (!keys.some((key) => key in record)) return record;
  return Object.fromEntries(Object.entries(record).filter(([key]) => !keys.includes(key)));
}

/** The world's Blueprint stat and trait ids, and what each entity holds through its Links. */
interface Blueprints {
  stats: Map<unknown, Raw>;
  traitIds: Set<unknown>;
  /** Blueprint stat ids an entity links. */
  linkedStats: (entity: Raw) => Set<unknown>;
  /** Whether an entity links the Blueprint trait. */
  linksTrait: (entity: Raw, trait: Raw) => boolean;
  /** The entity's Link override of the Blueprint stat's default, keyed by link id and stat id. */
  slots: Map<string, LinkSlot>;
  /** The entity's slot for a Blueprint stat, when one of its Links overrides its default. */
  slotOf: (entity: Raw, statId: unknown) => LinkSlot | undefined;
}

/** Raw groups as the Blueprints walk reads them. */
const walkGroups = (groups: Raw[]) => groups.map((g) => ({
  id: String(g.id), parentId: typeof g.parentId === 'string' ? g.parentId : null, ...(g.system === 'blueprints' && { system: 'blueprints' as const }),
}));

/** Ids a Link brings: its original, or every item below its original group. */
function linkedIds(links: Raw[], items: Raw[], groups: Raw[]): Set<unknown> {
  const out = new Set<unknown>();
  for (const link of links) {
    if (link.kind === 'group') {
      const inside = new Set([link.originalId, ...groupsBelow(walkGroups(groups), String(link.originalId)).map((g) => g.id)]);
      for (const item of items) if (inside.has(item.groupId)) out.add(item.id);
    } else out.add(link.originalId);
  }
  return out;
}

/* eslint-disable i18next/no-literal-string -- world record field names this migration reads, code */
function blueprintsOf(world: Raw): Blueprints {
  const stats = recordsOf(world, 'stats');
  const traits = recordsOf(world, 'traits');
  const statGroups = recordsOf(world, 'statGroups');
  const traitGroups = recordsOf(world, 'traitGroups');
  const statInside = blueprintsSubtreeIds(walkGroups(statGroups));
  const traitInside = blueprintsSubtreeIds(walkGroups(traitGroups));
  const blueprintStats = byId(stats.filter((s) => statInside.has(s.groupId as string)));
  const slots = new Map<string, LinkSlot>();
  for (const entity of recordsOf(world, 'entities')) {
    for (const link of recordsOf(entity, 'statLinks')) {
      const brought = linkedIds([link], stats, statGroups);
      for (const [statId, fields] of Object.entries(isRecord(link.overrides) ? link.overrides : {})) {
        const original = blueprintStats.get(statId);
        if (!original || !brought.has(statId) || !isRecord(fields) || !isRecord(fields.enabled)) continue;
        slots.set(`${String(link.id)}|${statId}`, { key: {}, original, value: fields.enabled.value !== false });
      }
    }
  }
  return {
    stats: blueprintStats,
    traitIds: new Set(traits.filter((t) => traitInside.has(t.groupId as string)).map((t) => t.id)),
    linkedStats: (entity) => linkedIds(recordsOf(entity, 'statLinks'), stats, statGroups),
    linksTrait: (entity, trait) => linkedIds(recordsOf(entity, 'traitLinks'), traits, traitGroups).has(trait.id),
    slots,
    slotOf: (entity, statId) => recordsOf(entity, 'statLinks').map((link) => slots.get(`${String(link.id)}|${String(statId)}`)).find(Boolean),
  };
}

/** Where an entity's toggle lands: its own stat; the Blueprint stat it links, through its Link's override when it
 *  has one; else the world's stat, read from the entity. */
function entityTarget(
  entity: Raw, statId: unknown, toGlobal: boolean, own: Map<unknown, Raw>, linked: Set<unknown>, blueprints: Blueprints | null,
  global: Map<unknown, Raw> | null,
): { stat: Raw | undefined; owner?: Raw } {
  if (!toGlobal && own.has(statId)) return { stat: own.get(statId) };
  if (!toGlobal && linked.has(statId) && blueprints?.stats.has(statId)) {
    return { stat: blueprints.slotOf(entity, statId)?.key ?? blueprints.stats.get(statId) };
  }
  return { stat: global?.get(statId), owner: entityOwner(entity) };
}

/** Each entity's own traits' toggles collected onto `gates`, its traits stripped of them. `global` absent (an
 *  entity card) drops toggles that reach the world's stats. */
function entityPulls(entity: Raw, gates: Gates, blueprints: Blueprints | null, global: Map<unknown, Raw> | null): Raw {
  const own = byId(recordsOf(entity, 'stats'));
  const linked = blueprints?.linkedStats(entity) ?? new Set();
  for (const trait of recordsOf(entity, 'traits')) {
    for (const toggle of recordsOf(trait, 'statToggles')) {
      const { stat, owner } = entityTarget(entity, toggle.statId, toggle.target === 'global', own, linked, blueprints, global);
      gates.pull(stat, hasTrait(trait, owner), toggle.enabled);
    }
  }
  const traits = listOf(entity, 'traits').map((t) => (isRecord(t) ? withoutToggles(t, 'statToggles') : t));
  return Array.isArray(entity.traits) && traits.some((t, i) => t !== (entity.traits as unknown[])[i]) ? { ...entity, traits } : entity;
}

/** `entity` with its own stats settled and its Links' `enabled` overrides as `enabledWhen` overrides. */
function settleEntity(
  entity: Raw, gates: Gates, slots: Map<string, LinkSlot> = new Map(), settledOriginal: (id: unknown) => Raw | undefined = () => undefined,
): Raw {
  const stats = listOf(entity, 'stats').map((s) => (isRecord(s) ? gates.settle(s) : s));
  const statLinks = listOf(entity, 'statLinks').map((l) => (isRecord(l) ? settleLink(l, slots, gates, settledOriginal) : l));
  const differs = (key: string, next: unknown[]) => Array.isArray(entity[key]) && next.some((item, i) => item !== (entity[key] as unknown[])[i]);
  if (!differs('stats', stats) && !differs('statLinks', statLinks)) return entity;
  return { ...entity, ...(Array.isArray(entity.stats) && { stats }), ...(Array.isArray(entity.statLinks) && { statLinks }) };
}
/* eslint-enable i18next/no-literal-string */

/** One entity card or library entity: its own traits' toggles on its own stats, toggles reaching any other stat
 *  dropped, and its Links' overrides kept to their own default. Idempotent. */
export function migrateEntityStatToggles<T>(entity: T): T {
  if (!isRecord(entity)) return entity;
  const gates = new Gates();
  return settleEntity(entityPulls(entity, gates, null, null), gates) as T;
}

/** Option Conditions for one Option: a choice value is "Option is value", a boolean state "Option is on". An owned
 *  toggle lands on the entity's own stat, or on its Link's override of a Blueprint stat; the shared Blueprint stat
 *  would move every holder, so a toggle with neither drops. */
function optionPulls(option: Raw, gates: Gates, global: Map<unknown, Raw>, entities: Map<unknown, Raw>, blueprints: Blueprints): Raw {
  const base = { kind: 'option', id: option.id, ...(typeof option.name === 'string' && { name: option.name }) };
  const target = (toggle: Raw) => {
    if (typeof toggle.ownerId !== 'string') return global.get(toggle.statId);
    const entity = entities.get(toggle.ownerId) ?? {};
    return byId(recordsOf(entity, 'stats')).get(toggle.statId) ?? blueprints.slotOf(entity, toggle.statId)?.key;
  };
  const pullAll = (toggles: Raw[], condition: Raw) => { for (const t of toggles) gates.pull(target(t), condition, t.enabled); };
  if (option.type === 'boolean') {
    pullAll(recordsOf(option, 'onStatToggles'), base);
    pullAll(recordsOf(option, 'offStatToggles'), { ...base, not: true });
    return withoutToggles(option, 'onStatToggles', 'offStatToggles');
  }
  if (!Array.isArray(option.values)) return option;
  const values = option.values.map((value) => {
    if (!isRecord(value)) return value;
    pullAll(recordsOf(value, 'statToggles'), { ...base, valueId: value.id, ...(typeof value.name === 'string' && { valueName: value.name }) });
    return withoutToggles(value, 'statToggles');
  });
  return values.some((v, i) => v !== (option.values as unknown[])[i]) ? { ...option, values } : option;
}

/* eslint-disable i18next/no-literal-string -- world record field names this migration reads, code */
/** Every stat toggle and `enabled` default in the world as Enabled Requirements. In place, as the other `migrateWorld` steps
 *  run. Not version-gated, since shipped worlds carry the old fields under the current version. */
export function migrateStatToggles(world: Raw): void {
  const blueprints = blueprintsOf(world);
  const worldStats = recordsOf(world, 'stats');
  const global = byId(worldStats.filter((s) => !blueprints.stats.has(s.id)));
  const entities = recordsOf(world, 'entities');
  const gates = new Gates();

  // World traits: a root trait reads the player; a Blueprint trait reads each holder.
  for (const trait of recordsOf(world, 'traits')) {
    const toggles = recordsOf(trait, 'statToggles');
    if (!blueprints.traitIds.has(trait.id)) {
      for (const toggle of toggles) gates.pull(global.get(toggle.statId), hasTrait(trait), toggle.enabled);
      continue;
    }
    for (const toggle of toggles) {
      const toGlobal = toggle.target === 'global';
      if (!toGlobal && blueprints.stats.has(toggle.statId)) gates.pull(blueprints.stats.get(toggle.statId), hasTrait(trait), toggle.enabled);
      for (const entity of entities.filter((e) => blueprints.linksTrait(e, trait))) {
        const { stat, owner } = entityTarget(entity, toggle.statId, toGlobal, byId(recordsOf(entity, 'stats')), blueprints.linkedStats(entity), blueprints, global);
        if (stat && stat === blueprints.stats.get(toggle.statId)) continue;
        gates.pull(stat, hasTrait(trait, owner), toggle.enabled);
      }
    }
  }
  const strippedEntities = listOf(world, 'entities').map((e) => (isRecord(e) ? entityPulls(e, gates, blueprints, global) : e));
  const byEntityId = byId(strippedEntities.filter(isRecord));
  const options = listOf(world, 'options').map((o) => (isRecord(o) ? optionPulls(o, gates, global, byEntityId, blueprints) : o));

  if (Array.isArray(world.traits)) world.traits = world.traits.map((t) => (isRecord(t) ? withoutToggles(t, 'statToggles') : t));
  if (Array.isArray(world.options)) world.options = options;
  if (Array.isArray(world.stats)) world.stats = world.stats.map((s) => (isRecord(s) ? gates.settle(s) : s));
  const settled = byId(recordsOf(world, 'stats'));
  if (Array.isArray(world.entities)) {
    world.entities = strippedEntities.map((e) => (isRecord(e) ? settleEntity(e, gates, blueprints.slots, (id) => settled.get(id)) : e));
  }
}
/* eslint-enable i18next/no-literal-string */
