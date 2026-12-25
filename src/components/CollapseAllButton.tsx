import { ChevronsDownUp, ChevronsUpDown } from 'lucide-react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Tip } from '@/components/ui/tooltip';
import type { CollapseNoun, ListCollapse } from '@/components/treeCollapse';

/** The button's tip: what a click does to the list. */
function collapseTip(t: TFunction<'game'>, noun: CollapseNoun, anyOpen: boolean): string {
  switch (noun) {
    case 'bodies': return anyOpen ? t(($) => $.game.listEditor.collapseAll.bodies) : t(($) => $.game.listEditor.expandAll.bodies);
    case 'connections': return anyOpen ? t(($) => $.game.listEditor.collapseAll.connections) : t(($) => $.game.listEditor.expandAll.connections);
    case 'effects': return anyOpen ? t(($) => $.game.listEditor.collapseAll.effects) : t(($) => $.game.listEditor.expandAll.effects);
    case 'entities': return anyOpen ? t(($) => $.game.listEditor.collapseAll.entities) : t(($) => $.game.listEditor.expandAll.entities);
    case 'entries': return anyOpen ? t(($) => $.game.listEditor.collapseAll.entries) : t(($) => $.game.listEditor.expandAll.entries);
    case 'groups': return anyOpen ? t(($) => $.game.listEditor.collapseAll.groups) : t(($) => $.game.listEditor.expandAll.groups);
    case 'items': return anyOpen ? t(($) => $.game.listEditor.collapseAll.items) : t(($) => $.game.listEditor.expandAll.items);
    case 'locations': return anyOpen ? t(($) => $.game.listEditor.collapseAll.locations) : t(($) => $.game.listEditor.expandAll.locations);
    case 'openings': return anyOpen ? t(($) => $.game.listEditor.collapseAll.openings) : t(($) => $.game.listEditor.expandAll.openings);
    case 'placeholders': return anyOpen ? t(($) => $.game.listEditor.collapseAll.placeholders) : t(($) => $.game.listEditor.expandAll.placeholders);
    case 'scripts': return anyOpen ? t(($) => $.game.listEditor.collapseAll.scripts) : t(($) => $.game.listEditor.expandAll.scripts);
    case 'skills': return anyOpen ? t(($) => $.game.listEditor.collapseAll.skills) : t(($) => $.game.listEditor.expandAll.skills);
    case 'stats': return anyOpen ? t(($) => $.game.listEditor.collapseAll.stats) : t(($) => $.game.listEditor.expandAll.stats);
    case 'traits': return anyOpen ? t(($) => $.game.listEditor.collapseAll.traits) : t(($) => $.game.listEditor.expandAll.traits);
    case 'values': return anyOpen ? t(($) => $.game.listEditor.collapseAll.values) : t(($) => $.game.listEditor.expandAll.values);
  }
}

/** The header button that collapses every card of a list, or expands them all once none is open. `toolbar` matches
 *  the list toolbar's 36px controls with an outline; card headers keep the small ghost icon. */
export function CollapseAllButton({ anyOpen, noun, onClick, disabled = false, toolbar = false }: {
  anyOpen: boolean;
  /** What the list holds: `values` reads "Collapse all values". */
  noun: CollapseNoun;
  onClick: () => void;
  /** Shown but inert, while the list has nothing to collapse. */
  disabled?: boolean;
  toolbar?: boolean;
}) {
  const { t } = useTranslation('game');
  const icon = toolbar ? 'h-4 w-4' : 'h-3.5 w-3.5';
  return (
    <Tip tip={collapseTip(t, noun, anyOpen)}>
      <Button
        type="button"
        variant={toolbar ? 'outline' : 'ghost'}
        size="icon"
        className={toolbar ? 'h-9 w-9 shrink-0' : 'h-6 w-6'}
        onClick={onClick}
        disabled={disabled}
      >
        {anyOpen ? <ChevronsDownUp className={icon} /> : <ChevronsUpDown className={icon} />}
      </Button>
    </Tip>
  );
}

/** Collapse All for a tree: closes every parent row when any is open, opens them all otherwise. */
export function TreeCollapseAllButton({ collapse, shown }: {
  collapse: ListCollapse;
  /** Whether the host draws the tree right now; a flat match list in its place disables the button. */
  shown: boolean;
}) {
  const parents = collapse.parents ?? [];
  const { value, update } = collapse.state;
  const anyOpen = !parents.length || parents.some((id) => !value.collapsed.has(id));
  return (
    <CollapseAllButton
      anyOpen={anyOpen}
      noun={collapse.noun}
      disabled={!shown || !parents.length}
      toolbar
      onClick={() => update((prev) => ({ ...prev, collapsed: new Set(anyOpen ? parents : []) }))}
    />
  );
}
