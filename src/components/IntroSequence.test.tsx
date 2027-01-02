import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { IntroSequence } from './IntroSequence';
import { INTRO_KINDS, type IntroKind } from './intro/introPick';
import type { IntroScene } from './intro/introScene';
import type { createPopupBookScene } from './intro/popupBook/popupBookScene';
import type { createQuillScene } from './intro/quill/quillScene';
import type { createShapeshifterScene } from './intro/shapeshifter/shapeshifterScene';
import { waitSoon } from '@/test/waitSoon';

type MakeScene = (...args: Parameters<typeof createQuillScene>) => IntroScene | Promise<IntroScene>;
/** Stands in for a scene's drawing. Null runs the real one. */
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

/** What a canvas reads back in jsdom, which draws nothing: a disc in place of each letter and form. */
function discPicture(w: number, h: number) {
  const data = new Uint8ClampedArray(w * h * 4), radius = Math.min(w, h) / 4;
  for (let y = 0, i = 3; y < h; y++) for (let x = 0; x < w; x++, i += 4) if (Math.hypot(x - w / 2, y - h / 2) < radius) data[i] = 255;
  return { data };
}

/** A 2D context for jsdom, which has none. Text measures 10 px wide. */
function fakeContext(canvas: HTMLCanvasElement) {
  const answers: Record<string | symbol, unknown> = {
    canvas,
    clearRect: () => { started = true; },
    measureText: () => ({ width: 10 }),
    getImageData: (_x: number, _y: number, w: number, h: number) => discPicture(w, h),
    createImageData: (width: number, height: number) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) }),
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

async function open(ready: boolean, kind: IntroKind = 'quill', onComplete = () => {}) {
  const view = render(<IntroSequence pace="snap" ready={ready} kind={kind} onComplete={onComplete} />);
  await settle();
  return view;
}
/** Opens the intro and waits until its code has loaded. */
async function openScene(ready: boolean, kind?: IntroKind, onComplete?: () => void) {
  const view = await open(ready, kind, onComplete);
  await waitSoon(() => expect(sceneAsked).toBe(true));
  await settle();
  return view;
}
/** Plays past the end of any intro. */
const playOut = () => { for (let i = 0; i < 300; i++) { started = false; play(50, 50); } };

beforeEach(() => {
  clock = 1000;
  nextFrame = 1;
  started = false;
  frames.clear();
  localStorage.clear();
  drawn = stills = disposed = 0;
  makeScene = fakeScene;
  sceneAsked = false;
  sceneLoad = Promise.resolve();
  vi.resetModules();
  mockScenes();
  vi.spyOn(performance, 'now').mockImplementation(() => clock);
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
    function (this: HTMLCanvasElement, type: string) { return type === 'webgl2' ? null : fakeContext(this); } as unknown as HTMLCanvasElement['getContext'],
  );
  vi.stubGlobal('requestAnimationFrame', (fn: FrameRequestCallback) => { frames.set(nextFrame, fn); return nextFrame++; });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => { frames.delete(id); });
});

