/** The Pins tab of a Placeholder's page: every source that pins it, with the value each one pins. */
import { ENGLISH } from '@/i18n/instance';
import { BOOLEAN_ON } from '@/lib/worldOptions';
import { pinBlueprintsOf, ownerPinPlan } from '@/lib/ownedTraitsInPlay';
import { resolveOwners } from '@/lib/owners';
import { pinsTargeting, type PinRow, type PinSourceKind, type PinSourceRef } from '@/lib/placeholderPins';
import { describeThreshold } from '@/lib/statDescriptorGeometry';
import { resolvedEntityStats } from '@/lib/statLinks';
import type { Entity, PersonaRef, Placeholder, PlaceholderPin, Stat } from '@/types';
import { valueText } from '../ownedPlaceholders';
import type { PageContext } from './pageContext';
import { pinValueText } from './pinLines';
import { cutList } from './usedBy';

/** How one source of each kind is named. A new kind fails typecheck until it has words. */
const SOURCE_WORDS: { [K in PinSourceKind]: (source: Extract<PinSourceRef, { kind: K }>, row: PinRow, page: PageContext) => string } = {
  trait: (source, row, page) => {
    const owner = page.world.entities.find((entity) => (source.link ? entity.id === source.link.ownerId : entity.traits?.some((trait) => trait.id === source.id)));
    return `Trait ${row.name}${source.link ? `, linked on ${owner?.name}` : owner ? ` of ${owner.name}` : ''}`;
  },
  location: (_source, row) => `Location ${row.name}`,
  option: (source, row, page) => {
    const option = page.world.options?.find((candidate) => candidate.id === source.optionId);
    const value = option?.type === 'choice' ? option.values.find((candidate) => candidate.id === source.valueId)?.name
      : source.valueId === BOOLEAN_ON ? 'On' : 'Off';
    return `World Option ${row.name}: ${value}`;
  },
  descriptor: (source, row, page) => {
    const owner = page.world.entities.find((entity) => entity.id === source.ownerId);
    const stats = owner ? resolvedEntityStats(statWorld(page), owner) : page.world.stats;
    return bandWords(row.name, owner, stats.find((stat) => stat.id === source.statId), source.descriptorId);
  },
  value: (source, _row, page) => {
    const value = page.placeholders.find((placeholder) => placeholder.id === source.placeholderId)?.values?.find((candidate) => candidate.id === source.valueId);
    return `Placeholder ${page.placeholderLabel(source.placeholderId)} value ${valueText(value?.text ?? '', page.text)}`;
  },
};

const statWorld = ({ world }: PageContext) => ({ stats: world.stats, statGroups: world.statGroups ?? [] });

function bandWords(name: string, owner: Entity | undefined, stat: Stat | undefined, descriptorId: string | number): string {
  const band = stat?.descriptors?.find((candidate) => candidate.id === descriptorId);
  return `Stat ${name}${owner ? ` of ${owner.name}` : ''}${stat && band ? ` from ${describeThreshold(stat, band.threshold, ENGLISH)}` : ''}`;
}

const sourceWords = (row: PinRow, page: PageContext): string =>
  // The row's own kind picks its words, which TypeScript cannot follow over a union.
  (SOURCE_WORDS[row.source.kind] as (source: PinSourceRef, row: PinRow, page: PageContext) => string)(row.source, row, page);

/** The persona choices under which the game binds Blueprint pins: nobody, then each Copy holder as the player. */
function personasFor(holders: readonly Entity[]): (PersonaRef | undefined)[] {
  return [
    undefined,
    ...holders.filter((entity) => entity.persona).map((entity) => ({ source: 'world' as const, entityId: entity.id })),
    ...(holders.some((entity) => entity.customPersona) ? [{ source: 'none' as const }] : []),
  ];
}

/** A pin the game lays, aimed at the placeholder the game reads it on. */
interface BoundPin { source: string; pin: PlaceholderPin }

const boundCache = new WeakMap<PageContext, readonly BoundPin[]>();

/** Every pin the game's own collection lays, with each Copy holder holding all it has. Once per index, for every Copy. */
function boundPinsOf(page: PageContext): readonly BoundPin[] {
  const hit = boundCache.get(page);
  if (hit) return hit;
  const { world, placeholders } = page;
  const holderIds = new Set(placeholders.flatMap((placeholder) => {
    const owner = placeholder.blueprintId ? page.placeholderOwners.get(placeholder.id) : undefined;
    return owner?.kind === 'entity' ? [owner.id] : [];
  }));
  const holders = world.entities.filter((entity) => holderIds.has(entity.id));
  const owned = { traits: world.traits, traitGroups: world.traitGroups ?? [], entities: world.entities };
  const blueprints = pinBlueprintsOf({ ...statWorld(page), placeholders: world.placeholders, placeholderGroups: world.placeholderGroups });
  const entityStats = Object.fromEntries(holders.map((entity) =>
    [entity.id, resolvedEntityStats(statWorld(page), entity).map((stat) => ({ ...stat, value: 0 }))]));
  const bound = personasFor(holders).flatMap((persona): BoundPin[] => {
    const trees = resolveOwners(owned, persona).owners.filter((owner) => holderIds.has(owner.id));
    const { sources } = ownerPinPlan({
      world: owned,
      persona,
      globalTraits: world.traits,
      owned: Object.fromEntries(trees.map((owner) => [owner.id, owner.traits.map((trait) => trait.id)])),
      sharedPlaceholders: world.placeholders ?? [],
      entityStats,
      blueprints,
    }, { placeholders });
    const from = (pins: readonly PlaceholderPin[] | undefined, source: string) => (pins ?? []).map((pin) => ({ source, pin }));
    return [
      // The collection types its stats as a pin reads them; each is the authored Stat, with its name.
      ...(sources.entityBands ?? []).flatMap(({ ownerId, stats }) => stats.flatMap((stat) => (stat.descriptors ?? []).flatMap((band) =>
        from(band.placeholderPins, bandWords((stat as Stat).name, holders.find((entity) => entity.id === ownerId), stat as Stat, band.id))))),
      ...sources.traits.flatMap((trait) => from(trait.placeholderPins, `Trait ${trait.name}`)),
    ];
  });
  boundCache.set(page, bound);
  return bound;
}

/** The pins that sit on a Copy's Blueprint and reach the Copy, as the Copy reads their values. */
function boundPins(copy: Placeholder, page: PageContext): string[] {
  // Each bound pin starts as a row on the Blueprint, so a Blueprint nothing pins needs no collection.
  if (!copy.blueprintId || !pinsTargeting(page.pinWorld, copy.blueprintId).length) return [];
  // The game leaves a pin aimed at the Copy itself unmoved, and the direct rows already list it.
  const direct = new Set(pinsTargeting(page.pinWorld, copy.id).map((row) => row.pin));
  return [...new Set(boundPinsOf(page).filter(({ pin }) => pin.placeholderId === copy.id && !direct.has(pin))
    .map(({ source, pin }) => `${source} (on the Blueprint): ${pinValueText(pin, page)}`))];
}

/** Every source that pins the placeholder, strongest kind first, then a Copy's pins that sit on its Blueprint. */
export function pinSourcesText(placeholder: Placeholder, page: PageContext): string {
  const direct = pinsTargeting(page.pinWorld, placeholder.id).map((row) => `${sourceWords(row, page)}: ${pinValueText(row.pin, page)}`);
  const all = [...direct, ...boundPins(placeholder, page)];
  return cutList(all) ?? 'Nothing pins it.';
}
