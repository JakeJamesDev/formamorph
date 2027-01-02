// Each table names every field and row kind the Keep walk reads, so a new one fails the type check. `null` = not followed here.

import type {
  Backdrop, Body, BodyEntry, BodyPick, Dictionary, Effect, EffectRow, Entity, Placeholder, PlaceholderPin, PowerScale, Skill, SkillCost, SkillRow,
  SkillTargetKind, Slot, Stat, StatDescriptor, StatGroup, StatLink, StatLinkOverrides, StatTerm, Trait, TraitGroup, TraitLink, TraitLinkOverrides, TraitRow,
} from '@/types';
import type { PartKind } from './keepWalk';

/** What the walk does with what a field names. */
export interface Walk {
  part(kind: PartKind, id: string): void;
  /** A stat the holder of the row reads: its own stat with that id stands for the Blueprint. */
  holderStat(id: string): void;
  ownPlaceholder(placeholder: Placeholder): void;
  /** Text that can hold chips and that no chip reader covers. */
  text(text: string): void;
}

type Follow<T> = { [K in keyof Required<T>]: ((value: NonNullable<Required<T>[K]>, record: T) => void) | null };
type RowFields<R extends { kind: string }> = { [K in R['kind']]: Follow<Extract<R, { kind: K }>> };

/** Calls the table's entry for each field `record` holds. */
function followFields<T extends object>(fields: Follow<T>, record: T): void {
  for (const key of Object.keys(fields) as (keyof T)[]) {
    const value = record[key];
    if (value === undefined || value === null) continue;
    (fields[key as keyof Required<T>] as ((value: unknown, record: T) => void) | null)?.(value, record);
  }
}

