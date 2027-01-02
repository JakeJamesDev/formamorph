/** The Stat Term editor: a Skill row's amount or power as an equation, its popover, and the live preview. */
import { useEffect, useId, useRef, useState, type ReactElement, type ReactNode, type Ref } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { WorldInput } from '@/components/editor/WorldField';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { QuietTrashButton } from '@/components/ui/quiet-trash-button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { BROKEN_CLASS, MUTED_SENTENCE_TOKEN_CLASS, SentenceFlipToken, SentenceToken, brokenMark } from '@/components/ui/sentence-token';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { FieldError } from '@/components/ui/typography';
import { formatList } from '@/i18n/formatLocale';
import { fieldFrame, fieldHolds } from '@/lib/historyField';
import { FLOAT_TOLERANCE, STAT_TERM_PARTS, STAT_TERM_SIDES, amountWithTerms, powerWithTerms, strengthOf, termAdds, type Strength } from '@/lib/statTerms';
import { cn } from '@/lib/utils';
import { randomUUID } from '@/lib/uuid';
import type { AmountScale, PowerScale, SkillEffectRow, SkillStatRow, StatTerm } from '@/types';
import { AmountInput, PowerInput, StatOptions, StatSelect, useStatOwners } from './ItemEffectsFields';
import type { StrengthToken } from './ModifierSentence';
import { useModifierWorld } from './modifierWorld';
import { heldNumber, readAt, startNumber, sumEnds, testStats, type TestStat } from './statTermTest';

type T = TFunction<'editor'>;
type Limits = Pick<PowerScale, 'atLeast' | 'atMost'>;
type Frame = ReturnType<typeof fieldFrame>;

/** The history frames of a row's `scale`: one of its own fields, one term, or a field of one term. */
interface ScaleFrames {
  field: (field: keyof AmountScale) => Frame;
  term: (termId: string, field?: keyof StatTerm) => Frame;
  /** A term's stat token, which stands in for its side, stat and part while its popover is closed. */
  termStat: (termId: string) => Frame;
  /** The add control, which also stands in for a term that is gone. */
  addTerm: () => Frame;
  /** Stands in for a limit that is not set. */
  noLimit: (key: keyof Limits) => ReturnType<typeof fieldHolds>;
}

const scaleFrames = (rowId: string): ScaleFrames => ({
  field: (field) => fieldFrame('rows', rowId, 'scale', field),
  term: (termId, field) => fieldFrame('rows', rowId, 'scale', 'terms', termId, ...(field ? [field] : [])),
  termStat: (termId) => ({ ...fieldFrame('rows', rowId, 'scale', 'terms', termId, 'statId'), ...fieldHolds('rows', rowId, 'scale', 'terms', termId) }),
  addTerm: () => ({ ...fieldFrame('rows', rowId, 'scale', 'terms'), ...fieldHolds('rows', rowId, 'scale', 'terms') }),
  noLimit: (key) => fieldHolds('rows', rowId, 'scale', key),
});

/** Stands for the equation while the words around it are looked up. */
const EQUATION_SLOT = '\uFFFC';

/** A term's stat with its side and part, as the sentence reads it. */
function termStatText(t: T, { of, part }: Pick<StatTerm, 'of' | 'part'>, name: string): string {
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
  const { effects, label } = useModifierWorld();
  const { known } = useStatOwners();
  const nameOf = (statId: string) => {
    const stat = known.get(statId);
    return stat && label(stat.name);
  };
  const changedStat = ({ statId, facet }: SkillStatRow) => {
    const name = nameOf(statId) ?? t(($) => $.editor.modifierSentence.aStat);
    return facet === 'max' ? t(($) => $.editor.modifierSentence.statFacet.max, { name }) : name;
  };
  const effectName = ({ effectId }: SkillEffectRow) => {
    const effect = effects.find((each) => each.id === effectId);
    return effect ? label(effect.name) || t(($) => $.editor.modifierSentence.unnamedEffect) : t(($) => $.editor.modifierSentence.anEffect);
  };
  const perTarget = (row: SkillStatRow | SkillEffectRow) =>
    manyTargets && row.on === 'user' && !!row.scale?.terms.some((term) => term.of === 'target');
  return {
    amount: (row: SkillStatRow, onChange: (row: SkillStatRow) => void): StrengthToken => {
      const { scale } = row;
      const editor = <AmountEditor row={row} onChange={onChange} stat={changedStat(row)} perTarget={perTarget(row)} />;
      if (!scale) return { editor };
      const signed = scale.direction === 'lower'
        ? t(($) => $.editor.statTerms.lowerBy, { equation: EQUATION_SLOT }) : t(($) => $.editor.statTerms.raiseBy, { equation: EQUATION_SLOT });
      return { editor, equation: equationOf(t, withLimits(t, signed, scale), sumOf(t, row.amount, scale.terms, nameOf)), perTarget: perTarget(row) };
    },
    power: (row: SkillEffectRow, onChange: (row: SkillEffectRow) => void): StrengthToken => {
      const { scale } = row;
      const editor = <PowerEditor row={row} onChange={onChange} effect={effectName(row)} perTarget={perTarget(row)} />;
      if (!scale) return { editor };
      const power = t(($) => $.editor.statTerms.powerOf, { equation: EQUATION_SLOT });
      return { editor, equation: equationOf(t, withLimits(t, power, scale), sumOf(t, row.power ?? 1, scale.terms, nameOf)), perTarget: perTarget(row) };
    },
  };
}

