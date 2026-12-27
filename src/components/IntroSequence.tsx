import { useTranslation } from 'react-i18next';
import { i18n } from '@/i18n/instance';
import { useEffect, useRef, useState } from 'react';
import { useBackStop } from '@/hooks/useBackStop';
import IndeterminateProgress from '@/components/ui/indeterminate-progress';
import { createColorReader } from './intro/introColors';
import { BOOK_STAND_IN, pickIntro, recordIntro, type IntroKind } from './intro/introPick';
import { NEVER_OPAQUE, type IntroColors, type IntroLayers, type IntroPace, type IntroScene } from './intro/introScene';

type MakeScene = (layers: IntroLayers, pace: IntroPace, onLost: () => void, flat: boolean) => IntroScene | Promise<IntroScene>;
/** The intros that take turns. Each loads on demand. */
const SCENES: Record<IntroKind, () => Promise<MakeScene>> = {
  shapeshifter: async () => (await import('./intro/shapeshifter/shapeshifterScene')).createShapeshifterScene,
  quill: async () => (await import('./intro/quill/quillScene')).createQuillScene,
  popupBook: async () => (await import('./intro/popupBook/popupBookScene')).createPopupBookScene,
};

/** The longest the intro waits for `ready`. */
const HOLD_MAX_MS = 4000;
/** The longest it waits for its scene. After that, the menu opens without an intro. */
const SCENE_MAX_MS = 8000;
/** How long the hold lasts before the waiting bar shows, so a fast machine never sees it. */
const WAIT_HINT_MS = 600;
/** How long the finished word stays with reduced motion. */
const STILL_MS: Record<IntroPace, number> = { cine: 1600, snap: 900 };

/**
 * First-run welcome animation, over the menu it hands off to. Three scenes take turns (`pickIntro`): a drop
 * that changes shape and bursts into the logo, a quill that writes it and spills its ink, and a pop-up book whose pages
 * turn into it. All follow the live app theme.
 *
 * This overlay owns what they share: the hold until the worlds load, the "Welcome To…" line, the backdrop, the colors
 * and the end. Without a graphics card, the first two draw themselves another way, and the book gives its turn to the
 * drop. When no scene can load or draw, the menu opens at once.
 *
 * Cinematic on first run (with the "Welcome To…" kicker); snappy + kicker-less on easter-egg replay. Honors
 * reduced-motion (static final frame). Not skippable — both passes are short enough not to warrant it.
 */
