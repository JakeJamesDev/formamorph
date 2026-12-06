/**
 * The Stat Descriptors editor section: a coverage bar over the stat's whole range, one captioned row per
 * band, and the unit the thresholds are written in.
 *
 * A threshold is the top of its band, so what an author needs to see is the extent each one claims and the
 * range left with no status at all — the bar and the captions draw exactly what `lib/statDescriptorGeometry`
 * computes, which is the same geometry the prompt's band lookup and the Bench's rules read.
 */
import { useLayoutEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, Trash2 } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { WorldInput } from '@/components/editor/WorldField';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { PlaceholderNameField } from '@/components/prompt/PlaceholderField';
import { PinPopoverButton } from '@/components/editor/PinPopoverButton';
import { useGameDataOptional } from '@/contexts/GameDataContext';
import { useStatEditorWorld } from '@/lib/useStatEditorWorld';
import { useEditorMode } from '@/lib/editorMode';
import { labelPlaceholders } from '@/lib/placementLetters';
import { activeDescriptor } from '@/lib/statContext';
import {
  convertDescriptorUnits, descriptorSpans, startCaptionLeft, statMax, statMin, statStartValue,
  thresholdInputWidthRem, thresholdTagInsetRem, thresholdUnitOf, thresholdUnitTag, uncoveredSpan,
} from '@/lib/statDescriptorGeometry';
import type { PlaceholderPin, Stat, StatDescriptor, ThresholdUnit } from '@/types';
import { Tip } from '@/components/ui/tooltip';
import { fieldFrame, fieldPath } from '@/lib/historyField';
import { Meta } from '@/components/ui/typography';

/** What one descriptor field can be written to: its threshold, its text, or its pin list. */
export type DescriptorFieldValue = string | number | PlaceholderPin[] | undefined;

export interface StatDescriptorsSectionProps {
  stat: Partial<Stat>;
  newDescriptor: { threshold: number | string; description: string };
  setNewDescriptor: (next: { threshold: number | string; description: string }) => void;
  onDescriptorChange: (index: number, field: 'threshold' | 'description' | 'placeholderPins', value: DescriptorFieldValue) => void;
  onDescriptorBlur: () => void;
  onAddDescriptor: () => void;
  onRemoveDescriptor: (id: string | number) => void;
  /** The unit and the converted list, written together: a second write would build on the first's draft. */
  onUnitChange: (unit: ThresholdUnit, descriptors: StatDescriptor[]) => void;
  /** The entity whose own stat or link this is. Absent = a world stat. */
  ownerId?: string;
  /** The link whose overridden bands these are. */
  linkId?: string;
}

/** Tints for consecutive bands, so neighbors read apart without carrying meaning of their own. */
const BAND_TINTS = ['bg-primary/30', 'bg-primary/50', 'bg-primary/70', 'bg-primary/85', 'bg-primary'];

/**
 * One editable band, shared by the authored rows and the add row: a threshold, its text, and its controls.
 *
 * The threshold box holds a fixed width so the unit tag never crowds the value, which on a narrow panel
 * leaves the sentence a third of the room. So where the panel is narrow the row wraps and the text takes a
 * full line of its own, with the threshold and the controls sharing the line above it.
 *
 * Narrow is not one range: below `sm` the panel is the full-width detail sheet on a phone, and from `md` the
 * editor splits and the panel takes half, so the same squeeze returns until `xl`. Hence the four steps.
 */
const ROW = 'flex flex-wrap items-center gap-2 sm:flex-nowrap md:flex-wrap xl:flex-nowrap';
const ROW_TEXT = [
  'order-last w-full',
  'sm:order-none sm:w-auto sm:flex-grow',
  'md:order-last md:w-full md:flex-grow-0',
  'xl:order-none xl:w-auto xl:flex-grow',
].join(' ');
const ROW_CONTROLS = 'flex items-center gap-2 ms-auto sm:ms-0 md:ms-auto xl:ms-0';