/** The multiplier a new term starts with: a power is near 1, so its steps are small. */
const FIRST_MULTIPLIER = { amount: 0.2, power: 0.01 } as const;
type Strengthened = keyof typeof FIRST_MULTIPLIER;

const ADD_TOKEN_CLASS = cn(MUTED_SENTENCE_TOKEN_CLASS, 'inline-flex h-auto w-auto border-0 bg-transparent px-0.5 py-0 text-label [&>svg]:hidden');

/** "Add a stat…": a stat picker that adds a term on the picked stat. */
function AddStatTerm({ kind, onAdd, frame, triggerRef, onCloseAutoFocus }: {
  kind: Strengthened;
  onAdd: (term: StatTerm) => void;
  frame: Frame;
  triggerRef?: Ref<HTMLButtonElement>;
  onCloseAutoFocus?: (event: Event) => void;
}) {
  const { t } = useTranslation('editor');
  const { owners } = useStatOwners();
  return (
    // The value stays empty, so the same stat can be picked twice.
    <Select value="" onValueChange={(statId) => { if (statId) onAdd({ id: randomUUID(), of: 'user', statId, part: 'value', multiplier: FIRST_MULTIPLIER[kind] }); }}>
      <SelectTrigger ref={triggerRef} {...frame} aria-label={owners.length ? t(($) => $.editor.statTerms.addStat) : undefined} disabled={!owners.length} className={ADD_TOKEN_CLASS}>
        <SelectValue placeholder={owners.length ? t(($) => $.editor.statTerms.addStat) : t(($) => $.editor.statTerms.noStats)} />
      </SelectTrigger>
      <SelectContent onCloseAutoFocus={onCloseAutoFocus}><StatOptions /></SelectContent>
    </Select>
  );
}

/** One line of the popover: sign and number box, words, what it adds, delete. */
const LINE_CLASS = 'grid grid-cols-[5.25rem_minmax(0,1fr)_minmax(2.5rem,auto)_2rem] items-center gap-x-1 sm:grid-cols-[6.5rem_minmax(0,1fr)_minmax(3.5rem,auto)_2rem] sm:gap-x-2';
const BOX_CLASS = 'h-8 min-w-0 flex-1 px-2 text-right tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none';

/** A line's sign and number box. Without a sign, the box keeps its place. */
const BoxCell = ({ sign, children, ...frame }: { sign?: ReactNode; children: ReactNode } & Partial<Frame>) => (
  <div className="flex items-center gap-1 sm:gap-2" {...frame}>{sign ?? <span className="w-6 shrink-0 sm:w-8" />}{children}</div>
);

/** A line's number. A box left without a number goes back to the saved one. `signed` = a button beside it shows the sign,
 *  so the box holds the size alone and reports a typed minus. */
function NumberBox({ value, onChange, label, frame, signed }: {
  value: number; onChange: (value: number, typedMinus: boolean) => void; label: string; frame: Frame; signed?: boolean;
}) {
  const [draft, setDraft] = useState(() => ({ value, text: String(value) }));
  // A new number from the host (undo, the sign button) replaces the draft.
  if (draft.value !== value) setDraft({ value, text: String(value) });
  return (
    <WorldInput
      // eslint-disable-next-line i18next/no-literal-string -- an input step keyword, not text
      type="number" step="any" aria-label={label} className={BOX_CLASS} value={draft.text}
      onChange={(e) => {
        const typed = e.target.value;
        const text = signed ? typed.replace(/^-/, '') : typed;
        setDraft({ ...draft, text });
        const next = text.trim() === '' ? NaN : Number(text);
        if (Number.isFinite(next)) onChange(next, text !== typed);
      }}
      onBlur={() => { if (draft.text.trim() === '') setDraft({ value, text: String(value) }); }}
      {...frame}
    />
  );
}

