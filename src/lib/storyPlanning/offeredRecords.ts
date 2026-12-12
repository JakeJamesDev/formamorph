import type { ChipScene } from '../chipValues/chipScene';
import { namedRecordIds } from '../contextSelection';
import { relatedIds, relationshipCast } from '../entityRelationships';
import type { PlanRecord } from './planRecords';

/** The most records a turn offers. */
const MOST_OFFERED = 2;

/**
 * One or two unused records the scene leads to, to offer narration as optional: none when nothing links. A record
 * links by a relationship to someone present, by a text that names the other one, or by standing close. It ranks
 * by how many of these hold, then in that order, then as the index lists it. An away character ranks last.
 * `skip` holds the records offered lately. The same input always gives the same records.
 */
export function offerRecords(
  scene: ChipScene, records: readonly PlanRecord[], action: string, skip: ReadonlySet<string> = new Set(),
): PlanRecord[] {
  const held = new Set(scene.lore.map((e) => e.id));
  const named = new Set(namedRecordIds(action, records));
  const anchors = records.filter((r) => r.reach === 'here');
  const related = relatedIds(relationshipCast(scene.entities, scene.persona?.entity ?? null, scene.playedEntities), scene.presentIds);
  const namedByAnchors = new Set(namedRecordIds(anchors.map((r) => r.text).join('\n'), records));
  const linked = records
    .filter((r) => !r.used && r.reach !== 'here' && !held.has(r.id) && !named.has(r.id) && !skip.has(r.id))
    .flatMap((record, order) => {
      const links = [related.has(record.id), namedByAnchors.has(record.id) || namedRecordIds(record.text, anchors).length > 0, record.reach === 'nearby'];
      const count = links.filter(Boolean).length;
      return count ? [{ record, order, count, strongest: links.indexOf(true) }] : [];
    });
  return linked
    .sort((a, b) => Number(!!a.record.away) - Number(!!b.record.away) || b.count - a.count || a.strongest - b.strongest || a.order - b.order)
    .slice(0, MOST_OFFERED)
    .map((l) => l.record);
}
