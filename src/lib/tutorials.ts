/**
 * One-time tutorial popovers — short explanations anchored to a control the first time a screen shows it.
 *
 * Seen-state is keyed per entry id, so shipping a new entry surfaces it to everyone, including users who
 * have already dismissed every earlier one. Nothing here touches world or save data; the list of seen ids
 * is a device-local preference.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { i18n } from '@/i18n/instance';

/** Screens that host tutorials. One popover shows at a time, per screen. */
export type TutorialScreen = 'worldEditor' | 'community' | 'mainMenu' | 'settings';

export interface TutorialEntry {
  id: string;
  screen: TutorialScreen;
  title: string;
  /** A sentence or two. Omit when `points` says it better. */
  body?: string;
  /** Term-and-gloss lines, for a control whose sides are worth naming side by side. */
  points?: { term: string; text: string }[];
  /** Replaces "Got It" on a lone note. */
  primaryLabel?: string;
  /** A second action beside the first. Either one retires the note. */
  secondaryLabel?: string;
}

/** The Authoring Tour offer. Every place that offers the tour shares this one seen-state. */
export const AUTHORING_TOUR_OFFER_ID = 'authoring-tour-offer';
/** The offer's body on a world that is not new, where Start Tour builds a new one. */
export const authoringTourFirstVisitBody = (): string => i18n.t(($) => $.game.tutorials.authoringTourFirstVisitBody);

/** The Authoring Tour's one-time note on Save. The tour shows it, so it has no registry entry. */
export const AUTHORING_TOUR_SAVE_NOTE_ID = 'authoring-tour-save';

/** The World Editor's Simple vs. Advanced note. The Authoring Tour's mode step retires it. */
export const EDITOR_MODE_TUTORIAL_ID = 'world-editor-mode-toggle';

/** The Help tab's note. It leads the main menu's tour, so a reader who clicks through fast still sees it. */
export const HELP_TAB_TUTORIAL_ID = 'help-tab';

