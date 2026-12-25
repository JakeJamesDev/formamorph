import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { IntroSequence } from './IntroSequence';
import { INTRO_KINDS, type AnyIntro, type IntroKind } from './intro/introPick';
import type { IntroScene } from './intro/introScene';
import type { createPopupBookScene } from './intro/popupBook/popupBookScene';
import type { createQuillScene } from './intro/quill/quillScene';
import type { createShapeshifterScene } from './intro/shapeshifter/shapeshifterScene';

type MakeScene = (...args: Parameters<typeof createQuillScene>) => IntroScene | Promise<IntroScene>;
/** Stands in for a scene's drawing, which needs WebGL2. Null runs the real one. */
let makeScene: MakeScene | null = null;
/** Set by a test that holds the scene's code back. */
let sceneLoad: Promise<void> = Promise.resolve();
/** Set when the overlay asks for a scene. */
let sceneAsked = false;
const standIn = (real: MakeScene): MakeScene => (...args) => { sceneAsked = true; return (makeScene ?? real)(...args); };
const mockScenes = () => {
  vi.doMock('./intro/quill/quillScene', async (importActual) => {
    await sceneLoad;
    return { createQuillScene: standIn((await importActual<{ createQuillScene: typeof createQuillScene }>()).createQuillScene) };
  });
  vi.doMock('./intro/shapeshifter/shapeshifterScene', async (importActual) => {
    await sceneLoad;
    return { createShapeshifterScene: standIn((await importActual<{ createShapeshifterScene: typeof createShapeshifterScene }>()).createShapeshifterScene) };
  });
  vi.doMock('./intro/popupBook/popupBookScene', async (importActual) => {
    await sceneLoad;
    return { createPopupBookScene: standIn((await importActual<{ createPopupBookScene: typeof createPopupBookScene }>()).createPopupBookScene) };
  });
};

let clock = 0;
let nextFrame = 1;
const frames = new Map<number, FrameRequestCallback>();
/** Set by the first canvas clear: the animation clears each frame, and the hold never does. */
let started = false;

/** A 2D context for jsdom, which has none. Text measures 10 px wide, and the pixel read finds no letters. */
function fakeContext() {
  const answers: Record<string | symbol, unknown> = {
    clearRect: () => { started = true; },
    measureText: () => ({ width: 10 }),
    getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    createLinearGradient: () => ({ addColorStop: () => {} }),
    createRadialGradient: () => ({ addColorStop: () => {} }),
  };
  return new Proxy(answers, { get: (target, key) => (key in target ? target[key] : () => {}) });
}

/** Plays evenly paced frames until the animation starts or `limitMs` passes. Returns the time played. */
function play(frameMs: number, limitMs: number): number {
  const from = clock;
  while (!started && clock - from < limitMs) {
    clock += frameMs;
    const due = [...frames.values()];
    frames.clear();
    for (const fn of due) fn(clock);
  }
  return clock - from;
}

const lastPlayed = () => localStorage.getItem('FORMAMORPH_introLast');
const settle = () => act(async () => { await new Promise((done) => { setTimeout(done, 0); }); });

const barOpacity = () => screen.getByText('Getting Ready…').parentElement?.style.opacity;

/** Renders the intro and lets its font load settle, so the hold is waiting for its first frame. */
async function open(ready: boolean, kind: AnyIntro = 'blobs', onComplete = () => {}) {
  const view = render(<IntroSequence pace="snap" ready={ready} kind={kind} onComplete={onComplete} />);
  await settle();
  return view;
}

beforeEach(() => {
  clock = 1000;
  nextFrame = 1;
  started = false;
  frames.clear();
  localStorage.clear();
  makeScene = null;
  sceneLoad = Promise.resolve();
  vi.spyOn(performance, 'now').mockImplementation(() => clock);
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
    ((type: string) => (type === 'webgl2' ? null : fakeContext())) as unknown as HTMLCanvasElement['getContext'],
  );
  vi.stubGlobal('requestAnimationFrame', (fn: FrameRequestCallback) => { frames.set(nextFrame, fn); return nextFrame++; });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => { frames.delete(id); });
  vi.stubGlobal('FontFace', class { load() { return Promise.reject(new Error('jsdom loads no fonts')); } });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('the hold before the welcome intro', () => {
  it.each([8, 31, 50])('starts at once on a screen with steady %i ms frames', async (frameMs) => {
    await open(true);
    expect(play(frameMs, 6000)).toBeLessThanOrEqual(frameMs * 3);
    expect(started).toBe(true);
    expect(barOpacity()).toBe('0');
  });

  it('waits for the worlds to load, and shows the Getting Ready bar meanwhile', async () => {
    const view = await open(false);
    play(16, 500);
    expect(barOpacity()).toBe('0');
    play(16, 1500);
    expect(started).toBe(false);
    expect(barOpacity()).toBe('1');

    view.rerender(<IntroSequence pace="snap" ready kind="blobs" onComplete={() => {}} />);
    play(16, 100);
    expect(started).toBe(true);
    expect(barOpacity()).toBe('0');
  });

  it('starts after four seconds when the worlds never finish loading', async () => {
    await open(false);
    const held = play(16, 6000);
    expect(started).toBe(true);
    expect(held).toBeGreaterThanOrEqual(4000);
    expect(held).toBeLessThan(4100);
  });
});