/** A result without the tail that float steps leave, such as 0.30000000000000004. */
const shownResult = (result: number) => Number(result.toFixed(6));
/** A number for a narrow column: 2 decimals, or 2 digits for one below 1. */
const shortNumber = (n: number) => Number(Math.abs(n) >= 1 ? n.toFixed(2) : n.toPrecision(2));

/** What a term adds, with its sign. */
function addsText(t: T, adds: number): string {
  const amount = shortNumber(Math.abs(adds));
  return adds < 0 && amount !== 0 ? t(($) => $.editor.statTerms.takes, { amount }) : t(($) => $.editor.statTerms.adds, { amount });
}

/** One term: its sign, its multiplier, the stat it reads and what that adds at the test numbers. */
function TermLine({ term, adds, onChange, onRemove, frames }: {
  term: StatTerm; adds: number; onChange: (term: StatTerm) => void; onRemove: () => void; frames: ScaleFrames;
}) {
  const { t } = useTranslation('editor');
  const { known } = useStatOwners();
  const { label } = useModifierWorld();
  const { multiplier } = term;
  // A multiplier of 0 has no sign of its own, so "0.5" typed on a minus term keeps its minus through the "0".
  const [lastMinus, setLastMinus] = useState(multiplier < 0);
  if (multiplier !== 0 && lastMinus !== multiplier < 0) setLastMinus(multiplier < 0);
  const minus = multiplier === 0 ? lastMinus : multiplier < 0;
  const stat = known.get(term.statId);
  const name = termStatText(t, term, stat ? label(stat.name) : t(($) => $.editor.statTerms.unknownStat));
  return (
    <div role="group" aria-label={name} data-line={term.id} className={LINE_CLASS} {...frames.term(term.id)}>
      <BoxCell
        {...frames.term(term.id, 'multiplier')}
        sign={(
          <button
            type="button" aria-label={minus ? t(($) => $.editor.statTerms.changeToStronger) : t(($) => $.editor.statTerms.changeToWeaker)}
            className="flex h-8 w-6 shrink-0 items-center justify-center rounded-md text-title font-semibold hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:w-8"
            onClick={() => (multiplier === 0 ? setLastMinus(!minus) : onChange({ ...term, multiplier: -multiplier }))}
          >{minus ? '−' : '+'}</button>
        )}
      >
        <NumberBox
          signed value={Math.abs(multiplier)} label={t(($) => $.editor.statTerms.multiplier)} frame={frames.term(term.id, 'multiplier')}
          onChange={(size, typedMinus) => {
            if (typedMinus) setLastMinus(true);
            onChange({ ...term, multiplier: (minus || typedMinus) && size > 0 ? -size : size });
          }}
        />
      </BoxCell>
      <span className="min-w-0 break-words">
        <span className="text-muted-foreground" aria-hidden>× </span>
        <span {...frames.termStat(term.id)}>
          <SentenceToken
            fit modal flow label={t(($) => $.editor.modifierSentence.label.stat, { name })} broken={stat ? undefined : t(($) => $.editor.statTerms.brokenReason)}
            editor={<TermStatPicker term={term} onChange={onChange} frames={frames} />}
          >{name}</SentenceToken>
        </span>
      </span>
      <span className="text-right tabular-nums">{addsText(t, adds)}</span>
      <QuietTrashButton label={t(($) => $.editor.statTerms.remove, { name })} onClick={onRemove} />
    </div>
  );
}