/** Registry order is display order: the first unseen entry for a screen is the one that shows. */
/* eslint-disable no-restricted-syntax -- tutorial and screen ids; each text field reads the catalog */
export const TUTORIALS: readonly TutorialEntry[] = [
  {
    id: HELP_TAB_TUTORIAL_ID,
    screen: 'mainMenu',
    get title() { return i18n.t(($) => $.game.tutorials.helpTab.title); },
    get body() { return i18n.t(($) => $.game.tutorials.helpTab.body); },
  },
  {
    id: AUTHORING_TOUR_OFFER_ID,
    screen: 'worldEditor',
    get title() { return i18n.t(($) => $.game.tutorials.authoringTourOffer.title); },
    get body() { return i18n.t(($) => $.game.tutorials.authoringTourOffer.body); },
    get primaryLabel() { return i18n.t(($) => $.game.tutorials.authoringTourOffer.primaryLabel); },
    get secondaryLabel() { return i18n.t(($) => $.game.tutorials.authoringTourOffer.secondaryLabel); },
  },
  {
    id: EDITOR_MODE_TUTORIAL_ID,
    screen: 'worldEditor',
    get title() { return i18n.t(($) => $.game.tutorials.editorMode.title); },
    points: [
      { get term() { return i18n.t(($) => $.game.tutorials.editorMode.points.simple.term); }, get text() { return i18n.t(($) => $.game.tutorials.editorMode.points.simple.text); } },
      { get term() { return i18n.t(($) => $.game.tutorials.editorMode.points.advanced.term); }, get text() { return i18n.t(($) => $.game.tutorials.editorMode.points.advanced.text); } },
    ],
  },
  {
    id: 'settings-mode-toggle',
    screen: 'settings',
    get title() { return i18n.t(($) => $.game.tutorials.settingsMode.title); },
    points: [
      { get term() { return i18n.t(($) => $.game.tutorials.settingsMode.points.simple.term); }, get text() { return i18n.t(($) => $.game.tutorials.settingsMode.points.simple.text); } },
      { get term() { return i18n.t(($) => $.game.tutorials.settingsMode.points.advanced.term); }, get text() { return i18n.t(($) => $.game.tutorials.settingsMode.points.advanced.text); } },
    ],
  },
  {
    id: 'community-kind-tabs',
    screen: 'community',
    get title() { return i18n.t(($) => $.game.tutorials.communityKindTabs.title); },
    points: [
      { get term() { return i18n.t(($) => $.game.tutorials.communityKindTabs.points.worlds.term); }, get text() { return i18n.t(($) => $.game.tutorials.communityKindTabs.points.worlds.text); } },
      { get term() { return i18n.t(($) => $.game.tutorials.communityKindTabs.points.entities.term); }, get text() { return i18n.t(($) => $.game.tutorials.communityKindTabs.points.entities.text); } },
      { get term() { return i18n.t(($) => $.game.tutorials.communityKindTabs.points.dictionaries.term); }, get text() { return i18n.t(($) => $.game.tutorials.communityKindTabs.points.dictionaries.text); } },
      { get term() { return i18n.t(($) => $.game.tutorials.communityKindTabs.points.avatars.term); }, get text() { return i18n.t(($) => $.game.tutorials.communityKindTabs.points.avatars.text); } },
      { get term() { return i18n.t(($) => $.game.tutorials.communityKindTabs.points.prompts.term); }, get text() { return i18n.t(($) => $.game.tutorials.communityKindTabs.points.prompts.text); } },
    ],
  },
  {
    id: 'community-filters',
    screen: 'community',
    get title() { return i18n.t(($) => $.game.tutorials.communityFilters.title); },
    get body() { return i18n.t(($) => $.game.tutorials.communityFilters.body); },
  },
  {
    id: 'community-like',
    screen: 'community',
    get title() { return i18n.t(($) => $.game.tutorials.communityLike.title); },
    get body() { return i18n.t(($) => $.game.tutorials.communityLike.body); },
  },
  {
    id: 'community-search-prefixes',
    screen: 'community',
    get title() { return i18n.t(($) => $.game.tutorials.communitySearchPrefixes.title); },
    get body() { return i18n.t(($) => $.game.tutorials.communitySearchPrefixes.body); },
  },
  {
    id: 'community-hidden',
    screen: 'community',
    get title() { return i18n.t(($) => $.game.tutorials.communityHidden.title); },
    get body() { return i18n.t(($) => $.game.tutorials.communityHidden.body); },
  },
  {
    id: 'main-menu-sign-in',
    screen: 'mainMenu',
    get title() { return i18n.t(($) => $.game.tutorials.mainMenuSignIn.title); },
    get body() { return i18n.t(($) => $.game.tutorials.mainMenuSignIn.body); },
  },
  {
    id: 'main-menu-feedback',
    screen: 'mainMenu',
    get title() { return i18n.t(($) => $.game.tutorials.mainMenuFeedback.title); },
    get body() { return i18n.t(($) => $.game.tutorials.mainMenuFeedback.body); },
  },
];
/* eslint-enable no-restricted-syntax */

const STORAGE_KEY = 'formamorph.tutorialsSeen';

/** Milliseconds after the screen mounts before the popover appears, so it appears after the first paint. */
export const TUTORIAL_APPEAR_DELAY_MS = 600;

function read(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

const listeners = new Set<() => void>();
let snapshot: string[] = read();

function publish(next: string[]) {
  snapshot = next;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Private-mode storage denial: the dismissal still holds for this session.
  }
  listeners.forEach((l) => l());
}

export function markTutorialSeen(id: string) {
  if (snapshot.includes(id)) return;
  publish([...snapshot, id]);
}

// Bumped by a reset so a tour already open on screen re-arms with it, rather than staying finished
// until its screen is left and come back to.
let resetGeneration = 0;

