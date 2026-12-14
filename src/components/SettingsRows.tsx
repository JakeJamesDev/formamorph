import { useTranslation } from 'react-i18next';
// Shared label+control rows for the settings surfaces (SettingsModal tabs, LocalModelPanel).
// All build on the same two-column `grid grid-cols-[minmax(0,1fr)_minmax(0,3fr)]` (a fixed 1:3 with a 0
// floor so a wide control can't squeeze the label column; stacked to one column below `sm`) with a
// right-aligned label on wider screens.
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { FlaskConical, Info, Sparkles } from 'lucide-react';
import { Streamdown } from 'streamdown';
import remarkGfm from 'remark-gfm';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Slider } from '@/components/ui/slider';
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Tip } from '@/components/ui/tooltip';
import { Hint } from '@/components/ui/typography';
import type { TargetAttribute } from '@/lib/surface/surfaceTargets';
import { useWheelScroll } from '@/lib/useWheelScroll';
import { cn } from '@/lib/utils';
import 'streamdown/styles.css';

/** A note under a control. Bold and code spans in its Markdown render; nothing else does. */
export function SettingsNote({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/);
  return (
    <Hint className="[&_strong]:font-medium [&_strong]:text-foreground">
      {parts.map((part, i) => {
        if (i % 2 === 0) return part;
        return part.startsWith('**') ? <strong key={i}>{part.slice(2, -2)}</strong> : <code key={i}>{part.slice(1, -1)}</code>;
      })}
    </Hint>
  );
}

/** An `ⓘ` button that reveals its full explanation in a popover, so a setting row can show a terse lead
 *  inline and keep the long detail on demand. `children` is a **Markdown string** — write hints with a
 *  lead sentence and a short bullet list so the popover reads as structure, not a blob. Portaled (the
 *  default) so it floats above the settings ScrollArea instead of being clipped by its overflow. Content
 *  taller than the room scrolls, by `useWheelScroll` since a modal's scroll lock cancels the wheel.
 *  Click-to-open so it works on touch. `field` names it for a screen reader, where a panel holds several. */
export function HintInfo({ children, field }: { children: string; field?: string }) {
  const wheelRef = useWheelScroll<HTMLDivElement>();
  const { t } = useTranslation('game');
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={field ? t(($) => $.game.settingsRows.moreAbout, { field }) : t(($) => $.game.settingsRows.moreInfo)}
          data-hint-info
          className="shrink-0 text-muted-foreground hover:text-foreground focus-visible:text-foreground outline-none"
        >
          <Info className="h-4 w-4" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        ref={wheelRef}
        align="center"
        collisionPadding={12}
        // `h4` is reserved for the "this part is about your current selection" header a segmented row's
        // ⓘ puts above the option detail — styled like a Section title so it reads as a divider, not prose.
        className="w-80 max-w-[calc(100vw-2rem)] max-h-[var(--radix-popover-content-available-height)] overflow-y-auto text-helper leading-relaxed text-muted-foreground [&_p]:my-0 [&_*+p]:mt-2 [&_ul]:my-0 [&_*+ul]:mt-1.5 [&_ul]:list-disc [&_ul]:list-outside [&_ul]:pl-5 [&_li]:mt-0.5 [&_li]:pl-0.5 [&_strong]:font-medium [&_strong]:text-foreground [&_code]:text-[0.9em] [&_h4]:mt-3 [&_h4]:mb-1 [&_h4]:border-t [&_h4]:border-border [&_h4]:pt-3 [&_h4]:text-meta [&_h4]:font-semibold [&_h4]:uppercase [&_h4]:tracking-wider [&_h4]:text-foreground"
      >
        {/* Keyed by content: Streamdown memoizes blocks by their position in the source, so a hint whose
            text swaps with the selected option keeps the old block at that position otherwise. */}
        <Streamdown key={children} remarkPlugins={[remarkGfm]} controls={false}>{children}</Streamdown>
      </PopoverContent>
    </Popover>
  );
}

