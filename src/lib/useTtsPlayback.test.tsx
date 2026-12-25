// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { createGameViewStore, type GameViewStore } from '@/lib/gameViewState';
import { useTtsPlayback } from './useTtsPlayback';

vi.mock('@/contexts/SettingsContext', () => ({ useSettings: () => ({ ttsVolume: 1 }) }));

/** A clock and a source list standing in for Web Audio, which jsdom lacks. */
const audio = vi.hoisted(() => ({ now: 0, sources: [] as { onended: (() => void) | null; stop: () => void }[] }));

class FakeAudioContext {
  destination = {};
  get currentTime() { return audio.now; }
  resume() { return Promise.resolve(); }
  close() { return Promise.resolve(); }
  createGain() { return { gain: { value: 1 }, connect: () => undefined }; }
  createBuffer(_channels: number, length: number) { return { getChannelData: () => new Float32Array(length) }; }
  createBufferSource() {
    const source = { buffer: null as unknown, onended: null as (() => void) | null, connect: () => undefined, start: () => undefined, stop: () => undefined };
    audio.sources.push(source);
    return source;
  }
}

let frames: FrameRequestCallback[] = [];
const runFrame = () => { const run = frames; frames = []; run.forEach((cb) => cb(0)); };

/** One second of audio at 1 kHz. */
const second = () => new Float32Array(1000);

let store: GameViewStore;
const mount = () => renderHook(() => useTtsPlayback(store));

beforeEach(() => {
  audio.now = 0;
  audio.sources = [];
  frames = [];
  store = createGameViewStore();
  vi.stubGlobal('AudioContext', FakeAudioContext);
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => { frames.push(cb); return frames.length; });
  vi.stubGlobal('cancelAnimationFrame', () => { frames = []; });
});
afterEach(() => { vi.unstubAllGlobals(); });

describe('useTtsPlayback over the Game View Store', () => {
  it('writes duration, sentence texts and the playing flags as sentences arrive', () => {
    const { result } = mount();
    act(() => {
      result.current.reset();
      result.current.append(second(), 1000, { sentenceIndex: 0, text: 'One.' });
      result.current.append(second(), 1000, { sentenceIndex: 1, text: 'Two.' });
    });
    expect(store.get('ttsDuration')).toBe(2);
    expect(store.get('ttsSentenceTexts')).toEqual(['One.', 'Two.']);
    expect(store.get('ttsPaused')).toBe(false);
    expect(store.get('ttsEnded')).toBe(false);
  });

  it('keeps one identity for every call across writes and renders', () => {
    const { result, rerender } = mount();
    const before = result.current;
    act(() => {
      result.current.reset();
      result.current.append(second(), 1000, { sentenceIndex: 0, text: 'One.' });
      result.current.togglePlay();
      result.current.togglePlay();
    });
    rerender();
    expect(result.current).toBe(before);
  });

  it('reads the playing state when a call runs: toggle pauses, then resumes', () => {
    const { result } = mount();
    act(() => { result.current.reset(); result.current.append(second(), 1000, { sentenceIndex: 0, text: 'One.' }); });
    audio.now = 0.4;
    act(() => { result.current.togglePlay(); });
    expect(store.get('ttsPaused')).toBe(true);
    expect(store.get('ttsPosition')).toBeCloseTo(0.4);
    act(() => { result.current.togglePlay(); });
    expect(store.get('ttsPaused')).toBe(false);
  });

  it('moves the position on each frame while playing, and the active sentence with it', () => {
    const { result } = mount();
    act(() => {
      result.current.reset();
      result.current.append(second(), 1000, { sentenceIndex: 0, text: 'One.' });
      result.current.append(second(), 1000, { sentenceIndex: 1, text: 'Two.' });
    });
    audio.now = 1.5;
    act(() => { runFrame(); });
    expect(store.get('ttsPosition')).toBeCloseTo(1.5);
    expect(store.get('ttsActiveSentenceIndex')).toBe(1);
  });

  it('seeks while paused to the sentence under the playhead', () => {
    const { result } = mount();
    act(() => {
      result.current.reset();
      result.current.append(second(), 1000, { sentenceIndex: 0, text: 'One.' });
      result.current.append(second(), 1000, { sentenceIndex: 1, text: 'Two.' });
      result.current.togglePlay();
    });
    expect(store.get('ttsPaused')).toBe(true);
    act(() => { result.current.seek(1.2); });
    expect(store.get('ttsPosition')).toBeCloseTo(1.2);
    expect(store.get('ttsActiveSentenceIndex')).toBe(1);
  });

  it('ends when the last source finishes after the generation is finalized', () => {
    const { result } = mount();
    act(() => { result.current.reset(); result.current.append(second(), 1000, { sentenceIndex: 0, text: 'One.' }); result.current.finalize(); });
    act(() => { audio.sources.forEach((source) => source.onended?.()); });
    expect(store.get('ttsEnded')).toBe(true);
    expect(store.get('ttsPaused')).toBe(true);
    expect(store.get('ttsPosition')).toBe(1);
  });

  it('clears the values on reset', () => {
    const { result } = mount();
    act(() => { result.current.append(second(), 1000, { sentenceIndex: 0, text: 'One.' }); });
    act(() => { result.current.reset(); });
    expect(store.get('ttsDuration')).toBe(0);
    expect(store.get('ttsSentenceTexts')).toEqual([]);
    expect(store.get('ttsActiveSentenceIndex')).toBe(-1);
    expect(store.get('ttsPaused')).toBe(true);
  });
});