/** The tables, bound to one walk. */
export function keepFields(walk: Walk) {
  const each = <T extends object>(fields: Follow<T>) => (records: readonly T[]) => records.forEach((record) => followFields(fields, record));
  const rows = <R extends { kind: string }>(tables: RowFields<R>) => (list: readonly R[]) => {
    for (const row of list) {
      // TS cannot tie the row to its own table. A damaged world can hold a kind with none.
      const fields = tables[row.kind as R['kind']] as Follow<R> | undefined;
      if (fields) followFields(fields, row);
    }
  };
  const effect = (id: string) => walk.part('effect', id);
  const skill = (id: string) => walk.part('skill', id);
  const bodyPicks: RowFields<BodyPick> = { none: { kind: null }, body: { kind: null, id: (id) => walk.part('body', id) } };
  const body = (pick: BodyPick) => rows(bodyPicks)([pick]);

  const pin: Follow<PlaceholderPin> = {
    placeholderId: (id) => walk.part('placeholder', id), value: (value) => walk.text(value), valueId: null,
  };
  const pins = each(pin);

  // `description` is read with the record that holds the band.
  const descriptor: Follow<StatDescriptor> = { id: null, threshold: null, description: null, placeholderPins: pins };

  // `keep` puts a Custom Image in the Media List.
  const backdropKinds: Record<Backdrop['kind'], Follow<Backdrop> | Follow<Extract<Backdrop, { kind: 'image' }>>> = {
    humanoid: { kind: null }, quadruped: { kind: null }, plain: { kind: null }, image: { kind: null, image: null, opacity: null },
  };

  const traitRows = rows<TraitRow>({
    stat: {
      id: null, kind: null, facet: null, amount: null, regenUnit: null, duration: null, target: null,
      statId: (id) => walk.holderStat(id),
    },
    // Names a trait from the holder's own list, which the walk already covers.
    trait: { id: null, kind: null, traitId: null, duration: null },
    effect: { id: null, kind: null, duration: null, power: null, effectId: effect },
    body: { id: null, kind: null, duration: null, pick: body },
    skill: { id: null, kind: null, skillId: skill },
  });

  // An Effect can land on anyone, so its stat rows bring the Blueprint whoever carries the id already.
  const effectRows = rows<EffectRow>({
    stat: { id: null, kind: null, facet: null, amount: null, regenUnit: null, statId: (id) => walk.part('stat', id) },
    trait: { id: null, kind: null, traitId: null },
    body: { id: null, kind: null, pick: body },
    skill: { id: null, kind: null, skillId: skill },
  });

  const skillRows = (target: SkillTargetKind) => {
    /** A stat of the user is the holder's own, as is one of the target of a Self Skill. */
    const sideStat = (of: StatTerm['of'], id: string) => (of === 'user' || target === 'self' ? walk.holderStat(id) : walk.part('stat', id));
    // A term's own side decides, not the side its row acts on.
    const scale = ({ terms }: PowerScale) => terms.forEach((term) => sideStat(term.of, term.statId));
    return rows<SkillRow>({
      stat: { id: null, kind: null, facet: null, amount: null, scale, on: null, statId: (id, row) => sideStat(row.on ?? 'target', id) },
      effect: { id: null, kind: null, duration: null, power: null, scale, on: null, effectId: effect },
      // Removes nothing when the Effect is not in the world.
      removeEffects: { id: null, kind: null, pick: null, on: null },
    });
  };

  const trait: Follow<Trait> = {
    id: null, name: null, playerDescription: null, aiDescription: null, modifiers: traitRows, groupId: null, isDefault: null,
    order: null, playerToggle: null, placeholderPins: null, requires: null, mode: null, scripts: null, morphPins: null, colorPins: null,
  };

  // What is inside a linked group is found by its parent id, not by a field of the group.
  const traitGroup: Follow<TraitGroup> = {
    id: null, name: null, playerDescription: null, aiDescription: null, aiVisible: null, parentId: null, order: null,
    minPicks: null, maxPicks: null, system: null,
  };

  const stat: Follow<Stat> = {
    id: null, name: null, type: null, description: null, min: null, max: null, starting: null, value: null, regen: null,
    regenUnit: null, descriptors: null, thresholdUnit: null, scripts: null, morphBindings: null, colorBindings: null,
    enabledWhen: null, hidden: null, noIncrease: null, noIncreaseMax: null, noDecrease: null, noDecreaseMax: null,
    groupId: null, order: null,
  };

  const statGroup: Follow<StatGroup> = {
    id: null, name: null, aiDescription: null, aiVisible: null, parentId: null, order: null, system: null,
  };

  const placeholder: Follow<Placeholder> = {
    id: null, name: null, values: null, weights: null, roll: null, ownerId: null, sharedWeights: null,
    blueprintId: (id) => walk.part('placeholder', id), valueOverrides: null, groupId: null,
  };

  // An Override's Blueprint side is a snapshot, not a use, so only the side it sets is followed.
  const traitOverrides: Follow<TraitLinkOverrides> = {
    isDefault: null, requires: null, playerToggle: null, mode: null, scripts: null,
    modifiers: (field) => traitRows(field.value),
    placeholderPins: (field) => pins(field.value),
  };

  const statOverrides: Follow<StatLinkOverrides> = {
    type: null, description: null, min: null, max: null, value: null, regen: null, regenUnit: null, thresholdUnit: null,
    scripts: null, morphBindings: null, colorBindings: null, enabledWhen: null, hidden: null, noIncrease: null,
    noIncreaseMax: null, noDecrease: null, noDecreaseMax: null,
    descriptors: (field) => each(descriptor)(field.value),
  };

  const traitLink: Follow<TraitLink> = {
    id: null, kind: null, originalName: null, groupId: null, order: null, keyNames: null,
    originalId: (id, link) => walk.part(link.kind === 'group' ? 'traitGroup' : 'trait', id),
    overrides: (byId) => each(traitOverrides)(Object.values(byId)),
  };

  const statLink: Follow<StatLink> = {
    id: null, kind: null, originalName: null, groupId: null, order: null, keyNames: null,
    originalId: (id, link) => walk.part(link.kind === 'group' ? 'statGroup' : 'stat', id),
    overrides: (byId) => each(statOverrides)(Object.values(byId)),
  };

  const cost: Follow<SkillCost> = { amount: null, statId: (id) => walk.holderStat(id) };

  const skillPart: Follow<Skill> = {
    id: null, name: null, description: null, aiDescription: null, cooldown: null, requires: null, target: null, where: null,
    successChance: null, scripts: null, groupId: null, order: null,
    cost: (value) => followFields(cost, value),
    rows: (list, record) => skillRows(record.target)(list),
  };

  const effectPart: Follow<Effect> = {
    id: null, name: null, description: null, duration: null, stackMode: null, maxCopies: null, perSource: null, hidden: null,
    tags: null, tellNarrator: null, scripts: null, groupId: null, order: null,
    modifiers: effectRows,
  };

  const bodyEntry: Follow<BodyEntry> = { capacity: null, boxes: null, slotId: (id) => walk.part('slot', id) };

  const bodyPart: Follow<Body> = {
    id: null, name: null, aspect: null, entries: each(bodyEntry),
    backdrop: (value) => followFields(backdropKinds[value.kind] as Follow<Backdrop>, value),
  };

  const slot: Follow<Slot> = { id: null, name: null };

  // Places stay the author's, and only Entity Places may name their field.
  const entity: Follow<Omit<Entity, 'locations'>> = {
    id: null, name: null, aliases: null, pronouns: null, quoteColor: null, persona: null, personaOnly: null, customPersona: null,
    body, type: null, strangerName: null, strangerDescription: null, playerDescription: null, aiDescription: null, aiSummary: null,
    images: null, tags: null, imageTags: null, sound: null, model: null, vrmPick: null, enabledWhen: null,
    kind: null, routines: null, knownIn: null, onMap: null, relationships: null, groupId: null, order: null,
    placeholders: (list) => list.forEach((own) => walk.ownPlaceholder(own)),
    openings: null, openingWeights: null,
    traits: each(trait), traitGroups: null, traitLinks: each(traitLink), traitPlacement: null,
    stats: null, statGroups: null, statLinks: each(statLink), statPlacement: null,
    skills: (ids) => ids.forEach(skill),
    // Off-world only, so a world copy holds none.
    sharedPlaceholders: null, blueprints: null, locationRefs: null, link: null,
  };

  const dictionary: Follow<Dictionary> = {
    id: null, name: null, description: null, enabled: null, tags: null, thumbnail: null, entries: null,
    placeholders: (list) => list.forEach((own) => walk.ownPlaceholder(own)),
    sharedPlaceholders: null, link: null,
  };

  const tables = {
    trait, traitGroup, stat, statGroup, placeholder, skill: skillPart, effect: effectPart, body: bodyPart, slot,
  };

  return {
    pins,
    item: (item: Entity | Dictionary) => ('entries' in item ? followFields(dictionary, item) : followFields(entity, item)),
    part: <K extends keyof typeof tables>(kind: K, record: object) => followFields(tables[kind] as Follow<object>, record),
  };
}