/** A small-caps title with a hairline rule, and an optional control at the rule's end. */
export function SectionHeading({ id, title, action }: { id: string; title: string; action?: ReactNode }) {
  return (
    <div className={`flex gap-3 ${action ? 'items-center' : 'items-baseline'}`}>
      <h3 id={id} className="text-meta font-semibold uppercase tracking-wider text-muted-foreground">{title}</h3>
      <div className="h-hairline flex-1 bg-border" />
      {action}
    </div>
  );
}

/** Retry beside an error in a setting's held line. */
export function RetryLink({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="relative shrink-0 rounded-sm text-helper text-primary underline underline-offset-2 outline-none before:absolute before:-inset-y-2 before:inset-x-0 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
    >
      {label}
    </button>
  );
}

/**
 * A description line whose content can change to other text, a progress bar or an error while the rows below
 * stay in place. It is always as tall as the tallest text in `reserve`, so content that is not in `reserve`
 * must fit one line. The reserved text is drawn by CSS, so a search or a screen reader never finds it.
 */
export function HeldLine({ reserve, children }: { reserve: readonly string[]; children: ReactNode }) {
  return (
    <div className="grid min-w-0 items-start [&>*]:col-start-1 [&>*]:row-start-1 [&>*]:min-w-0">
      {reserve.map((text) => (
        <span key={text} aria-hidden data-text={text} className="invisible text-helper before:content-[attr(data-text)]" />
      ))}
      {children}
    </div>
  );
}

/** A titled block of setting rows: a small-caps header with a hairline rule, so a long tab reads as a few
 *  named groups instead of one undifferentiated list. Sections space themselves via the tab's outer grid. */
export function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  const titleId = useId();
  // The title names the group, so two sections can hold rows with the same label.
  return (
    <section role="group" aria-labelledby={titleId} className="grid gap-4">
      <div className="space-y-1">
        <SectionHeading id={titleId} title={title} />
        {hint && <Hint>{hint}</Hint>}
      </div>
      {children}
    </section>
  );
}

/** Wraps rows that only exist while a parent toggle is on. Currently visually neutral (a plain row group);
 *  kept as a seam so the dependency can be styled later without re-threading every call site. */
export function SubGroup({ children }: { children: ReactNode }) {
  return <div className="grid gap-4">{children}</div>;
}

/** The label cell every settings row draws through — `Row` and `CheckRow` both delegate here, so the
 *  `text-left sm:text-right` alignment can't be forgotten per-row and drift out of line.
 *  `align` sets how the label aligns with its control: the default `center` uses the grid's own
 *  centering, `top` pins it to the first line of a tall control (a stacked field, a textarea), and `check`
 *  lines it up on a checkbox's small box.
 *  `muted` dims it. `info` renders an affordance (e.g. `HintInfo`) right after the label text, so a row's
 *  detail control sits in a consistent column at the label boundary rather than trailing lead text.
 *  Renders a `<label>` when `htmlFor` is given, else a `<span>` (for non-interactive controls). */
export type RowAlign = 'top' | 'center' | 'check';

const ROW_ALIGN_CLASS: Record<RowAlign, string> = {
  top: 'self-start pt-2', center: '', check: 'leading-4',
};