/** A threshold input wearing its unit inside the right edge — a placeholder says it only until you type. */
const UnitInput = ({ value, unit, onChange, onBlur, placeholder, ariaLabel, worldField = false, historyField }: {
  value: number | string; unit: string; placeholder?: string; ariaLabel: string;
  onChange: (v: string) => void; onBlur?: () => void;
  /** The box writes the world, so the world stack owns its undo. */
  worldField?: boolean;
  /** The box's field identity, for a box that writes the world. */
  historyField?: string;
}) => {
  const Box = worldField ? WorldInput : Input;
  return (
    <div
      className="relative flex-shrink-0"
      style={{ width: `${thresholdInputWidthRem(unit)}rem` }}
      {...(historyField !== undefined && fieldFrame(historyField))}
    >
      <Box
        type="number"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlur}
        placeholder={placeholder}
        aria-label={ariaLabel}
        // Width and padding both track the tag's length, so the tag never crowds out the value.
        style={{ paddingRight: `${thresholdTagInsetRem(unit)}rem` }}
        className="[appearance:textfield] [&::-webkit-inner-spin-button]:hidden [&::-webkit-outer-spin-button]:hidden"
      />
      <span className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-helper text-muted-foreground">
        {unit}
      </span>
    </div>
  );
};

/** A band of the bar. Its label wraps to two centered lines and steps its font down until it fits, so long
 *  descriptor prose narrows the text rather than dictating it. */
const BarSegment = ({ text, width, className, tip }: {
  text: string; width: string; className: string; tip: string;
}) => {
  const boxRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const box = boxRef.current;
    const span = box?.firstElementChild as HTMLElement | null;
    if (!box || !span) return;
    let size = 12;
    // eslint-disable-next-line i18next/no-literal-string -- a CSS length, not text
    box.style.fontSize = `${size}px`;
    while (size > 8 && (span.scrollHeight > span.clientHeight + 1 || span.scrollWidth > span.clientWidth + 1)) {
      size -= 1;
      // eslint-disable-next-line i18next/no-literal-string -- a CSS length, not text
      box.style.fontSize = `${size}px`;
    }
  }, [text, width]);
  return (
    <Tip tip={tip} labelsChild={false}>
      <div
        ref={boxRef}
        className={`flex items-center justify-center overflow-hidden px-1 text-center leading-tight ${className}`}
        style={{ width }}
      >
        <span className="line-clamp-2">{text}</span>
      </div>
    </Tip>
  );
};

/** The turn-one marker under the bar: an arrow at the exact starting value, and a caption that centers
 *  under it when it can and hugs the bar's edges when it can't — the arrow never moves for the caption. */
const StartMarker = ({ fraction, start }: { fraction: number; start: number }) => {
  const { t } = useTranslation('editor');
  const rowRef = useRef<HTMLDivElement>(null);
  const captionRef = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const row = rowRef.current;
    const caption = captionRef.current;
    if (!row || !caption) return;
    const place = () => {
      caption.style.left = `${startCaptionLeft(fraction * row.clientWidth, caption.offsetWidth, row.clientWidth)}px`;
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(row);
    return () => observer.disconnect();
  }, [fraction, start]);
  return (
    <div ref={rowRef} className="absolute inset-x-0 top-9">
      <div
        className="absolute h-0 w-0 -translate-x-1/2 border-x-[5px] border-b-[6px] border-x-transparent border-b-foreground motion-safe:transition-[left] motion-safe:duration-100"
        style={{ left: `${fraction * 100}%` }}
      />
      <span ref={captionRef} className="absolute top-[7px] whitespace-nowrap text-helper leading-none text-muted-foreground motion-safe:transition-[left] motion-safe:duration-100">
        {t(($) => $.editor.statDescriptorsSection.startsAt, { value: start })}
      </span>
    </div>
  );
};

