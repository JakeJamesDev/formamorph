import { i18n } from '@/i18n/instance';
import { EntityIcon } from '@/lib/elementIcons';
import type { Entity } from '@/types';
import type { TreeRowSpec } from './SortableTree';

/** The row of an entity that heads the records it owns in a tree, all but its label. */
export const entityOwnerRow = (entity: Pick<Entity, 'persona' | 'customPersona'>) => ({
  lead: 'chevron',
  collapseLabels: [i18n.t(($) => $.editor.entityOwnerRow.expandEntity), i18n.t(($) => $.editor.entityOwnerRow.collapseEntity)],
  icon: <EntityIcon className="h-4 w-4 shrink-0" aria-hidden />,
  heading: 'icon',
  meta: entity.customPersona
    ? i18n.t(($) => $.editor.entityOwnerRow.customPersona)
    : entity.persona ? i18n.t(($) => $.editor.entityOwnerRow.playable) : i18n.t(($) => $.editor.entityOwnerRow.entity),
}) satisfies Partial<TreeRowSpec>;