export function RowLabel({ htmlFor, align = 'center', muted, info, experimental, className = '', children }: {
  htmlFor?: string; align?: RowAlign; muted?: boolean; info?: ReactNode;
  experimental?: boolean; className?: string; children: ReactNode;
}) {
  const alignClass = `${ROW_ALIGN_CLASS[align]}${className ? ` ${className}` : ''}`;
  // A word too long for the column breaks, with a hyphen where the browser knows the language.
  const labelClass = 'min-w-0 text-left sm:text-right hyphens-auto break-words';
  const cls = `${labelClass} ${alignClass}${muted ? ' text-muted-foreground' : ''}`;
  const adornment = (experimental || info) && (
    <>
      {experimental && <ExperimentalBadge />}
      {info}
    </>
  );
  const label = htmlFor
    ? <label htmlFor={htmlFor} className={adornment ? labelClass : cls}>{children}</label>
    : <span className={adornment ? labelClass : cls}>{children}</span>;
  if (!adornment) return label;
  // The label keeps its text alignment; the flex cell owns the vertical align + muting and right-anchors
  // the [label · info] pair, so the info icon is in the same column on every row.
  return (
    <div className={`flex items-center justify-start sm:justify-end gap-1.5 ${alignClass}${muted ? ' text-muted-foreground' : ''}`}>
      {label}
      {adornment}
    </div>
  );
}

/** Marks a setting that may change or go away. An icon rather than a word in the description, so the
 *  caveat takes no room in a twelve-word line, and matched to the `ⓘ` beside it, since a bordered chip
 *  reads as louder than the caveat is. The tip is the only carrier of the wording; it's a caveat, not
 *  something you need in order to operate the setting. */
function ExperimentalBadge() {
  const { t } = useTranslation('game');
  return (
    // The tip is the only carrier of the wording, so the marker takes a tab stop and keyboard focus shows it too.
    <Tip tip={t(($) => $.game.settingsRows.experimentalTip)}>
      <span tabIndex={0} aria-label={t(($) => $.game.settingsRows.experimental)} className="shrink-0 text-muted-foreground">
        <FlaskConical className="h-4 w-4" />
      </span>
    </Tip>
  );
}

/** Marks the option a row recommends, on the item itself so the recommendation is visible before you
 *  pick it. Matched to the experimental flask so the two markers read as one family. */
export function RecommendedMark() {
  const { t } = useTranslation('game');
  return (
    <Tip tip={t(($) => $.game.settingsRows.recommended)}>
      <span tabIndex={0} aria-label={t(($) => $.game.settingsRows.recommended)} className="ml-1.5 inline-flex shrink-0 text-muted-foreground">
        <Sparkles className="h-3.5 w-3.5" />
      </span>
    </Tip>
  );
}

/**
 * A segmented option control that becomes a dropdown below `sm`. `slots` sizes the control as if it had that
 * many options, so a two-option row beside a three-option row keeps its segments the same width and leaves the
 * last slot empty.
 */