describe.each(INTRO_KINDS)('the %s intro', (kind) => {
  const LENGTH = 6000;
  let drawn = 0, stills = 0, disposed = 0;
  let lose = () => {};

  /** The scene as the overlay sees it: a clock, a length, and a way to lose the graphics card. */
  const fakeScene: MakeScene = (_layers, _pace, onLost) => {
    lose = onLost;
    return {
      length: LENGTH, paintsPage: true, resize: () => {}, dispose: () => { disposed++; },
      draw: () => { drawn++; started = true; }, drawStill: () => { stills++; started = true; },
    };
  };

  beforeEach(() => {
    drawn = stills = disposed = 0;
    makeScene = fakeScene;
    sceneAsked = false;
    vi.resetModules();
    mockScenes();
  });
  afterEach(() => {
    vi.doUnmock('./intro/quill/quillScene');
    vi.doUnmock('./intro/shapeshifter/shapeshifterScene');
    vi.doUnmock('./intro/popupBook/popupBookScene');
  });

  /** Opens the intro and waits until its code has loaded. */
  const openScene = async (onComplete = () => {}) => {
    const view = await open(true, kind, onComplete);
    await vi.waitFor(() => expect(sceneAsked).toBe(true));
    await settle();
    return view;
  };
  /** Plays past the end of any intro. */
  const playOut = () => { for (let i = 0; i < 300; i++) { started = false; play(50, 50); } };

  it('plays to its end, ends once, and is remembered as the last one', async () => {
    const onComplete = vi.fn();
    await openScene(onComplete);
    play(16, 500);
    expect(drawn).toBeGreaterThan(0);
    expect(lastPlayed()).toBe<IntroKind>(kind);
    expect(onComplete).not.toHaveBeenCalled();
    playOut();
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it('plays the blobs on a device without WebGL2, and leaves no other canvas behind', async () => {
    makeScene = null;
    const view = await openScene();
    play(16, 500);
    expect(started).toBe(true);
    expect(lastPlayed()).toBe<AnyIntro>('blobs');
    // The backdrop and the blobs' own canvas.
    expect(view.container.querySelectorAll('canvas')).toHaveLength(2);
  });

  it('plays the blobs when it has not loaded after four seconds, and drops it when it arrives', async () => {
    let arrive = () => {};
    sceneLoad = new Promise((done) => { arrive = done; });
    await open(true, kind);
    expect(play(16, 4100)).toBeGreaterThanOrEqual(4000);
    await settle();
    play(16, 200);
    expect(lastPlayed()).toBe<AnyIntro>('blobs');

    arrive();
    await act(() => vi.dynamicImportSettled());
    playOut();
    expect(drawn).toBe(0);
  });

  it('plays the blobs when the graphics card drops out before the start', async () => {
    const onComplete = vi.fn();
    await openScene(onComplete);
    lose();
    await settle();
    play(16, 500);
    expect(lastPlayed()).toBe<AnyIntro>('blobs');
    expect(drawn).toBe(0);
    expect(disposed).toBe(1);
    expect(onComplete).not.toHaveBeenCalled();
  });

  it('opens the menu at once when the graphics card drops out during play', async () => {
    const onComplete = vi.fn();
    await openScene(onComplete);
    play(16, 500);
    lose();
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(frames.size).toBe(0);
  });

  it('shows only the finished word with reduced motion', async () => {
    vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({ matches: query.includes('reduce'), addEventListener: () => {}, removeEventListener: () => {} }) as unknown as MediaQueryList);
    await openScene();
    play(16, 500);
    expect(stills).toBe(1);
    expect(drawn).toBe(0);
    expect(frames.size).toBe(0);
  });

  it('stops cleanly when it closes while its code still loads', async () => {
    let arrive = () => {};
    sceneLoad = new Promise((done) => { arrive = done; });
    const onComplete = vi.fn();
    const view = await open(true, kind, onComplete);
    view.unmount();
    arrive();
    await act(() => vi.dynamicImportSettled());
    expect(frames.size).toBe(0);
    expect(onComplete).not.toHaveBeenCalled();
  });

  it('drops a scene that is ready only after the intro closed', async () => {
    let ready = () => {};
    makeScene = (...args) => new Promise((done) => { ready = () => done(fakeScene(...args)); });
    const view = await openScene();
    view.unmount();
    ready();
    await settle();
    expect(disposed).toBe(1);
    expect(frames.size).toBe(0);
  });
});

it('opens the menu when the device cannot draw at all', async () => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  const onComplete = vi.fn();
  await open(true, 'blobs', onComplete);
  expect(onComplete).toHaveBeenCalledTimes(1);
});
