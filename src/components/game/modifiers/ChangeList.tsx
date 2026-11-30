import { cn } from '@/lib/utils';
import { amountText, FACET_LABELS, toneClass } from './modifierText';
import type { ChangeView, StatFacet } from './types';

/** A signed amount in the gain or loss color. */
export function Amount({ amount, facet, className }: { amount: number; facet: StatFacet; className?: string }) {
  return (
    <span className={cn('tabular-nums', toneClass(amount), className)}>
      {amountText(amount, facet)}
    </span>
  );
}

/** One change: "Max Health +10", "Trait: Night Vision", "Body: Wolf Form". */
function changeText(change: ChangeView) {
  if (change.kind === 'trait') return <>Trait: {change.traitName}</>;
  if (change.kind === 'body') return <>Body: {change.bodyName}</>;
  const name = change.facet === 'max' || change.facet === 'min' ? `${FACET_LABELS[change.facet]} ${change.statName}` : change.statName;
  return <>{change.owner && `${change.owner}: `}{name} <Amount amount={change.amount} facet={change.facet} /></>;
}

/** What something changes, in the one style the Stats, Traits and Effects tabs share. */
export function ChangeList({ changes, label, className }: { changes: readonly ChangeView[]; label: string; className?: string }) {
  if (changes.length === 0) return null;
  return (
    <ul aria-label={label} className={cn('flex flex-wrap gap-x-2.5 text-meta', className)}>
      {changes.map((change) => <li key={change.key}>{changeText(change)}</li>)}
    </ul>
  );
}