export function OptionSwitcher<T extends string>({ value, onChange, options, ariaLabel, disabled, slots }: {
  value: T;
  onChange: (v: T) => void;
  options: readonly { value: T; label: string; recommended?: true }[];
  ariaLabel?: string;
  disabled?: boolean;
  slots?: number;
}) {
  const choose = (nextValue: string) => {
    const option = options.find(({ value: optionValue }) => optionValue === nextValue);
    if (option) onChange(option.value);
  };

  return (
    <div>
      <Select value={value} onValueChange={choose} disabled={disabled}>
        <SelectTrigger aria-label={ariaLabel} className="w-full sm:hidden"><SelectValue /></SelectTrigger>
        <SelectContent>
          {options.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
        </SelectContent>
      </Select>
      <div className="hidden sm:block">
        <ToggleGroup
          type="single"
          aria-label={ariaLabel}
          value={value}
          disabled={disabled}
          onValueChange={(nextValue) => { if (nextValue) choose(nextValue); }}
          className="grid w-full"
          style={{
            // Equal segments, except one whose label needs more than its share.
            gridTemplateColumns: `repeat(${options.length}, minmax(max-content, 1fr))`,
            ...(slots && slots > options.length ? { width: `${(options.length / slots) * 100}%` } : {}),
          }}
        >
          {options.map((o) => (
            <ToggleGroupItem key={o.value} value={o.value}>
              {o.label}{o.recommended && <RecommendedMark />}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>
    </div>
  );
}

/**
 * A label + control row on the settings tabs' two-column grid — the one shape every non-checkbox setting
 * uses, so a tab reads as a single column of controls rather than a pile of bespoke grids.
 *
 * The hint sits on its own grid row rather than beneath the control inside one cell, which is what lets the
 * label center on the **control** instead of on the control-plus-hint stack. Centering by the stack drops
 * the label below the control's midline by half the hint's height, and by a different amount on every row.
 *
 * `top` opts out for a control taller than a line or two — a stacked field, a textarea — where centering
 * would strand the label in the middle of it. A row that stacks its own extra content under the control
 * (a status line that comes and goes) takes `top` too, and marks that wrapper `data-row-stacked` so the
 * alignment guard can tell it apart from a plain one-line control. Omitting `label` leaves the label cell
 * empty, which is how a row that is only a button or a status line still renders in the control column.
 * `hint` is the description's text, or a `HeldLine` in its place.
 */
export function Row({ label, htmlFor, children, hint, top, info, muted, experimental, target }: {
  label?: string; htmlFor?: string; children: ReactNode; hint?: ReactNode;
  top?: boolean; info?: ReactNode; muted?: boolean; experimental?: boolean;
  /** Marks the row as a Take Me There target. */
  target?: TargetAttribute;
}) {
  return (
    // Row gaps are margins rather than `gap-y`: the label needs a full gap under it when the grid stacks
    // on mobile, and the hint needs a tight one, which a single gap value can't give both.
    <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_minmax(0,3fr)] items-center gap-x-4" {...target}>
      {label === undefined
        // Holds the column open on wide screens only: on mobile the grid is one column, where an empty
        // cell would just be a gap above the control.
        ? <span className="hidden sm:block" />
        : <RowLabel
            htmlFor={htmlFor}
            className="mb-4 sm:mb-0"
            align={top ? 'top' : 'center'}
            muted={muted}
            info={info}
            experimental={experimental}
          >{label}</RowLabel>}
      <div className="min-w-0">{children}</div>
      {typeof hint === 'string'
        ? hint && <Hint className="mt-1 sm:col-start-2">{hint}</Hint>
        : hint && <div className="mt-1 min-w-0 sm:col-start-2">{hint}</div>}
    </div>
  );
}

/** A slider with its current value shown to the right. */
export function ValueSlider({ id, value, onChange, onCommit, min, max, step, format, ariaLabel, valueClassName, disabled }: {
  id?: string; value: number; onChange: (v: number) => void; min: number; max: number; step: number;
  /** The value when a drag or key press ends. */
  onCommit?: (v: number) => void;
  format: (v: number) => string; ariaLabel?: string; disabled?: boolean;
  /** Overrides the value's width, for a narrow column. */
  valueClassName?: string;
}) {
  return (
    <div className={cn('flex items-center gap-3', disabled && 'cursor-not-allowed opacity-50')}>
      <Slider
        id={id} aria-label={ariaLabel} className="flex-grow" value={[value]} min={min} max={max} step={step} disabled={disabled}
        onValueChange={(v) => onChange(v[0])} onValueCommit={onCommit && ((v) => onCommit(v[0]))}
      />
      <span className={cn('w-24 text-right text-label tabular-nums', valueClassName)}>{format(value)}</span>
    </div>
  );
}

/**
 * An optional limit: a checkbox that turns it on, and its number. The number keeps its value while the limit is
 * off. For a setting with no maximum; one with both limits uses `ValueSlider`. `disabled` is for a setting with
 * no effect now, and the hint then gives the reason.
 */
export function LimitRow({ id, label, hint, info, limited, onLimitedChange, value, onValueChange, onValueCommit, min, disabled }: {
  id: string; label: string; hint: ReactNode; info?: ReactNode;
  limited: boolean; onLimitedChange: (limited: boolean) => void;
  value: number; onValueChange: (value: number) => void; min: number;
  /** The player left the number field, or closed the row while typing. Until then, the value can be one on the way to a longer number. */
  onValueCommit?: () => void;
  disabled?: boolean;
}) {
  // The text as typed, which may be blank or under `min` on the way to a longer number. Leaving the field drops it.
  const [draft, setDraft] = useState<string | null>(null);
  const typing = useRef(false);
  const commit = useRef(() => {});
  useEffect(() => {
    commit.current = () => {
      if (typing.current) onValueCommit?.();
      typing.current = false;
    };
  });
  // A field that unmounts with the focus gets no blur.
  useEffect(() => () => commit.current(), []);
  return (
    <Row htmlFor={id} label={label} hint={hint} info={info} muted={disabled}>
      <div className="flex items-center gap-3">
        <Checkbox id={id} checked={limited} disabled={disabled} onCheckedChange={(v) => onLimitedChange(v === true)} />
        <Input
          type="number"
          aria-label={label}
          min={min}
          value={draft ?? value}
          disabled={disabled || !limited}
          onChange={(e) => {
            setDraft(e.target.value);
            typing.current = true;
            const typed = parseInt(e.target.value);
            if (!Number.isNaN(typed)) onValueChange(Math.max(min, typed));
          }}
          onBlur={() => { setDraft(null); commit.current(); }}
          className="w-20"
        />
      </div>
    </Row>
  );
}

/** A checkbox row matching the settings tabs: right-anchored label + checkbox + secondary text beside it.
 *  `info` takes an affordance (e.g. `HintInfo`) rendered at the label boundary, so a row wanting the long
 *  explanation on demand doesn't have to be hand-built to get it.
 *  `disabled` is for a row whose value is not the reader's to set yet — one still being read from a
 *  server, or one a write is in flight for. The hint keeps its normal weight; the box alone dims.
 *  `hint` is the description's text, or a `HeldLine` in its place. */
export function CheckRow({ label, htmlFor, checked, onChange, hint, info, experimental, disabled, target, below }: {
  label: string; htmlFor: string; checked: boolean; onChange: (v: boolean) => void; hint: ReactNode;
  info?: ReactNode; experimental?: boolean; disabled?: boolean;
  /** Marks the row as a Take Me There target. */
  target?: TargetAttribute;
  /** Content under the hint, aligned with it. */
  below?: ReactNode;
}) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_minmax(0,3fr)] items-start gap-4" {...target}>
      <RowLabel htmlFor={htmlFor} info={info} experimental={experimental}>{label}</RowLabel>
      <div>
        <div className="flex items-start gap-2">
          {/* The box is shorter than the line of text beside it, so a `1lh` sleeve centers it on that line —
              top-aligning it instead leaves its center above the label's and reads as a row out of true. */}
          <span className="flex h-[1lh] shrink-0 items-center">
            <Checkbox
              id={htmlFor}
              checked={checked}
              disabled={disabled}
              onCheckedChange={(c) => onChange(c === true)}
              className="shrink-0"
            />
          </span>
          {typeof hint === 'string' ? <Hint as="span">{hint}</Hint> : <div className="min-w-0 flex-1">{hint}</div>}
        </div>
        {below && <div className="pl-6">{below}</div>}
      </div>
    </div>
  );
}

/** Compact related checkboxes that share one settings row. */
export function CheckboxOptionGroup({ options }: {
  options: readonly { id: string; label: string; checked: boolean; onChange: (checked: boolean) => void }[];
}) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-2">
      {options.map((option) => (
        <label key={option.id} htmlFor={option.id} className="flex cursor-pointer items-center gap-2 text-label">
          <Checkbox
            id={option.id}
            checked={option.checked}
            onCheckedChange={(checked) => option.onChange(checked === true)}
            className="shrink-0"
          />
          {option.label}
        </label>
      ))}
    </div>
  );
}
// scroll-guard: allow popover-list: popover-hosted; dialog scroll lock can intercept wheel input
