import { optionItemLines, optionRowLines, type OptionRowLinesWorld } from '@/lib/optionStatRowLines';
import { cn } from '@/lib/utils';
import { useTranslation } from 'react-i18next';
import { ChangeList } from './modifiers/ChangeList';
import type { OptionModifierRow, PersonaRef, Placement } from '@/types';

/** The Option context a list needs: the world's stats and entities, and whether this is the in-play tab. */
export interface OptionRowsView {
  world: OptionRowLinesWorld;
  /** The in-play tab leaves starting rows out. */
  play?: boolean;
  /** Who the player plays as, which decides where each Starting Item goes. */
  persona?: PersonaRef;
}

/** One Option value's stat rows under its name, in the change style ("Gold +100"), then its Starting Items
 *  outside the in-play tab. Draws nothing when no row is readable. `lead` names a Boolean's state ("When On"). */
export function OptionStatRowList({ rows, items, view, resolveText, lead, className }: {
  rows: readonly OptionModifierRow[] | undefined;
  items?: readonly Placement[];
  view: OptionRowsView | undefined;
  resolveText: (text: string) => string;
  lead?: string;
  className?: string;
}) {
  const { t } = useTranslation('game');
  if (!view) return null;
  const lines = optionRowLines(rows, view.world, { play: view.play, resolveText });
  const itemLines = view.play ? [] : optionItemLines(items, view.world, view.persona, resolveText);
  if (!lines.length && !itemLines.length) return null;
  return (
    <>
      {lead && <span className="mt-2 block text-meta text-muted-foreground">{lead}</span>}
      <div className={cn('mt-1', className)} data-testid="option-stat-rows">
        <ChangeList
          label={t(($) => $.game.optionStatRows.changes)}
          changes={lines.map((line, index) => ({ key: String(index), kind: 'stat' as const, statName: line.label, ...(line.owner && { owner: line.owner }), facet: line.facet, amount: line.amount, ...(line.per && { per: line.per }) }))}
        />
        {itemLines.length > 0 && (
          <ul className="list-inside list-disc text-helper text-muted-foreground">
            {itemLines.map((line, index) => <li key={`item-${index}`}>{line}</li>)}
          </ul>
        )}
      </div>
    </>
  );
}