afterEach(() => {
  cleanup();
  vi.doUnmock('./intro/quill/quillScene');
  vi.doUnmock('./intro/shapeshifter/shapeshifterScene');
  vi.doUnmock('./intro/popupBook/popupBookScene');
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('the hold before the welcome intro', () => {
  it.each([8, 31, 50])('starts at once on a screen with steady %i ms frames', async (frameMs) => {
    await openScene(true);
    expect(play(frameMs, 6000)).toBeLessThanOrEqual(frameMs * 3);
    expect(started).toBe(true);
    expect(barOpacity()).toBe('0');
  });

  it('waits for the worlds to load, and shows the Getting Ready bar meanwhile', async () => {
    const view = await openScene(false);
    play(16, 500);
    expect(barOpacity()).toBe('0');
    play(16, 1500);
    expect(started).toBe(false);
    expect(barOpacity()).toBe('1');

    view.rerender(<IntroSequence pace="snap" ready kind="quill" onComplete={() => {}} />);
    play(16, 100);
    expect(started).toBe(true);
    expect(barOpacity()).toBe('0');
  });

  it('starts after four seconds when the worlds never finish loading', async () => {
    await openScene(false);
    const held = play(16, 6000);
    expect(started).toBe(true);
    expect(held).toBeGreaterThanOrEqual(4000);
    expect(held).toBeLessThan(4100);
  });
});

describe.each(INTRO_KINDS)('the %s intro', (kind) => {
  /** The book cannot play without a graphics card. */
  const flatKind: IntroKind = kind === 'popupBook' ? 'shapeshifter' : kind;

  it('plays to its end, ends once, and is remembered as the last one', async () => {
    const onComplete = vi.fn();
    await openScene(true, kind, onComplete);
    play(16, 500);
    expect(drawn).toBeGreaterThan(0);
    expect(lastPlayed()).toBe<IntroKind>(kind);
    expect(onComplete).not.toHaveBeenCalled();
    playOut();
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it('plays on a device without WebGL2, and leaves no unused canvas behind', async () => {
    makeScene = null;
    const pathOf = () => new Proxy({}, { get: () => () => {} });
    vi.stubGlobal('Path2D', function Path2D() { return pathOf(); });
    vi.stubGlobal('FontFace', class { load() { return Promise.resolve(this); } });
    Object.defineProperty(document, 'fonts', { configurable: true, value: { add: () => {} } });
    const onComplete = vi.fn();
    const view = await openScene(true, kind, onComplete);
    await vi.waitFor(() => { play(16, 16); expect(started).toBe(true); }, 5000);
    expect(lastPlayed()).toBe<IntroKind>(flatKind);
    expect(onComplete).not.toHaveBeenCalled();
    // The backdrop, and what the scene draws on. The quill draws its props on a canvas of their own.
    expect(view.container.querySelectorAll('canvas')).toHaveLength(flatKind === 'quill' ? 3 : 2);
    Reflect.deleteProperty(document, 'fonts');
  });

  it('opens the menu when it has not loaded after eight seconds, and drops it when it arrives', async () => {
    let arrive = () => {};
    sceneLoad = new Promise((done) => { arrive = done; });
    const onComplete = vi.fn();
    await open(true, kind, onComplete);
    play(16, 7900);
    expect(onComplete).not.toHaveBeenCalled();
    play(16, 200);
    expect(onComplete).toHaveBeenCalledTimes(1);

    arrive();
    await act(() => vi.dynamicImportSettled());
    playOut();
    expect(drawn).toBe(0);
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it('starts again without the graphics card when that drops out before the start', async () => {
    const asked: boolean[] = [], onComplete = vi.fn();
    makeScene = (...args) => { asked.push(args[3] ?? false); return fakeScene(...args); };
    await openScene(true, kind, onComplete);
    lose();
    await waitSoon(() => expect(asked).toEqual([false, true]));
    await settle();
    expect(disposed).toBe(1);
    play(16, 500);
    expect(drawn).toBeGreaterThan(0);
    expect(lastPlayed()).toBe<IntroKind>(flatKind);
    expect(onComplete).not.toHaveBeenCalled();
  });

  it('opens the menu when it cannot be drawn either way', async () => {
    const onComplete = vi.fn();
    let tries = 0;
    makeScene = () => { tries++; throw new Error('cannot draw'); };
    await openScene(true, kind, onComplete);
    await waitSoon(() => expect(onComplete).toHaveBeenCalledTimes(1));
    expect(tries).toBe(2);
    expect(frames.size).toBe(0);
  });

  it('opens the menu at once when the graphics card drops out during play', async () => {
    const onComplete = vi.fn();
    await openScene(true, kind, onComplete);
    play(16, 500);
    lose();
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(frames.size).toBe(0);
  });

  it('shows only the finished word with reduced motion', async () => {
    vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({ matches: query.includes('reduce'), addEventListener: () => {}, removeEventListener: () => {} }) as unknown as MediaQueryList);
    await openScene(true, kind);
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
    const view = await openScene(true, kind);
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
  await open(true, 'quill', onComplete);
  expect(onComplete).toHaveBeenCalledTimes(1);
});
