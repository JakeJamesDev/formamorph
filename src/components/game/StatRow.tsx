import { useTranslation } from 'react-i18next';
import React from 'react';
import type { PlayerStat } from '@/types';
import { statBarFrame, fillEndPct, bandOrigin, formatStatDelta } from '@/lib/statBar';
import { activeDescriptor } from '@/lib/statContext';
import { statFieldStep, statFieldText } from '@/lib/statValueField';
import { usePrefersReducedMotion } from '@/lib/usePrefersReducedMotion';
import { Input } from '@/components/ui/input';
import { Slider } from '@/components/ui/slider';
import { Tip } from '@/components/ui/tooltip';
import { statAvatarChanges } from '@/lib/avatarChanges';
import { AvatarChangeIcon } from './AvatarChangeIcon';
import { StatBreakdownPopover } from './modifiers/StatBreakdown';
import { ModifierCallout } from './modifiers/ModifierCallout';
import type { ModifierCalloutView, StatBreakdownView } from './modifiers/types';

/** How long a value has to settle before its band is announced, so scrubbing through five bands is one
 *  announcement rather than five. */
const ANNOUNCE_DELAY_MS = 600;

/** True while `key` is one that first rendered under `snap`, so it stays still on the renders after. */
function useSnapped(key: string, snap: boolean): boolean {
  const snapped = React.useRef<string | null>(null);
  if (snap) snapped.current = key;
  return snapped.current === key;
}

/**
 * A stat bar with an animated +/- change band. One shared mechanism covers every case (an AI-computed
 * change, paging between turns, and a band draining on submit): the accent fill slides from the turn's
 * previous value toward its current value, and a colored band (`bg-success` gain / `bg-destructive` loss) is
 * painted over the [prev, cur] region on top. `delta` is the signed change the band represents (`cur − prev`);
 * `draining` collapses last turn's band back toward the current value on submit (accent unmoved), leaving a
 * clean bar before the next turn grows. Geometry is the pure `statBarFrame`; under reduced-motion everything
 * snaps to its final state (no slide/grow, no drain band), and so does a state first shown under `snap`.
 * `animKey` re-triggers the animation when the value+delta coincide between turns (e.g. scrolling between two
 * past turns) — pass the page number.
 */
const StatBar = ({ value, min, max, delta, draining, animKey, snap }: {
  value: number; min: number; max: number; delta: number; draining: boolean;
  animKey?: string | number;
  snap: boolean;
}) => {
  // The band always spans the turn's previous value (`value − delta`) to its current value, whether it's
  // growing in or draining away; only the animation and the accent's motion differ.
  const frame = statBarFrame(value - delta, value, min, max);
  const fillPct = fillEndPct(frame, draining);
  const key = `${value}-${delta}-${animKey ?? ''}`;
  const snapped = useSnapped(`${key}-${draining}`, snap);
  const reduce = usePrefersReducedMotion() || snapped;
  return (
    <div className="relative h-4 w-full overflow-hidden rounded-full bg-secondary">
      <div
        // The accent slides from prev on a grow. On a drain it holds at the current value.
        key={`fill-${key}`}
        className={`absolute inset-y-0 left-0 bg-primary ${!reduce && !draining ? 'stat-fill-slide' : ''}`}
        style={{
          width: `${fillPct}%`,
          ['--fill-from']: `${frame.prevPct}%`,
          ['--fill-to']: `${fillPct}%`,
        } as React.CSSProperties}
      />
      {frame.hasBand && !(reduce && draining) && (
        <div
          key={`${draining ? 'drain' : 'grow'}-${key}`}
          className={`${reduce ? '' : draining ? 'stat-delta-drain' : 'stat-delta-grow'} absolute inset-y-0 ${frame.gain ? 'bg-success' : 'bg-destructive'}`}
          style={{
            left: `${frame.bandLeftPct}%`,
            width: `${frame.bandWidthPct}%`,
            transformOrigin: bandOrigin(frame.gain, draining),
          }}
        />
      )}
    </div>
  );
};

/**
 * The stat's readout numeral, typeable. Every parseable keystroke commits through the same path the slider
 * uses, so the bar, the descriptor and the body morphs track typing exactly as they track a drag; what a
 * keystroke resolves to is the pure `statFieldStep`. The text follows the committed value while the field is
 * unfocused, so a turn's stat changes and a slider drag both write into it, and a blur snaps a blank field
 * back to the value the stat actually holds.
 */
