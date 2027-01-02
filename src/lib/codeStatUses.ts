/**
 * Find All Uses for a stat: every box and line whose code reaches that exact stat, on any route, `self`
 * included. Read through the shared route resolution, so it lists what the rename planner rewrites.
 */

import { javascriptLanguage } from '@codemirror/lang-javascript';
import type { NameUseOffsets } from './codeNameUses';
import { boxUses, type CodeUse, type UseBox } from './codeUses';
import {
  boxReferences, effectScriptBoxes, itemScriptBoxes, routeTargets, skillScriptBoxes, statCodeBoxes, traitCodeBoxes, worldScriptBoxes, worldToolBoxes,
  type CodeOwners, type CodeRun, type EffectScriptsSource, type HeldScriptBox, type ItemScriptsSource, type ReferenceBox, type SkillScriptsSource, type StatTarget,
  type TraitCodeWorld, type WorldScriptsSource, type WorldToolsSource,
} from './statCodeTargets';

/** The stat a search names. No entity is a world or Blueprint stat; a Blueprint stat stands for every copy. */
export interface StatUseItem {
  statId: string;
  entityId?: string;
}

/** Each place `self` is read, unless the code declares its own. */
function selfOffsets(code: string): number[] {
  if (!code.includes('self')) return [];
  const found: number[] = [];
  const cursor = javascriptLanguage.parser.parse(code).cursor();
  do {
    if (code.slice(cursor.from, cursor.to) !== 'self') continue;
    if (cursor.type.name === 'VariableDefinition') return [];
    if (cursor.type.name === 'VariableName') found.push(cursor.from);
  } while (cursor.next());
  return found;
}

/** What `statUses` reads beyond the owners. */
export type StatUsesWorld = TraitCodeWorld & WorldScriptsSource & WorldToolsSource & ItemScriptsSource & EffectScriptsSource & SkillScriptsSource;

/** Every use, the world's own, trait, item, Effect and Skill scripts included where `world` is given. Only a stat's
 *  `self` is a stat. */
export function statUses(owners: CodeOwners, item: StatUseItem, world?: StatUsesWorld, named: NameUseOffsets = () => []): CodeUse[] {
  const usesIn = (box: UseBox, offsets: readonly number[]) => boxUses(owners, box, [...offsets, ...named(box)]);
  const reaches = ({ owner, stat }: StatTarget) =>
    stat.id === item.statId && (item.entityId === undefined || owner.entity?.id === item.entityId);
  // Where play decides which of two same-named stats a key reads, the line is a use of each (Q19).
  const readable = ({ owner, stat }: StatTarget): StatTarget[] => (stat.enabledWhen?.length
    ? owner.stats.filter((each) => owners.codeName(each.name) === owners.codeName(stat.name)).map((each) => ({ owner, stat: each }))
    : [{ owner, stat }]);
  const referencesIn = (box: ReferenceBox) => boxReferences(owners, box)
    .filter(({ targets }) => targets.flatMap(readable).some(reaches))
    .map((reference) => reference.from);
  // An item's or Effect's `owner` is whoever holds it and a Skill's is its user, so its routes reach every entity's stats.
  const holders = owners.all.filter((owner) => owner.entity !== null).map((owner) => ({ owner }));
  const heldUses = (box: HeldScriptBox) => usesIn(box, referencesIn({ ...box, runs: holders }));
  const worldBoxUses = world ? worldScriptBoxes(world).flatMap((box) => usesIn(box, referencesIn(box))) : [];
  const statBoxUses = statCodeBoxes(owners).flatMap((box) => {
    const runs: CodeRun[] = [{ self: box.stat, owner: box.owner }, ...box.runs];
    return usesIn(box, [
      ...(runs.some((run) => routeTargets(owners, run, { root: 'self', stat: null }).some(reaches)) ? selfOffsets(box.code) : []),
      ...referencesIn(box),
    ]);
  });
  const traitBoxUses = world ? traitCodeBoxes(owners, world).flatMap((box) => usesIn(box, referencesIn(box))) : [];
  const toolBoxUses = world ? worldToolBoxes(world).flatMap((box) => usesIn(box, referencesIn(box))) : [];
  const itemBoxUses = world ? itemScriptBoxes(world).flatMap(heldUses) : [];
  const effectBoxUses = world ? effectScriptBoxes(world).flatMap(heldUses) : [];
  const skillBoxUses = world ? skillScriptBoxes(world).flatMap(heldUses) : [];
  return [...worldBoxUses, ...statBoxUses, ...traitBoxUses, ...toolBoxUses, ...itemBoxUses, ...effectBoxUses, ...skillBoxUses];
}