export function IntroSequence({
  // eslint-disable-next-line no-restricted-syntax -- a pace id
  pace = 'cine',
  ready = true,
  kind,
  noCard = false,
  onComplete,
}: {
  pace?: IntroPace;
  /** False while boot work the intro should not overlap is still running. */
  ready?: boolean;
  /** Plays this intro in place of the next one due. */
  kind?: IntroKind;
  /** Plays as on a device without a graphics card. */
  noCard?: boolean;
  onComplete: () => void;
}) {
  const { t } = useTranslation('game');
  const readyRef = useRef(ready);
  readyRef.current = ready;
  // The boot bar in index.html was on screen, so this bar takes over from it at once. Read once, then cleared.
  const [bootWaitShown] = useState(() => {
    const shown = document.documentElement.dataset.bootWait === 'shown';
    delete document.documentElement.dataset.bootWait;
    return shown;
  });
  const rootRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<HTMLCanvasElement>(null);
  const underRef = useRef<HTMLDivElement>(null);
  const overRef = useRef<HTMLDivElement>(null);
  const kickerRef = useRef<HTMLDivElement>(null);
  const kickerTextRef = useRef<HTMLSpanElement>(null);
  const caretRef = useRef<HTMLSpanElement>(null);
  const waitRef = useRef<HTMLDivElement>(null);
  const doneRef = useRef(onComplete);
  doneRef.current = onComplete;

  // The intro covers the menu without being a modal, so the Android back button would otherwise offer to
  // close the app over it. It is not skippable, so it takes the press and does nothing with it.
  useBackStop(() => {});

  useEffect(() => {
    const root = rootRef.current;
    const backdrop = backdropRef.current;
    const under = underRef.current;
    const over = overRef.current;
    const kicker = kickerRef.current;
    const kickerText = kickerTextRef.current;
    const caret = caretRef.current;
    const wait = waitRef.current;
    if (!root || !backdrop || !under || !over || !kicker || !kickerText || !caret || !wait) return;
    const ctx = backdrop.getContext('2d');
    // Nothing can draw: the menu must not stay covered.
    if (!ctx) { doneRef.current(); return; }

    const layers: IntroLayers = { root, under, over, kicker, kickerText, caret, welcome: i18n.t(($) => $.game.intro.welcomeTo) };
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // Read per frame, never once at mount: the theme class is applied by a parent effect that runs *after* this
    // component's, and the OS theme can flip mid-intro.
    const readColors = createColorReader();
    let cancelled = false, finished = false, playing = false;
    let start = 0, rafId = 0, stillTimer = 0;
    let W = 0, H = 0;
    let scene: IntroScene | null = null;
    let playingKind: IntroKind = kind ?? pickIntro();

    const finish = () => {
      if (finished || cancelled) return;
      finished = true;
      cancelAnimationFrame(rafId);
      doneRef.current();
    };

    // ---------- backdrop ----------
    let painted: IntroColors | null = null;
    const paintBackdrop = () => {
      const colors = readColors();
      if (colors === painted) return colors;
      painted = colors;
      const g = ctx.createRadialGradient(W / 2, H * 0.5, H * 0.1, W / 2, H * 0.5, H * 0.95);
      g.addColorStop(0, colors.card);
      g.addColorStop(1, colors.background);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      return colors;
    };
    /** Returns whether the size changed. */
    const measure = () => {
      const rect = root.getBoundingClientRect();
      const width = Math.max(1, Math.round(rect.width)), height = Math.max(1, Math.round(rect.height));
      if (width === W && height === H) return false;
      W = width; H = height;
      // A plain gradient needs no more than one pixel per CSS pixel.
      backdrop.width = W;
      backdrop.height = H;
      painted = null;
      return true;
    };

    // ---------- scene ----------
    /** Loads a scene. `flat` keeps it off the graphics card, which the book cannot do without. */
    const loadScene = async (wanted: IntroKind, flat: boolean) => {
      const loading = playingKind = flat && wanted === 'popupBook' ? BOOK_STAND_IN : wanted;
      let failed = false;
      /** Before the start, tries once more without the graphics card. After that, opens the menu. */
      const fail = () => {
        if (failed || cancelled || finished) return;
        failed = true;
        scene?.dispose();
        scene = null;
        if (flat || playing) finish();
        else void loadScene(loading, true);
      };
      try {
        const make = await SCENES[loading]();
        if (cancelled || finished) return;
        const made = await make(layers, pace, fail, flat);
        if (cancelled || finished || failed) { made.dispose(); return; }
        scene = made;
        made.resize(W, H);
      } catch {
        fail();
      }
    };
    void loadScene(playingKind, noCard);

    // ---------- play ----------
    const draw = (now: number) => {
      if (cancelled || !scene) return;
      const colors = scene.paintsPage ? readColors() : paintBackdrop(), ms = Math.max(0, now - start);
      scene.draw(ms, colors);
      if (ms >= scene.length) { finish(); return; }
      rafId = requestAnimationFrame(draw);
    };
    const play = (made: IntroScene) => {
      playing = true;
      recordIntro(playingKind);
      wait.style.opacity = '0';
      if (made.paintsPage) {
        root.classList.remove('bg-background');
        backdrop.hidden = true;
      }
      if (reduce) {
        made.drawStill(made.paintsPage ? readColors() : paintBackdrop());
        stillTimer = window.setTimeout(finish, STILL_MS[pace]);
        return;
      }
      start = performance.now();
      rafId = requestAnimationFrame(draw);
    };

    // Hold on the backdrop until `ready`, so boot work doesn't land inside the animation. Capped, so a slow
    // machine still gets the intro. Frame pace never decides: a steady 30 fps screen would wait out the cap.
    let heldSince = 0;
    const hold = (now: number) => {
      if (cancelled || finished) return;
      heldSince ||= now;
      paintBackdrop();
      const held = now - heldSince;
      if (held >= WAIT_HINT_MS) wait.style.opacity = '1';
      if (scene && (reduce || readyRef.current || held >= HOLD_MAX_MS)) { play(scene); return; }
      if (held >= SCENE_MAX_MS) { finish(); return; }
      rafId = requestAnimationFrame(hold);
    };
    measure();
    rafId = requestAnimationFrame(hold);

    const observer = new ResizeObserver(() => {
      if (finished || (reduce && playing) || !measure()) return;
      scene?.resize(W, H);
    });
    observer.observe(root);

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      window.clearTimeout(stillTimer);
      observer.disconnect();
      scene?.dispose();
      root.classList.add('bg-background');
      backdrop.hidden = false;
    };
  }, [pace, kind, noCard]);

  return (
    <div
      ref={rootRef}
      className="fixed inset-0 z-[120] overflow-hidden bg-background"
      style={{ opacity: NEVER_OPAQUE }}
      aria-hidden="true"
    >
      <canvas ref={backdropRef} className="absolute inset-0 h-full w-full" />
      <div ref={underRef} className="absolute inset-0" />
      <div
        ref={kickerRef}
        className="pointer-events-none absolute inset-x-0 top-[42%] text-center font-semibold text-foreground opacity-0"
        style={{ fontSize: 'clamp(15px, 2.6vw, 26px)', letterSpacing: '0.04em', willChange: 'transform, opacity' }}
      >
        <span ref={kickerTextRef} />
        {/* The pulse sits on an inner span because its animation overrides an inline opacity. */}
        <span ref={caretRef}>
          <span className="ml-0.5 inline-block animate-pulse text-primary">▌</span>
        </span>
      </div>
      <div ref={overRef} className="absolute inset-0" />
      <div
        ref={waitRef}
        className="pointer-events-none absolute inset-x-0 bottom-[22%] mx-auto flex w-48 flex-col items-center gap-2 transition-opacity duration-300"
        style={{ opacity: bootWaitShown ? 1 : 0 }}
      >
        <span className="text-meta text-muted-foreground">{t(($) => $.game.intro.gettingReady)}</span>
        <IndeterminateProgress />
      </div>
    </div>
  );
}