const StatValueField = ({ stat, value, disabled, onCommit, onType }: {
  stat: PlayerStat;
  value: number;
  disabled: boolean;
  onCommit: (value: number) => void;
  /** Called before a keystroke's commit, so the row can tell a typed band change from a dealt one. */
  onType: () => void;
}) => {
  const [text, setText] = React.useState(() => statFieldText(value));
  const focused = React.useRef(false);
  React.useEffect(() => {
    if (!focused.current) setText(statFieldText(value));
  }, [value]);

  return (
    <Input
      type="number"
      // Raises the numeric keyboard on mobile rather than the full one.
      inputMode="numeric"
      aria-label={stat.name}
      // Native range semantics, and what the shared field's wheel stepping and spinners clamp against.
      min={stat.min}
      max={stat.max}
      step={1}
      size="sm"
      className="h-6 w-16 px-1 text-right"
      disabled={disabled}
      value={text}
      onFocus={(event) => { focused.current = true; event.target.select(); }}
      onBlur={() => { focused.current = false; setText(statFieldText(value)); }}
      onChange={(event) => {
        const step = statFieldStep(event.target.value, value, stat.min, stat.max);
        setText(step.text);
        if (step.commit === null) return;
        onType();
        onCommit(step.commit);
      }}
    />
  );
};

export interface StatRowProps {
  stat: PlayerStat;
  /** The viewed turn's signed change — the delta chip beside the readout. */
  change: number;
  /** The signed change the bar's band paints, which live and history resolve differently. */
  barDelta: number;
  /** Collapse the band back toward the current value instead of growing it in. */
  draining: boolean;
  /** The viewed page, re-keying the chip and the bar so a repeated change still animates. */
  page: number;
  /** History mode: the chip animates in, and nothing on the row can be edited. */
  isViewingPast: boolean;
  /** The viewed turn moved by a scroll: what shows now stays at its final state, with no motion. */
  snap: boolean;
  /** The live delta chip is on its way out. */
  fading: boolean;
  /** Edit mode is on and the turn is live, so the readout is typeable and the bar becomes a slider. */
  editable: boolean;
  /** A turn or an item script runs, so the edit controls wait (Q13). */
  locked?: boolean;
  /** Hold the descriptor line's height even when this value falls in no band, so a world with descriptors
   *  keeps every row the same height as its values move. */
  reserveDescriptorLine: boolean;
  onCommitValue: (value: number) => void;
  /** The owner's Avatar is in use, which shows the Avatar icon when the stat changes it. */
  avatarInUse?: boolean;
  /** What acts on the stat. Absent leaves the row with no breakdown. */
  breakdown?: { view: StatBreakdownView; defaultOpen?: boolean };
  /** What just applied to the stat; `hold` keeps it up for a still frame. */
  callout?: { view: ModifierCalloutView | null; hold?: boolean };
}

/**
 * One stat in the in-game Stats tab: name, delta chip and readout, the bar (or the edit slider), and the
 * descriptor band the current value falls in.
 *
 * The band comes from the same `activeDescriptor` lookup the AI prompt and the Test Bench use, so the player
 * and the narrator can never disagree about a status. It flashes when a value the player did not type crosses
 * into a different band — a turn's changes, paging back through history, scrubbing the slider — which is what
 * makes "I just became Winded" legible without reading every number. Typing is excluded because the player is
 * already looking at the value they are setting; reduced motion drops the flash entirely.
 */
