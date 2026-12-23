/**
 * The Skills instrument: use one Skill at a time in a fresh game under the lens, and read what each use did or why the
 * Skill can't be used.
 *
 * Presentational: the view-model arrives as a prop, and each use is a callback the Bench fulfills.
 */
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { RotateCcw } from 'lucide-react';
import { ScriptPromptLine } from '@/components/game/ScriptPromptLine';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Meta } from '@/components/ui/typography';
import { SkillIcon } from '@/lib/elementIcons';
import type { SkillBenchProps } from '@/lib/testBench/benchProps';
import type { LensOption } from '@/lib/testBench/lens';
import { SKILL_OUTCOMES, type SkillBenchOutcome, type SkillBenchScript, type SkillBenchUse } from '@/lib/testBench/skillBench';
import { skillTargetLabel } from '@/managers/skillLabels';
import { InstrumentHeading } from './InstrumentHeading';

/** One labeled picker, with a line about what it picked. */
const PickRow = ({ label, value, options, onChange, note }: {
  label: string; value: string; options: LensOption[]; onChange: (id: string) => void; note?: string;
}) => (
  <div>
    <div className="flex items-center gap-1.5">
      <Meta className="w-14 shrink-0">{label}</Meta>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger size="sm" aria-label={label} className="min-w-0 flex-grow"><SelectValue /></SelectTrigger>
        <SelectContent>
          {options.map((option) => <SelectItem key={option.id} value={option.id}>{option.name}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
    {note && <Meta as="p" className="mt-0.5 pl-[62px]">{note}</Meta>}
  </div>
);

/** What one script a use ran left that the game doesn't show. */
const ScriptReport = ({ script }: { script: SkillBenchScript }) => {
  const { t } = useTranslation('editor');
  return (
    <div className="mt-1">
      <p className="text-meta font-medium">{script.title}</p>
      {script.unkept.length > 0 && <Meta as="p">{t(($) => $.editor.skillsInstrument.unkept)}</Meta>}
      {script.unkept.map((line, i) => <Meta key={i} as="p" className="break-words pl-2">{line}</Meta>)}
      {script.problems.map((line, i) => <p key={i} className="break-words text-meta text-warning">{line}</p>)}
    </div>
  );
};

/** One use: who used what on whom, whether it hit, and each change under the entity it changed. */
const UseRow = ({ use }: { use: SkillBenchUse }) => {
  const { t } = useTranslation('editor');
  return (
    <div className="rounded-md border p-1.5">
      <div className="flex items-baseline gap-1.5">
        <span className="min-w-0 flex-grow text-label">{use.title}</span>
        <Meta className="shrink-0 rounded bg-muted px-1">
          {use.hit ? t(($) => $.editor.skillsInstrument.hit) : t(($) => $.editor.skillsInstrument.missed)}
        </Meta>
      </div>
      {use.rolled && (
        <Meta as="p">{t(($) => $.editor.skillsInstrument.rolled, { roll: Math.floor(use.rolled.roll), chance: use.rolled.chance })}</Meta>
      )}
      {use.changes.map((change) => (
        <div key={change.holderId} className="mt-1">
          <p className="text-meta font-medium">{change.name}</p>
          {change.lines.map((line, i) => <Meta key={i} as="p">{line}</Meta>)}
        </div>
      ))}
      {use.notes.map((note, i) => <Meta key={i} as="p" className="mt-1">{note}</Meta>)}
      {use.scripts.map((script, i) => <ScriptReport key={i} script={script} />)}
      {use.changes.length === 0 && use.notes.length === 0 && use.scripts.length === 0 && (
        <Meta as="p" className="mt-1">{t(($) => $.editor.skillsInstrument.nothingChanged)}</Meta>
      )}
    </div>
  );
};

export function SkillsInstrument({
  data, prompts, onUserChange, onSkillChange, onTargetChange, onOutcomeChange, onUse, onStartOver,
}: SkillBenchProps) {
  const { t } = useTranslation('editor');
  const refusalId = useId();
  const outcomeLabels: Record<SkillBenchOutcome, string> = {
    roll: t(($) => $.editor.skillsInstrument.outcomes.roll),
    hit: t(($) => $.editor.skillsInstrument.outcomes.hit),
    miss: t(($) => $.editor.skillsInstrument.outcomes.miss),
  };
  const statsOf = (name: string, stats: string) => (
    <Meta as="p">{stats ? t(($) => $.editor.skillsInstrument.statsOf, { name, stats }) : t(($) => $.editor.skillsInstrument.noStats, { name })}</Meta>
  );
  return (
    <ScrollArea landingRoom className="h-full">
      <div className="space-y-2 pr-2">
        <PickRow
          label={t(($) => $.editor.skillsInstrument.user)} value={data.userId} options={data.users} onChange={onUserChange}
        />
        {data.skillId === null ? (
          <Meta as="p">{t(($) => $.editor.skillsInstrument.noSkills, { name: data.userName })}</Meta>
        ) : (
          <>
            <PickRow
              label={t(($) => $.editor.skillsInstrument.skill)} value={data.skillId} options={data.skills} onChange={onSkillChange}
              note={data.skillFacts}
            />
            {data.targets.length > 0 ? (
              <PickRow
                label={t(($) => $.editor.skillsInstrument.target)} value={data.targetId} options={data.targets} onChange={onTargetChange}
              />
            ) : data.targetKind && (
              <div className="flex items-center gap-1.5">
                <Meta className="w-14 shrink-0">{t(($) => $.editor.skillsInstrument.target)}</Meta>
                <span className="text-label">{skillTargetLabel(data.targetKind)}</span>
              </div>
            )}
            <PickRow
              label={t(($) => $.editor.skillsInstrument.outcome)} value={data.outcome}
              options={SKILL_OUTCOMES.map((id) => ({ id, name: outcomeLabels[id] }))}
              onChange={(id) => { const outcome = SKILL_OUTCOMES.find((one) => one === id); if (outcome) onOutcomeChange(outcome); }}
            />
          </>
        )}
        <div className="flex items-center gap-2">
          {data.skillId !== null && (
            <Button size="sm" onClick={onUse} disabled={data.refusal !== null} aria-describedby={data.refusal ? refusalId : undefined}>
              <SkillIcon className="mr-1 h-3.5 w-3.5" aria-hidden />
              {t(($) => $.editor.skillsInstrument.use)}
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={onStartOver} disabled={data.uses.length === 0 && !prompts}>
            <RotateCcw className="mr-1 h-3.5 w-3.5" aria-hidden />
            {t(($) => $.editor.skillsInstrument.startOver)}
          </Button>
        </div>
        {prompts && <ScriptPromptLine store={prompts} />}
        {data.refusal && <p id={refusalId} role="status" className="text-meta text-warning">{data.refusal}</p>}

        {/* Under the buttons, so a line that wraps after a use never moves Use Skill. */}
        <InstrumentHeading label={t(($) => $.editor.skillsInstrument.statsNow)} />
        {statsOf(data.userName, data.userStats)}
        {data.targetId && data.targetId !== data.userId && statsOf(data.targetName, data.targetStats)}

        <InstrumentHeading
          label={t(($) => $.editor.skillsInstrument.uses)}
          note={data.uses.length ? t(($) => $.editor.skillsInstrument.usesNote) : undefined}
        />
        {data.uses.length === 0 ? (
          <Meta as="p">{t(($) => $.editor.skillsInstrument.noUses)}</Meta>
        ) : (
          <div className="space-y-1">
            {data.uses.map((use) => <UseRow key={use.turn} use={use} />)}
          </div>
        )}
      </div>
    </ScrollArea>
  );
}