/** Clears every dismissal, re-arming all tutorials for the next visit (Settings → Data → Storage → Reset Tutorials). */
export function resetTutorials() {
  resetGeneration += 1;
  publish([]);
}

export function seenTutorials(): readonly string[] {
  return snapshot;
}

function subscribe(onChange: () => void): () => void {
  listeners.add(onChange);
  return () => { listeners.delete(onChange); };
}

const EMPTY: string[] = [];

// Tutorial notes on screen, and screens whose tour still has a note to show, so a corner card can wait for both.
let tutorialWaits = 0;
const noteListeners = new Set<() => void>();

function countTutorialWait(): () => void {
  tutorialWaits += 1;
  noteListeners.forEach((l) => l());
  return () => {
    tutorialWaits -= 1;
    noteListeners.forEach((l) => l());
  };
}

/** Counts one note as on screen until the returned function runs. */
export const registerShownTutorialNote = countTutorialWait;

/** Counts one screen's tour as due until the returned function runs. */
const registerDueTutorial = countTutorialWait;

function subscribeNotes(onChange: () => void): () => void {
  noteListeners.add(onChange);
  return () => { noteListeners.delete(onChange); };
}

/** True while a tutorial note is on screen, or an active screen's tour still has one to show. */
export function useTutorialNoteWaiting(): boolean {
  return useSyncExternalStore(subscribeNotes, () => tutorialWaits > 0, () => false);
}

/** Whether the note with this id has been read. */
export function useTutorialSeen(id: string): boolean {
  return useSyncExternalStore(subscribe, () => snapshot.includes(id), () => false);
}

/** How many tutorials have been dismissed — drives the Settings reset control's state and hint. */
export function useSeenTutorialCount(): number {
  return useSyncExternalStore(subscribe, () => snapshot, () => EMPTY).length;
}

// Which screens are on view, innermost last. A screen layered over another — the Community Creations
// browser over the main menu — hides the lower screen's tour, so two explanations never show at once.
const activeScreens: TutorialScreen[] = [];
const screenListeners = new Set<() => void>();
let topScreen: TutorialScreen | null = null;

function republishTop() {
  const next = activeScreens[activeScreens.length - 1] ?? null;
  if (next === topScreen) return;
  topScreen = next;
  screenListeners.forEach((l) => l());
}

function subscribeScreens(onChange: () => void): () => void {
  screenListeners.add(onChange);
  return () => { screenListeners.delete(onChange); };
}

/** Whether `screen` is the innermost screen on view. Another layer that points at the screen's controls
 *  follows this, so it stands down under a screen layered on top, as the screen's own tutorials do. */
export function useTutorialScreenOnTop(screen: TutorialScreen): boolean {
  return useSyncExternalStore(subscribeScreens, () => topScreen, () => null) === screen;
}

/** Where the reader is in a screen's tour, and how to move. `total` is 1 for a lone explanation. */
export interface TutorialNav {
  /** 1-based, for "2 / 5". */
  step: number;
  total: number;
  /** Marks the current entry read and moves on; ends the tour on the last one. */
  next: () => void;
  /** Re-reads the one before. Already read, and staying read — going back is not un-reading. */
  prev: () => void;
}

export interface TutorialOptions {
  /** False while the screen isn't on view — a dialog that hasn't opened. The appear delay restarts from
   *  the moment this turns true. */
  active?: boolean;
  /** Ids that can't be explained yet: their control is absent, or does nothing for this reader. Held
   *  entries are stepped over rather than retired, so they surface on a visit that can show them. */
  held?: readonly string[];
}

/**
 * The tutorial a screen should be showing, and where it sits in that screen's tour.
 *
 * The tour is fixed when it starts rather than recomputed from what is still unread, so stepping back
 * reaches an entry the reader has already marked read. Reactive to dismissals and to a settings reset.
 */
