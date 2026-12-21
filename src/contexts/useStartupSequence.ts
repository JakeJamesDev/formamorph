import { useCallback, useEffect, useState } from 'react';
import { firstRunStepDue, whatsNewDue, whatsNewRecordOnly } from '@/lib/firstTimeFlow';
import { summaryVersion } from '@/lib/whatsNew/releaseKind';
import { isFirstRunStepSeen, markFirstRunStepSeen, markWhatsNewSeen, whatsNewSeenVersion } from '@/lib/firstTimeFlowStore';
import { APP_VERSION } from '@/lib/version';
import { DOUBLE_CLICK_GUARD_MS, useLingering } from '@/lib/useLingering';
import { releaseBodies } from '@/services/UpdateService';
import type { GateReason } from '@/components/AiSetupGate';
import type { AiReachable } from '@/lib/useAiReachable';

/** Set once the first-run AI setup prompt has been offered, so it never nags again. The play gate still fires. */
const AI_SETUP_SEEN_KEY = 'FORMAMORPH_aiSetupSeen';
/** How long the What's New load-time fetch waits; the dialog still applies its own wait on open. */
const WHATS_NEW_PREFETCH_MS = 4000;

const aiSetupSeen = (): boolean => {
  try { return localStorage.getItem(AI_SETUP_SEEN_KEY) !== null; } catch { return false; }
};

export interface RestoreFacts {
  /** Whether there is an offer is not known yet. */
  unknown: boolean;
  /** The profile merge offer goes first, and has not been answered. */
  mergePending: boolean;
  /** The offer has not been answered. */
  due: boolean;
  /** The player accepted, and Backup & Restore is still open. */
  restoring: boolean;
}

export interface StartupFacts {
  introActive: boolean;
  introSeenAtLaunch: boolean;
  /** The chain runs only while the menu shows, and waits out a game. */
  menuShowing: boolean;
  ageGateOpen: boolean;
  aiGateOpen: boolean;
  ai: Pick<AiReachable, 'reachable' | 'mode'>;
  requestGate: (reason: GateReason) => void;
  /** The offer to restore an auto backup into an empty library, which goes before every step but the intro and the age gate. */
  restore: RestoreFacts;
  /** DEV: the first-run route shows the step. */
  devFirstRun: boolean;
}

/**
 * The startup order: intro, age gate, profile merge offer, restore offer, AI setup gate, first-run step, What's New, then
 * the event poster, the CUDA notice and the menu tutorial, each held until the one before is done.
 */
export function useStartupSequence({
  introActive, introSeenAtLaunch, menuShowing, ageGateOpen, aiGateOpen, ai: { reachable, mode }, requestGate, restore, devFirstRun,
}: StartupFacts) {
  const gatesHold = useLingering(introActive || ageGateOpen, DOUBLE_CLICK_GUARD_MS);
  const mergeHolds = useLingering(restore.mergePending, DOUBLE_CLICK_GUARD_MS);
  const restoreOfferOpen = menuShowing && !gatesHold && !mergeHolds && restore.due;
  const restoreAnswering = useLingering(restore.due || restore.restoring, DOUBLE_CLICK_GUARD_MS);
  const restoreHolds = restore.unknown || mergeHolds || restoreAnswering;

  // First-run nudge: once the intro is done and the bundled engine has nothing to run, offer the download.
  useEffect(() => {
    if (!menuShowing || introActive || restoreHolds || aiGateOpen || reachable !== false || mode !== 'local') return;
    if (aiSetupSeen()) return;
    try { localStorage.setItem(AI_SETUP_SEEN_KEY, '1'); } catch { /* private mode: the nudge may come again */ }
    requestGate('firstRun');
  }, [menuShowing, introActive, restoreHolds, aiGateOpen, reachable, mode, requestGate]);

  // The first-run step follows the intro and the AI setup gate, still possible while the engine's state is
  // unknown or the nudge is unseen.
  const [firstRunStepSeen, setFirstRunStepSeen] = useState(isFirstRunStepSeen);
  const [devFirstRunClosed, setDevFirstRunClosed] = useState(false);
  const aiGatePending = mode === 'local' && (reachable === null || (reachable === false && !aiSetupSeen()));
  const firstRunDue = (devFirstRun && !devFirstRunClosed) || firstRunStepDue({ introSeenAtLaunch, firstRunStepSeen });
  const firstRunOpen = menuShowing && !introActive && !restoreHolds && !aiGateOpen && !ageGateOpen && !aiGatePending && firstRunDue;
  const closeFirstRun = useCallback(() => {
    markFirstRunStepSeen();
    setFirstRunStepSeen(true);
    setDevFirstRunClosed(true);
  }, []);
  useEffect(() => { if (devFirstRun) setDevFirstRunClosed(false); }, [devFirstRun]);

  // What's New opens once per version, after the startup steps; a fresh install records the version instead.
  const [whatsNewSeen, setWhatsNewSeen] = useState(whatsNewSeenVersion);
  const [whatsNewOpen, setWhatsNewOpen] = useState(false);
  useEffect(() => {
    if (!introSeenAtLaunch) markWhatsNewSeen(APP_VERSION);
  }, [introSeenAtLaunch]);
  const whatsNewFacts = {
    introSeenAtLaunch, seenVersion: whatsNewSeen, installedVersion: APP_VERSION, devBuild: import.meta.env.DEV,
  };
  const whatsNewIsDue = whatsNewDue(whatsNewFacts);
  const recordOnly = whatsNewRecordOnly(whatsNewFacts);
  useEffect(() => {
    if (!recordOnly) return;
    markWhatsNewSeen(APP_VERSION);
    setWhatsNewSeen(APP_VERSION);
  }, [recordOnly]);
  // Starts the release fetch on load, so the summary is ready when the startup steps end.
  useEffect(() => {
    if (whatsNewIsDue) void releaseBodies(summaryVersion(APP_VERSION), WHATS_NEW_PREFETCH_MS);
  }, [whatsNewIsDue]);
  const stepsWaiting = !menuShowing || introActive || restoreHolds || aiGateOpen || ageGateOpen || aiGatePending || firstRunDue;
  const changeWhatsNewOpen = useCallback((open: boolean) => {
    if (open) {
      markWhatsNewSeen(APP_VERSION);
      setWhatsNewSeen(APP_VERSION);
    }
    setWhatsNewOpen(open);
  }, []);
  useEffect(() => {
    if (whatsNewIsDue && !stepsWaiting) changeWhatsNewOpen(true);
  }, [whatsNewIsDue, stepsWaiting, changeWhatsNewOpen]);
  const whatsNewHolds = whatsNewIsDue || whatsNewOpen;

  return {
    /** The profile merge offer waits for the intro and the age gate. */
    mergeHeld: !menuShowing || gatesHold,
    restoreOfferOpen,
    firstRunOpen,
    closeFirstRun,
    whatsNewOpen,
    changeWhatsNewOpen,
    posterHeld: !menuShowing || introActive || restoreHolds || ageGateOpen || firstRunDue || whatsNewHolds,
    cudaHeld: stepsWaiting || whatsNewHolds,
    /** The menu tutorial waits for the steps before it. */
    tutorialHeld: introActive || restoreHolds || firstRunDue || whatsNewHolds,
  };
}
