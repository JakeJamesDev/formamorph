import { forwardRef, useCallback, useImperativeHandle, useRef, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { badgeVariants } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Meta } from '@/components/ui/typography';
import { Tooltip, TooltipPopup, TooltipPortal, TooltipPositioner, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { openRoadScene } from '@/components/road/roadSceneStore';
import { useDemoAIOfferAvailable } from '@/components/road/useDemoAIOffer';
import { useSettings } from '@/contexts/SettingsContext';
import { deviceCanRunDesktopApp } from '@/lib/desktopAppOffer';
import { openDocsFromClick } from '@/lib/formaquestion/docsOpener';
import { wikiPageUrl } from '@/lib/helpTopics';
import { markDemoAISeen } from './demoAISeen';

const SITE_URL = 'https://formamorph.ai';
// eslint-disable-next-line no-restricted-syntax -- a wiki page id
const CONNECT_PAGE = 'Connect-Your-Own-AI';

export interface DemoAINoticeHandle {
  /** Opens the dialog outside the entry path, whatever the seen-key says. */
  open(): void;
}

/** The Demo AI dialog, which the badge opens. */
export const DemoAINotice = forwardRef<DemoAINoticeHandle>(function DemoAINotice(_, ref) {
  const { t } = useTranslation('play');
  const { requestSettings } = useSettings();
  const [open, setOpen] = useState(false);
  const connectRef = useRef<HTMLButtonElement>(null);

  const openDialog = useCallback(() => {
    markDemoAISeen();
    setOpen(true);
  }, []);
  useImperativeHandle(ref, () => ({ open: openDialog }), [openDialog]);

  const close = () => setOpen(false);

  const desktopOffer = deviceCanRunDesktopApp();
  const offerAvailable = useDemoAIOfferAvailable();

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) close(); }}>
      {/* Capped to the keyboard-aware viewport: the body scrolls and the footer stays on screen. */}
      <DialogContent
        surface="demoAI"
        className="flex max-h-[calc(var(--app-h,100dvh)-1rem)] w-[min(96vw,520px)] max-w-none flex-col"
        onOpenAutoFocus={(event) => { event.preventDefault(); connectRef.current?.focus(); }}
      >
        {/* Left-aligned at every width: the description is the first of five paragraphs. */}
        <DialogHeader className="shrink-0 text-left">
          <DialogTitle>{t(($) => $.play.demoAI.title)}</DialogTitle>
        </DialogHeader>
        <ScrollArea data-testid="demo-ai-body" className="-mr-3 min-h-0 flex-1 pr-3">
          <div className="space-y-3 text-body">
            <DialogDescription className="text-body text-foreground">
              {t(($) => $.play.demoAI.description)}
            </DialogDescription>
            <p>{t(($) => $.play.demoAI.aiWrites)}</p>
            <p>{t(($) => $.play.demoAI.tryStronger)}</p>
            <p>
              <Trans t={t} i18nKey={($) => $.play.demoAI.connectOwn} components={{ strong: <strong /> }} />{' '}
              <a
                href={wikiPageUrl(CONNECT_PAGE)}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(event) => {
                  if (openDocsFromClick(event, { page: CONNECT_PAGE })) close();
                }}
                className="text-primary underline underline-offset-4"
              >
                {t(($) => $.play.demoAI.setUpLink)}
              </a>
            </p>
            {desktopOffer && (
              <p>{t(($) => $.play.demoAI.desktopOffer)}</p>
            )}
            {offerAvailable && (
              <div className="flex items-center justify-between gap-3">
                <p>{t(($) => $.play.demoAI.hostedOffer)}</p>
                <Button variant="outline" size="sm" className="shrink-0" onClick={() => { close(); openRoadScene('notice'); }}>
                  {t(($) => $.play.demoAI.seeLevels)}
                </Button>
              </div>
            )}
          </div>
        </ScrollArea>
        {/* Negative first: the shared footer puts the last action on the right, and on top below `sm`. */}
        <DialogFooter className="shrink-0">
          <Button variant="ghost" onClick={close}>{t(($) => $.play.demoAI.keepPlaying)}</Button>
          {desktopOffer && (
            <Button variant="outline" asChild>
              <a href={SITE_URL} target="_blank" rel="noopener noreferrer">{t(($) => $.play.demoAI.getDesktopApp)}</a>
            </Button>
          )}
          <Button ref={connectRef} onClick={() => { close(); requestSettings('endpoints'); }}>{t(($) => $.play.demoAI.connect)}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
});

/** The short line a first game entry on the Demo AI shows in the narration area. */
export function DemoAIEntryLine() {
  const { t } = useTranslation('play');
  // The right padding keeps the text clear of the badge and options in the frame's corner.
  return (
    <Meta as="p" role="status" data-testid="demo-ai-entry-line" className="mb-2 shrink-0 pr-28">
      {t(($) => $.play.demoAI.entryLine)}
    </Meta>
  );
}

/** The Demo AI status badge. It shows while narration resolves to the Demo AI, and a click opens the dialog. */
export function DemoAIBadge({ onOpen }: { onOpen: () => void }) {
  const { t } = useTranslation('play');
  const { narrationIsDemoAI } = useSettings();
  if (!narrationIsDemoAI) return null;
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button type="button" onClick={onOpen} className={cn(badgeVariants({ variant: 'secondary' }), 'shrink-0 self-center')}>
            {t(($) => $.play.demoAI.badge)}
          </button>
        }
      />
      <TooltipPortal>
        <TooltipPositioner side="bottom">
          <TooltipPopup>
            <Trans t={t} i18nKey={($) => $.play.demoAI.badgeTip} components={{ strong: <strong /> }} />
            {deviceCanRunDesktopApp() && ` ${t(($) => $.play.demoAI.badgeTipDesktop)}`}
          </TooltipPopup>
        </TooltipPositioner>
      </TooltipPortal>
    </Tooltip>
  );
}
