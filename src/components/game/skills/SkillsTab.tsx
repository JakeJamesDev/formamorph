import { useTranslation } from 'react-i18next';
import { useEffect, useState } from 'react';
import { Lock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CompactSelectionRow } from '@/components/ui/compact-selection-row';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Meta } from '@/components/ui/typography';
import type { SkillTarget } from '@/lib/actionList';
import type { SkillRowView } from '@/lib/skillRows';
import { YOU } from '@/lib/skillUse';
import { timeText } from '../modifiers/modifierText';
import { PanelOwnerCard } from '../PanelOwnerCard';

/** What the player's rows do with a Skill. */
export interface SkillUseControls {
  /** Off while a turn runs and on a past page. */
  disabled: boolean;
  /** Everyone present, each under its label. */
  present: readonly SkillTarget[];
  /** `target` is null for a Skill that asks for none. */
  onUse: (row: SkillRowView, target: SkillTarget | null) => void;
  onCancel: (row: SkillRowView) => void;
}

/** Use, which is Cancel in the same spot while the Skill waits (R18). A Skill with a target pick lists the player first. */
function UseControl({ row, use }: { row: SkillRowView; use: SkillUseControls }) {
  const { t } = useTranslation('play');
  const [open, setOpen] = useState(false);
  const off = use.disabled || (!row.waiting && row.reason !== null);
  useEffect(() => { if (off || row.waiting) setOpen(false); }, [off, row.waiting]);
  const { name } = row;
  // Both labels take one width, so the spot never moves.
  const face = {
    variant: 'outline' as const, size: 'xs' as const, className: 'h-7 min-w-16 shrink-0', disabled: off,
    'aria-label': row.waiting ? t(($) => $.play.skills.cancelNamed, { name }) : t(($) => $.play.skills.useNamed, { name }),
    children: row.waiting ? t(($) => $.play.skills.cancel) : t(($) => $.play.skills.use),
  };
  if (!row.picksTarget) return <Button {...face} onClick={() => (row.waiting ? use.onCancel(row) : use.onUse(row, null))} />;
  const pick = (target: SkillTarget) => { use.onUse(row, target); setOpen(false); };
  return (
    <Popover
      open={open && !row.waiting}
      onOpenChange={(next) => {
        if (!row.waiting) setOpen(next);
        else if (next) use.onCancel(row);
      }}
    >
      <PopoverTrigger asChild pressOpen>
        <Button {...face} {...(row.waiting && { 'aria-haspopup': undefined, 'aria-expanded': undefined })} />
      </PopoverTrigger>
      <PopoverContent align="end" className="w-64 space-y-2 p-3">
        <p className="text-label font-medium">{t(($) => $.play.skills.useOn, { name })}</p>
        <div role="group" aria-label={t(($) => $.play.skills.useOn, { name })}>
          <CompactSelectionRow onClick={() => pick({ owner: YOU, name: t(($) => $.play.you) })}>{t(($) => $.play.you)}</CompactSelectionRow>
          {use.present.map((target) => (
            <CompactSelectionRow key={target.owner.kind === 'entity' ? target.owner.id : target.owner.kind} onClick={() => pick(target)}>{target.name}</CompactSelectionRow>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

/** One held Skill, laid out as an Effect row: name and time left, description, cost, and why it can't be used. */
function SkillRow({ row, use }: { row: SkillRowView; use?: SkillUseControls }) {
  const { t } = useTranslation('play');
  const left = row.waiting ? t(($) => $.play.skills.waiting)
    : row.hoursLeft > 0 ? timeText({ kind: 'timed', hoursLeft: row.hoursLeft }) : null;
  const facts = (
    <>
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
    </>
  );
  return (
    <li className="flex items-start gap-2 rounded px-1 py-1 hover:bg-accent/50">
      <div className="min-w-0 flex-1">{facts}</div>
      {use && <UseControl row={row} use={use} />}
    </li>
  );
}

/** The held Skills of one holder. `use` puts Use on each row. */
export function SkillRows({ rows, use }: { rows: readonly SkillRowView[]; use?: SkillUseControls }) {
  const { t } = useTranslation('play');
  if (rows.length === 0) return <p role="status" className="px-2 py-4 text-center text-label text-muted-foreground">{t(($) => $.play.skills.empty)}</p>;
  return (
    <ul aria-label={t(($) => $.play.skills.label)}>
      {rows.map((row) => <SkillRow key={row.key} row={row} use={use} />)}
    </ul>
  );
}

/** One holder's card: a null `ownerName` reads You. */
export interface SkillsOwner { key: string; ownerName: string | null; rows: readonly SkillRowView[]; use?: SkillUseControls }

/** The side panel's Skills tab: one owner card per holder. */
export function SkillsTab({ owners }: { owners: readonly SkillsOwner[] }) {
  const { t } = useTranslation('play');
  return (
    <ScrollArea className="h-full">
      <div className="space-y-2 pb-2">
        {owners.map(({ key, ownerName, rows, use }) => (
          <PanelOwnerCard key={key} role="region" aria-label={ownerName === null ? t(($) => $.play.skills.yourLabel) : t(($) => $.play.skills.ownerLabel, { name: ownerName })}
            name={ownerName ?? t(($) => $.play.you)} entity>
            <SkillRows rows={rows} use={use} />
          </PanelOwnerCard>
        ))}
      </div>
    </ScrollArea>
  );
}
