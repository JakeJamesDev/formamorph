import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useGameData } from '@/contexts/GameDataContext';
import { useEditorViewStore } from '@/contexts/editorViewStore';
import { useEditorActions } from '@/contexts/editorActionsHost';
import { useEditorCommands } from '@/contexts/editorCommandsHost';
import { useDevRoute } from '@/lib/devRouter';
import { useIsMobile } from '@/lib/useIsMobile';
import {
  authoringTourFirstVisitBody, AUTHORING_TOUR_OFFER_ID, EDITOR_MODE_TUTORIAL_ID, markTutorialSeen, useTutorial,
  useTutorialSeen,
} from '@/lib/tutorials';
import { newBlankWorld } from '@/lib/blankWorld';
import { replayTourSteps, tourStepIndex, type TourItems } from '@/lib/authoringTour/steps';
import { useTourRecord } from '@/lib/authoringTour/progress';
import { useAuthoringTour } from '@/lib/authoringTour/useAuthoringTour';
import { APP_VERSION } from '@/lib/version';
import { TourContext, useBench, type TourParts } from './editorParts';

export interface TourHostProps {
  /** The world is one New World just made. The editor offers the Authoring Tour on it. */
  newWorld: boolean;
  /** The editor is open over a running game. The tour never starts there, so its offer waits. */
  inGame: boolean;
  /** The host opened a new world for the Authoring Tour. The tour starts on it at once. */
  startTourOnOpen: boolean;
  /** Enters the world through the host's normal entry flow. The tour's last step offers it. */
  onPlay?: (worldId: string) => void;
  children: ReactNode;
}

