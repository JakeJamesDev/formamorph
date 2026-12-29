import { mediaHolds, mediaSections } from '@/lib/mediaIndex';
import { mediaFallback, mediaKeeps } from '@/lib/mediaSelection';
import type { RuleContext, TabRules } from '../rules';

/** Whether the gallery, as the author has it filtered and searched, still holds the selection. */
export const holdsMedia = (id: string, world: RuleContext['world'], view: RuleContext['view']): boolean => mediaKeeps(world, id, {
  filter: view.get('mediaFilter'), grouping: view.get('mediaGrouping'), term: view.get('listFilter').trim(),
});

/**
 * History asks the world alone, so a jump opens a card the filter hides now. The selection also depends on the
 * filter and the search. A deleted image gives its gallery's last image.
 */
export const mediaRules: TabRules = {
  opens: (id, { world }) => mediaHolds(world, id),
  keeps: (id, { world, view }) => holdsMedia(id, world, view),
  replacement: (id, { world }) => mediaFallback(mediaSections(world).flatMap((s) => s.items), id),
};
