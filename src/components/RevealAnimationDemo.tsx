import { Fragment, useEffect, useRef, useState, type CSSProperties } from 'react';
import { Trans, useTranslation } from 'react-i18next';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { Hint } from '@/components/ui/typography';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { useSettingsSource, type useSettings } from '@/contexts/SettingsContext';
import {
  REVEAL_EASINGS, REVEAL_DIRECTIONS, REVEAL_RANGES, REVEAL_SCALE_MODES, revealActive, revealAnimName, revealVars,
  DEFAULT_REVEAL_EASING, DEFAULT_REVEAL_FADE, DEFAULT_REVEAL_MOVE, DEFAULT_REVEAL_MOVE_DIRECTION,
  DEFAULT_REVEAL_MOVE_DISTANCE, DEFAULT_REVEAL_SCALE, DEFAULT_REVEAL_SCALE_MODE, DEFAULT_REVEAL_SCALE_DIRECTION,
  DEFAULT_REVEAL_SCALE_AMOUNT, DEFAULT_REVEAL_BLUR, DEFAULT_REVEAL_BLUR_AMOUNT,
  DEFAULT_PREVIEW_DURATION, DEFAULT_PREVIEW_STAGGER, DEFAULT_REVEAL_MIN_DURATION, DEFAULT_REVEAL_MIN_STAGGER,
  type RevealDirection, type RevealScaleMode,
} from '@/lib/narrationRevealConfig';
import 'streamdown/styles.css';

/** The reveal settings the dialog reads and writes; the live context unless a caller supplies its own. */
export type RevealAnimationSource = Pick<ReturnType<typeof useSettings>,
  | 'revealSpec' | 'revealFade' | 'setRevealFade' | 'revealMove' | 'setRevealMove'
  | 'revealMoveDirection' | 'setRevealMoveDirection' | 'revealMoveDistance' | 'setRevealMoveDistance'
  | 'revealScale' | 'setRevealScale' | 'revealScaleMode' | 'setRevealScaleMode'
  | 'revealScaleDirection' | 'setRevealScaleDirection' | 'revealScaleAmount' | 'setRevealScaleAmount'
  | 'revealBlur' | 'setRevealBlur' | 'revealBlurAmount' | 'setRevealBlurAmount'
  | 'revealEasing' | 'setRevealEasing' | 'revealMinDuration' | 'setRevealMinDuration'
  | 'revealMinStagger' | 'setRevealMinStagger' | 'prefersReducedMotion'
>;

/** The surface whose reveal the dialog sets. */
export type RevealKind = 'narration' | 'answer';

/** The text the dialog reads, by the surface whose reveal it sets. */
function useRevealCopy(kind: RevealKind) {
  const { t } = useTranslation('game');
  switch (kind) {
    case 'narration': return {
      title: t(($) => $.game.revealAnimation.narration.title),
      srDescription: t(($) => $.game.revealAnimation.narration.srDescription),
      noEffects: t(($) => $.game.revealAnimation.narration.noEffects),
      speedHint: <Trans t={t} i18nKey={($) => $.game.revealAnimation.narration.speedHint} components={{ label: <span className="font-medium text-foreground" /> }} />,
      resetDescription: t(($) => $.game.revealAnimation.narration.resetDescription),
    };
    case 'answer': return {
      title: t(($) => $.game.revealAnimation.answer.title),
      srDescription: t(($) => $.game.revealAnimation.answer.srDescription),
      noEffects: t(($) => $.game.revealAnimation.answer.noEffects),
      speedHint: <Trans t={t} i18nKey={($) => $.game.revealAnimation.answer.speedHint} components={{ label: <span className="font-medium text-foreground" /> }} />,
      resetDescription: t(($) => $.game.revealAnimation.answer.resetDescription),
    };
  }
}

