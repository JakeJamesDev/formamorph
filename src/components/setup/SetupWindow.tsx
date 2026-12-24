import { useEffect, useId, useRef, type MouseEvent, type ReactNode, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, dialogFullHeight } from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import type { SurfaceIdName } from '@/components/ui/surface';
import { DOUBLE_CLICK_GUARD_MS } from '@/lib/useLingering';
import { cn } from '@/lib/utils';

export interface SetupStep {
  title: string;
  line: string;
  /** The controls of the step, on a glass panel. No panel shows without them. */
  panel?: ReactNode;
  /** The step's buttons, negative before affirmative. */
  footer: ReactNode;
  /** The CSS `object-position` that keeps the subject of the image in view. */
  focus?: string;
  /** The larger title, for the step that names a world. */
  largeTitle?: boolean;
}

interface SetupStageProps {
  image: string;
  step: SetupStep;
  /** 1-based. The step bars and Back show only with more than one step. */
  number?: number;
  count?: number;
  onBack?: () => void;
}

/** The bars that show how far the player is. */
function StepBars({ id, number, count }: { id: string; number: number; count: number }) {
  const { t } = useTranslation('game');
  return (
    <div id={id} className="flex gap-1.5">
      <span className="sr-only">{t(($) => $.game.setup.step, { step: number, steps: count })}</span>
      {Array.from({ length: count }, (_, i) => (
        <span key={i} className={cn('h-1 w-10 rounded-full', i < number ? 'bg-primary' : 'bg-white/40')} />
      ))}
    </div>
  );
}

/** One step's text, panel and buttons. Mount it with a key per step: the click guard counts from the mount. */
function StepColumn({ step, number, count, onBack, titleRef }: Required<Pick<SetupStageProps, 'step' | 'number' | 'count'>> & Pick<SetupStageProps, 'onBack'> & { titleRef: Ref<HTMLHeadingElement> }) {
  const { t } = useTranslation('shared');
  const barsId = useId();
  const lineId = useId();
  const openedAt = useRef(0);
  useEffect(() => { openedAt.current = performance.now(); }, []);
  // The second click of a double click never answers the step it opens.
  const guard = (event: MouseEvent) => {
    if (performance.now() - openedAt.current >= DOUBLE_CLICK_GUARD_MS) return;
    event.preventDefault();
    event.stopPropagation();
  };
  return (
    <div className="flex max-h-full w-full max-w-xl flex-col gap-5" onClickCapture={guard}>
      {/* The bar's gutter hangs outside the column, so the text and the buttons share one right edge. */}
      <ScrollArea className="-mr-[11px] min-h-0" focusable={!step.panel}>
        <div className="space-y-5">
          {count > 1 && <StepBars id={barsId} number={number} count={count} />}
          <DialogHeader className="text-left">
            <DialogTitle
              ref={titleRef}
              tabIndex={-1}
              // The dialog reads the line of the step it opens on. A later step has only the title's focus to say it.
              aria-describedby={count > 1 ? (number > 1 ? `${barsId} ${lineId}` : barsId) : undefined}
              className={cn('text-white outline-none', step.largeTitle ? 'text-hero' : 'text-banner')}
            >
              {step.title}
            </DialogTitle>
            <DialogDescription className="text-white/85"><span id={lineId}>{step.line}</span></DialogDescription>
          </DialogHeader>
          {step.panel && <div className="rounded-lg border border-white/15 bg-background/85 p-4 backdrop-blur-md">{step.panel}</div>}
        </div>
      </ScrollArea>
      <DialogFooter className="shrink-0">
        {count > 1 && onBack && <Button variant="outline" className="sm:mr-auto" onClick={onBack}>{t(($) => $.shared.buttons.back)}</Button>}
        {step.footer}
      </DialogFooter>
    </div>
  );
}

/** The image and the current step over it. The text sits on dark art, so everything on it is dark in both themes. */
function SetupStage({ image, step, number = 1, count = 1, onBack, titleRef }: SetupStageProps & { titleRef: Ref<HTMLHeadingElement> }) {
  return (
    <>
      <div className="dark relative isolate h-full overflow-hidden bg-black text-foreground" data-theme={document.documentElement.dataset.theme}>
        <img
          src={image}
          alt=""
          style={{ objectPosition: step.focus }}
          className="absolute inset-0 size-full object-cover transition-[object-position] duration-700 motion-reduce:transition-none"
        />
        <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/50 to-black/10 lg:bg-gradient-to-r lg:from-black/90 lg:via-black/50 lg:to-transparent" />
        <div className="relative flex h-full flex-col justify-end pb-[calc(var(--pad-y)+env(safe-area-inset-bottom))] pl-[calc(var(--pad-x)+env(safe-area-inset-left))] pr-[calc(var(--pad-x)+env(safe-area-inset-right))] pt-[calc(var(--pad-y)+env(safe-area-inset-top))] [--pad-x:1.5rem] [--pad-y:1.5rem] lg:[--pad-x:3.5rem] lg:[--pad-y:2.5rem] [[data-window-overlay]_&]:pt-[var(--header-line)]">
          <StepColumn key={`${number}/${count}`} step={step} number={number} count={count} onBack={onBack} titleRef={titleRef} />
        </div>
      </div>
      {/* Outside the dark stage: the window buttons keep the color of the player's theme. */}
      <div aria-hidden className="window-corner-gradient hidden [[data-window-overlay]_&]:block" />
    </>
  );
}

/**
 * The full-screen setup window: one question per step over a world's image, with the app's standard footer.
 * Focus starts on the title, so a screen reader reads the step and a held Enter presses nothing.
 */
export function SetupWindow({ open, surface, onDismiss, ...stage }: SetupStageProps & {
  open: boolean;
  surface?: SurfaceIdName;
  /** Escape, and the back button on Android. */
  onDismiss: () => void;
}) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  const { number, count } = stage;
  // A new step takes the focus too. The first one gets it from the dialog.
  useEffect(() => { titleRef.current?.focus(); }, [number, count]);
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) onDismiss(); }}>
      <DialogContent
        surface={surface}
        placement="own"
        hideClose
        unanimated
        onOpenAutoFocus={(event) => { event.preventDefault(); titleRef.current?.focus(); }}
        className={cn(
          'left-0 block w-screen max-w-none translate-x-0 overflow-hidden border-0 bg-black p-0 shadow-none duration-200 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 sm:rounded-none',
          dialogFullHeight,
        )}
      >
        <SetupStage {...stage} titleRef={titleRef} />
      </DialogContent>
    </Dialog>
  );
}
