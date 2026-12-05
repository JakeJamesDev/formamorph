import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown } from 'lucide-react';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Meta } from '@/components/ui/typography';
import { cn } from '@/lib/utils';
import { PanelOwnerCard } from '../PanelOwnerCard';
import { ChangeList } from './ChangeList';
import { timeText } from './modifierText';
import type { EffectRowView } from './types';

/** One held Effect, laid out as a trait row: name, description, and what it changes once expanded. */
function EffectRow({ row, expanded, onToggle }: { row: EffectRowView; expanded: boolean; onToggle: () => void }) {
  const { t } = useTranslation('play');
  const expandable = row.changes.length > 0;
  const head = (
    <>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-1.5">
          <span className="min-w-0 truncate font-medium">{row.name}</span>
          {row.copies > 1 && (
            <span className="shrink-0 rounded bg-secondary px-1 text-meta tabular-nums text-secondary-foreground" aria-label={t(($) => $.play.effects.copies, { count: row.copies })}>
              {t(($) => $.play.times, { count: row.copies })}
            </span>
          )}
          <Meta className="ml-auto shrink-0">{timeText(row.time)}</Meta>
        </span>
        {row.description && <span className="block text-label text-muted-foreground">{row.description}</span>}
      </span>
      {expandable && (
        <ChevronDown className={cn('mt-1 h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform', !expanded && '-rotate-90')} aria-hidden />
      )}
    </>
  );
  return (
    <li className="rounded px-1 py-1 hover:bg-accent/50">
      {expandable ? (
        <button type="button" aria-expanded={expanded} onClick={onToggle} className="flex w-full items-start gap-1 text-left">{head}</button>
      ) : <div className="flex items-start gap-1">{head}</div>}
      {expanded && <ChangeList changes={row.changes} label={t(($) => $.play.effects.changes, { name: row.name })} className="mt-1" />}
    </li>
  );
}

/** The held named Effects of one holder. `defaultExpanded` names the rows that start open. */
export function EffectRows({ rows, defaultExpanded = [] }: { rows: readonly EffectRowView[]; defaultExpanded?: readonly string[] }) {
  const { t } = useTranslation('play');
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set(defaultExpanded));
  if (rows.length === 0) return <p role="status" className="px-2 py-4 text-center text-label text-muted-foreground">{t(($) => $.play.effects.empty)}</p>;
  const flip = (key: string) => setExpanded((now) => {
    const next = new Set(now);
    if (!next.delete(key)) next.add(key);
    return next;
  });
  return (
    <ul aria-label={t(($) => $.play.effects.label)}>
      {rows.map((row) => <EffectRow key={row.key} row={row} expanded={expanded.has(row.key)} onToggle={() => flip(row.key)} />)}
    </ul>
  );
}

/** One holder's card: a null `ownerName` reads You; `you` marks the played persona's named card. */
export interface EffectsOwner { key: string; ownerName: string | null; you?: boolean; rows: readonly EffectRowView[]; defaultExpanded?: readonly string[] }

/** The side panel's Effects tab: one owner card per holder. */
export function EffectsTab({ owners }: { owners: readonly EffectsOwner[] }) {
  const { t } = useTranslation('play');
  return (
    <ScrollArea className="h-full">
      <div className="space-y-2 pb-2">
        {owners.map(({ key, ownerName, you = false, rows, defaultExpanded }) => (
          <PanelOwnerCard key={key} role="region" aria-label={ownerName === null ? t(($) => $.play.effects.yourLabel) : t(($) => $.play.effects.ownerLabel, { name: ownerName })}
            name={ownerName ?? t(($) => $.play.you)} entity you={you}>
            <EffectRows rows={rows} defaultExpanded={defaultExpanded} />
          </PanelOwnerCard>
        ))}
      </div>
    </ScrollArea>
  );
}
