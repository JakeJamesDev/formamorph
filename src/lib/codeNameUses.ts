/**
 * The Find All Uses places that only the Script Name module reads: a name written as text, and a key on a route
 * no card follows.
 */

import type { CodeCardItem } from './codeCards';
import type { CodeCardWorld } from './codeWorldLookup';
import { nameEntries, type NameEntry } from './scriptNameEntries';
import { boxNames, reached, type RenameScriptBox } from './scriptRenameNames';
import { placeholderPathMap } from './statCodePaths';
import type { CodeMapOwner, ScriptName } from './statCodeResolver';
import { isHeldScriptBox, type CodeOwner, type CodeOwners } from './statCodeTargets';
import { entityTraitNames } from './statCodeTraits';

/** The offsets in one box that name the searched item. `decided` says a card reads one entry at an offset. */
export type NameUseOffsets = (box: RenameScriptBox, decided?: (at: number) => boolean) => number[];

export function nameUseOffsets(owners: CodeOwners, world: CodeCardWorld, item: CodeCardItem): NameUseOffsets {
  const { placeholders } = world;
  const entries = nameEntries(world, owners);
  const entityOwners = owners.all.filter((owner) => owner.entity !== null);
  const family = (id: string) => placeholders.find((each) => each.id === id)?.blueprintId ?? id;
  const map = placeholderPathMap({ list: placeholders, owners: world.placeholderOwners });
  const ownedTraits = () => entityTraitNames({
    traits: world.traits, traitGroups: world.traitGroups, entities: world.entities, items: world.items, options: world.options,
  }, placeholders).flatMap((entity) => entity.traits);

  // A linked stat is its Blueprint's entry, which sits on no entity.
  const linked = (entityId: string, statId: string) => entityOwners.some((owner) => owner.entity!.id === entityId && owner.linkOf.has(statId));

  const isSearched = (entry: NameEntry): boolean => {
    switch (item.kind) {
      case 'stat': return entry.kind === 'stat' && entry.id === item.statId
        && (item.entityId === undefined || entry.entityId === item.entityId || (entry.entityId === undefined && linked(item.entityId, entry.id)));
      case 'trait': return entry.kind === 'trait' && entry.id === item.traitId;
      case 'placeholder': return entry.kind === 'placeholder' && entry.id === family(item.placeholderId);
      case 'entity': return entry.kind === 'entity' && entry.id === item.entityId;
      case 'dictionary': return entry.kind === 'dictionary' && entry.id === item.dictionaryId;
      case 'location': return entry.kind === 'location' && entry.id === item.locationId;
      case 'worldOption': return entry.kind === 'worldOption' && entry.id === item.optionId;
      case 'currency': return entry.kind === 'currency' && entry.id === item.currencyId;
      case 'effect': return entry.kind === 'effect' && entry.id === item.effectId;
      case 'item': return entry.kind === 'item' && entry.id === item.itemId;
      case 'skill': return entry.kind === 'skill' && entry.id === item.skillId;
      case 'body': return entry.kind === 'body' && entry.id === item.bodyId;
      case 'equipSlot': return entry.kind === 'equipSlot' && entry.id === item.slotId;
    }
  };

  /** The owners whose stats a route can reach from `box`. */
  const statOwners = (route: CodeMapOwner, box: RenameScriptBox): (CodeOwner | null | undefined)[] => {
    switch (route.route) {
      case 'world': return [owners.world];
      case 'entity': return [owners.byName.get(route.entity)];
      case 'persona': return owners.playable;
      case 'owner': return isHeldScriptBox(box) ? entityOwners : [box.owner, ...box.runs.map((run) => run.owner)];
      case 'unnamed': return entityOwners;
      default: return [];
    }
  };

  const reachesStat = (name: Extract<ScriptName, { kind: 'stat' }>, box: RenameScriptBox) => item.kind === 'stat'
    && statOwners(name.owner, box).some((owner) => {
      const stat = owner?.byCodeName.get(name.key);
      if (!owner || !stat) return false;
      // Where play decides which of two same-named stats a key reads, the line is a use of each (Q19).
      const readable = stat.enabledWhen?.length ? owner.stats.filter((each) => owners.codeName(each.name) === name.key) : [stat];
      return readable.some((each) => each.id === item.statId && (item.entityId === undefined || owner.entity?.id === item.entityId));
    });

  /** Whether a route can mean any entity: one the code doesn't name, or whoever holds an item, Effect or Skill. */
  const anyEntity = (route: CodeMapOwner, box: RenameScriptBox) => route.route === 'unnamed' || (route.route === 'owner' && isHeldScriptBox(box));

  const reachesPlaceholder = (name: Extract<ScriptName, { kind: 'placeholder' }>, box: RenameScriptBox) => {
    if (item.kind !== 'placeholder') return false;
    const starts = anyEntity(name.owner, box) ? entityOwners.map((owner) => owner.entity!.id)
      : name.owner.route === 'self' && isHeldScriptBox(box) && box.home.kind === 'item' ? [box.home.itemId] : [];
    return starts.flatMap((id) => map.owners.get(id) ?? []).flatMap((start) => reached(start, name.path))
      .some((node) => node.placeholder && family(node.placeholder.id) === family(item.placeholderId));
  };

  const matches = (name: ScriptName, box: RenameScriptBox, decided?: (at: number) => boolean): boolean => {
    switch (name.kind) {
      // A call and an assignment pick one entry, which the card knows.
      case 'text': return !(name.form !== 'compare' && decided?.(name.from)) && entries(name.kinds, name.key).some(isSearched);
      case 'stat': return reachesStat(name, box);
      case 'placeholder': return reachesPlaceholder(name, box);
      // Any entity counts for each trait of that name on an entity.
      case 'trait': return item.kind === 'trait' && anyEntity(name.owner, box)
        && ownedTraits().some((trait) => trait.id === item.traitId && trait.name === name.key);
      default: return false;
    }
  };

  return (box, decided) => boxNames(box).names.filter((name) => matches(name, box, decided)).map((name) => name.from);
}
