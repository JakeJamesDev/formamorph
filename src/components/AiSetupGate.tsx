import { useEffect, useMemo, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { Hint } from '@/components/ui/typography';
import { useLocalLlmStatus } from '@/lib/useLocalLlmStatus';
import { useSettings } from '@/contexts/SettingsContext';
import { DEMO_AI_ENABLED } from '@/lib/featureFlags';
import { isCrossOriginEmbed, isLocalEndpoint, openInOwnTab, shouldOfferPopOut } from '@/lib/localNetworkEmbed';
import type { AiBlocker, AiMode } from '@/lib/useAiReachable';
import { closeAiSetup, currentModelReturnStage, isAiSetupStopped, returnToModelList, useAiSetup } from '@/lib/aiSetup/aiSetupStore';
import { AiModelChoice } from '@/components/aiSetup/AiModelChoice';
import { AiModelProgress } from '@/components/aiSetup/AiModelProgress';
import { AiWaitChoice, type AiWait } from '@/components/aiSetup/AiWaitChoice';
import { useAiSetupNotices, useAiSetupOpening } from '@/components/aiSetup/useAiSetupNotices';
import { useModelFit } from '@/components/aiSetup/useModelFit';

/** Why the gate opened: the player asked for it, or entered a world with the AI unreachable. Both are
 *  dismissible — the gate warns, it doesn't trap. A failed turn is recoverable; a modal with no exit isn't. */
export type GateReason = 'request' | 'play';

/** `value` while `open`, then the last one: a closing window keeps its content through its exit animation. */
function useHeldWhileClosing<T>(open: boolean, value: T): T {
  const [held, setHeld] = useState(value);
  if (open && held !== value) setHeld(value);
  return open ? value : held;
}

/**
 * The height the walk had before its ready step. The model gets ready by itself, so the window keeps that
 * height and no button moves under the player's finger.
 */
function useWalkHeight(walking: boolean) {
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const [height, setHeight] = useState<number>();
  useEffect(() => {
    if (!walking || !box) return;
    const observer = new ResizeObserver(() => setHeight(box.offsetHeight));
    observer.observe(box);
    return () => observer.disconnect();
  }, [walking, box]);
  return { setBox, height };
}

/** How often the gate re-probes a custom endpoint. Tuned to human scale — starting a server takes seconds. */
const ENDPOINT_POLL_MS = 3000;

/**
 * The "your AI isn't set up yet" gate. On the bundled desktop engine it walks the player from a
 * GPU-sized recommendation through the download and the weight load to a success step; on any custom
 * endpoint it points at Settings instead, since we can't fix someone else's server for them.
 *
 * While a model downloads or loads, or after it stopped, the player picks how to spend the wait: on the Demo AI
 * now, or waiting. Closing the window any other way counts as waiting. With no Demo AI there is no choice to make.
 *
 * Nothing here traps the player. Closing mid-flight hands the download to a toast in the app's shared
 * notification region, and a completion toast says when the engine came up. The download state and those
 * toasts live outside this window (`aiSetupStore`, `useAiSetupNotices`); it must stay mounted.
 */
export function AiSetupGate({ open, reason, mode, blocker, reachable, recheck, onOpenChange, onOpenSettings, onReady }: {
  open: boolean;
  reason: GateReason;
  mode: AiMode;
  blocker: AiBlocker | null;
  /** Live reachability from `useAiReachable` — drives the custom endpoint's auto-resume. */
  reachable: boolean | null;
  /** Re-probe the configured AI. Polled while the gate is open, and behind the "Try again" button. */
  recheck: () => void;
  onOpenChange: (v: boolean) => void;
  onOpenSettings: () => void;
  /** Fired when the player takes the success step's action, or when a custom endpoint starts answering. */
  onReady: () => void;
}) {
  const { t } = useTranslation(['game', 'shared']);
  const engine = useLocalLlmStatus();
  // Read from context rather than taken as a prop: it must be the exact URL the probe used, and a
  // caller passing its own copy is how the two would drift apart.
  const { activeEndpointUrl, playOnDemoAI } = useSettings();
  const local = mode === 'local';
  const fit = useModelFit({ open, local });
  const [showAll, setShowAll] = useState(false);
  // The model list over an engine that is down, after Choose Another Model.
  const [listing, setListing] = useState(false);
  const [picks, setWait] = useState<AiWait | null>(null);
  const wait: AiWait | null = DEMO_AI_ENABLED ? picks : 'wait';
  const setup = useAiSetup();
  const { phase, picked, paused, failed } = setup;
  const stopped = isAiSetupStopped(setup);
  const shownMode = useHeldWhileClosing(open, mode);
  const shownBlocker = useHeldWhileClosing(open, blocker);

  // Engine-down shows no download walk unless one runs or stopped here, so a ready engine resolves it straight through.
  const busy = phase === 'downloading' || phase === 'loading' || stopped;
  const resolvesOnReady = open && blocker === 'engineDown' && !busy && !listing;
  useEffect(() => {
    if (local && engine.status === 'ready' && resolvesOnReady) onReady();
  }, [local, engine.status, resolvesOnReady, onReady]);

  // The order matters: an opening clears what the engine reports on the same pass.
  useAiSetupNotices({ engine, local, holdReady: resolvesOnReady, onOpenSettings });
  useAiSetupOpening(open);
  useEffect(() => {
    if (!open) return;
    setShowAll(false);
    setListing(false);
    setWait(null);
  }, [open]);

  // A custom endpoint has no status to subscribe to, so poll it while the gate is up. This is what lets
  // "start LM Studio, come back" resolve itself, matching how the local engine already self-heals.
  useEffect(() => {
    if (!open || mode !== 'custom') return;
    const id = setInterval(recheck, ENDPOINT_POLL_MS);
    return () => clearInterval(id);
  }, [open, mode, recheck]);

  useEffect(() => {
    if (open && mode === 'custom' && reachable === true) onReady();
  }, [open, mode, reachable, onReady]);

  const workingName = picked?.name;
  const readyName = picked?.name ?? engine.modelId;

  const custom = shownMode === 'custom';

  // An embedded page can't reach the player's own machine unless the embedding site delegates the
  // browser's local-network permission — and itch's game frame doesn't. The probe can't see that (the
  // denial is an opaque TypeError), so the situation is what names it: inside a frame, pointed at a
  // local address, and not answering. Same failure, a truer explanation and a remedy that works.
  const embedBlocked = useMemo(() => shouldOfferPopOut({
    embedded: isCrossOriginEmbed(),
    localEndpoint: isLocalEndpoint(activeEndpointUrl),
    probeFailed: custom && shownBlocker === 'unreachable',
  }), [activeEndpointUrl, custom, shownBlocker]);

  // The download-and-load walk, which only the bundled engine has. Every other branch keeps its own copy
  // and its single remedy.
  const engineDown = shownBlocker === 'engineDown';
  const onEngine = !custom && !embedBlocked && shownBlocker !== 'unknownModel';
  const inFlow = onEngine && (busy || (phase === 'ready' && !engineDown));
  const localFlow = onEngine && (inFlow || listing || !engineDown);

  const title = inFlow && stopped
    ? paused
      ? t(($) => $.game.aiSetupGate.titleDownloadPaused)
      : failed === 'load' ? t(($) => $.game.aiSetupGate.titleEngineDown) : t(($) => $.game.aiSetupGate.titleDownloadStopped)
    : phase === 'downloading' && inFlow
    ? (workingName != null ? t(($) => $.game.aiSetupGate.titleDownloadingNamed, { name: workingName }) : t(($) => $.game.aiSetupGate.titleDownloadingUnnamed))
    : phase === 'loading' && inFlow
    ? t(($) => $.game.aiSetupGate.titleLoading)
    : phase === 'ready' && inFlow
    ? t(($) => $.game.aiSetupGate.titleReady)
    : shownBlocker === 'unknownModel'
    ? t(($) => $.game.aiSetupGate.titleUnknownModel)
    : embedBlocked
    ? t(($) => $.game.aiSetupGate.titleEmbedBlocked)
    : custom
    ? t(($) => $.game.aiSetupGate.titleUnreachable)
    : engineDown && !listing
    ? t(($) => $.game.aiSetupGate.titleEngineDown)
    : t(($) => $.game.aiSetupGate.titleSetUp);
  const description = inFlow && stopped
    ? paused
      ? <Trans t={t} i18nKey={($) => $.game.aiSetupGate.descriptionDownloadPaused} components={{ strong: <strong /> }} />
      : failed === 'load'
      ? t(($) => $.game.aiSetupGate.descriptionEngineDown)
      : <Trans t={t} i18nKey={($) => $.game.aiSetupGate.descriptionDownloadStopped} components={{ strong: <strong /> }} />
    : phase === 'downloading' && inFlow
    ? t(($) => $.game.aiSetupGate.descriptionDownloading)
    : phase === 'loading' && inFlow
    ? (workingName != null ? t(($) => $.game.aiSetupGate.descriptionLoadingNamed, { name: workingName }) : t(($) => $.game.aiSetupGate.descriptionLoadingUnnamed))
    : phase === 'ready' && inFlow
    ? (readyName != null ? t(($) => $.game.aiSetupGate.descriptionReadyNamed, { name: readyName }) : t(($) => $.game.aiSetupGate.descriptionReadyUnnamed))
    : shownBlocker === 'unknownModel'
    ? t(($) => $.game.aiSetupGate.descriptionUnknownModel)
    : embedBlocked
    ? t(($) => $.game.aiSetupGate.descriptionEmbedBlocked)
    : custom
    ? t(($) => $.game.aiSetupGate.descriptionUnreachable)
    : engineDown && !listing
    ? t(($) => $.game.aiSetupGate.descriptionEngineDown)
    : localFlow && showAll
    ? t(($) => $.game.aiSetupGate.descriptionPick)
    : t(($) => $.game.aiSetupGate.descriptionIntro);

  /** Close the dialog, handing an in-flight download or load to the toast on the way out. */
  const dismiss = () => {
    closeAiSetup();
    onOpenChange(false);
  };

  /** Play on the Demo AI until the picked model is ready. */
  const playNow = () => {
    if (!picked) return;
    playOnDemoAI(picked, currentModelReturnStage());
    closeAiSetup();
    onReady();
  };

  const expanded = localFlow && !inFlow && showAll;
  const readyStep = inFlow && phase === 'ready';
  const { setBox, height: walkHeight } = useWalkHeight(inFlow && !readyStep);

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) dismiss(); }}>
      <DialogContent
        ref={setBox}
        surface="aiSetup"
        className={cn('w-[min(96vw,560px)] max-w-none', expanded && 'flex h-[680px] max-h-[92dvh] flex-col', readyStep && 'flex flex-col')}
        style={readyStep && walkHeight ? { minHeight: `min(${walkHeight}px, 92dvh)` } : undefined}
      >
        <DialogHeader className={cn(expanded && 'shrink-0')}>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <AiModelProgress inFlow={inFlow} />

        {inFlow ? null : shownBlocker === 'unknownModel' ? (
          <Hint>{t(($) => $.game.aiSetupGate.unknownModelHint)}</Hint>
        ) : embedBlocked ? (
          <Hint>{t(($) => $.game.aiSetupGate.embedBlockedHint)}</Hint>
        ) : custom ? (
          <Hint>{t(($) => $.game.aiSetupGate.unreachableHint)}</Hint>
        ) : engineDown && !listing ? null : (
          <AiModelChoice fit={fit} showAll={showAll} onShowAll={() => setShowAll(true)} />
        )}

        {DEMO_AI_ENABLED && inFlow && phase !== 'ready' && picked && <AiWaitChoice value={wait} onChange={setWait} />}

        <DialogFooter className={cn('gap-2 sm:justify-start', expanded && 'shrink-0')}>
          {inFlow && phase === 'ready' ? (
            <>
              <Button onClick={onReady}>{reason === 'play' ? t(($) => $.game.aiSetupGate.continue) : t(($) => $.game.aiSetupGate.startPlaying)}</Button>
              <Button variant="outline" onClick={onOpenSettings}>{t(($) => $.game.aiSetupGate.openSettings)}</Button>
            </>
          ) : inFlow && picked ? (
            <>
              <Button disabled={wait === null} onClick={wait === 'demoAI' ? playNow : dismiss}>{t(($) => $.game.aiSetupGate.continue)}</Button>
              {stopped && (
                // Below Continue on mobile, so a download that stops never puts this link under the finger.
                <Button variant="link" className="h-auto p-0 text-helper max-sm:order-first" onClick={() => { setListing(true); returnToModelList(); }}>
                  {t(($) => $.game.aiSetupGate.chooseAnotherModel)}
                </Button>
              )}
            </>
          ) : inFlow ? (
            <Button variant="ghost" onClick={dismiss}>{t(($) => $.shared.buttons.close)}</Button>
          ) : (
            <>
              {expanded && (
                <Button variant="link" className="h-auto p-0 text-helper" onClick={() => setShowAll(false)}>
                  {t(($) => $.game.aiSetupGate.showFewerModels)}
                </Button>
              )}
              {/* Same origin but NOT the same storage: partitioning keys the embed's data under the embedding
                  site, so the tab starts fresh — the copy above says so. The tab's value is being top-level page
                  the browser will offer its local-network prompt for. */}
              {embedBlocked && <Button onClick={openInOwnTab}>{t(($) => $.game.aiSetupGate.openInNewTab)}</Button>}
              {/* The poll gets there on its own; this is for people who'd rather not wait for the next tick. */}
              {custom && (
                <Button variant={embedBlocked ? 'outline' : 'default'} onClick={recheck} disabled={reachable === null}>
                  {reachable === null ? t(($) => $.game.aiSetupGate.checking) : t(($) => $.game.aiSetupGate.tryAgain)}
                </Button>
              )}
              <Button variant="outline" onClick={onOpenSettings}>{t(($) => $.game.aiSetupGate.openSettings)}</Button>
              {/* Always skippable: outside a world they can look around before committing to a download; in a world
                  they can read and explore, and the turn simply fails until the AI answers. */}
              <Button variant="ghost" onClick={dismiss}>
                {reason === 'play' ? t(($) => $.game.aiSetupGate.continueAnyway) : t(($) => $.game.aiSetupGate.later)}
              </Button>
              {localFlow && !showAll && (
                <Hint as="span" className="self-center">
                  <Trans t={t} i18nKey={($) => $.game.aiSetupGate.setUpAnytime} components={{ strong: <strong /> }} />
                </Hint>
              )}
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
