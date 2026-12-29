/** The Stat Term editor: a Skill row's amount or power as an equation, its popover, and the live preview. */
import { useEffect, useId, useRef, useState, type ReactNode, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { WorldInput } from '@/components/editor/WorldField';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { QuietTrashButton } from '@/components/ui/quiet-trash-button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { BROKEN_CLASS, MUTED_SENTENCE_TOKEN_CLASS, brokenMark } from '@/components/ui/sentence-token';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { FieldError, SectionTitle } from '@/components/ui/typography';
import { fieldFrame, fieldHolds } from '@/lib/historyField';
import { statStartValue } from '@/lib/statDescriptorGeometry';
import {
  STAT_TERM_DIRECTIONS, STAT_TERM_PARTS, STAT_TERM_SIDES, amountWithTerms, powerWithTerms, scaledAmount, scaledPower, type TermStatOf,
} from '@/lib/statTerms';
import { cn } from '@/lib/utils';
import { randomUUID } from '@/lib/uuid';
import type { AmountScale, PowerScale, SkillEffectRow, SkillStatRow, Stat, StatTerm } from '@/types';
import { AmountInput, PowerInput, StatOptions, StatSelect, useStatOwners } from './ItemEffectsFields';
import type { StrengthToken } from './ModifierSentence';
import { useModifierWorld } from './modifierWorld';

type T = TFunction<'editor'>;
type Limits = Pick<PowerScale, 'atLeast' | 'atMost'>;
type Frame = ReturnType<typeof fieldFrame>;

/** The history frames of a row's `scale`: one of its own fields, one term, or a field of one term. */
interface ScaleFrames {
  field: (field: keyof AmountScale) => Frame;
  term: (termId: string, field?: keyof StatTerm) => Frame;
  /** The add control, which also stands in for a term that is gone. */
  addTerm: () => Frame;
}

const scaleFrames = (rowId: string): ScaleFrames => ({
  field: (field) => fieldFrame('rows', rowId, 'scale', field),
  term: (termId, field) => fieldFrame('rows', rowId, 'scale', 'terms', termId, ...(field ? [field] : [])),
  addTerm: () => ({ ...fieldFrame('rows', rowId, 'scale', 'terms'), ...fieldHolds('rows', rowId, 'scale', 'terms') }),
});

/** Stands for the equation while the words around it are looked up. */
const EQUATION_SLOT = '\uFFFC';

/** A term's stat with its side and part, as the sentence reads it. */
function termStatText(t: T, { of, part }: StatTerm, name: string): string {
  const user = of === 'user';
  switch (part) {
    case 'value': return user ? t(($) => $.editor.statTerms.userStat.value, { name }) : t(($) => $.editor.statTerms.targetStat.value, { name });
    case 'max': return user ? t(($) => $.editor.statTerms.userStat.max, { name }) : t(($) => $.editor.statTerms.targetStat.max, { name });
    case 'missing': return user ? t(($) => $.editor.statTerms.userStat.missing, { name }) : t(($) => $.editor.statTerms.targetStat.missing, { name });
    case 'percent': return user ? t(($) => $.editor.statTerms.userStat.percent, { name }) : t(($) => $.editor.statTerms.targetStat.percent, { name });
  }
}

/** `equation` with the limits after it. */
function withLimits(t: T, equation: string, { atLeast, atMost }: Limits): string {
  if (atLeast !== undefined && atMost !== undefined) return t(($) => $.editor.statTerms.withBoth, { equation, atLeast, atMost });
  if (atLeast !== undefined) return t(($) => $.editor.statTerms.withAtLeast, { equation, atLeast });
  return atMost !== undefined ? t(($) => $.editor.statTerms.withAtMost, { equation, atMost }) : equation;
}

interface Equation { text: string; shown: ReactNode; broken: boolean }

/** `text`, which holds {@link EQUATION_SLOT}, with `inner` in the slot. */
function filled(text: string, inner: ReactNode, around: (part: string) => ReactNode = (part) => part): ReactNode {
  const [before, after] = text.split(EQUATION_SLOT);
  return <>{before && around(before)}{inner}{after && around(after)}</>;
}

/** The base and each term in order, a deleted stat's term marked. A base of 0 is left out. */
function sumOf(t: T, base: number, terms: readonly StatTerm[], nameOf: (statId: string) => string | undefined): Equation {
  let sum: Equation | null = null;
  if (base !== 0) {
    const text = base < 0 ? t(($) => $.editor.statTerms.minusBase, { base: -base }) : t(($) => $.editor.statTerms.base, { base });
    sum = { text, shown: text, broken: false };
  }
  for (const term of terms) {
    const name = nameOf(term.statId);
    const stat = termStatText(t, term, name ?? t(($) => $.editor.statTerms.unknownStat));
    const minus = term.multiplier < 0;
    const multiplier = Math.abs(term.multiplier);
    const mark = (part: string) => (name === undefined ? <span className={BROKEN_CLASS}>{part}{brokenMark}</span> : part);
    if (!sum) {
      const text = minus ? t(($) => $.editor.statTerms.term.minusFirst, { multiplier, stat }) : t(($) => $.editor.statTerms.term.first, { multiplier, stat });
      sum = { text, shown: mark(text), broken: name === undefined };
      continue;
    }
    const added = (before: string) => (minus
      ? t(($) => $.editor.statTerms.term.minus, { before, multiplier, stat }) : t(($) => $.editor.statTerms.term.plus, { before, multiplier, stat }));
    sum = { text: added(sum.text), shown: filled(added(EQUATION_SLOT), sum.shown, mark), broken: sum.broken || name === undefined };
  }
  return sum ?? { text: '', shown: null, broken: false };
}

/** The sentence's equation: `sum` inside `frame`, which holds {@link EQUATION_SLOT}. */
const equationOf = (t: T, frame: string, sum: Equation): NonNullable<StrengthToken['equation']> => ({
  text: frame.replace(EQUATION_SLOT, () => sum.text),
  shown: filled(frame, sum.shown),
  ...(sum.broken && { broken: t(($) => $.editor.statTerms.brokenReason) }),
});

/** The Skill rows' amount and power tokens. `manyTargets` = the Skill can reach more than one target. */
export function useStrengthTokens(manyTargets: boolean) {
  const { t } = useTranslation('editor');
  const { label } = useModifierWorld();
  const { known } = useStatOwners();
  const nameOf = (statId: string) => {
    const stat = known.get(statId);
    return stat && label(stat.name);
  };
  const perTarget = (row: SkillStatRow | SkillEffectRow) =>
    manyTargets && row.on === 'user' && !!row.scale?.terms.some((term) => term.of === 'target');
  return {
    amount: (row: SkillStatRow, onChange: (row: SkillStatRow) => void): StrengthToken => {
      const { scale } = row;
      const editor = <AmountEditor row={row} onChange={onChange} />;
      if (!scale) return { editor };
      const signed = scale.direction === 'lower'
        ? t(($) => $.editor.statTerms.lowerBy, { equation: EQUATION_SLOT }) : t(($) => $.editor.statTerms.raiseBy, { equation: EQUATION_SLOT });
      return { editor, equation: equationOf(t, withLimits(t, signed, scale), sumOf(t, row.amount, scale.terms, nameOf)), perTarget: perTarget(row) };
    },
    power: (row: SkillEffectRow, onChange: (row: SkillEffectRow) => void): StrengthToken => {
      const { scale } = row;
      const editor = <PowerEditor row={row} onChange={onChange} />;
      if (!scale) return { editor };
      const power = t(($) => $.editor.statTerms.powerOf, { equation: EQUATION_SLOT });
      return { editor, equation: equationOf(t, withLimits(t, power, scale), sumOf(t, row.power ?? 1, scale.terms, nameOf)), perTarget: perTarget(row) };
    },
  };
}

/** "Add a stat…": a stat picker that adds a term on the picked stat. */
function AddStatTerm({ onAdd, frame, triggerRef }: { onAdd: (term: StatTerm) => void; frame: Frame; triggerRef?: Ref<HTMLButtonElement> }) {
  const { t } = useTranslation('editor');
  const { owners } = useStatOwners();
  return (
    // The value stays empty, so the same stat can be picked twice.
    <Select value="" onValueChange={(statId) => { if (statId) onAdd({ id: randomUUID(), of: 'user', statId, part: 'value', multiplier: 1 }); }}>
      <SelectTrigger
        ref={triggerRef} {...frame} aria-label={owners.length ? t(($) => $.editor.statTerms.addStat) : undefined} disabled={!owners.length}
        className={cn(MUTED_SENTENCE_TOKEN_CLASS, 'inline-flex h-auto w-auto border-0 bg-transparent px-0.5 py-0 text-label [&>svg]:hidden')}
      >
        <SelectValue placeholder={owners.length ? t(($) => $.editor.statTerms.addStat) : t(($) => $.editor.statTerms.noStats)} />
      </SelectTrigger>
      <SelectContent><StatOptions /></SelectContent>
    </Select>
  );
}

/** One term: its multiplier, whose stat, the stat and the part it reads. Two lines on a narrow screen. */
function TermRow({ term, onChange, onRemove, frames }: { term: StatTerm; onChange: (term: StatTerm) => void; onRemove: () => void; frames: ScaleFrames }) {
  const { t } = useTranslation('editor');
  const { known } = useStatOwners();
  const { label } = useModifierWorld();
  const stat = known.get(term.statId);
  const at = (field: keyof StatTerm) => frames.term(term.id, field);
  const sideLabel = (side: StatTerm['of']) => (side === 'user' ? t(($) => $.editor.statTerms.sides.user) : t(($) => $.editor.statTerms.sides.target));
  const partLabel = (part: StatTerm['part']) => {
    switch (part) {
      case 'value': return t(($) => $.editor.statTerms.parts.value);
      case 'max': return t(($) => $.editor.statTerms.parts.max);
      case 'missing': return t(($) => $.editor.statTerms.parts.missing);
      case 'percent': return t(($) => $.editor.statTerms.parts.percent);
    }
  };
  return (
    <div role="group" {...frames.term(term.id)} aria-label={termStatText(t, term, stat ? label(stat.name) : t(($) => $.editor.statTerms.unknownStat))} className="flex items-center gap-1">
      <div className="grid min-w-0 flex-1 grid-cols-2 gap-2 sm:grid-cols-[6rem_7rem_minmax(0,1fr)_8.5rem]">
        <div className="flex items-center gap-2">
          <AmountInput
            amount={term.multiplier} ariaLabel={t(($) => $.editor.statTerms.multiplier)} className="w-full min-w-0" frame={at('multiplier')}
            onChange={(multiplier) => onChange({ ...term, multiplier })}
          />
          <span className="text-muted-foreground" aria-hidden>×</span>
        </div>
        <Select value={term.of} onValueChange={(of) => onChange({ ...term, of: of as StatTerm['of'] })}>
          <SelectTrigger aria-label={t(($) => $.editor.statTerms.side)} {...at('of')}><SelectValue /></SelectTrigger>
          <SelectContent>{STAT_TERM_SIDES.map((side) => <SelectItem key={side} value={side}>{sideLabel(side)}</SelectItem>)}</SelectContent>
        </Select>
        <StatSelect
          statId={term.statId} frame={at('statId')} missing={t(($) => $.editor.statTerms.unknownStat)}
          className={cn('w-full', !stat && 'border-destructive text-destructive')} onChange={(statId) => onChange({ ...term, statId })}
        />
        <Select value={term.part} onValueChange={(part) => onChange({ ...term, part: part as StatTerm['part'] })}>
          <SelectTrigger aria-label={t(($) => $.editor.statTerms.part)} {...at('part')}><SelectValue /></SelectTrigger>
          <SelectContent>{STAT_TERM_PARTS.map((part) => <SelectItem key={part} value={part}>{partLabel(part)}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      <QuietTrashButton label={t(($) => $.editor.statTerms.removeStat)} onClick={onRemove} />
    </div>
  );
}

const LIMIT_KEYS = ['atLeast', 'atMost'] as const satisfies readonly (keyof Limits)[];

/** A limit's box: its text, or null while the browser can't read a number from it, such as a lone "-". */
type LimitText = string | null;

const limitText = (limit: number | undefined): LimitText => (limit === undefined ? '' : String(limit));
const typedLimit = (text: LimitText) => (text === null ? NaN : text.trim() === '' ? undefined : Number(text));

/** Why `limits` break the rules, or undefined when they fit. */
function limitsProblem(t: T, { atLeast, atMost }: Limits): string | undefined {
  if (atLeast !== undefined && !(Number.isFinite(atLeast) && atLeast >= 0)) return t(($) => $.editor.statTerms.atLeastProblem);
  if (atMost !== undefined && !(Number.isFinite(atMost) && atMost > 0)) return t(($) => $.editor.statTerms.atMostProblem);
  return atMost !== undefined && atMost < (atLeast ?? 0) ? t(($) => $.editor.statTerms.limitsCross) : undefined;
}

/** At Least and At Most, blank for none. A limit that breaks the rules stays in its box unsaved until it fits. */
function LimitFields({ limits, onChange, frames }: { limits: Limits; onChange: (limits: Limits) => void; frames: ScaleFrames }) {
  const { t } = useTranslation('editor');
  const id = useId();
  const drafted = ({ atLeast, atMost }: Limits) => ({ saved: { atLeast, atMost }, text: { atLeast: limitText(atLeast), atMost: limitText(atMost) } });
  const [draft, setDraft] = useState(() => drafted(limits));
  // A change from elsewhere (undo) replaces the draft.
  if (LIMIT_KEYS.some((key) => draft.saved[key] !== limits[key])) setDraft(drafted(limits));
  const edit = (key: keyof Limits, typed: LimitText) => {
    const text = { ...draft.text, [key]: typed };
    let saved = draft.saved;
    // The other box may hold a limit this edit makes room for.
    for (const each of key === 'atLeast' ? LIMIT_KEYS : [...LIMIT_KEYS].reverse()) {
      const next = { ...saved, [each]: typedLimit(text[each]) };
      if (!limitsProblem(t, next)) saved = next;
    }
    setDraft({ saved, text });
    if (LIMIT_KEYS.some((each) => saved[each] !== draft.saved[each])) onChange(saved);
  };
  const unsavedIn = (key: keyof Limits) => typedLimit(draft.text[key]) !== draft.saved[key];
  const problem = LIMIT_KEYS.some(unsavedIn) && limitsProblem(t, { atLeast: typedLimit(draft.text.atLeast), atMost: typedLimit(draft.text.atMost) });
  const field = (key: keyof Limits, name: string) => {
    const unsaved = unsavedIn(key);
    return (
      <div className="flex items-center gap-2">
        <Label htmlFor={`${id}-${key}`}>{name}</Label>
        <WorldInput
          // eslint-disable-next-line i18next/no-literal-string -- an input step keyword, not text
          id={`${id}-${key}`} type="number" min={0} step="any" placeholder={t(($) => $.editor.statTerms.noLimit)}
          className={cn('w-20', unsaved && 'border-destructive')} aria-invalid={unsaved || undefined} aria-describedby={unsaved && problem ? `${id}-problem` : undefined}
          value={draft.text[key] ?? ''} onChange={(e) => edit(key, e.target.validity.badInput ? null : e.target.value)} {...frames.field(key)}
        />
      </div>
    );
  };
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-x-4 gap-y-2">
        {field('atLeast', t(($) => $.editor.statTerms.atLeast))}
        {field('atMost', t(($) => $.editor.statTerms.atMost))}
      </div>
      {problem && <FieldError id={`${id}-problem`}>{problem}</FieldError>}
    </div>
  );
}

/** One test number of the preview: a stat on one side. `max` = its terms read only the stat's max. */
interface PreviewStat {
  key: string;
  of: StatTerm['of'];
  stat: Stat;
  max: boolean;
}

function previewStats(terms: readonly StatTerm[], known: ReadonlyMap<string, Stat>): PreviewStat[] {
  const found = new Map<string, PreviewStat>();
  for (const { of, statId, part } of terms) {
    const stat = known.get(statId);
    if (!stat) continue;
    const id = `${of}:${statId}`;
    const max = part === 'max' && (found.get(id)?.max ?? true);
    // A number typed for the max is no value, so each reading keeps its own.
    found.set(id, { key: `${id}:${max ? 'max' : 'value'}`, of, stat, max });
  }
  return [...found.values()];
}

const startOf = ({ stat, max }: PreviewStat) => (max ? stat.max : statStartValue(stat));

/** What a preview number counts as: held to the stat's authored range, or its start while the box holds no number. */
function heldNumber(preview: PreviewStat, typed: string | undefined): number {
  const number = typed === undefined || typed.trim() === '' ? NaN : Number(typed);
  const { min, max } = preview.stat;
  return Math.max(min, Math.min(preview.max ? Infinity : max, Number.isFinite(number) ? number : startOf(preview)));
}

/** A result without the tail that float steps leave, such as 0.30000000000000004. */
const shownResult = (result: number) => Number(result.toFixed(6));

/** The result for the test numbers in its boxes. They live here alone, so they are never saved and make no undo step. */
function Preview({ terms, result }: { terms: readonly StatTerm[]; result: (statOf: TermStatOf) => string }) {
  const { t } = useTranslation('editor');
  const { label } = useModifierWorld();
  const { known } = useStatOwners();
  const [typed, setTyped] = useState<Record<string, string>>({});
  const id = useId();
  const stats = previewStats(terms, known);
  const statOf: TermStatOf = ({ of, statId }) => {
    const preview = stats.find((each) => each.of === of && each.stat.id === statId);
    if (!preview) return undefined;
    const number = heldNumber(preview, typed[preview.key]);
    return { value: number, min: preview.stat.min, max: preview.max ? number : preview.stat.max };
  };
  const nameOf = ({ of, stat, max }: PreviewStat) => {
    const name = label(stat.name);
    if (of === 'user') return max ? t(($) => $.editor.statTerms.previewStat.userMax, { name }) : t(($) => $.editor.statTerms.previewStat.user, { name });
    return max ? t(($) => $.editor.statTerms.previewStat.targetMax, { name }) : t(($) => $.editor.statTerms.previewStat.target, { name });
  };
  return (
    <section aria-labelledby={`${id}-title`} className="space-y-2 border-t pt-3">
      <SectionTitle id={`${id}-title`}>{t(($) => $.editor.statTerms.preview)}</SectionTitle>
      {stats.length > 0 && (
        <div className="grid gap-x-4 gap-y-2 sm:grid-cols-2">
          {stats.map((preview) => (
            <div key={preview.key} className="flex items-center justify-between gap-2">
              <Label htmlFor={`${id}-${preview.key}`} className="min-w-0 break-words font-normal">{nameOf(preview)}</Label>
              <Input
                // eslint-disable-next-line i18next/no-literal-string -- an input step keyword, not text
                id={`${id}-${preview.key}`} type="number" step="any" min={preview.stat.min} max={preview.max ? undefined : preview.stat.max}
                className="w-24 shrink-0" value={typed[preview.key] ?? String(startOf(preview))}
                onChange={(e) => setTyped({ ...typed, [preview.key]: e.target.value })}
                onBlur={() => setTyped((was) => (was[preview.key] === undefined ? was : { ...was, [preview.key]: String(heldNumber(preview, was[preview.key])) }))}
              />
            </div>
          ))}
        </div>
      )}
      <output className="block text-label font-medium" aria-live="polite">{result(statOf)}</output>
    </section>
  );
}

/** The ref of an editor that took another's place in its open popover. The control in use went with the other, so focus
 *  moves to this one's first box. */
function useTakeFocus(took: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  const [onMount] = useState(took);
  useEffect(() => { if (onMount) ref.current?.querySelector('input')?.focus(); }, [onMount]);
  return ref;
}

/** The popover of a scaled amount or power: the base line, the terms, the limits, what `children` adds, and the preview. */
function ScaleEditor({ baseLine, scale, onTerms, onLimits, frames, result, took, children }: {
  baseLine: ReactNode;
  scale: PowerScale;
  onTerms: (terms: StatTerm[]) => void;
  onLimits: (limits: Limits) => void;
  frames: ScaleFrames;
  result: (statOf: TermStatOf) => string;
  /** It took the plain editor's place while the popover was open. */
  took: boolean;
  children?: ReactNode;
}) {
  const { terms } = scale;
  const ref = useTakeFocus(took);
  const addRef = useRef<HTMLButtonElement>(null);
  const removed = useRef(false);
  // After the commit, so the removal's undo step keeps the term's field and not the add control's.
  useEffect(() => {
    if (!removed.current) return;
    removed.current = false;
    addRef.current?.focus();
  }, [terms.length]);
  return (
    <ScrollArea className="-mr-3 max-h-[calc(var(--radix-popover-content-available-height)-2rem)] w-[min(36rem,calc(100vw-4rem))]">
      <div ref={ref} className="space-y-3 p-0.5">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">{baseLine}</div>
        <div className="space-y-3 sm:space-y-2">
          {terms.map((term) => (
            <TermRow
              key={term.id} term={term} frames={frames}
              onChange={(next) => onTerms(terms.map((each) => (each.id === term.id ? next : each)))}
              onRemove={() => {
                removed.current = true;
                onTerms(terms.filter((each) => each.id !== term.id));
              }}
            />
          ))}
          <AddStatTerm triggerRef={addRef} frame={frames.addTerm()} onAdd={(term) => onTerms([...terms, term])} />
        </div>
        <LimitFields limits={scale} onChange={onLimits} frames={frames} />
        {children}
        <Preview terms={terms} result={result} />
      </div>
    </ScrollArea>
  );
}

/** The box a plain amount or power has, with the control that adds its first term. */
function PlainEditor({ children, onAdd, frames, took }: { children: ReactNode; onAdd: (term: StatTerm) => void; frames: ScaleFrames; took: boolean }) {
  const ref = useTakeFocus(took);
  return <div ref={ref} className="flex items-center gap-3">{children}<AddStatTerm frame={frames.addTerm()} onAdd={onAdd} /></div>;
}

/** `scale` with `limits`, each absent one left out. */
const withLimitFields = <S extends PowerScale>(scale: S, { atLeast, atMost }: Limits): S => {
  const { atLeast: _least, atMost: _most, ...rest } = scale;
  // TS cannot see that dropping optional fields leaves an S.
  return { ...rest, ...(atLeast !== undefined && { atLeast }), ...(atMost !== undefined && { atMost }) } as unknown as S;
};

/** A stat row's amount: a plain number, or a base with its terms. */
function AmountEditor({ row, onChange }: { row: SkillStatRow; onChange: (row: SkillStatRow) => void }) {
  const { t } = useTranslation('editor');
  const { amount, scale } = row;
  const frames = scaleFrames(row.id);
  const [openedScaled] = useState(!!scale);
  const [swapped, setSwapped] = useState(false);
  if (!swapped && openedScaled !== !!scale) setSwapped(true);
  const amountFrame = fieldFrame('rows', row.id, 'amount');
  const setTerms = (terms: StatTerm[]) => {
    const { scale: _was, ...rest } = row;
    onChange({ ...rest, ...amountWithTerms(row, terms) });
  };
  if (!scale) {
    return <PlainEditor took={swapped} frames={frames} onAdd={(term) => setTerms([term])}><AmountInput amount={amount} frame={amountFrame} onChange={(next) => onChange({ ...row, amount: next })} /></PlainEditor>;
  }
  const setScale = (next: AmountScale) => onChange({ ...row, scale: next });
  const setRound = (on: boolean) => {
    const { round: _was, ...rest } = scale;
    setScale(on ? rest : { ...rest, round: false });
  };
  return (
    <ScaleEditor
      took={swapped} scale={scale} frames={frames} onTerms={setTerms} onLimits={(limits) => setScale(withLimitFields(scale, limits))}
      result={(statOf) => {
        const result = shownResult(scaledAmount(amount, scale, statOf));
        return t(($) => $.editor.statTerms.amountResult, {
          amount: result > 0 ? t(($) => $.editor.modifierSentence.amount.gain, { amount: result }) : t(($) => $.editor.modifierSentence.amount.change, { amount: result }),
        });
      }}
      baseLine={(
        <>
          <ToggleGroup
            type="single" value={scale.direction} aria-label={t(($) => $.editor.statTerms.direction)} {...frames.field('direction')}
            // A single group clears its value when the active item is clicked again; one direction is always on.
            onValueChange={(direction) => { if (direction) setScale({ ...scale, direction: direction as AmountScale['direction'] }); }}
          >
            {STAT_TERM_DIRECTIONS.map((direction) => (
              <ToggleGroupItem key={direction} value={direction}>
                {direction === 'raise' ? t(($) => $.editor.statTerms.raise) : t(($) => $.editor.statTerms.lower)}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <BaseInput base={amount} frame={amountFrame} onChange={(next) => onChange({ ...row, amount: next })} />
        </>
      )}
    >
      <Label className="flex w-fit items-center gap-2 font-normal" {...frames.field('round')}>
        <Checkbox checked={scale.round !== false} onCheckedChange={(on) => setRound(on === true)} />
        {t(($) => $.editor.statTerms.round)}
      </Label>
    </ScaleEditor>
  );
}

/** The number a scaled amount or power starts from: any number, 0 and negative included. */
function BaseInput({ base, frame, onChange }: { base: number; frame: Frame; onChange: (base: number) => void }) {
  const { t } = useTranslation('editor');
  const name = t(($) => $.editor.statTerms.baseLabel);
  return (
    <div className="flex items-center gap-2">
      <span className="text-label font-medium" aria-hidden>{name}</span>
      <AmountInput amount={base} ariaLabel={name} frame={frame} onChange={onChange} />
    </div>
  );
}

/** An Apply Effect row's power: a plain number, or a base with its terms. */
function PowerEditor({ row, onChange }: { row: SkillEffectRow; onChange: (row: SkillEffectRow) => void }) {
  const { t } = useTranslation('editor');
  const { power, scale } = row;
  const frames = scaleFrames(row.id);
  const [openedScaled] = useState(!!scale);
  const [swapped, setSwapped] = useState(false);
  if (!swapped && openedScaled !== !!scale) setSwapped(true);
  const powerFrame = fieldFrame('rows', row.id, 'power');
  const setTerms = (terms: StatTerm[]) => {
    const { scale: _scale, power: _power, ...rest } = row;
    onChange({ ...rest, ...powerWithTerms(row, terms) });
  };
  if (!scale) {
    return (
      <PlainEditor took={swapped} frames={frames} onAdd={(term) => setTerms([term])}>
        <PowerInput
          power={power} frame={powerFrame}
          onChange={(next) => {
            const { power: _was, ...rest } = row;
            onChange(next === undefined ? rest : { ...rest, power: next });
          }}
        />
      </PlainEditor>
    );
  }
  const base = power ?? 1;
  return (
    <ScaleEditor
      took={swapped} scale={scale} frames={frames} onTerms={setTerms} onLimits={(limits) => onChange({ ...row, scale: withLimitFields(scale, limits) })}
      result={(statOf) => t(($) => $.editor.statTerms.powerResult, { power: shownResult(scaledPower(base, scale, statOf)) })}
      baseLine={<BaseInput base={base} frame={powerFrame} onChange={(next) => onChange({ ...row, power: next })} />}
    />
  );
}
