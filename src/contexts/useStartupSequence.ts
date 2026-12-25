import { useCallback, useEffect, useState } from 'react';
import { firstRunStepDue, setupStart, whatsNewDue, whatsNewRecordOnly, type SetupStart } from '@/lib/firstTimeFlow';
import { summaryVersion } from '@/lib/whatsNew/releaseKind';
import { isFirstRunStepSeen, markFirstRunStepSeen, markWhatsNewSeen, whatsNewSeenVersion } from '@/lib/firstTimeFlowStore';
import { APP_VERSION } from '@/lib/version';
import { DOUBLE_CLICK_GUARD_MS, useLingering } from '@/lib/useLingering';
import { releaseBodies } from '@/services/UpdateService';
import type { AiReachable } from '@/lib/useAiReachable';

/** How long the What's New load-time fetch waits; the dialog still applies its own wait on open. */
const WHATS_NEW_PREFETCH_MS = 4000;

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
  /** The offer to restore an auto backup into an empty library, which goes before every step but the intro and the age gate. */
  restore: RestoreFacts;
  /** DEV: the first-run route shows first-time setup. */
  devFirstRun: boolean;
}

/**
 * The startup order: intro, age gate, profile merge offer, restore offer, first-time setup, What's New, then
 * the event poster, the menu's one-time cards and the menu tutorial, each held until the one before is done.
 */
export function useStartupSequence({
  introActive, introSeenAtLaunch, menuShowing, ageGateOpen, aiGateOpen, ai: { reachable, mode }, restore, devFirstRun,
}: StartupFacts) {
  const gatesHold = useLingering(introActive || ageGateOpen, DOUBLE_CLICK_GUARD_MS);
  const mergeHolds = useLingering(restore.mergePending, DOUBLE_CLICK_GUARD_MS);
  const restoreOfferOpen = menuShowing && !gatesHold && !mergeHolds && restore.due;
  const restoreAnswering = useLingering(restore.due || restore.restoring, DOUBLE_CLICK_GUARD_MS);
  const restoreHolds = restore.unknown || mergeHolds || restoreAnswering;

  // First-time setup follows the intro. It waits until the engine's state is known, then keeps the start it
  // opened with: a model that loads or gets ready never changes its steps.
  const [firstRunStepSeen, setFirstRunStepSeen] = useState(isFirstRunStepSeen);
  const [devFirstRunClosed, setDevFirstRunClosed] = useState(false);
  const firstRunDue = (devFirstRun && !devFirstRunClosed) || firstRunStepDue({ introSeenAtLaunch, firstRunStepSeen });
  const firstRunFree = menuShowing && !introActive && !restoreHolds && !aiGateOpen && !ageGateOpen && firstRunDue;
  const [firstRunStart, setFirstRunStart] = useState<SetupStart | null>(null);
  const startNow = setupStart({ usesEngine: mode === 'local', reachable });
  if (firstRunFree && firstRunStart === null && startNow !== null) setFirstRunStart(startNow);
  const firstRunOpen = firstRunFree && firstRunStart !== null;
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
  const stepsWaiting = !menuShowing || introActive || restoreHolds || aiGateOpen || ageGateOpen || firstRunDue;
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
    /** The start first-time setup opened with; null before that. */
    firstRunStart,
    closeFirstRun,
    whatsNewOpen,
    changeWhatsNewOpen,
    posterHeld: !menuShowing || introActive || restoreHolds || ageGateOpen || firstRunDue || whatsNewHolds,
    cudaHeld: stepsWaiting || whatsNewHolds,
    /** The menu tutorial waits for the steps before it. */
    tutorialHeld: introActive || restoreHolds || firstRunDue || whatsNewHolds,
  };
}