export const StatRow = ({
  stat, change, barDelta, draining, page, isViewingPast, snap, fading, editable, locked = false,
  reserveDescriptorLine, onCommitValue, avatarInUse = false, breakdown, callout,
}: StatRowProps) => {
  const { t } = useTranslation('play');
  const reduce = usePrefersReducedMotion();
  const chipStill = useSnapped(`${page}-${change}`, snap);
  // Regen and stat code scale by the turn's measured hours, so values and deltas are often fractional. The
  // value reads whole; a change keeps a tenth when it has one, so a sub-point gain isn't printed as `+0`.
  // The underlying value keeps its full precision either way.
  const shownValue = Math.round(stat.value);
  const shownChange = formatStatDelta(change);
  const suffix = stat.type === 'percentage' ? '%' : ` / ${Math.round(stat.max)}`;
  const band = activeDescriptor(stat, stat.value);

  // A typed change is the player's own doing, so it never flashes; the ref is set by the field just before
  // its commit and cleared once the render that commit caused has been through.
  const typed = React.useRef(false);
  const previousBand = React.useRef<string | number | null | undefined>(undefined);
  const [flashKey, setFlashKey] = React.useState(0);
  const bandId = band?.id ?? null;
  React.useEffect(() => {
    // `undefined` is the mount pass: a row has no band change to flash on its first render.
    if (previousBand.current !== undefined && previousBand.current !== bandId && !typed.current && !reduce && !snap) {
      setFlashKey((key) => key + 1);
    }
    previousBand.current = bandId;
  }, [bandId, reduce, snap]);
  React.useEffect(() => { typed.current = false; });

  // Screen readers get the band on its own, debounced: a scrub crosses several bands and should announce
  // where it landed, not every one it passed. Skipping the first pass keeps opening the tab quiet.
  const [announced, setAnnounced] = React.useState('');
  const announcedOnce = React.useRef(false);
  const bandText = band?.description ?? '';
  React.useEffect(() => {
    if (!announcedOnce.current) { announcedOnce.current = true; return; }
    const timer = setTimeout(() => setAnnounced(bandText), ANNOUNCE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [bandText]);

  const nameLabel = (
    <span className="inline-flex items-center gap-1.5">
      {stat.name}
      <AvatarChangeIcon names={statAvatarChanges(stat)} inUse={avatarInUse} />
    </span>
  );
  const readout = editable ? (
    <span className="flex items-center gap-1">
      <StatValueField
        stat={stat}
        value={stat.value}
        disabled={locked}
        onCommit={onCommitValue}
        onType={() => { typed.current = true; }}
      />
      <span>{suffix}</span>
    </span>
  ) : (
    <span>{shownValue}{suffix}</span>
  );
  const chip = shownChange && (
    <span
      key={`${page}-${change}`}
      className={`${chipStill ? '' : isViewingPast ? 'stat-delta-text-in' : (fading ? 'stat-delta-text-out' : 'stat-delta-text')} text-label ${change > 0 ? 'text-success' : 'text-destructive'}`}
    >
      {shownChange}
    </span>
  );
  // An editable row's readout and slider are controls, so there only the name opens the breakdown.
  const breakdownTrigger = (content: React.ReactNode) => (breakdown ? (
    <StatBreakdownPopover statName={stat.name} value={stat.value} view={breakdown.view} defaultOpen={breakdown.defaultOpen}>
      <div
        role="button"
        tabIndex={0}
        aria-label={t(($) => $.play.statBreakdown.label, { stat: stat.name })}
        // A key on a control inside, such as the Avatar icon, is that control's own.
        onKeyDown={(event) => {
          if (event.target !== event.currentTarget) return;
          if (event.key === ' ') event.preventDefault();
          if (event.key === 'Enter') { event.preventDefault(); event.currentTarget.click(); }
        }}
        onKeyUp={(event) => {
          if (event.target === event.currentTarget && event.key === ' ') event.currentTarget.click();
        }}
        className={`cursor-default rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset`}
      >
        {content}
      </div>
    </StatBreakdownPopover>
  ) : <div>{content}</div>);
  const bar = (
    <StatBar
      value={stat.value}
      min={stat.min}
      max={stat.max}
      // While reviewing a past turn this is that turn's change, painted as a persistent animate-in band;
      // live it is the transient held/draining delta. Both feed the same (value − delta → value) geometry.
      delta={barDelta}
      draining={draining}
      animKey={isViewingPast ? page : undefined}
      snap={snap}
    />
  );

  const row = (
    <div className="mb-2">
      {editable ? (
        <>
          <div className="flex justify-between items-center">
            {breakdownTrigger(nameLabel)}
            <div className="flex items-center gap-2">{chip}{readout}</div>
          </div>
          <Slider
            // Whole-step slider, so it tracks the rounded readout rather than a fractional value.
            value={[shownValue]}
            min={stat.min}
            max={stat.max}
            step={1}
            disabled={locked}
            className="mt-2"
            onValueChange={(next) => onCommitValue(next[0])}
          />
        </>
      ) : breakdownTrigger(
        <>
          <div className="flex justify-between items-center">
            {nameLabel}
            <span className="flex items-center gap-2">{chip}{readout}</span>
          </div>
          {bar}
        </>,
      )}
      {(band || reserveDescriptorLine) && (
        // Truncated with the full text on hover, so a paragraph-length band can't push the list around.
        <Tip tip={band?.description} labelsChild={false}>
          <p data-content-clamp className="min-h-4 truncate text-meta text-muted-foreground">
            {band && (
              <span key={flashKey} className={flashKey > 0 ? 'stat-band-flash' : undefined}>
                {band.description}
              </span>
            )}
          </p>
        </Tip>
      )}
      <span role="status" aria-live="polite" className="sr-only">{announced}</span>
    </div>
  );
  // Always wrapped, so a callout arriving never remounts the row.
  return <ModifierCallout callout={callout?.view ?? null} hold={callout?.hold}>{row}</ModifierCallout>;
};
