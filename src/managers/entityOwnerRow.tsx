import { EntityIcon } from '@/lib/elementIcons';
import type { Entity } from '@/types';
import type { TreeRowSpec } from './SortableTree';

/** The row of an entity that heads the records it owns in a tree, all but its label. */
export const entityOwnerRow = (entity: Pick<Entity, 'persona' | 'customPersona'>) => ({
  lead: 'chevron',
  collapseLabels: ['Expand entity', 'Collapse entity'],
  icon: <EntityIcon className="h-4 w-4 shrink-0" aria-hidden />,
  heading: 'icon',
  meta: entity.customPersona ? 'Custom Persona' : entity.persona ? 'Playable' : 'Entity',
}) satisfies Partial<TreeRowSpec>;