function DirectionSelect({ value, onChange }: { value: RevealDirection; onChange: (v: RevealDirection) => void }) {
  return (
    <Select value={value} onValueChange={(v) => onChange(v as RevealDirection)}>
      <SelectTrigger><SelectValue /></SelectTrigger>
      <SelectContent>
        {REVEAL_DIRECTIONS.map((d) => <SelectItem key={d.value} value={d.value}>{d.label}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

export function RevealAnimationDialog({ open, onOpenChange, source, kind }: { open: boolean; onOpenChange: (v: boolean) => void; source?: RevealAnimationSource; kind: RevealKind }) {
  const { t } = useTranslation('game');
  const copy = useRevealCopy(kind);
  const words = t(($) => $.game.revealAnimation.sample).split(' ');
  const {
    revealSpec,
    revealFade, setRevealFade,
    revealMove, setRevealMove,
    revealMoveDirection, setRevealMoveDirection,
    revealMoveDistance, setRevealMoveDistance,
    revealScale, setRevealScale,
    revealScaleMode, setRevealScaleMode,
    revealScaleDirection, setRevealScaleDirection,
    revealScaleAmount, setRevealScaleAmount,
    revealBlur, setRevealBlur,
    revealBlurAmount, setRevealBlurAmount,
    revealEasing, setRevealEasing,
    revealMinDuration, setRevealMinDuration,
    revealMinStagger, setRevealMinStagger,
    prefersReducedMotion,
  } = useSettingsSource(source);

  const [loop, setLoop] = useState(true);
  const [playKey, setPlayKey] = useState(0);
  // The minimum sliders double as the preview speed; when a minimum is unlimited (0), preview at a
  // visible default so the animation still shows.
  const previewDuration = revealMinDuration || DEFAULT_PREVIEW_DURATION;
  const previewStagger = revealMinStagger || DEFAULT_PREVIEW_STAGGER;

  const active = revealActive(revealSpec);
  // eslint-disable-next-line i18next/no-literal-string -- a CSS keyframe name
  const keyframe = `sd-${revealAnimName(revealSpec)}`;

  useEffect(() => {
    setPlayKey((k) => k + 1);
  }, [revealSpec, revealEasing, previewDuration, previewStagger, open]);

  const totalMs = previewDuration + (words.length - 1) * previewStagger;
  const loopRef = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(() => {
    if (loopRef.current) clearInterval(loopRef.current);
    if (!open || !loop || !active) return;
    loopRef.current = setInterval(() => setPlayKey((k) => k + 1), totalMs + 800);
    return () => {
      if (loopRef.current) clearInterval(loopRef.current);
    };
  }, [open, loop, active, totalMs]);

  const reset = () => {
    setRevealFade(DEFAULT_REVEAL_FADE);
    setRevealMove(DEFAULT_REVEAL_MOVE);
    setRevealMoveDirection(DEFAULT_REVEAL_MOVE_DIRECTION);
    setRevealMoveDistance(DEFAULT_REVEAL_MOVE_DISTANCE);
    setRevealScale(DEFAULT_REVEAL_SCALE);
    setRevealScaleMode(DEFAULT_REVEAL_SCALE_MODE);
    setRevealScaleDirection(DEFAULT_REVEAL_SCALE_DIRECTION);
    setRevealScaleAmount(DEFAULT_REVEAL_SCALE_AMOUNT);
    setRevealBlur(DEFAULT_REVEAL_BLUR);
    setRevealBlurAmount(DEFAULT_REVEAL_BLUR_AMOUNT);
    setRevealEasing(DEFAULT_REVEAL_EASING);
    setRevealMinDuration(DEFAULT_REVEAL_MIN_DURATION);
    setRevealMinStagger(DEFAULT_REVEAL_MIN_STAGGER);
  };

  const containerVars = revealVars(revealSpec) as CSSProperties;

  const atDefaults =
    revealFade === DEFAULT_REVEAL_FADE &&
    revealMove === DEFAULT_REVEAL_MOVE &&
    revealMoveDirection === DEFAULT_REVEAL_MOVE_DIRECTION &&
    revealMoveDistance === DEFAULT_REVEAL_MOVE_DISTANCE &&
    revealScale === DEFAULT_REVEAL_SCALE &&
    revealScaleMode === DEFAULT_REVEAL_SCALE_MODE &&
    revealScaleDirection === DEFAULT_REVEAL_SCALE_DIRECTION &&
    revealScaleAmount === DEFAULT_REVEAL_SCALE_AMOUNT &&
    revealBlur === DEFAULT_REVEAL_BLUR &&
    revealBlurAmount === DEFAULT_REVEAL_BLUR_AMOUNT &&
    revealEasing === DEFAULT_REVEAL_EASING &&
    revealMinDuration === DEFAULT_REVEAL_MIN_DURATION &&
    revealMinStagger === DEFAULT_REVEAL_MIN_STAGGER;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl h-[705px] max-h-[90dvh] flex flex-col">
        <DialogHeader className="shrink-0">
          <DialogTitle>{copy.title}</DialogTitle>
          <DialogDescription className="sr-only">{copy.srDescription}</DialogDescription>
        </DialogHeader>

        {/* Frozen live preview */}
        <div
          className="shrink-0 narration-text rounded-md border border-border bg-muted/80 p-4 text-body leading-relaxed min-h-[8rem]"
          style={containerVars}
        >
          {!active ? (
            <span className="text-muted-foreground">{copy.noEffects}</span>
          ) : (
            words.map((w, i) => (
              <Fragment key={`${playKey}-${i}`}>
                <span
                  style={{
                    display: 'inline-block',
                    whiteSpace: 'pre',
                    transformOrigin: 'var(--rl-origin, center)',
                    animationName: keyframe,
                    animationDuration: `${previewDuration}ms`,
                    animationTimingFunction: revealEasing,
                    animationDelay: `${i * previewStagger}ms`,
                    animationFillMode: 'both',
                  }}
                >
                  {w}
                </span>
                {i < words.length - 1 ? ' ' : ''}
              </Fragment>
            ))
          )}
        </div>

        <ScrollArea className="flex-1 min-h-0">
          <div className="space-y-4">
          <DialogDescription>{t(($) => $.game.revealAnimation.description)}</DialogDescription>

          {/* Effects */}
          <div className="space-y-3">
            {/* Fade */}
            <label className="flex items-center gap-2 text-label">
              <Checkbox checked={revealFade} onCheckedChange={(c) => setRevealFade(c === true)} />
              <span className="font-medium">{t(($) => $.game.revealAnimation.fade)}</span>
              <Hint as="span">{t(($) => $.game.revealAnimation.fadeHint)}</Hint>
            </label>

            {prefersReducedMotion && (
              <p className="text-helper text-warning">
                <Trans t={t} i18nKey={($) => $.game.revealAnimation.reducedMotion} components={{ strong: <strong /> }} />
              </p>
            )}

            {/* Move */}
            <div className={`space-y-2 ${prefersReducedMotion ? 'opacity-50' : ''}`}>
              <label className="flex items-center gap-2 text-label">
                <Checkbox checked={revealMove} disabled={prefersReducedMotion} onCheckedChange={(c) => setRevealMove(c === true)} />
                <span className="font-medium">{t(($) => $.game.revealAnimation.moveIn)}</span>
                <Hint as="span">{t(($) => $.game.revealAnimation.moveInHint)}</Hint>
              </label>
              {revealMove && !prefersReducedMotion && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pl-6">
                  <label className="flex flex-col gap-1 text-label">
                    <span className="text-muted-foreground">{t(($) => $.game.revealAnimation.direction)}</span>
                    <DirectionSelect value={revealMoveDirection} onChange={setRevealMoveDirection} />
                  </label>
                  <label className="flex flex-col gap-1 text-label">
                    <span className="text-muted-foreground">{t(($) => $.game.revealAnimation.distance, { distance: revealMoveDistance.toFixed(2) })}</span>
                    <Slider value={[revealMoveDistance]} {...REVEAL_RANGES.moveDistance} onValueChange={(v) => setRevealMoveDistance(v[0])} />
                  </label>
                </div>
              )}
            </div>

            {/* Scale */}
            <div className={`space-y-2 ${prefersReducedMotion ? 'opacity-50' : ''}`}>
              <label className="flex items-center gap-2 text-label">
                <Checkbox checked={revealScale} disabled={prefersReducedMotion} onCheckedChange={(c) => setRevealScale(c === true)} />
                <span className="font-medium">{t(($) => $.game.revealAnimation.scale)}</span>
                <Hint as="span">{t(($) => $.game.revealAnimation.scaleHint)}</Hint>
              </label>
              {revealScale && !prefersReducedMotion && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pl-6">
                  <label className="flex flex-col gap-1 text-label">
                    <span className="text-muted-foreground">{t(($) => $.game.revealAnimation.mode)}</span>
                    <Select value={revealScaleMode} onValueChange={(v) => setRevealScaleMode(v as RevealScaleMode)}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {REVEAL_SCALE_MODES.map((m) => <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </label>
                  {revealScaleMode === 'axis' && (
                    <label className="flex flex-col gap-1 text-label">
                      <span className="text-muted-foreground">{t(($) => $.game.revealAnimation.direction)}</span>
                      <DirectionSelect value={revealScaleDirection} onChange={setRevealScaleDirection} />
                    </label>
                  )}
                  <label className="flex flex-col gap-1 text-label">
                    <span className="text-muted-foreground">{t(($) => $.game.revealAnimation.startScale, { amount: revealScaleAmount.toFixed(2) })}</span>
                    <Slider value={[revealScaleAmount]} {...REVEAL_RANGES.scaleAmount} onValueChange={(v) => setRevealScaleAmount(v[0])} />
                  </label>
                </div>
              )}
            </div>

            {/* Blur */}
            <div className="space-y-2">
              <label className="flex items-center gap-2 text-label">
                <Checkbox checked={revealBlur} onCheckedChange={(c) => setRevealBlur(c === true)} />
                <span className="font-medium">{t(($) => $.game.revealAnimation.blur)}</span>
                <Hint as="span">{t(($) => $.game.revealAnimation.blurHint)}</Hint>
              </label>
              {revealBlur && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pl-6">
                  <label className="flex flex-col gap-1 text-label">
                    <span className="text-muted-foreground">{t(($) => $.game.revealAnimation.blurAmount, { amount: revealBlurAmount })}</span>
                    <Slider value={[revealBlurAmount]} {...REVEAL_RANGES.blurAmount} onValueChange={(v) => setRevealBlurAmount(v[0])} />
                  </label>
                </div>
              )}
            </div>
          </div>

          {/* Shared easing */}
          {active && (
            <label className="flex flex-col gap-1 text-label sm:max-w-xs">
              <span className="text-muted-foreground">{t(($) => $.game.revealAnimation.easing)}</span>
              <Select value={revealEasing} onValueChange={setRevealEasing}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {REVEAL_EASINGS.map((e) => <SelectItem key={e.value} value={e.value}>{e.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </label>
          )}

          {/* Speed limit — floors the in-game reveal so a fast model stays readable; 0 = unlimited. */}
          {active && (
            <div className="rounded-md border border-dashed border-border p-3 space-y-3">
              <Hint>{copy.speedHint}</Hint>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="flex flex-col gap-1 text-label">
                  <span className="text-muted-foreground">
                    {revealMinDuration === 0
                      ? t(($) => $.game.revealAnimation.minFadeDurationUnlimited)
                      : t(($) => $.game.revealAnimation.minFadeDuration, { ms: revealMinDuration })}
                  </span>
                  <Slider value={[revealMinDuration]} {...REVEAL_RANGES.minDuration} onValueChange={(v) => setRevealMinDuration(v[0])} />
                </label>
                <label className="flex flex-col gap-1 text-label">
                  <span className="text-muted-foreground">
                    {revealMinStagger === 0
                      ? t(($) => $.game.revealAnimation.minWordStaggerUnlimited)
                      : t(($) => $.game.revealAnimation.minWordStagger, { ms: revealMinStagger })}
                  </span>
                  <Slider value={[revealMinStagger]} {...REVEAL_RANGES.minStagger} onValueChange={(v) => setRevealMinStagger(v[0])} />
                </label>
              </div>
              <label className="flex items-center gap-2 text-helper text-muted-foreground">
                <Checkbox checked={loop} onCheckedChange={(c) => setLoop(c === true)} />
                {t(($) => $.game.revealAnimation.loopPreview)}
              </label>
            </div>
          )}
          </div>
        </ScrollArea>

        <DialogFooter className="shrink-0 flex-row items-center justify-between sm:justify-between">
          <ConfirmDialog
            title={t(($) => $.game.revealAnimation.resetTitle)}
            description={copy.resetDescription}
            onConfirm={reset}
          >
            <Button variant="ghost" disabled={atDefaults}>{t(($) => $.game.revealAnimation.resetToDefaults)}</Button>
          </ConfirmDialog>
          <div className="flex items-center gap-2">
            {active && <Button variant="secondary" onClick={() => setPlayKey((k) => k + 1)}>{t(($) => $.game.revealAnimation.replay)}</Button>}
            <Button onClick={() => onOpenChange(false)}>{t(($) => $.game.revealAnimation.done)}</Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Button + dialog to compose and preview a reveal animation, narration's unless `kind` names another. */
export function RevealAnimationDemoButton({ source, kind = 'narration' }: { source?: RevealAnimationSource; kind?: RevealKind }) {
  const { t } = useTranslation('game');
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>
        {t(($) => $.game.revealAnimation.choose)}
      </Button>
      <RevealAnimationDialog open={open} onOpenChange={setOpen} source={source} kind={kind} />
    </>
  );
}
