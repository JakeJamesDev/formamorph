import { useEffect, useMemo, useRef, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { toast } from 'react-toastify';
import { CheckCircle2, Loader2 } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { ScrollArea } from '@/components/ui/scroll-area';
import { cn } from '@/lib/utils';
import { i18n } from '@/i18n/instance';
import { FieldError, Hint, Meta } from '@/components/ui/typography';
import { toastError } from '@/lib/linkToast';
import {
  VRAM_TIERS, downloadBytes, formatModelSize, groupModelsByFit, tierForVram, type LocalModelInfo, type VramTier,
} from '@/lib/localModels';
import { fmtGB, useVramStats } from '@/lib/useVramStats';
import { useVramClass } from '@/lib/vramClass';
import { useLocalLlmStatus } from '@/lib/useLocalLlmStatus';
import { useSettings } from '@/contexts/SettingsContext';
import { StoryCard } from '@/components/road/StoryCard';
import { openRoadScene } from '@/components/road/roadSceneStore';
import { isPledged } from '@/components/road/useDemoAIOffer';
import { aiSetupLeadsWithHostedAi } from '@/lib/firstTimeFlow';
import { isSetupLeadSeen, markSetupLeadSeen } from '@/lib/firstTimeFlowStore';
import { sendFunnelStep } from '@/lib/funnel';
import { HOSTED_AI_AVAILABLE } from '@/lib/hostedAi/hostedUrls';
import { isCrossOriginEmbed, isLocalEndpoint, openInOwnTab, shouldOfferPopOut } from '@/lib/localNetworkEmbed';
import type { AiBlocker, AiMode } from '@/lib/useAiReachable';
import {
  downloadLocalModel, cancelLocalDownload, subscribeLocalDownload, DOWNLOAD_PAUSED,
  type LocalDownloadProgress,
} from '@/lib/imageGen/desktop';

/** The Formamorph AI lead. Its first show on this device writes its seen record and shown step. */
function SetupLead({ className }: { className?: string }) {
  const { t } = useTranslation('game');
  useEffect(() => {
    if (isSetupLeadSeen()) return;
    markSetupLeadSeen();
    sendFunnelStep('setup_offer_shown');
  }, []);
  return (
    <StoryCard
      testId="ai-setup-lead"
      className={className}
      title={t(($) => $.game.aiSetupGate.leadTitle)}
      body={t(($) => $.game.aiSetupGate.leadBody)}
      onAction={() => openRoadScene('setup')}
    />
  );
}

/** Why the gate opened: after the first-run intro, or on entering a world with the AI unreachable. Both are
 *  dismissible — the gate warns, it doesn't trap. A failed turn is recoverable; a modal with no exit isn't. */
export type GateReason = 'firstRun' | 'play';

/** How often the gate re-probes a custom endpoint. Tuned to human scale — starting a server takes seconds. */
const ENDPOINT_POLL_MS = 3000;

/** Where the local setup flow is: picking a model, fetching it, loading it, or done. */
type SetupPhase = 'choose' | 'downloading' | 'loading' | 'ready';

// One toast at a time in each role, so a dismissed gate can update its progress line in place rather than
// stacking a new toast per event. Both live in the app's shared notification region.
const PROGRESS_TOAST = 'ai-setup-progress';
const READY_TOAST = 'ai-setup-ready';

/** A model's row in the setup list: what it is, what it costs, and one line on how it writes. */
function ModelRow({ model, recommended, dimmed, onDownload }: {
  model: LocalModelInfo;
  recommended?: boolean;
  dimmed?: boolean;
  onDownload: () => void;
}) {
  const { t } = useTranslation('game');
  return (
    <div className={cn(
      'flex items-start justify-between gap-3 rounded-md border border-border p-3',
      recommended && 'border-primary/50 bg-primary/5',
      // Dimmed, not disabled: a warning the player can overrule on their own hardware.
      dimmed && 'opacity-55',
    )}>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-label font-medium">{model.name}</span>
          {recommended && <Badge>{t(($) => $.game.aiSetupGate.recommended)}</Badge>}
          {model.reasoning && <Badge variant="outline">{t(($) => $.game.aiSetupGate.reasoning)}</Badge>}
          {model.projector && <Badge variant="outline">{t(($) => $.game.aiSetupGate.vision)}</Badge>}
        </div>
        <div className="text-meta text-muted-foreground">
          {model.params} · {model.quant} · {formatModelSize(downloadBytes(model))}
        </div>
        <Hint className="mt-1">{model.note}</Hint>
      </div>
      <Button size="sm" variant={recommended ? 'default' : 'outline'} className="shrink-0" onClick={onDownload}>
        {t(($) => $.game.aiSetupGate.download)}
      </Button>
    </div>
  );
}

/** One titled block of the fit-grouped list. Renders nothing when its group is empty. */
function Section({ title, helper, models, recommendedId, dimmed, onDownload }: {
  title: string;
  helper?: string;
  models: LocalModelInfo[];
  recommendedId?: string;
  dimmed?: boolean;
  onDownload: (m: LocalModelInfo) => void;
}) {
  if (models.length === 0) return null;
  return (
    <div className="space-y-2">
      <div>
        <div className="text-meta font-medium uppercase tracking-wide text-muted-foreground">{title}</div>
        {helper && <Hint>{helper}</Hint>}
      </div>
      <div className="space-y-2">
        {models.map((m) => (
          <ModelRow
            key={m.id}
            model={m}
            recommended={m.id === recommendedId}
            dimmed={dimmed}
            onDownload={() => onDownload(m)}
          />
        ))}
      </div>
    </div>
  );
}

/**
 * The "your AI isn't set up yet" gate. On the bundled desktop engine it walks the player from a
 * GPU-sized recommendation through the download and the weight load to a success step; on any custom
 * endpoint it points at Settings instead, since we can't fix someone else's server for them.
 *
 * Nothing here traps the player. Closing mid-flight hands the download to a toast in the app's shared
 * notification region, and a completion toast says when the engine came up.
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
  const { activeEndpointUrl, hostedAi } = useSettings();
  const vram = useVramStats('', { enabled: open && mode === 'local' });
  const vramClass = useVramClass({ enabled: open && mode === 'local' });
  const [tier, setTier] = useState<VramTier>('tier8');
  const [showAll, setShowAll] = useState(false);
  const [phase, setPhase] = useState<SetupPhase>('choose');
  const [picked, setPicked] = useState<LocalModelInfo | null>(null);
  const [progress, setProgress] = useState<LocalDownloadProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  // True between dismissing the gate mid-flight and the engine coming up: the window the toast covers.
  const [handedOff, setHandedOff] = useState(false);
  const tieredRef = useRef(false);
  const pickedRef = useRef<LocalModelInfo | null>(null);
  const progressToastRef = useRef(false);
  const wasOpenRef = useRef(false);

  // Size the recommendation to the detected GPU, once per open.
  useEffect(() => {
    if (!open) { tieredRef.current = false; return; }
    if (tieredRef.current) return;
    const total = vram.status === 'online' ? vram.gpus[0]?.totalMB : null;
    if (total) { setTier(tierForVram(total)); tieredRef.current = true; }
  }, [open, vram]);

  // Progress events are broadcast to every listener, so match them against the file this gate asked for.
  // A download started elsewhere (the model manager) adopts the gate only when it has nothing of its own.
  useEffect(() => subscribeLocalDownload((p) => {
    if (pickedRef.current && p.fileName !== pickedRef.current.fileName) return;
    if (p.done) { setProgress(null); setPhase('loading'); return; }
    setProgress(p);
    setPhase('downloading');
  }), []);

  // Once the engine is up the gate has done its job. Local gets a success step the player closes with an
  // explicit action; engine-down never runs the download flow, so it keeps resolving straight through.
  useEffect(() => {
    if (mode !== 'local' || engine.status !== 'ready') return;
    if (open && blocker === 'engineDown') { onReady(); return; }
    setPhase('ready');
  }, [open, mode, engine.status, blocker, onReady]);

  // A load that fails is the engine-down case, not a stall. Without this the loading state spins forever
  // on the exact failure the gate exists to explain.
  useEffect(() => {
    if (mode !== 'local' || engine.status !== 'error') return;
    setPhase((p) => (p === 'loading' ? 'choose' : p));
    setError(engine.error ?? i18n.t(($) => $.game.aiSetupGate.engineLoadFailed));
  }, [mode, engine.status, engine.error]);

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

  // Reopening takes the flow back from the toasts: the dialog is the fuller view of the same state.
  useEffect(() => {
    if (open === wasOpenRef.current) return;
    wasOpenRef.current = open;
    if (!open) return;
    setHandedOff(false);
    setShowAll(false);
    setError(null);
    setPhase((p) => (p === 'ready' ? 'choose' : p));
    if (progressToastRef.current) { toast.dismiss(PROGRESS_TOAST); progressToastRef.current = false; }
    toast.dismiss(READY_TOAST);
  }, [open]);

  const groups = useMemo(() => groupModelsByFit(tier), [tier]);
  const recommended = groups.recommended;
  const pct = progress && progress.total ? Math.round((progress.received / progress.total) * 100) : 0;
  const workingName = picked?.name;
  const readyName = picked?.name ?? engine.modelId;

  // Only this gate updates the bar, and "Open Settings" opens its view's Settings, so both leave with it.
  useEffect(() => () => { toast.dismiss(PROGRESS_TOAST); toast.dismiss(READY_TOAST); }, []);

  // Progress toast for a gate dismissed mid-flight. The app has one notification region, so the handoff
  // goes there rather than into a corner of its own.

  useEffect(() => {
    if (!handedOff || phase === 'ready') return; // the completion toast below owns the finished handoff
    if (phase === 'choose') {
      // The work stopped without finishing — a failed download, or a load the engine gave up on. Leaving
      // the toast up would claim work that ended, and hide why it ended.
      if (progressToastRef.current) { toast.dismiss(PROGRESS_TOAST); progressToastRef.current = false; }
      setHandedOff(false);
      if (error) toastError(error, { headline: i18n.t(($) => $.game.aiSetupGate.setupStopped, { error }) });
      return;
    }
    const body = phase === 'loading' ? (
      <div>
        <div>{workingName != null ? i18n.t(($) => $.game.aiSetupGate.loadingNamed, { name: workingName }) : i18n.t(($) => $.game.aiSetupGate.loadingUnnamed)}</div>
        <Meta as="div">{i18n.t(($) => $.game.aiSetupGate.downloadCompleteLoading)}</Meta>
      </div>
    ) : (
      <div>
        <div>{workingName != null ? i18n.t(($) => $.game.aiSetupGate.downloadingNamed, { name: workingName }) : i18n.t(($) => $.game.aiSetupGate.downloadingUnnamed)}</div>
        <Meta as="div">
          {formatModelSize(progress?.received ?? 0)} / {formatModelSize(progress?.total ?? 0)} ({pct}%)
        </Meta>
      </div>
    );
    // The loading phase has no byte figures, so hold the bar where the download left it rather than
    // emptying it at the one moment the download succeeded. react-toastify closes a toast whose
    // controlled bar reaches 1, so full stops just short.
    const bar = phase === 'loading' ? 0.99 : Math.min(pct / 100, 0.99);
    if (progressToastRef.current) toast.update(PROGRESS_TOAST, { render: body, progress: bar });
    else {
      toast(body, { toastId: PROGRESS_TOAST, autoClose: false, progress: bar });
      progressToastRef.current = true;
    }
  }, [handedOff, phase, progress, pct, workingName, error]);

  // The engine came up while the gate was dismissed: swap the progress line for the invitation the
  // success step would have shown.
  useEffect(() => {
    if (!handedOff || phase !== 'ready') return;
    if (progressToastRef.current) { toast.dismiss(PROGRESS_TOAST); progressToastRef.current = false; }
    toast(
      <div className="space-y-2">
        <div>
          <div>{i18n.t(($) => $.game.aiSetupGate.modelReady)}</div>
          <Meta as="div">
            {readyName != null ? i18n.t(($) => $.game.aiSetupGate.loadedAnsweringNamed, { name: readyName }) : i18n.t(($) => $.game.aiSetupGate.loadedAnsweringUnnamed)}
          </Meta>
        </div>
        <Button size="sm" variant="outline" onClick={() => { toast.dismiss(READY_TOAST); onOpenSettings(); }}>
          {i18n.t(($) => $.game.aiSetupGate.openSettings)}
        </Button>
      </div>,
      { toastId: READY_TOAST, autoClose: false },
    );
    setHandedOff(false);
  }, [handedOff, phase, readyName, onOpenSettings]);

  const startDownload = async (m: LocalModelInfo) => {
    setError(null);
    setPicked(m);
    pickedRef.current = m;
    setPhase('downloading');
    setProgress({ fileName: m.fileName, received: 0, total: downloadBytes(m), done: false });
    try {
      // Always loads on finish, whatever the auto-load setting says: the gate's success step waits on the
      // engine reaching ready, and a download that didn't load would leave it waiting forever.
      await downloadLocalModel({ url: m.url, fileName: m.fileName, projector: m.projector });
      setProgress(null);
      setPhase('loading');
    } catch (e) {
      // A pause is a choice, not a failure: it drops back to the list with the partial kept on disk.
      if (!(e as Error).message.includes(DOWNLOAD_PAUSED)) setError((e as Error).message);
      pickedRef.current = null;
      setProgress(null);
      setPhase('choose');
    }
  };

  const custom = mode === 'custom';

  // An embedded page can't reach the player's own machine unless the embedding site delegates the
  // browser's local-network permission — and itch's game frame doesn't. The probe can't see that (the
  // denial is an opaque TypeError), so the situation is what names it: inside a frame, pointed at a
  // local address, and not answering. Same failure, a truer explanation and a remedy that works.
  const embedBlocked = useMemo(() => shouldOfferPopOut({
    embedded: isCrossOriginEmbed(),
    localEndpoint: isLocalEndpoint(activeEndpointUrl),
    probeFailed: custom && blocker === 'unreachable',
  }), [activeEndpointUrl, custom, blocker]);

  // The download-and-load walk, which only the bundled engine has. Every other branch keeps its own copy
  // and its single remedy.
  const localFlow = !custom && !embedBlocked && blocker !== 'unknownModel' && blocker !== 'engineDown';
  const inFlow = localFlow && phase !== 'choose';

  const gpu = vram.status === 'online' ? vram.gpus[0] : undefined;
  const leadsWithHostedAi = localFlow && phase === 'choose' && aiSetupLeadsWithHostedAi({
    vramClass, hostedAvailable: HOSTED_AI_AVAILABLE, pledged: isPledged(hostedAi),
  });
  const tierLabel = VRAM_TIERS.find((t) => t.value === tier)?.label;
  const detected = gpu?.name && gpu.totalMB ? (
    <Meta as="p">
      {tierLabel
        ? t(($) => $.game.aiSetupGate.detectedWithClass, { gpu: gpu.name, gb: fmtGB(gpu.totalMB), tier: tierLabel })
        : t(($) => $.game.aiSetupGate.detected, { gpu: gpu.name, gb: fmtGB(gpu.totalMB) })}
    </Meta>
  ) : null;

  const title = phase === 'downloading' && inFlow
    ? (workingName != null ? t(($) => $.game.aiSetupGate.titleDownloadingNamed, { name: workingName }) : t(($) => $.game.aiSetupGate.titleDownloadingUnnamed))
    : phase === 'loading' && inFlow
    ? t(($) => $.game.aiSetupGate.titleLoading)
    : phase === 'ready' && inFlow
    ? t(($) => $.game.aiSetupGate.titleReady)
    : blocker === 'unknownModel'
    ? t(($) => $.game.aiSetupGate.titleUnknownModel)
    : embedBlocked
    ? t(($) => $.game.aiSetupGate.titleEmbedBlocked)
    : custom
    ? t(($) => $.game.aiSetupGate.titleUnreachable)
    : blocker === 'engineDown'
    ? t(($) => $.game.aiSetupGate.titleEngineDown)
    : t(($) => $.game.aiSetupGate.titleSetUp);
  const description = phase === 'downloading' && inFlow
    ? t(($) => $.game.aiSetupGate.descriptionDownloading)
    : phase === 'loading' && inFlow
    ? (workingName != null ? t(($) => $.game.aiSetupGate.descriptionLoadingNamed, { name: workingName }) : t(($) => $.game.aiSetupGate.descriptionLoadingUnnamed))
    : phase === 'ready' && inFlow
    ? (readyName != null ? t(($) => $.game.aiSetupGate.descriptionReadyNamed, { name: readyName }) : t(($) => $.game.aiSetupGate.descriptionReadyUnnamed))
    : blocker === 'unknownModel'
    ? t(($) => $.game.aiSetupGate.descriptionUnknownModel)
    : embedBlocked
    ? t(($) => $.game.aiSetupGate.descriptionEmbedBlocked)
    : custom
    ? t(($) => $.game.aiSetupGate.descriptionUnreachable)
    : blocker === 'engineDown'
    ? t(($) => $.game.aiSetupGate.descriptionEngineDown)
    : localFlow && showAll
    ? t(($) => $.game.aiSetupGate.descriptionPick)
    : t(($) => $.game.aiSetupGate.descriptionIntro);

  /** Close the dialog, handing an in-flight download or load to the toast on the way out. */
  const dismiss = () => {
    if (phase === 'downloading' || phase === 'loading') setHandedOff(true);
    onOpenChange(false);
  };

  const expanded = localFlow && phase === 'choose' && showAll;

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) dismiss(); }}>
      <DialogContent surface="aiSetup" className={cn('w-[min(96vw,560px)] max-w-none', expanded && 'flex h-[680px] max-h-[92dvh] flex-col')}>
        <DialogHeader className={cn(expanded && 'shrink-0')}>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        {error && <FieldError>{error}</FieldError>}

        {leadsWithHostedAi && <SetupLead className={cn(expanded && 'shrink-0')} />}

        {inFlow && phase === 'downloading' ? (
          <div className="space-y-2">
            <Progress value={pct} />
            <div className="flex items-center justify-between text-meta text-muted-foreground">
              <span>
                {formatModelSize(progress?.received ?? 0)} / {formatModelSize(progress?.total ?? 0)} ({pct}%)
              </span>
              <Button size="sm" variant="ghost" onClick={() => cancelLocalDownload()}>{t(($) => $.game.aiSetupGate.pause)}</Button>
            </div>
            <Hint>{t(($) => $.game.aiSetupGate.closeWhileDownloading)}</Hint>
          </div>
        ) : inFlow && phase === 'loading' ? (
          <div className="space-y-2">
            <div className="flex items-center gap-3 rounded-md border border-border p-3">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
              <Hint as="div">{t(($) => $.game.aiSetupGate.downloadCompleteLoading)}</Hint>
            </div>
            <Hint>{t(($) => $.game.aiSetupGate.closeWhileLoading)}</Hint>
          </div>
        ) : inFlow && phase === 'ready' ? (
          <div className="flex items-center gap-3 rounded-md border border-border p-3">
            <CheckCircle2 className="h-5 w-5 text-success" />
            <Hint as="div">{t(($) => $.game.aiSetupGate.runsLocally)}</Hint>
          </div>
        ) : blocker === 'unknownModel' ? (
          <Hint>{t(($) => $.game.aiSetupGate.unknownModelHint)}</Hint>
        ) : embedBlocked ? (
          <Hint>{t(($) => $.game.aiSetupGate.embedBlockedHint)}</Hint>
        ) : custom ? (
          <Hint>{t(($) => $.game.aiSetupGate.unreachableHint)}</Hint>
        ) : blocker === 'engineDown' ? null : !showAll ? (
          <div className="space-y-3">
            {detected}
            {recommended && (
              <ModelRow model={recommended} recommended onDownload={() => startDownload(recommended)} />
            )}
            <Button variant="link" className="h-auto p-0 text-helper" onClick={() => setShowAll(true)}>
              {t(($) => $.game.aiSetupGate.showAllModels)}
            </Button>
          </div>
        ) : (
          <>
            <div className="shrink-0">{detected}</div>
            {/* Fixed-height dialog + its own scroller: the full list is taller than any viewport, and a
                dialog that grows past the screen clips its own buttons off the bottom. */}
            <ScrollArea data-testid="model-list-scroll" className="-mr-3 min-h-0 flex-1 pr-3">
              <div className="space-y-5">
                <Section
                  title={t(($) => $.game.aiSetupGate.bestForGpu)}
                  models={groups.bestFit}
                  recommendedId={recommended?.id}
                  onDownload={startDownload}
                />
                <Section
                  title={t(($) => $.game.aiSetupGate.alsoFits)}
                  helper={t(($) => $.game.aiSetupGate.alsoFitsHelper)}
                  models={groups.alsoFits}
                  onDownload={startDownload}
                />
                <Section
                  title={t(($) => $.game.aiSetupGate.tooBig)}
                  helper={t(($) => $.game.aiSetupGate.tooBigHelper)}
                  models={groups.tooBig}
                  dimmed
                  onDownload={startDownload}
                />
              </div>
            </ScrollArea>
          </>
        )}

        <DialogFooter className={cn('gap-2 sm:justify-start', expanded && 'shrink-0')}>
          {inFlow && phase === 'ready' ? (
            <>
              <Button onClick={onReady}>{reason === 'play' ? t(($) => $.game.aiSetupGate.continue) : t(($) => $.game.aiSetupGate.startPlaying)}</Button>
              <Button variant="outline" onClick={onOpenSettings}>{t(($) => $.game.aiSetupGate.openSettings)}</Button>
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
              {/* Always skippable: at first run they can look around before committing to a download; in a world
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