/** Runs the Authoring Tour and the editor's first-visit notes. It draws its children, not itself. */
export function TourHost({ newWorld, inGame, startTourOnOpen, onPlay, children }: TourHostProps) {
  const {
    worldId, getWorldData, loadWorldData, updateWorldOverview, addMedia, addLocation, updateLocation, addConnection,
    updateConnection, addEntity, updateEntity, addStat, updateStat, addTrait, updateTrait, addDictionaryEntry,
    updateDictionaryEntry,
  } = useGameData();
  const store = useEditorViewStore();
  const actions = useEditorActions();
  const commands = useEditorCommands();
  const bench = useBench();
  const isMobile = useIsMobile();
  const devRoute = useDevRoute();
  // The tour offer shows alone. The mode note waits while the offer or the tour is up, since the tour locks
  // the switch it explains.
  const touring = useTourRecord(worldId) !== null;
  useLayoutEffect(() => { store.set('touring', touring); }, [store, touring]);
  const offerSeen = useTutorialSeen(AUTHORING_TOUR_OFFER_ID);
  // The offer is about the first world the editor shows. A world loaded over it from a file gets none.
  const [openedWorldId, setOpenedWorldId] = useState<string | null>(null);
  // A new world the tour starts on as soon as it is the one on screen.
  const [tourWorldId, setTourWorldId] = useState<string | null>(null);
  // Set during render, so the first world is known without a second redraw.
  if (worldId && openedWorldId === null) {
    setOpenedWorldId(worldId);
    if (startTourOnOpen) setTourWorldId(worldId);
  }
  const offerPending = !inGame && worldId !== null && worldId === openedWorldId && tourWorldId === null
    && !offerSeen && !touring;
  const heldTutorials = useMemo(() => [
    ...(offerPending ? [] : [AUTHORING_TOUR_OFFER_ID]),
    ...(offerPending || touring || tourWorldId !== null ? [EDITOR_MODE_TUTORIAL_ID] : []),
  ], [offerPending, touring, tourWorldId]);
  const { active: tutorial, nav: tutorialNav, dismiss } = useTutorial('worldEditor', { held: heldTutorials });
  const dismissModeNote = useCallback(() => dismiss(EDITOR_MODE_TUTORIAL_ID), [dismiss]);

  const setConnectionOpen = store.setters.connectionOpen;
  const openConnection = useCallback((id: string) => setConnectionOpen({ id }), [setConnectionOpen]);
  const tourApi = useMemo(
    () => ({
      updateWorldOverview, addLocation, updateLocation, addConnection, updateConnection, openConnection, addEntity,
      updateEntity, addStat, updateStat, addTrait, updateTrait, addDictionaryEntry, updateDictionaryEntry, addMedia,
    }),
    [
      updateWorldOverview, addLocation, updateLocation, addConnection, updateConnection, openConnection, addEntity,
      updateEntity, addStat, updateStat, addTrait, updateTrait, addDictionaryEntry, updateDictionaryEntry, addMedia,
    ],
  );
  const tourWorld = useMemo(() => getWorldData(), [getWorldData]);
  const playWorld = useMemo(() => (onPlay && worldId ? () => onPlay(worldId) : undefined), [onPlay, worldId]);
  const tour = useAuthoringTour({
    worldId, world: tourWorld, api: tourApi, save: commands.save, showStep: actions.showTourStep, onPlay: playWorld,
  });
  // The Dictionary steps' test line once the author edits it, for this world only. It is never saved.
  const [testLine, setTestLine] = useState<{ worldId: string | null; text: string } | null>(null);
  // Mobile's In Game sheet. It closes for good when the Bench opens, so the two sheets are never open together.
  const [effectOpen, setEffectOpen] = useState(false);
  const effectShown = effectOpen && isMobile && !!tour.step && !bench.open;
  if (effectOpen && !effectShown) setEffectOpen(false);
  const openEffect = useCallback(() => setEffectOpen(true), []);
  const closeEffect = useCallback(() => setEffectOpen(false), []);
  const onTestLineEdit = useCallback((text: string) => setTestLine({ worldId, text }), [worldId]);
  // DEV dev-router: start the tour at a named step, once per world, with every earlier step's Add and Use
  // Example already taken. A tour already running there resumes.
  const devTour = devRoute?.tour;
  const startTour = tour.start;
  const appliedDevTour = useRef<string | null>(null);
  const [devStart, setDevStart] = useState<{ step: string; items: TourItems } | null>(null);
  useEffect(() => {
    if (!import.meta.env.DEV || !devTour || !worldId) return;
    const key = `${worldId}:${devTour}`;
    if (appliedDevTour.current === key) return;
    appliedDevTour.current = key;
    if (touring) return;
    void replayTourSteps(getWorldData(), tourStepIndex(devTour)).then((replay) => {
      loadWorldData({ ...replay.world, id: worldId, version: APP_VERSION }, true);
      setDevStart({ step: devTour, items: replay.items });
    });
  }, [devTour, worldId, touring, getWorldData, loadWorldData]);
  // Starts a render after the replayed world loads, so no tour item reads as deleted.
  useEffect(() => {
    if (!devStart) return;
    setDevStart(null);
    startTour(devStart.step, devStart.items);
  }, [devStart, startTour]);

  // ── More ways to start ────────────────────────────────────────────────────
  // Only New World's own world takes the tour in place. Any other start builds a new world, so the tour
  // never edits a world the author already had. Any start retires the offer.
  useEffect(() => {
    if (!tourWorldId || worldId !== tourWorldId) return;
    setTourWorldId(null);
    markTutorialSeen(AUTHORING_TOUR_OFFER_ID);
    if (!touring) startTour();
  }, [tourWorldId, worldId, touring, startTour]);
  const startTourOnNewWorld = () => {
    const world = newBlankWorld();
    loadWorldData(world, true);
    setTourWorldId(world.id);
  };
  const takeOffer = () => (newWorld ? startTour() : actions.leaveWorld(startTourOnNewWorld));

  const parts: TourParts = {
    tour,
    worldId,
    testLineEdit: testLine !== null && testLine.worldId === worldId ? testLine.text : null,
    onTestLineEdit,
    effectShown,
    openEffect,
    closeEffect,
    offerPending,
    tutorial: tutorial?.id !== AUTHORING_TOUR_OFFER_ID || newWorld
      ? tutorial : { ...tutorial, body: authoringTourFirstVisitBody() },
    tutorialNav,
    dismissModeNote,
    takeOffer,
  };
  return <TourContext.Provider value={parts}>{children}</TourContext.Provider>;
}
