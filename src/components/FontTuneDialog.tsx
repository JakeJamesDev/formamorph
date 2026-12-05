import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Slider } from '@/components/ui/slider';
import { Hint, Meta } from '@/components/ui/typography';
import { useSettingsSource, type useSettings } from '@/contexts/SettingsContext';
import { FONT_OPTIONS, fontStack, fontSizeAdjust, SYSTEM_FONT_STACK, type FontChoice } from '@/contexts/settingsDefaults';
import {
  FONT_TUNING_RANGES, boldWeightRange, boldWeightFor, fontTuningDefaults, isFontTuningDefault,
  resolveFontTuning, type FontTuning,
} from '@/lib/fontTuning';

/** The settings the dialog reads and saves; the live context unless a caller supplies its own. */
export type FontTuneSource = Pick<ReturnType<typeof useSettings>, 'fontTunings' | 'setFontTuning'>;

/** One labeled slider over a numeric field of the draft. */
function TuneSlider({
  label, value, min, max, step, format, onChange, hint,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format: (v: number) => string;
  onChange: (v: number) => void;
  /** Help line between the caption and the slider. */
  hint?: ReactNode;
}) {
  return (
    <label className="flex flex-col gap-1 text-label">
      <span className="flex items-baseline justify-between gap-2">
        <span className="text-muted-foreground">{label}</span>
        <Meta className="tabular-nums">{format(value)}</Meta>
      </span>
      {hint && <Hint as="span" className="block">{hint}</Hint>}
      <Slider value={[value]} min={min} max={max} step={step} onValueChange={(v) => onChange(v[0])} />
    </label>
  );
}

/**
 * Per-font tuning for whichever font `font` names. The draft lives here and reaches nothing but the
 * sample text until Save — a game in progress must not reflow while the sliders move.
 */
export function FontTuneDialog({ font, open, onOpenChange, source }: { font: FontChoice; open: boolean; onOpenChange: (v: boolean) => void; source?: FontTuneSource }) {
  const { t } = useTranslation(['game', 'shared']);
  const { fontTunings, setFontTuning } = useSettingsSource(source);
  const [draft, setDraft] = useState<FontTuning>(() => resolveFontTuning(font, fontTunings));

  // Reopening — or opening from the other selector, on a different font — starts from the current settings.
  useEffect(() => {
    if (open) setDraft(resolveFontTuning(font, fontTunings));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reads the stored map on open only; a later store change while open would discard the draft
  }, [open, font]);

  const set = <K extends keyof FontTuning>(key: K) => (v: FontTuning[K]) => setDraft((d) => ({ ...d, [key]: v }));

  const label = FONT_OPTIONS.find((f) => f.value === font)?.label ?? font;
  const stack = fontStack(font);
  const boldRange = boldWeightRange(font);
  const bold = boldWeightFor(font, draft);

  // The sample renders from the draft alone: its own family, its own tuned size target, weights and skew.
  const sampleStyle: CSSProperties = {
    fontFamily: stack ? `${stack}, ${SYSTEM_FONT_STACK}` : SYSTEM_FONT_STACK,
    // A string, not a number: React unit-suffixes an unknown numeric property, and `0.572px` is
    // invalid enough that the declaration never applies and the sample stops resizing.
    fontSizeAdjust: String(fontSizeAdjust(font) * draft.scale),
    lineHeight: 1.5 * draft.lineHeight,
    // eslint-disable-next-line i18next/no-literal-string -- a CSS length
    letterSpacing: `${draft.letterSpacing}em`,
  };
  const skew: CSSProperties = draft.italicSkew > 0
    ? { display: 'inline-block', transform: `skewX(-${draft.italicSkew}deg)` }
    : {};

  const sample = t(($) => $.game.fontTune.sample);
  const save = () => {
    setFontTuning(font, draft);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90dvh] flex flex-col">
        <DialogHeader className="shrink-0">
          <DialogTitle>{t(($) => $.game.fontTune.title, { font: label })}</DialogTitle>
          <DialogDescription>{t(($) => $.game.fontTune.description)}</DialogDescription>
        </DialogHeader>

        <div className="shrink-0 rounded-md border border-border bg-muted/80 p-4 text-body space-y-1" style={sampleStyle}>
          <p>{sample}</p>
          <p style={{ fontWeight: bold }}>{sample}</p>
          <p style={{ fontStyle: 'italic' }}><span style={skew}>{sample}</span></p>
        </div>

        <ScrollArea className="flex-1 min-h-0">
          <div className="space-y-4 pt-1">
            <TuneSlider
              label={t(($) => $.game.fontTune.fontSize)}
              value={draft.scale}
              {...FONT_TUNING_RANGES.scale}
              format={(v) => `${Math.round(v * 100)}%`}
              onChange={set('scale')}
            />
            <TuneSlider
              label={t(($) => $.game.fontTune.boldWeight)}
              value={draft.boldWeight}
              {...boldRange}
              format={(v) => `${v} / ${bold}`}
              onChange={set('boldWeight')}
              hint={t(($) => $.game.fontTune.boldWeightHint)}
            />
            <TuneSlider
              label={t(($) => $.game.fontTune.italicSlant)}
              value={draft.italicSkew}
              {...FONT_TUNING_RANGES.italicSkew}
              format={(v) => (v === 0 ? t(($) => $.game.fontTune.slantNone) : `${v}°`)}
              onChange={set('italicSkew')}
            />
            <TuneSlider
              label={t(($) => $.game.fontTune.lineHeight)}
              value={draft.lineHeight}
              {...FONT_TUNING_RANGES.lineHeight}
              format={(v) => `${Math.round(v * 100)}%`}
              onChange={set('lineHeight')}
            />
            <TuneSlider
              label={t(($) => $.game.fontTune.letterSpacing)}
              value={draft.letterSpacing}
              {...FONT_TUNING_RANGES.letterSpacing}
              format={(v) => t(($) => $.game.fontTune.letterSpacingValue, { value: `${v > 0 ? '+' : ''}${v.toFixed(3)}` })}
              onChange={set('letterSpacing')}
            />
          </div>
        </ScrollArea>

        <DialogFooter className="shrink-0 flex-row items-center justify-between sm:justify-between">
          <Button
            variant="ghost"
            disabled={isFontTuningDefault(font, draft)}
            onClick={() => setDraft(fontTuningDefaults(font))}
          >
            {t(($) => $.game.fontTune.resetToDefaults)}
          </Button>
          <div className="flex items-center gap-2">
            <Button variant="secondary" onClick={() => onOpenChange(false)}>{t(($) => $.shared.buttons.cancel)}</Button>
            <Button onClick={save}>{t(($) => $.game.fontTune.save)}</Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Button + dialog to tune one font; drop beside a font selector, passing that selector's active font. */
export function FontTuneButton({ font, source }: { font: FontChoice; source?: FontTuneSource }) {
  const { t } = useTranslation('game');
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>
        {t(($) => $.game.fontTune.customize)}
      </Button>
      {open && <FontTuneDialog font={font} open={open} onOpenChange={setOpen} source={source} />}
    </>
  );
}
