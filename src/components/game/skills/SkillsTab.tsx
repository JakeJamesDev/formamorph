import { useTranslation } from 'react-i18next';
import { Lock } from 'lucide-react';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Meta } from '@/components/ui/typography';
import type { SkillRowView } from '@/lib/skillRows';
import { timeText } from '../modifiers/modifierText';
import { PanelOwnerCard } from '../PanelOwnerCard';

/** One held Skill, laid out as an Effect row: name and time left, description, cost, and why it can't be used. */
function SkillRow({ row }: { row: SkillRowView }) {
  const left = row.hoursLeft > 0 ? timeText({ kind: 'timed', hoursLeft: row.hoursLeft }) : null;
  return (
    <li className="rounded px-1 py-1 hover:bg-accent/50">
      <span className="flex items-baseline gap-1.5">
        <span className="inline-flex min-w-0 items-center gap-1.5 font-medium">
          <span className="truncate">{row.name}</span>
          {row.reason && <Lock className="h-3 w-3 shrink-0 text-muted-foreground" aria-hidden />}
        </span>
        {left && <Meta className="ml-auto shrink-0">{left}</Meta>}
      </span>
      {row.description && <span className="block text-label text-muted-foreground">{row.description}</span>}
      {row.cost && <Meta className="block">{row.cost}</Meta>}
      {row.reason && <span className="block text-label text-muted-foreground">{row.reason}</span>}
    </li>
  );
}

/** The held Skills of one holder. */
export function SkillRows({ rows }: { rows: readonly SkillRowView[] }) {
  const { t } = useTranslation('play');
  if (rows.length === 0) return <p role="status" className="px-2 py-4 text-center text-label text-muted-foreground">{t(($) => $.play.skills.empty)}</p>;
  return (
    <ul aria-label={t(($) => $.play.skills.label)}>
      {rows.map((row) => <SkillRow key={row.key} row={row} />)}
    </ul>
  );
}

/** One holder's card: a null `ownerName` reads You. */
export interface SkillsOwner { key: string; ownerName: string | null; rows: readonly SkillRowView[] }

/** The side panel's Skills tab: one owner card per holder. */
export function SkillsTab({ owners }: { owners: readonly SkillsOwner[] }) {
  const { t } = useTranslation('play');
  return (
    <ScrollArea className="h-full">
      <div className="space-y-2 pb-2">
        {owners.map(({ key, ownerName, rows }) => (
          <PanelOwnerCard key={key} role="region" aria-label={ownerName === null ? t(($) => $.play.skills.yourLabel) : t(($) => $.play.skills.ownerLabel, { name: ownerName })}
            name={ownerName ?? t(($) => $.play.you)} entity>
            <SkillRows rows={rows} />
          </PanelOwnerCard>
        ))}
      </div>
    </ScrollArea>
  );
}