/** What a term reads: whose stat, which stat and which part of it. */
function TermStatPicker({ term, onChange, frames }: { term: StatTerm; onChange: (term: StatTerm) => void; frames: ScaleFrames }) {
  const { t } = useTranslation('editor');
  const { known } = useStatOwners();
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
  // A single group clears its value when the active item is clicked again; one item is always on.
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <ToggleGroup
          type="single" value={term.of} aria-label={t(($) => $.editor.statTerms.side)} {...at('of')}
          onValueChange={(of) => { if (of) onChange({ ...term, of: of as StatTerm['of'] }); }}
        >
          {STAT_TERM_SIDES.map((side) => <ToggleGroupItem key={side} value={side}>{sideLabel(side)}</ToggleGroupItem>)}
        </ToggleGroup>
        <StatSelect
          statId={term.statId} frame={at('statId')} missing={t(($) => $.editor.statTerms.unknownStat)}
          className={cn('w-36', !known.has(term.statId) && 'border-destructive text-destructive')} onChange={(statId) => onChange({ ...term, statId })}
        />
      </div>
      <ToggleGroup
        type="single" value={term.part} aria-label={t(($) => $.editor.statTerms.part)} {...at('part')}
        onValueChange={(part) => { if (part) onChange({ ...term, part: part as StatTerm['part'] }); }}
      >
        {STAT_TERM_PARTS.map((part) => <ToggleGroupItem key={part} value={part}>{partLabel(part)}</ToggleGroupItem>)}
      </ToggleGroup>
    </div>
  );
}

const LIMIT_KEYS = ['atLeast', 'atMost'] as const satisfies readonly (keyof Limits)[];

/** A limit's box: its text, blank for no limit, or null while the box holds no number, such as a lone "-". */
type LimitText = string | null;

const limitText = (limit: number | undefined): LimitText => (limit === undefined ? '' : String(limit));
const typedLimit = (text: LimitText) => (text === null ? NaN : text === '' ? undefined : Number(text));

/** Why `limits` break the rules, or undefined when they fit. */
function limitsProblem(t: T, { atLeast, atMost }: Limits): string | undefined {
  if (atLeast !== undefined && !(Number.isFinite(atLeast) && atLeast >= 0)) return t(($) => $.editor.statTerms.atLeastProblem);
  if (atMost !== undefined && !(Number.isFinite(atMost) && atMost > 0)) return t(($) => $.editor.statTerms.atMostProblem);
  return atMost !== undefined && atMost < (atLeast ?? 0) ? t(($) => $.editor.statTerms.limitsCross) : undefined;
}

/** The limits as their boxes hold them. A limit that breaks the rules stays in its box unsaved until it fits. */
function useLimitDraft(limits: Limits, onChange: (limits: Limits) => void) {
  const { t } = useTranslation('editor');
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
  const unsaved = (key: keyof Limits) => typedLimit(draft.text[key]) !== draft.saved[key];
  /** An emptied box counts as its saved limit, so it gives no error while the author types. */
  const checked = (key: keyof Limits) => (draft.text[key] === null ? draft.saved[key] : typedLimit(draft.text[key]));
  return {
    text: draft.text,
    shown: LIMIT_KEYS.filter((key) => draft.text[key] !== ''),
    unset: LIMIT_KEYS.filter((key) => draft.text[key] === ''),
    unsaved,
    problem: limitsProblem(t, { atLeast: checked('atLeast'), atMost: checked('atMost') }),
    /** A box with nothing in it keeps its limit; only {@link remove} takes one away. */
    type: (key: keyof Limits, text: string, unreadable: boolean) => edit(key, unreadable || text.trim() === '' ? null : text),
    remove: (key: keyof Limits) => edit(key, ''),
    /** Leaves an emptied box at its saved limit. */
    leave: (key: keyof Limits) => { if (draft.text[key] === null) setDraft({ ...draft, text: { ...draft.text, [key]: limitText(draft.saved[key]) } }); },
  };
}

const useLimitName = () => {
  const { t } = useTranslation('editor');
  return (key: keyof Limits) => (key === 'atLeast' ? t(($) => $.editor.statTerms.atLeast) : t(($) => $.editor.statTerms.atMost));
};

/** "Add a limit…": the limits that are not set. It stays mounted when both are, so it can still pass the focus on. */
function AddLimit({ unset, onAdd, frames, triggerRef, onCloseAutoFocus }: {
  unset: readonly (keyof Limits)[];
  onAdd: (key: keyof Limits) => void;
  frames: ScaleFrames;
  triggerRef: Ref<HTMLButtonElement>;
  onCloseAutoFocus: (event: Event) => void;
}) {
  const { t } = useTranslation('editor');
  const nameOf = useLimitName();
  return (
    <span {...frames.noLimit('atLeast')} className={cn(!unset.length && 'hidden')}>
      <span {...frames.noLimit('atMost')}>
        <Select value="" onValueChange={(key) => { if (key) onAdd(key as keyof Limits); }}>
          <SelectTrigger ref={triggerRef} aria-label={t(($) => $.editor.statTerms.addLimit)} className={ADD_TOKEN_CLASS}>
            <SelectValue placeholder={t(($) => $.editor.statTerms.addLimit)} />
          </SelectTrigger>
          <SelectContent onCloseAutoFocus={onCloseAutoFocus}>
            {/* Each item is in the frame of its limit, so the step that adds one names it. */}
            {unset.map((key) => <SelectItem key={key} value={key} {...frames.field(key)}>{nameOf(key)}</SelectItem>)}
          </SelectContent>
        </Select>
      </span>
    </span>
  );
}

