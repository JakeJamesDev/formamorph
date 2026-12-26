/** How Requirements read on a page: the app's clause words in fixed English. */
import { FIXED_FORMAT_LOCALE } from '@/i18n/formatLocale';
import { blueprintGateStats, startingGateStats } from '@/lib/gateStats';
import { editorGateInput } from '@/lib/owners';
import { statBlueprintIds } from '@/lib/statLinks';
import { openingPickGroups } from '@/lib/testBench/openingPick';
import { ruleText } from '@/lib/traitGateLine';
import { clauseText, conditionClauses, isBlueprintTrait, type ClauseHost, type ClausePart } from '@/lib/traitGates';
import type { Entity, Condition, Requirement } from '@/types';
import { skip, type Skip } from './skips';
import type { WorldIndexInput } from './worldLists';

// The clause formatter prints a Condition whole, so a field is read by it or skipped. A new kind or field
// fails typecheck until it has an entry.
type ConditionTables = {
  [K in Condition['kind']]: { [F in keyof Extract<Condition, { kind: K }>]-?: 'clause' | Skip }
};

const ID = skip('An id');
const UNREAD = skip('The formatter reads nothing of it for this kind');

export const CONDITION_FIELDS: ConditionTables = {
  trait: { kind: 'clause', id: ID, name: 'clause', owner: 'clause', not: 'clause' },
  group: { kind: 'clause', id: ID, name: 'clause', owner: 'clause', not: 'clause' },
  playingAs: { kind: 'clause', id: ID, name: 'clause', not: 'clause' },
  stat: { kind: 'clause', id: ID, name: 'clause', owner: 'clause', operator: 'clause', value: 'clause', unit: 'clause', not: 'clause' },
  item: { kind: 'clause', id: ID, name: 'clause', owner: 'clause', status: 'clause', state: 'clause', identity: 'clause', not: 'clause' },
  time: { kind: 'clause', dayparts: 'clause', id: ID, name: UNREAD, owner: UNREAD, not: 'clause' },
  weather: { kind: 'clause', kinds: 'clause', id: ID, name: UNREAD, owner: UNREAD, not: 'clause' },
  opening: { kind: 'clause', openings: 'clause', id: ID, name: UNREAD, owner: UNREAD, not: 'clause' },
  option: { kind: 'clause', id: ID, name: 'clause', valueId: ID, valueName: 'clause', operator: 'clause', value: 'clause', owner: UNREAD, not: 'clause' },
};

/** A row's own fields, held to the same rule. */
export const REQUIREMENT_FIELDS: { [F in keyof Requirement]-?: 'clause' | Skip } = { all: 'clause' };

/** The record an entity's own Conditions sit on. */
export const entityHost = ({ id, name }: Pick<Entity, 'id' | 'name'>): ClauseHost => ({ kind: 'entity', id, name });

export interface ConditionLines {
  /** The Requirements as one rule, "A and B, or C", read from `host`; "none" for no Requirements. */
  requirements(host: ClauseHost, requirements: readonly Requirement[] | undefined): string;
  /** The record a trait's own Conditions sit on. `owner` is the entity that holds the trait. */
  traitHost(traitId: string, owner?: Pick<Entity, 'id' | 'name'>): ClauseHost;
  /** The record a stat's Enabled Requirements sit on: its entity, else the Blueprint's holder, else the player. */
  statHost(statId: string, owner?: Pick<Entity, 'id' | 'name'>): ClauseHost;
}

function gateOf(world: WorldIndexInput) {
  const openings = openingPickGroups({
    traits: world.traits, traitGroups: world.traitGroups ?? [], entities: world.entities, entityGroups: world.entityGroups,
    dictionaries: world.dictionaries, locations: world.locations, placeholders: world.placeholders ?? [], stats: world.stats,
    statGroups: world.statGroups, options: world.options, worldOverview: world.worldOverview,
  });
  return editorGateInput(
    {
      traits: world.traits, traitGroups: world.traitGroups ?? [], entities: world.entities, items: world.items, options: world.options,
      weather: world.worldOverview?.weather, defaultTime: world.worldOverview?.defaultTime, openings,
    },
    startingGateStats(world),
    blueprintGateStats(world),
  );
}

/** How a page names a part that a library item's one-item world does not hold. */
export const NOT_IN_LIBRARY_ITEM = 'not in this library item';

/** A clause part the world does not hold, marked as outside the library item. */
const outsideItem = (part: ClausePart): ClausePart => (part.broken ? { ...part, text: `${part.text} (${NOT_IN_LIBRARY_ITEM})` } : part);

/** The Condition lines of one world. The gate index is built at the first rule read. In a library item, a part the item does not hold says so. */
export function conditionLines(world: WorldIndexInput, { library = false }: { library?: boolean } = {}): ConditionLines {
  let built: { gate: ReturnType<typeof gateOf>; clausesOf: ReturnType<typeof conditionClauses> } | undefined;
  const read = () => {
    if (!built) {
      const gate = gateOf(world);
      built = { gate, clausesOf: conditionClauses(gate) };
    }
    return built;
  };
  return {
    requirements(host, requirements) {
      if (!requirements?.length) return 'none';
      const { clausesOf } = read();
      const partsOf = (condition: Condition) => clausesOf(condition, { host, locale: FIXED_FORMAT_LOCALE });
      const clauses = requirements.map((requirement) => requirement.all.map((condition) => clauseText(library ? partsOf(condition).map(outsideItem) : partsOf(condition))));
      return ruleText(clauses, FIXED_FORMAT_LOCALE);
    },
    traitHost(traitId, owner) {
      if (owner) return entityHost(owner);
      return { kind: isBlueprintTrait(read().gate, traitId) ? 'blueprint' : 'world' };
    },
    statHost(statId, owner) {
      if (owner) return entityHost(owner);
      const blueprints = statBlueprintIds({ stats: world.stats, statGroups: world.statGroups ?? [] });
      return { kind: blueprints.has(statId) ? 'blueprint' : 'persona' };
    },
  };
}
