import { useEffect, useRef } from 'react';
import { toast } from 'react-toastify';
import { Button } from '@/components/ui/button';
import { Meta } from '@/components/ui/typography';
import { i18n } from '@/i18n/instance';
import { toastError } from '@/lib/linkToast';
import { formatModelSize } from '@/lib/localModels';
import { subscribeLocalDownload, type LocalLlmState } from '@/lib/imageGen/desktop';
import { useModelReturn } from '@/lib/aiSetup/modelReturn';
import {
  downloadPercent, dropAiLoad, endAiSetupHandoff, openAiSetup, receiveAiSetupProgress, reportAiEngineFailed, reportAiEngineReady, retryModelReturn, useAiSetup,
} from '@/lib/aiSetup/aiSetupStore';

// One toast at a time in each role, so a closed window can update its progress line in place rather than
// stacking a new toast per event. Both live in the app's shared notification region.
const PROGRESS_TOAST = 'ai-setup-progress';
const READY_TOAST = 'ai-setup-ready';
const FAILED_TOAST = 'ai-setup-failed';
/** The game switched from the Demo AI to the player's own model. */
export const SWITCHED_TOAST = 'ai-setup-switched';

let progressShown = false;

function dismissProgress() {
  if (!progressShown) return;
  toast.dismiss(PROGRESS_TOAST);
  progressShown = false;
}

/** What failed for a player on the Demo AI, with the way to start it again. */
function showWaitFailure(message: string) {
  toast.error(
    <div className="space-y-2">
      <div>
        <div className="[overflow-wrap:anywhere]">{message}</div>
        <Meta as="div">{i18n.t(($) => $.game.aiSetupGate.staysOnDemoAi)}</Meta>
      </div>
      <Button size="sm" variant="outline" onClick={() => { toast.dismiss(FAILED_TOAST); retryModelReturn(); }}>
        {i18n.t(($) => $.game.aiSetupGate.retry)}
      </Button>
    </div>,
    { toastId: FAILED_TOAST, autoClose: false, closeOnClick: false },
  );
}

/** An opening window takes the flow back from the notifications: it is the fuller view of the same state. */
export function useAiSetupOpening(open: boolean): void {
  const wasOpenRef = useRef(false);
  useEffect(() => {
    if (open === wasOpenRef.current) return;
    wasOpenRef.current = open;
    if (!open) return;
    openAiSetup();
    dismissProgress();
    toast.dismiss(READY_TOAST);
    toast.dismiss(SWITCHED_TOAST);
  }, [open]);
}

/**
 * Feeds the shared state from the engine and the download events, and reports the work of a closed
 * window. Mount it once, in a component that stays mounted while every AI setup window opens and closes.
 */
export function useAiSetupNotices({ engine, local, holdReady, onOpenSettings }: {
  engine: Pick<LocalLlmState, 'status' | 'error' | 'modelId'>;
  /** The active AI is the Built-In Engine. */
  local: boolean;
  /** An open window resolves a ready engine itself, so no success step follows. */
  holdReady: boolean;
  onOpenSettings: () => void;
}): void {
  const { phase, picked, progress, error, failed, handedOff } = useAiSetup();
  // A player on the Demo AI still follows the engine while they wait for their own model.
  const waiting = useModelReturn() !== null;
  const watching = local || waiting;

  useEffect(() => subscribeLocalDownload(receiveAiSetupProgress), []);

  // The engine reports ready before the download call returns, so `loading` can start on a ready engine.
  const loading = phase === 'loading';
  useEffect(() => {
    if (!watching || engine.status !== 'ready' || holdReady) return;
    reportAiEngineReady();
  }, [watching, engine.status, holdReady, loading]);

  // A load that fails is the engine-down case, not a stall. Without this the loading state spins forever
  // on the exact failure the window exists to explain.
  useEffect(() => {
    if (!watching || engine.status !== 'error') return;
    reportAiEngineFailed(engine.error ?? i18n.t(($) => $.game.aiSetupGate.engineLoadFailed));
  }, [watching, engine.status, engine.error]);

  // Another AI took over during the download: its load has no reader, and the progress line would never end.
  useEffect(() => { if (!watching && loading) dropAiLoad(); }, [watching, loading]);

  // Its Retry belongs to the wait. A new attempt or the end of the wait makes it stale.
  const stopped = phase === 'choose';
  useEffect(() => { if (!waiting || !stopped) toast.dismiss(FAILED_TOAST); }, [waiting, stopped]);

  // Only this hook updates the bar, and "Open Settings" opens its view's Settings, so both leave with it.
  useEffect(() => () => {
    toast.dismiss(PROGRESS_TOAST);
    toast.dismiss(READY_TOAST);
    toast.dismiss(FAILED_TOAST);
    progressShown = false;
  }, []);

  const pct = downloadPercent(progress);
  const workingName = picked?.name;
  const readyName = picked?.name ?? engine.modelId;

  // Progress toast for a window closed mid-flight. The app has one notification region, so the handoff
  // goes there rather than into a corner of its own.
  useEffect(() => {
    if (!handedOff) {
      dismissProgress();
      return;
    }
    if (phase === 'ready') return; // the completion toast below owns the finished handoff
    if (phase === 'choose') {
      // The work stopped without finishing — a failed download, or a load the engine gave up on. Leaving
      // the toast up would claim work that ended, and hide why it ended.
      dismissProgress();
      endAiSetupHandoff();
      if (error && waiting) {
        showWaitFailure(failed === 'load'
          ? i18n.t(($) => $.game.aiSetupGate.loadFailedError, { error })
          : i18n.t(($) => $.game.aiSetupGate.downloadFailedError, { error }));
      } else if (error) toastError(error, { headline: i18n.t(($) => $.game.aiSetupGate.setupStopped, { error }) });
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
    if (progressShown) toast.update(PROGRESS_TOAST, { render: body, progress: bar });
    else {
      toast(body, { toastId: PROGRESS_TOAST, autoClose: false, progress: bar });
      progressShown = true;
    }
  }, [handedOff, phase, progress, pct, workingName, error, failed, waiting]);

  // The engine came up while the window was closed: swap the progress line for the invitation the
  // success step would have shown.
  useEffect(() => {
    if (!handedOff || phase !== 'ready') return;
    dismissProgress();
    endAiSetupHandoff();
    if (waiting) return; // the switch has its own notification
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
  }, [handedOff, phase, readyName, onOpenSettings, waiting]);
}