/** A test stat's name in its box's label. */
function testLabel(t: T, { of, max }: TestStat, name: string): string {
  if (of === 'user') return max ? t(($) => $.editor.statTerms.previewStat.userMax, { name }) : t(($) => $.editor.statTerms.previewStat.user, { name });
  return max ? t(($) => $.editor.statTerms.previewStat.targetMax, { name }) : t(($) => $.editor.statTerms.previewStat.target, { name });
}

/** The test numbers, one box per stat and side. They live in the popover alone, so they are never saved and make no undo step. */
function TestNumbers({ tests, typed, onType, nameOf }: {
  tests: readonly TestStat[];
  typed: Readonly<Record<string, string>>;
  onType: (key: string, text: string) => void;
  nameOf: (test: TestStat) => string;
}) {
  const { t } = useTranslation('editor');
  const id = useId();
  return (
    <div className="space-y-2">
      <p className="text-label font-medium">{t(($) => $.editor.statTerms.testNumbers)}</p>
      {tests.map((test) => (
        <div key={test.key} className="flex items-center justify-between gap-3">
          <Label htmlFor={`${id}-${test.key}`} className="min-w-0 break-words font-normal">{testLabel(t, test, nameOf(test))}</Label>
          <Input
            // eslint-disable-next-line i18next/no-literal-string -- an input step keyword, not text
            id={`${id}-${test.key}`} type="number" step="any" min={test.stat.min} max={test.max ? undefined : test.stat.max}
            className="w-24 shrink-0" value={typed[test.key] ?? String(startNumber(test))}
            onChange={(e) => onType(test.key, e.target.value)}
            onBlur={() => { if (typed[test.key] !== undefined) onType(test.key, String(heldNumber(test, typed[test.key]))); }}
          />
        </div>
      ))}
    </div>
  );
}

/** Focus for an editor that took another's place in its open popover. The control in use went with the other, so focus moves
 *  to the first term's box, or to the first box of an editor with no terms. */
function useTakeFocus(took: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  const [onMount] = useState(took);
  useEffect(() => {
    if (!onMount) return;
    const box = ref.current?.querySelector<HTMLInputElement>('[data-line] input') ?? ref.current?.querySelector('input');
    box?.focus();
    box?.select();
  }, [onMount]);
  return ref;
}

/** The total's words for a strength, with the name they hold and what lands when it lands more than once. */
interface TotalWords { words: ReactElement; lands?: string }

/** The popover of a scaled amount or power, as a sum: the base, a line per term and limit, then the total at the test
 *  numbers and how far it can go. */
