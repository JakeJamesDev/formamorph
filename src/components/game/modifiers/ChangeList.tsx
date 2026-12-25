import React from 'react';
import { useTranslation } from 'react-i18next';
import { formatList } from '@/i18n/formatLocale';
import { i18n } from '@/i18n/instance';
import { cn } from '@/lib/utils';
import { amountText, boundStatName, toneClass } from './modifierText';
import type { RegenUnit } from '@/types';
import type { ChangeView, StatFacet } from './types';

/** How many owners a grouped change names before "+N more". */
export const OWNER_CAP = 6;

/** A signed amount in the gain or loss color. */
export function Amount({ amount, facet, per, className }: { amount: number; facet: StatFacet; per?: RegenUnit; className?: string }) {
  return (
    <span className={cn('tabular-nums', toneClass(amount), className)}>
      {amountText(amount, facet, per)}
    </span>
  );
}

/** One change line, with the owners of every identical change folded into it. */
interface ChangeGroup {
  change: ChangeView;
  owners: string[];
}

/** Identical stat changes (stat, facet, amount to a tenth) on several owners as one group, owners in list order. */
function grouped(changes: readonly ChangeView[]): ChangeGroup[] {
  const groups = new Map<string, ChangeGroup>();
  for (const change of changes) {
    const key = change.kind === 'stat' && change.owner
      ? JSON.stringify([change.statName, change.facet, Math.round(change.amount * 10), change.per])
      // eslint-disable-next-line i18next/no-literal-string -- a map key the player never reads
      : `own:${change.key}`;
    const group = groups.get(key);
    if (!group) groups.set(key, { change, owners: change.kind === 'stat' && change.owner ? [change.owner] : [] });
    else if (change.kind === 'stat' && change.owner && !group.owners.includes(change.owner)) group.owners.push(change.owner);
  }
  return [...groups.values()];
}

/** One change: "Max Health +10", "Trait: Night Vision", "Body: Wolf Form", "Skill: Smite". */
function changeText(change: ChangeView) {
  if (change.kind === 'trait') return i18n.t(($) => $.game.modifiers.changeTrait, { name: change.traitName });
  if (change.kind === 'body') return i18n.t(($) => $.game.modifiers.changeBody, { name: change.bodyName });
  if (change.kind === 'skill') return i18n.t(($) => $.game.modifiers.changeSkill, { name: change.skillName });
  const name = change.facet === 'max' || change.facet === 'min' ? boundStatName(change.facet, change.statName) : change.statName;
  return <>{name} <Amount amount={change.amount} facet={change.facet} per={change.per} /></>;
}

/** The owners a change applies to, the first {@link OWNER_CAP} shown until "+N more" opens the rest in place. */
function Owners({ owners }: { owners: readonly string[] }) {
  const { t } = useTranslation('game');
  const [open, setOpen] = React.useState(false);
  const shown = open ? owners : owners.slice(0, OWNER_CAP);
  const rest = owners.length - shown.length;
  return (
    <span className="text-muted-foreground">
      {' · '}{formatList(shown, 'unit')}
      {rest > 0 && (
        <>
          {' '}
          <button
            type="button"
            aria-expanded={false}
            onClick={() => setOpen(true)}
            className="rounded-sm underline underline-offset-2 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
          >
            {t(($) => $.game.modifiers.moreOwners, { count: rest })}
          </button>
        </>
      )}
    </span>
  );
}

/** What something changes, in the one style the Stats, Traits and Effects tabs share. */
export function ChangeList({ changes, label, className }: { changes: readonly ChangeView[]; label: string; className?: string }) {
  if (changes.length === 0) return null;
  return (
    <ul aria-label={label} className={cn('flex flex-wrap gap-x-2.5 text-meta', className)}>
      {grouped(changes).map(({ change, owners }) => (
        <li key={change.key}>
          {changeText(change)}
          {owners.length > 0 && <Owners owners={owners} />}
        </li>
      ))}
    </ul>
  );
}
