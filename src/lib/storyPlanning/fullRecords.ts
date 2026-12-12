import type { DictionaryEntry } from '@/types';
import type { ChipScene } from '../chipValues/chipScene';
import { chipValues } from '../chipValues/chipValues';
import { buildDictionaryContext } from '../dictionaryUtils';
import { buildLocationContext, NOT_HERE_LINE, type StrangerLabels } from '../locationContext';
import { renderPromptTemplate } from '../promptTemplate';
import type { PlanRecord } from './planRecords';

/**
 * Records in full, as narration's own blocks print them: a place elsewhere keeps its "Not here" line and an entity
 * its Presence line. With `labels`, by entity id, each character that has one goes by it alone. Without them, a
 * character prints as the scene's roster prints it.
 */
export function fullRecords(
  scene: ChipScene, lore: readonly DictionaryEntry[], picked: readonly Pick<PlanRecord, 'kind' | 'id'>[], labels?: StrangerLabels,
): string {
  const ids = (kind: PlanRecord['kind']) => picked.filter((r) => r.kind === kind).map((r) => r.id);
  const places = ids('location').flatMap((id) => scene.locations.find((l) => l.id === id) ?? [])
    .map((l) => scene.resolve(buildLocationContext(l, { format: 'markdown' })) + (l.id === scene.location?.id ? '' : NOT_HERE_LINE));
  const cast = ids('entity');
  const entities = cast.length
    ? renderPromptTemplate(`<ENTITIES|selected.presence.${labels ? 'knownname.' : ''}norange.nodescription.markdown>`, chipValues({
      ...scene, ...(labels && { strangerLabels: labels }),
      selection: { records: cast.map((id) => ({ kind: 'entity', id, tier: 'full', keys: [] })), lore: [] },
    }))
    : '';
  const entries = buildDictionaryContext(ids('lore').flatMap((id) => lore.find((e) => e.id === id) ?? []), false);
  return [...places, entities, scene.resolve(entries)].map((block) => block.trimEnd()).filter(Boolean).join('\n\n');
}
