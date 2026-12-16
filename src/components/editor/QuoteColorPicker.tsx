import { useId, useRef, useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { i18n } from '@/i18n/instance';
import { QUOTE_SWATCH_HUE_ORDER, isQuoteSwatch, swatchColor, type QuoteSwatch } from '@/lib/coref/speakerPalette';
import { cn } from '@/lib/utils';

const COLUMNS = 8;
const ROWS = Array.from({ length: Math.ceil(QUOTE_SWATCH_HUE_ORDER.length / COLUMNS) }, (_, row) =>
  QUOTE_SWATCH_HUE_ORDER.slice(row * COLUMNS, (row + 1) * COLUMNS));

/** A quote swatch's name. */
const quoteSwatchLabel = (key: QuoteSwatch): string => {
  switch (key) {
    case 'amber': return i18n.t(($) => $.editor.entityFields.quoteSwatches.amber);
    case 'green': return i18n.t(($) => $.editor.entityFields.quoteSwatches.green);
    case 'violet': return i18n.t(($) => $.editor.entityFields.quoteSwatches.violet);
    case 'rose': return i18n.t(($) => $.editor.entityFields.quoteSwatches.rose);
    case 'ocean': return i18n.t(($) => $.editor.entityFields.quoteSwatches.ocean);
    case 'gold': return i18n.t(($) => $.editor.entityFields.quoteSwatches.gold);
    case 'lime': return i18n.t(($) => $.editor.entityFields.quoteSwatches.lime);
    case 'indigo': return i18n.t(($) => $.editor.entityFields.quoteSwatches.indigo);
    case 'red': return i18n.t(($) => $.editor.entityFields.quoteSwatches.red);
    case 'coral': return i18n.t(($) => $.editor.entityFields.quoteSwatches.coral);
    case 'brown': return i18n.t(($) => $.editor.entityFields.quoteSwatches.brown);
    case 'olive': return i18n.t(($) => $.editor.entityFields.quoteSwatches.olive);
    case 'emerald': return i18n.t(($) => $.editor.entityFields.quoteSwatches.emerald);
    case 'teal': return i18n.t(($) => $.editor.entityFields.quoteSwatches.teal);
    case 'sky': return i18n.t(($) => $.editor.entityFields.quoteSwatches.sky);
    case 'blue': return i18n.t(($) => $.editor.entityFields.quoteSwatches.blue);
    case 'plum': return i18n.t(($) => $.editor.entityFields.quoteSwatches.plum);
    case 'magenta': return i18n.t(($) => $.editor.entityFields.quoteSwatches.magenta);
    case 'pink': return i18n.t(($) => $.editor.entityFields.quoteSwatches.pink);
    case 'slate': return i18n.t(($) => $.editor.entityFields.quoteSwatches.slate);
    case 'grass': return i18n.t(($) => $.editor.entityFields.quoteSwatches.grass);
    case 'purple': return i18n.t(($) => $.editor.entityFields.quoteSwatches.purple);
    case 'raspberry': return i18n.t(($) => $.editor.entityFields.quoteSwatches.raspberry);
    case 'lavender': return i18n.t(($) => $.editor.entityFields.quoteSwatches.lavender);
    case 'mulberry': return i18n.t(($) => $.editor.entityFields.quoteSwatches.mulberry);
    case 'brick': return i18n.t(($) => $.editor.entityFields.quoteSwatches.brick);
    case 'heather': return i18n.t(($) => $.editor.entityFields.quoteSwatches.heather);
    case 'azure': return i18n.t(($) => $.editor.entityFields.quoteSwatches.azure);
    case 'orchid': return i18n.t(($) => $.editor.entityFields.quoteSwatches.orchid);
    case 'grape': return i18n.t(($) => $.editor.entityFields.quoteSwatches.grape);
    case 'crimson': return i18n.t(($) => $.editor.entityFields.quoteSwatches.crimson);
    case 'iris': return i18n.t(($) => $.editor.entityFields.quoteSwatches.iris);
  }
};

type Choice = QuoteSwatch | 'auto';
const autoChoice: Choice = 'auto';

/** The mark of the current pick. It sits on the dot, clear of the button's focus ring. */
const PICKED_DOT = 'ring-2 ring-foreground ring-offset-1 ring-offset-popover';
const CELL_FOCUS = 'hover:bg-accent focus-visible:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring';

/** The dot of a swatch; a checker stands for Auto. */
const Dot = ({ swatch, className }: { swatch: QuoteSwatch | undefined; className?: string }) => (
  <span
    aria-hidden
    className={cn('inline-block h-4 w-4 shrink-0 rounded-full border border-border', className)}
    style={{ background: swatch ? swatchColor(swatch) : 'repeating-conic-gradient(hsl(var(--muted-foreground)) 0 25%, transparent 0 50%) 50% / 8px 8px' }}
  />
);

/** The entity Quote Color field: a trigger that opens Auto, a grid of swatch dots by hue, and a sample quote. */
export function QuoteColorPicker({ value, onChange }: { value: string | undefined; onChange: (key: QuoteSwatch | undefined) => void }) {
  const { t } = useTranslation('editor');
  const picked = isQuoteSwatch(value) ? value : undefined;
  const id = useId();
  const labelId = `${id}-label`;
  const valueId = `${id}-value`;
  const [open, setOpen] = useState(false);
  // The grid's one tab stop.
  const [stop, setStop] = useState<QuoteSwatch>(QUOTE_SWATCH_HUE_ORDER[0]);
  // What the sample shows in place of the pick: the last dot hovered or focused.
  const [preview, setPreview] = useState<Choice | null>(null);
  const focused = useRef<Choice | null>(null);
  const cells = useRef(new Map<QuoteSwatch, HTMLButtonElement>());
  const autoButton = useRef<HTMLButtonElement>(null);
  const autoName = t(($) => $.editor.entityFields.quoteColorAuto);
  const fieldName = t(($) => $.editor.entityFields.quoteColor);
  const shown = preview ?? picked ?? 'auto';

  const openChange = (next: boolean) => {
    if (next) {
      setStop(picked ?? QUOTE_SWATCH_HUE_ORDER[0]);
      setPreview(null);
      focused.current = null;
    }
    setOpen(next);
  };
  const pick = (key: QuoteSwatch | undefined) => {
    onChange(key);
    setOpen(false);
  };
  const focus = (key: Choice) => {
    focused.current = key;
    setPreview(key);
    if (key !== 'auto') setStop(key);
  };
  const blur = () => {
    focused.current = null;
    setPreview(null);
  };
  const move = (event: KeyboardEvent, row: number, column: number) => {
    const next =
      event.key === 'ArrowLeft' ? ROWS[row][column - 1]
      : event.key === 'ArrowRight' ? ROWS[row][column + 1]
      : event.key === 'ArrowUp' ? ROWS[row - 1]?.[column]
      : event.key === 'ArrowDown' ? ROWS[row + 1]?.[column]
      : null;
    if (next === null) return;
    event.preventDefault();
    if (next) cells.current.get(next)?.focus();
  };

  return (
    <>
      <Label id={labelId} htmlFor={id} className="block">{fieldName}</Label>
      <Popover open={open} onOpenChange={openChange} modal>
        <PopoverTrigger asChild>
          <Button id={id} type="button" variant="outline" className="w-48 justify-start gap-2" aria-labelledby={`${labelId} ${valueId}`}>
            <Dot swatch={picked} />
            <span id={valueId} style={{ color: swatchColor(picked) }}>{picked ? quoteSwatchLabel(picked) : autoName}</span>
          </Button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          className="w-auto p-3"
          aria-label={fieldName}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            (picked ? cells.current.get(picked) : autoButton.current)?.focus();
          }}
        >
          <div onMouseLeave={() => setPreview(focused.current)}>
            <button
              ref={autoButton}
              type="button"
              aria-pressed={!picked}
              className={cn('mb-2 flex items-center gap-2 rounded px-2 py-1 text-label', CELL_FOCUS)}
              onMouseEnter={() => setPreview(autoChoice)}
              onFocus={() => focus(autoChoice)}
              onBlur={blur}
              onClick={() => pick(undefined)}
            >
              <Dot swatch={undefined} className={cn(!picked && PICKED_DOT)} />
              {autoName}
            </button>
            <div role="grid" aria-label={fieldName} className="space-y-1">
              {ROWS.map((keys, row) => (
                <div key={keys[0]} role="row" className="flex gap-1">
                  {keys.map((key, column) => (
                    <button
                      key={key}
                      ref={(node) => {
                        if (node) cells.current.set(key, node);
                        else cells.current.delete(key);
                      }}
                      type="button"
                      role="gridcell"
                      aria-label={quoteSwatchLabel(key)}
                      aria-selected={picked === key}
                      tabIndex={stop === key ? 0 : -1}
                      className={cn('grid h-8 w-8 place-items-center rounded-full', CELL_FOCUS)}
                      onMouseEnter={() => setPreview(key)}
                      onFocus={() => focus(key)}
                      onBlur={blur}
                      onKeyDown={(event) => move(event, row, column)}
                      onClick={() => pick(key)}
                    >
                      <Dot swatch={key} className={cn('h-5 w-5', picked === key && PICKED_DOT)} />
                    </button>
                  ))}
                </div>
              ))}
            </div>
            <p className="mt-2 h-5 w-0 min-w-full truncate text-helper" style={{ color: shown === 'auto' ? undefined : swatchColor(shown) }}>
              {shown === 'auto' ? autoName : t(($) => $.editor.entityFields.quoteColorSample, { color: quoteSwatchLabel(shown) })}
            </p>
          </div>
        </PopoverContent>
      </Popover>
    </>
  );
}