function ScaleEditor({ kind, heading, base, baseBox, scale, rounds, rounding, onTerms, onLimits, frames, total, took }: {
  kind: Strengthened;
  heading: ReactNode;
  base: number;
  baseBox: ReactNode;
  scale: PowerScale;
  rounds: boolean;
  /** The rounding switch, for an amount. */
  rounding?: ReactElement;
  onTerms: (terms: StatTerm[]) => void;
  onLimits: (limits: Limits) => void;
  frames: ScaleFrames;
  total: (strength: number) => TotalWords;
  /** It took the plain editor's place while the popover was open. */
  took: boolean;
}) {
  const { t } = useTranslation('editor');
  const { known } = useStatOwners();
  const { label } = useModifierWorld();
  const limitName = useLimitName();
  const problemId = useId();
  const { terms } = scale;
  const ref = useTakeFocus(took);
  const addStatRef = useRef<HTMLButtonElement>(null);
  const addLimitRef = useRef<HTMLButtonElement>(null);
  const limits = useLimitDraft(scale, onLimits);

  const removed = useRef<'stat' | 'limit' | null>(null);
  // After the commit, so the removal's undo step keeps the line's field and not the add control's.
  useEffect(() => {
    const add = removed.current === 'stat' ? addStatRef : removed.current === 'limit' ? addLimitRef : null;
    removed.current = null;
    add?.current?.focus();
  }, [terms.length, limits.shown.length]);

  const added = useRef<string | null>(null);
  /** Moves the focus from a closing add menu to the box of the line it added. */
  const focusAdded = (event: Event) => {
    const line = added.current && [...(ref.current?.querySelectorAll<HTMLElement>('[data-line]') ?? [])].find((each) => each.dataset.line === added.current);
    added.current = null;
    const box = line && line.querySelector('input');
    if (!box) return;
    event.preventDefault();
    box.focus();
    box.select();
  };

  const [typed, setTyped] = useState<Record<string, string>>({});
  const tests = testStats(terms, known);
  const numberOf = (test: TestStat) => heldNumber(test, typed[test.key]);
  const statOf = readAt(tests, numberOf);
  const { strength, held } = strengthOf(base, scale, rounds, statOf);
  const { words, lands } = total(strength);

  const nameOf = ({ stat }: TestStat) => label(stat.name);
  /** "Strength 30, Guard 10", with the side when both sides have a stat of that name. */
  const readings = (read: readonly { test: TestStat; number: number }[]) => formatList(read.map(({ test, number }) => {
    const name = nameOf(test);
    const both = tests.some((other) => other !== test && nameOf(other) === name);
    const shown = both ? termStatText(t, { of: test.of, part: test.max ? 'max' : 'value' }, name)
      : test.max ? t(($) => $.editor.modifierSentence.statFacet.max, { name }) : name;
    return t(($) => $.editor.statTerms.reading, { name: shown, number });
  }), 'unit');

  const ends = sumEnds(terms, tests);
  const strengthAt = (end: 'low' | 'high') =>
    strengthOf(base, scale, rounds, readAt(tests, (test) => ends.find((each) => each.test === test)?.[end] ?? numberOf(test))).strength;
  const [lowest, highest] = [strengthAt('low'), strengthAt('high')];
  const readingsAt = (end: 'low' | 'high') => readings(ends.map((each) => ({ test: each.test, number: each[end] })));

  const addLimit = (key: keyof Limits) => {
    added.current = key;
    // Each starts where it holds nothing back: At Least low, At Most at the largest result.
    const start = key === 'atLeast' ? Math.min(1, scale.atMost ?? 1) : Math.max(1, Math.ceil(highest - FLOAT_TOLERANCE));
    limits.type(key, String(start), false);
  };
  const heldText = (by: NonNullable<Strength['held']>) => {
    switch (by) {
      case 'zero': return t(($) => $.editor.statTerms.heldZero);
      case 'atLeast': return t(($) => $.editor.statTerms.heldAtLeast, { limit: strength });
      case 'atMost': return t(($) => $.editor.statTerms.heldAtMost, { limit: strength });
    }
  };
  const testReadings = readings(tests.map((test) => ({ test, number: numberOf(test) })));
  const testToken = (
    <SentenceToken
      fit modal label={t(($) => $.editor.statTerms.testToken, { readings: testReadings })}
      editor={<TestNumbers tests={tests} typed={typed} nameOf={nameOf} onType={(key, text) => setTyped((was) => ({ ...was, [key]: text }))} />}
    ><span className="font-normal">{testReadings}</span></SentenceToken>
  );

  return (
    <ScrollArea className="-mr-3 max-h-[calc(var(--radix-popover-content-available-height)-2rem)] w-[min(28rem,calc(100vw-4rem))]">
      <div ref={ref} className="space-y-3 p-0.5 pr-3 text-label">
        <p className="font-medium">{heading}</p>
        <div className="space-y-2">
          <div className={LINE_CLASS}>
            <BoxCell>{baseBox}</BoxCell>
            <span aria-hidden>{t(($) => $.editor.statTerms.toStart)}</span>
            <span className="text-right tabular-nums">
              {base < 0 ? t(($) => $.editor.statTerms.minusBase, { base: shortNumber(-base) }) : t(($) => $.editor.statTerms.base, { base: shortNumber(base) })}
            </span>
          </div>
          {terms.map((term) => (
            <TermLine
              key={term.id} term={term} adds={termAdds(term, statOf)} frames={frames}
              onChange={(next) => onTerms(terms.map((each) => (each.id === term.id ? next : each)))}
              onRemove={() => {
                removed.current = 'stat';
                onTerms(terms.filter((each) => each.id !== term.id));
              }}
            />
          ))}
          {limits.shown.map((key) => (
            <div key={key} data-line={key} className={LINE_CLASS} {...frames.field(key)}>
              <BoxCell>
                <WorldInput
                  // eslint-disable-next-line i18next/no-literal-string -- an input step keyword, not text
                  type="number" min={0} step="any" aria-label={limitName(key)} className={cn(BOX_CLASS, limits.unsaved(key) && 'border-destructive')}
                  aria-invalid={limits.unsaved(key) || undefined} aria-describedby={limits.unsaved(key) && limits.problem ? problemId : undefined}
                  value={limits.text[key] ?? ''} onChange={(e) => limits.type(key, e.target.value, e.target.validity.badInput)} onBlur={() => limits.leave(key)}
                />
              </BoxCell>
              <span aria-hidden>{key === 'atLeast' ? t(($) => $.editor.statTerms.atLeastWords) : t(($) => $.editor.statTerms.atMostWords)}</span>
              <span className="text-right tabular-nums text-warning">{held === key && t(($) => $.editor.statTerms.base, { base: shortNumber(strength) })}</span>
              <QuietTrashButton
                label={t(($) => $.editor.statTerms.remove, { name: limitName(key) })}
                onClick={() => {
                  removed.current = 'limit';
                  limits.remove(key);
                }}
              />
            </div>
          ))}
          {limits.problem && <FieldError id={problemId}>{limits.problem}</FieldError>}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pl-7 sm:pl-10">
            <AddStatTerm
              kind={kind} triggerRef={addStatRef} frame={frames.addTerm()} onCloseAutoFocus={focusAdded}
              onAdd={(term) => {
                added.current = term.id;
                onTerms([...terms, term]);
              }}
            />
            <AddLimit unset={limits.unset} frames={frames} triggerRef={addLimitRef} onCloseAutoFocus={focusAdded} onAdd={addLimit} />
          </div>
        </div>
        <section aria-label={t(($) => $.editor.statTerms.preview)} className="space-y-1 border-t pt-3">
          <output className={cn(LINE_CLASS, 'text-title font-semibold')} aria-live="polite">
            <span className="col-span-2 min-w-0 break-words">{words}</span>
            {' '}
            <span className="text-right tabular-nums">{strength !== 0 && t(($) => $.editor.statTerms.base, { base: shownResult(strength) })}</span>
            {lands && <span className="col-span-full text-label font-normal text-muted-foreground"> {lands}</span>}
          </output>
          {(tests.length > 0 || rounding) && (
            <p className="text-helper text-muted-foreground">
              {tests.length === 0 ? rounding
                : rounding ? <Trans t={t} i18nKey={($) => $.editor.statTerms.testedAndRounding} components={{ stats: testToken, rounding }} />
                  : <Trans t={t} i18nKey={($) => $.editor.statTerms.tested} components={{ stats: testToken }} />}
            </p>
          )}
          {held && <p className="text-helper text-warning">{heldText(held)}</p>}
          {lowest !== highest && (
            <p className="text-helper text-muted-foreground">
              <Trans
                t={t} i18nKey={($) => $.editor.statTerms.range}
                components={{
                  low: <b className="font-medium text-foreground">{t(($) => $.editor.statTerms.base, { base: shortNumber(lowest) })}</b>,
                  high: <b className="font-medium text-foreground">{t(($) => $.editor.statTerms.base, { base: shortNumber(highest) })}</b>,
                  lowStats: <span>{readingsAt('low')}</span>, highStats: <span>{readingsAt('high')}</span>,
                }}
              />
            </p>
          )}
        </section>
      </div>
    </ScrollArea>
  );
}

