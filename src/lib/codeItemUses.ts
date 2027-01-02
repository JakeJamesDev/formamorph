/**
 * Find All Uses for a trait, placeholder, entity or dictionary: every box and line whose name reaches that
 * item. Each name is read through its card, and a route over several owners through each owner too.
 */

import { codeCard, reachedPlaceholderOwners, type CodeCardItem } from './codeCards';
import type { NameUseOffsets } from './codeNameUses';
import { boxUses, type CodeUse, type UseBox } from './codeUses';
import { type CodeBox, type CodeCardWorld, type CodeWorldLookup } from './codeWorldLookup';
import type { SurfaceAnalysisOptions } from './statCodeAnalysis';
import { scriptBoxOptions } from './scriptBoxOptions';
import { parseCode, resolveCodeName } from './statCodeResolver';
import {
  effectScriptBoxes, itemScriptBoxes, skillScriptBoxes, statCodeBoxes, traitCodeBoxes, worldScriptBoxes, worldToolBoxes, type CodeOwners,
} from './statCodeTargets';

/** An item other than a stat. */
export type OtherUseItem = Exclude<CodeCardItem, { kind: 'stat' }>;

/** The nodes a card can name: identifiers, members and bracket keys. */
// eslint-disable-next-line no-restricted-syntax -- syntax tree node names
const NAME_NODES = new Set(['VariableName', 'PropertyName', 'String', 'TemplateString']);

/** Whether a card's item is the searched one. A search for a Blueprint placeholder matches every Copy of it too. */
function matcherOf(item: OtherUseItem, world: CodeCardWorld): (found: CodeCardItem) => boolean {
  switch (item.kind) {
    case 'trait': return (found) => found.kind === 'trait' && found.traitId === item.traitId;
    case 'entity': return (found) => found.kind === 'entity' && found.entityId === item.entityId;
    case 'dictionary': return (found) => found.kind === 'dictionary' && found.dictionaryId === item.dictionaryId;
    case 'location': return (found) => found.kind === 'location' && found.locationId === item.locationId;
    case 'worldOption': return (found) => found.kind === 'worldOption' && found.optionId === item.optionId;
    case 'currency': return (found) => found.kind === 'currency' && found.currencyId === item.currencyId;
    case 'effect': return (found) => found.kind === 'effect' && found.effectId === item.effectId;
    case 'item': return (found) => found.kind === 'item' && found.itemId === item.itemId;
    case 'skill': return (found) => found.kind === 'skill' && found.skillId === item.skillId;
    case 'body': return (found) => found.kind === 'body' && found.bodyId === item.bodyId;
    case 'equipSlot': return (found) => found.kind === 'equipSlot' && found.slotId === item.slotId;
    case 'placeholder': {
      const copies = new Set(world.placeholders.filter((p) => p.blueprintId === item.placeholderId).map((p) => p.id));
      return (found) => found.kind === 'placeholder' && (found.placeholderId === item.placeholderId || copies.has(found.placeholderId));
    }
  }
}

/** What the name at `pos` reaches: its card's item, and each owner's where its route reaches several (T12-4). */
function itemsAt(code: string, pos: number, options: SurfaceAnalysisOptions): CodeCardItem[] {
  const card = codeCard(code, pos, options);
  const items = card?.item ? [card.item] : [...card?.playDecides ?? []];
  const name = resolveCodeName(code, pos, options);
  if (!name || !('owner' in name) || (name.owner.route !== 'owner' && name.owner.route !== 'persona')) return items;
  if (name.kind === 'trait') {
    items.push(...(options.lookup?.traits(name.owner, name.key) ?? []).map(({ trait }): CodeCardItem => ({ kind: 'trait', traitId: trait.id })));
  }
  if (name.kind === 'placeholder') {
    items.push(...reachedPlaceholderOwners(name.owner, name.path, options).map(({ placeholder }): CodeCardItem => ({ kind: 'placeholder', placeholderId: placeholder.id })));
  }
  return items;
}

/** Each place in `code` whose name reaches a matching item. */
function matchingOffsets(code: string, options: SurfaceAnalysisOptions, matches: (found: CodeCardItem) => boolean): number[] {
  const found: number[] = [];
  const cursor = parseCode(code).cursor();
  do {
    if (!NAME_NODES.has(cursor.type.name)) continue;
    // A string is asked at its quote: its middle can fall inside an escape, which names nothing.
    const quoted = cursor.type.name === 'String' || cursor.type.name === 'TemplateString';
    const at = quoted ? cursor.from : Math.floor((cursor.from + cursor.to) / 2);
    if (itemsAt(code, at, options).some(matches)) found.push(cursor.from);
  } while (cursor.next());
  return found;
}

/** Every box and line whose code names the item, with each box read under the options its editor gives it. */
export function itemUses(
  owners: CodeOwners, world: CodeCardWorld, item: OtherUseItem, lookupOf: (box: CodeBox) => CodeWorldLookup,
  named: NameUseOffsets,
): CodeUse[] {
  const optionsOf = scriptBoxOptions(owners, world, lookupOf);
  const matches = matcherOf(item, world);
  const usesIn = <Box extends UseBox & { code: string }>(boxes: Box[], optionsFor: (box: Box) => SurfaceAnalysisOptions) =>
    boxes.flatMap((box) => {
      const options = optionsFor(box);
      // Where a card reads one entry, the line is its use alone. `matchingOffsets` finds it.
      const decided = (at: number) => itemsAt(box.code, at, options).length > 0;
      return boxUses(owners, box, [...matchingOffsets(box.code, options, matches), ...named(box, decided)]);
    });
  return [
    ...usesIn(worldScriptBoxes(world), optionsOf.world), ...usesIn(statCodeBoxes(owners), optionsOf.stat),
    ...usesIn(traitCodeBoxes(owners, world), optionsOf.trait), ...usesIn(worldToolBoxes(world), optionsOf.tool),
    ...usesIn(itemScriptBoxes(world), optionsOf.held), ...usesIn(effectScriptBoxes(world), optionsOf.held),
    ...usesIn(skillScriptBoxes(world), optionsOf.held),
  ];
}