export const StatDescriptorsSection = ({
  stat, newDescriptor, setNewDescriptor, onDescriptorChange, onDescriptorBlur, onAddDescriptor,
  onRemoveDescriptor, onUnitChange, ownerId, linkId,
}: StatDescriptorsSectionProps) => {
  const { t } = useTranslation('editor');
  const { placeholders, placementLetters, placeholderOwners } = useStatEditorWorld();
  // Off world, a pin has no rival placements to read.
  const world = useGameDataOptional();
  const { advanced } = useEditorMode();
  // The bar and the tips are text surfaces: a chip reads there by its name and letter, as it does in a row.
  const chipText = (text: string) => labelPlaceholders(text, placeholders, { letters: placementLetters, owners: placeholderOwners });
  const min = statMin(stat);
  const max = statMax(stat);
  const range = max - min;
  const unit = thresholdUnitOf(stat);
  const tag = thresholdUnitTag(stat);
  const spans = descriptorSpans(stat);
  const spanById = new Map(spans.map((span) => [span.id, span]));
  const gap = uncoveredSpan(stat);
  const start = statStartValue(stat);
  // The band a fresh game opens in, through the game's own lookup so the bar can't disagree with play.
  // Undefined means the start sits in the uncovered zone, which is then what applies.
  const startBand = activeDescriptor(stat, start);
  const descriptors = stat.descriptors ?? [];
  // A Percentage stat is pinned to 0–100, where both readings are the same number — no choice to offer.
  const offersUnits = stat.type?.toLowerCase() !== 'percentage';
  // A degenerate range has no width to divide, so the bar is dropped rather than drawn at zero.
  const width = (from: number, to: number) => `${Math.max(0, ((to - from) / range) * 100)}%`;

  const switchUnit = (next: ThresholdUnit) => {
    if (next === unit) return;
    onUnitChange(next, convertDescriptorUnits(stat, next));
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Label>{t(($) => $.editor.statDescriptorsSection.statDescriptors)}</Label>
        {offersUnits && (
          <div className="flex items-center gap-2">
            <span className="text-helper text-muted-foreground">{t(($) => $.editor.statDescriptorsSection.thresholdsIn)}</span>
            <ToggleGroup
              type="single"
              value={unit}
              onValueChange={(v) => { if (v) switchUnit(v as ThresholdUnit); }}
              aria-label={t(($) => $.editor.statDescriptorsSection.thresholdUnits)}
              className="h-8"
              // eslint-disable-next-line i18next/no-literal-string -- history field path, not text
              {...fieldFrame('descriptors', 'unit')}
            >
              <ToggleGroupItem value="raw" className="h-6 px-2 text-helper">{t(($) => $.editor.statDescriptorsSection.raw)}</ToggleGroupItem>
              <ToggleGroupItem value="percent" className="h-6 px-2 text-helper">{t(($) => $.editor.statDescriptorsSection.percentOfMax)}</ToggleGroupItem>
            </ToggleGroup>
          </div>
        )}
      </div>

      {spans.length > 0 && range > 0 && (
        // Clearance for the start marker is padding: space-y pins a child's margin-bottom to 0.
        <div className="relative pb-8">
          <div className="flex h-9 w-full overflow-hidden rounded-md border border-border">
            {spans.map((span, i) => (
              <BarSegment
                key={span.id}
                text={chipText(span.description)}
                width={width(span.from, span.to)}
                className={`${BAND_TINTS[i % BAND_TINTS.length]} text-primary-foreground${span.id === startBand?.id ? ' font-semibold' : ''}`}
                tip={t(($) => $.editor.statDescriptorsSection.bandTip, { from: span.from, to: span.to, text: chipText(span.description) })}
              />
            ))}
            {gap && (
              <BarSegment
                text={t(($) => $.editor.statDescriptorsSection.noStatus)}
                width={width(gap.from, gap.to)}
                className={`bg-destructive/15 text-destructive${startBand ? '' : ' font-semibold'}`}
                tip={t(($) => $.editor.statDescriptorsSection.noStatusTip, { from: gap.from, to: gap.to })}
              />
            )}
          </div>
          <StartMarker fraction={Math.min(1, Math.max(0, (start - min) / range))} start={start} />
        </div>
      )}

      {descriptors.map((descriptor, index) => {
        const span = spanById.get(descriptor.id);
        return (
          <div key={descriptor.id}>
            <div className={ROW}>
              <UnitInput
                worldField
                historyField={fieldPath('descriptors', String(descriptor.id), 'threshold')}
                value={descriptor.threshold}
                unit={tag}
                ariaLabel={chipText(descriptor.description)
                  ? t(($) => $.editor.statDescriptorsSection.thresholdFor, { name: chipText(descriptor.description) })
                  : t(($) => $.editor.statDescriptorsSection.thresholdForDescriptor)}
                onChange={(v) => onDescriptorChange(index, 'threshold', Number(v))}
                onBlur={onDescriptorBlur}
              />
              <div
                className={ROW_TEXT}
                // eslint-disable-next-line i18next/no-literal-string -- history field path, not text
                {...fieldFrame('descriptors', String(descriptor.id), 'description')}
              >
                <PlaceholderNameField
                  value={descriptor.description}
                  onChange={(v) => onDescriptorChange(index, 'description', v)}
                  placeholders={placeholders}
                  placeholder={t(($) => $.editor.statDescriptorsSection.description)}
                  ariaLabel={t(($) => $.editor.statDescriptorsSection.description)}
                />
              </div>
              <div className={ROW_CONTROLS}>
                {advanced && (
                  <PinPopoverButton
                    pins={descriptor.placeholderPins ?? []}
                    onChange={(next) => onDescriptorChange(index, 'placeholderPins', next.length ? next : undefined)}
                    source={{ kind: 'descriptor', statId: stat.id ?? '', descriptorId: descriptor.id, ...(ownerId ? { ownerId } : {}), ...(linkId ? { linkId } : {}) }}
                    world={world}
                    placeholders={placeholders}
                    label={chipText(descriptor.description)
                      ? t(($) => $.editor.statDescriptorsSection.pinsFor, { name: chipText(descriptor.description) })
                      : t(($) => $.editor.statDescriptorsSection.pinsForDescriptor)}
                  />
                )}
                <Button variant="ghost" size="icon" onClick={() => onRemoveDescriptor(descriptor.id)}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </div>
            {span && (
              <Meta as="p" className="ml-1 mt-0.5">
                {unit === 'percent'
                  ? t(($) => $.editor.statDescriptorsSection.coversOfMax, { from: span.from, to: span.to, max })
                  : t(($) => $.editor.statDescriptorsSection.covers, { from: span.from, to: span.to })}
              </Meta>
            )}
          </div>
        );
      })}

      <div
        className={ROW}
        // eslint-disable-next-line i18next/no-literal-string -- history field path, not text
        {...fieldFrame('descriptors', 'new')}
      >
        <UnitInput
          value={newDescriptor.threshold}
          unit={tag}
          placeholder={t(($) => $.editor.statDescriptorsSection.upTo)}
          ariaLabel={t(($) => $.editor.statDescriptorsSection.newThreshold)}
          onChange={(v) => setNewDescriptor({ ...newDescriptor, threshold: v === '' ? '' : Number(v) })}
        />
        <div className={ROW_TEXT}>
          <PlaceholderNameField
            value={newDescriptor.description}
            onChange={(v) => setNewDescriptor({ ...newDescriptor, description: v })}
            placeholders={placeholders}
            placeholder={t(($) => $.editor.statDescriptorsSection.newDescription)}
            ariaLabel={t(($) => $.editor.statDescriptorsSection.newDescription)}
          />
        </div>
        <div className={ROW_CONTROLS}>
          <Tip tip={t(($) => $.editor.statDescriptorsSection.addDescriptor)}>
            <Button onClick={onAddDescriptor} size="icon" className="h-9 w-9 shrink-0"><Plus className="h-4 w-4" /></Button>
          </Tip>
        </div>
      </div>
    </div>
  );
};

export default StatDescriptorsSection;