export function useTutorial(screen: TutorialScreen, options: TutorialOptions = {}): {
  active: TutorialEntry | null;
  nav: TutorialNav;
  dismiss: (id: string) => void;
} {
  const { active = true, held } = options;
  // Subscribed for the re-render rather than the value: planning below reads `snapshot` directly, but any
  // dismissal or reset still has to re-run it.
  useSyncExternalStore(subscribe, () => snapshot, () => EMPTY);
  const generation = useSyncExternalStore(subscribe, () => resetGeneration, () => 0);
  const onTop = useSyncExternalStore(subscribeScreens, () => topScreen, () => null) === screen;
  const [ready, setReady] = useState(false);
  const [tour, setTour] = useState<TutorialEntry[] | null>(null);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (!active) { setReady(false); return; }
    activeScreens.push(screen);
    republishTop();
    const t = setTimeout(() => setReady(true), TUTORIAL_APPEAR_DELAY_MS);
    return () => {
      clearTimeout(t);
      const at = activeScreens.indexOf(screen);
      if (at >= 0) activeScreens.splice(at, 1);
      republishTop();
    };
  }, [active, screen]);

  // A reset re-arms a tour that is already on screen, and leaving the screen re-plans it on return. A
  // re-run with the same inputs, as when a hidden Activity shows again, keeps the tour where it was.
  const planKey = `${generation}|${active}|${screen}`;
  const plannedFor = useRef(planKey);
  useEffect(() => {
    if (plannedFor.current === planKey) return;
    plannedFor.current = planKey;
    setTour(null);
    setIndex(0);
  }, [planKey]);

  const showable = ready && active && onTop;
  const heldRef = useRef(held);
  heldRef.current = held;
  const heldKey = held ? held.join('|') : '';
  useEffect(() => {
    if (!showable) return;
    // Frozen while the reader is still walking it, so Previous keeps reaching the same steps. Once the
    // tour is done, an entry that was held and has since become explainable — signing in puts the
    // feedback button on screen — plans a fresh one rather than waiting for the screen to be left.
    // ...unless the step on screen has itself become unexplainable — signing in turns the profile
    // circle from an offer of an account into a profile, and its note has to go with it.
    if (tour && index < tour.length && !held?.includes(tour[index].id)) return;
    const planned = TUTORIALS.filter((t) => (
      // `snapshot`, not the rendered `seen`: planning must read what has been read as of right now.
      t.screen === screen && !snapshot.includes(t.id) && !heldRef.current?.includes(t.id)
    ));
    if (tour && planned.length === 0) return;
    setTour(planned);
    setIndex(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- held is tracked by heldKey, its contents
  }, [showable, tour, index, heldKey, screen]);

  const entry = showable && tour ? tour[index] ?? null : null;

  // Due from the moment the screen is active, through the appear delay, until the tour ends.
  const unread = TUTORIALS.some((t) => t.screen === screen && !snapshot.includes(t.id) && !held?.includes(t.id));
  const due = active && (unread || (!!tour && index < tour.length));
  // A layout effect, so a corner card waiting on it never paints for a frame first.
  useLayoutEffect(() => (due ? registerDueTutorial() : undefined), [due]);

  // Recording the read is done before the index moves, not inside the updater: React may run an updater
  // more than once and at a moment of its choosing, and the re-plan below reads what has been read.
  const next = useCallback(() => {
    const current = tour?.[index];
    if (current) markTutorialSeen(current.id);
    setIndex((i) => i + 1);
  }, [tour, index]);
  const prev = useCallback(() => setIndex((i) => Math.max(0, i - 1)), []);
  /**
   * Using the explained control counts as reading it, and moves the tour on exactly as Next does.
   *
   * Only the entry actually on screen: a control whose explanation is held, or already read, must not
   * spend it — the reader used the control without ever being told what it does.
   */
  const dismiss = useCallback((id: string) => {
    if (entry?.id === id) next();
  }, [entry, next]);

  return {
    active: entry,
    nav: { step: index + 1, total: tour?.length ?? 0, next, prev },
    dismiss,
  };
}