/** The box a plain amount or power has, with the control that adds its first term. */
function PlainEditor({ kind, children, onAdd, frames, took }: { kind: Strengthened; children: ReactNode; onAdd: (term: StatTerm) => void; frames: ScaleFrames; took: boolean }) {
  const ref = useTakeFocus(took);
  return <div ref={ref} className="flex items-center gap-3">{children}<AddStatTerm kind={kind} frame={frames.addTerm()} onAdd={onAdd} /></div>;
}

/** `scale` with `limits`, each absent one left out. */
const withLimitFields = <S extends PowerScale>(scale: S, { atLeast, atMost }: Limits): S => {
  const { atLeast: _least, atMost: _most, ...rest } = scale;
  // TS cannot see that dropping optional fields leaves an S.
  return { ...rest, ...(atLeast !== undefined && { atLeast }), ...(atMost !== undefined && { atMost }) } as unknown as S;
};

/** The number a scaled amount or power starts from: any number, 0 and negative included. */
function BaseInput({ base, frame, onChange }: { base: number; frame: Frame; onChange: (base: number) => void }) {
  const { t } = useTranslation('editor');
  return <NumberBox value={base} label={t(($) => $.editor.statTerms.baseLabel)} frame={frame} onChange={onChange} />;
}

/** A stat row's amount: a plain number, or a base with its terms. `stat` names what it changes. */
function AmountEditor({ row, onChange, stat, perTarget }: { row: SkillStatRow; onChange: (row: SkillStatRow) => void; stat: string; perTarget: boolean }) {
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
    return (
      <PlainEditor kind="amount" took={swapped} frames={frames} onAdd={(term) => setTerms([term])}>
        <AmountInput amount={amount} frame={amountFrame} onChange={(next) => onChange({ ...row, amount: next })} />
      </PlainEditor>
    );
  }
  const setScale = (next: AmountScale) => onChange({ ...row, scale: next });
  const lower = scale.direction === 'lower';
  const rounds = scale.round !== false;
  const flipRound = () => {
    const { round: _was, ...rest } = scale;
    setScale(rounds ? { ...rest, round: false } : rest);
  };
  const named = { stat: <span>{stat}</span> };
  return (
    <ScaleEditor
      kind="amount" took={swapped} base={amount} scale={scale} rounds={rounds} frames={frames} onTerms={setTerms} onLimits={(limits) => setScale(withLimitFields(scale, limits))}
      heading={(
        <Trans
          t={t} i18nKey={($) => $.editor.statTerms.changeBy}
          components={{
            ...named,
            direction: (
              <span {...frames.field('direction')}>
                <SentenceFlipToken
                  label={lower ? t(($) => $.editor.statTerms.changeToRaise) : t(($) => $.editor.statTerms.changeToLower)}
                  onFlip={() => setScale({ ...scale, direction: lower ? 'raise' : 'lower' })}
                >{lower ? t(($) => $.editor.statTerms.lower) : t(($) => $.editor.statTerms.raise)}</SentenceFlipToken>
              </span>
            ),
          }}
        />
      )}
      baseBox={<BaseInput base={amount} frame={amountFrame} onChange={(next) => onChange({ ...row, amount: next })} />}
      rounding={(
        <span {...frames.field('round')}>
          <SentenceFlipToken label={rounds ? t(($) => $.editor.statTerms.changeToNotRounded) : t(($) => $.editor.statTerms.changeToRounded)} onFlip={flipRound}>
            <span className="font-normal">{rounds ? t(($) => $.editor.statTerms.rounded) : t(($) => $.editor.statTerms.notRounded)}</span>
          </SentenceFlipToken>
        </span>
      )}
      total={(strength) => {
        if (strength === 0) return { words: <Trans t={t} i18nKey={($) => $.editor.statTerms.noChange} components={named} /> };
        return {
          words: lower ? <Trans t={t} i18nKey={($) => $.editor.statTerms.lowers} components={named} /> : <Trans t={t} i18nKey={($) => $.editor.statTerms.raises} components={named} />,
          ...(perTarget && { lands: t(($) => $.editor.statTerms.forEachTarget) }),
        };
      }}
    />
  );
}

/** An Apply Effect row's power: a plain number, or a base with its terms. `effect` names the Effect. */
function PowerEditor({ row, onChange, effect, perTarget }: { row: SkillEffectRow; onChange: (row: SkillEffectRow) => void; effect: string; perTarget: boolean }) {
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
      <PlainEditor kind="power" took={swapped} frames={frames} onAdd={(term) => setTerms([term])}>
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
  const named = { effect: <span>{effect}</span> };
  return (
    <ScaleEditor
      kind="power" took={swapped} base={base} scale={scale} rounds={false} frames={frames} onTerms={setTerms} onLimits={(limits) => onChange({ ...row, scale: withLimitFields(scale, limits) })}
      heading={<Trans t={t} i18nKey={($) => $.editor.statTerms.powerHeading} components={named} />}
      baseBox={<BaseInput base={base} frame={powerFrame} onChange={(next) => onChange({ ...row, power: next })} />}
      total={(strength) => (strength === 0
        ? { words: <Trans t={t} i18nKey={($) => $.editor.statTerms.notApplied} components={named} /> }
        : { words: <Trans t={t} i18nKey={($) => $.editor.statTerms.appliesAt} components={named} />, ...(perTarget && { lands: t(($) => $.editor.statTerms.usingStrongest) }) })}
    />
  );
}
