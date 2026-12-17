import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useSettings } from '@/contexts/SettingsContext';
import { positionToSentenceIndex } from '@/lib/ttsHighlight';
import type { GameViewStore } from '@/lib/gameViewState';

/** Which sentence a chunk belongs to (chunks may be many-to-one for an over-long sentence). */
export interface ChunkMeta { sentenceIndex: number; text?: string }

/** The engine's calls; one identity each for the game's life. */
export interface TtsEngine {
  /** Stop playback and begin a fresh session (clears the clip). */
  reset: () => void;
  /** Append a generated sentence; plays immediately (gapless) and grows the clip's duration. */
  append: (data: Float32Array, sampleRate: number, meta: ChunkMeta) => void;
  /** Mark generation complete so reaching the end is treated as "ended" (not an underrun wait). */
  finalize: () => void;
  /** Play/pause toggle; replays from the start when called after the clip ended. */
  togglePlay: () => void;
  /** Seek to `seconds` within the generated audio. */
  seek: (seconds: number) => void;
}

/** What a reader sees of playback: the engine's calls and the Game View Store's read-aloud values. */
export interface TtsPlayback extends TtsEngine {
  position: number;
  duration: number;
  paused: boolean;
  ended: boolean;
  /** Sentence at the current playhead (−1 when no audio), for the karaoke highlighter. */
  activeSentenceIndex: number;
  /** Spoken (markdown-stripped) text per sentence index — the needles the highlighter matches. */
  sentenceTexts: string[];
}

interface Chunk { data: Float32Array; sampleRate: number; start: number; duration: number; sentenceIndex: number }

// Single Web Audio engine that both plays progressive TTS (sentences scheduled gaplessly as they
// generate) AND backs the seek-bar widget — so there's no hand-off between a streaming player and a
// finished clip. Sentences accumulate into `chunksRef`, which lets us reschedule from any position
// for seek/replay. Position is derived from the AudioContext clock while playing. The values readers show live in
// the Game View Store; the calls read them when they run, so each keeps one identity.
export function useTtsPlayback(store: GameViewStore): TtsEngine {
  const { ttsVolume } = useSettings();

  const ctxRef = useRef<AudioContext | null>(null);
  const gainRef = useRef<GainNode | null>(null);
  const chunksRef = useRef<Chunk[]>([]);
  const sourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const activeRef = useRef(0);
  const startTimeRef = useRef(0);      // ctx time mapped to playback position 0
  const totalRef = useRef(0);          // total generated duration (s)
  const pausedPosRef = useRef(0);      // frozen position while paused/ended
  const generatingRef = useRef(false); // chunks may still be arriving
  const userPausedRef = useRef(false);
  const volumeRef = useRef(ttsVolume);

  const setPosition = store.setters.ttsPosition;

  // The clip has played out: park the playhead at its end.
  const markEnded = useCallback(() => {
    pausedPosRef.current = totalRef.current;
    store.land((draft) => {
      draft.set('ttsPosition', totalRef.current);
      draft.set('ttsPaused', true);
      draft.set('ttsEnded', true);
    });
  }, [store]);

  const ensure = useCallback((): { ctx: AudioContext; gain: GainNode } | null => {
    if (!ctxRef.current) {
      const Ctx = window.AudioContext
        ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      const ctx = new Ctx();
      const gain = ctx.createGain();
      gain.gain.value = volumeRef.current;
      gain.connect(ctx.destination);
      ctxRef.current = ctx;
      gainRef.current = gain;
    }
    return { ctx: ctxRef.current, gain: gainRef.current! };
  }, []);

  const currentPos = useCallback((): number => {
    const ctx = ctxRef.current;
    if (store.get('ttsPaused') || !ctx) return pausedPosRef.current;
    return Math.min(Math.max(ctx.currentTime - startTimeRef.current, 0), totalRef.current);
  }, [store]);

  const stopSources = useCallback(() => {
    sourcesRef.current.forEach((s) => {
      s.onended = null;
      try { s.stop(); } catch { /* already stopped */ }
    });
    sourcesRef.current.clear();
    activeRef.current = 0;
  }, []);

  // Schedule one chunk to start at ctx-time `at`, skipping `skip` seconds into it.
  const scheduleChunk = useCallback((ctx: AudioContext, gain: GainNode, chunk: Chunk, at: number, skip = 0) => {
    const skipSamples = Math.floor(skip * chunk.sampleRate);
    const slice = skipSamples > 0 ? chunk.data.subarray(skipSamples) : chunk.data;
    if (slice.length === 0) return;
    const buffer = ctx.createBuffer(1, slice.length, chunk.sampleRate);
    buffer.getChannelData(0).set(slice);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(gain);
    src.start(Math.max(ctx.currentTime, at));
    sourcesRef.current.add(src);
    activeRef.current += 1;
    src.onended = () => {
      sourcesRef.current.delete(src);
      activeRef.current -= 1;
      if (activeRef.current <= 0) {
        if (generatingRef.current || userPausedRef.current) return; // underrun: next chunk continues
        markEnded();
      }
    };
  }, [markEnded]);

  // Restart playback from position `from`, scheduling every still-upcoming chunk.
  const playFrom = useCallback((from: number) => {
    const nodes = ensure();
    if (!nodes) return;
    const { ctx, gain } = nodes;
    ctx.resume().catch(() => {});
    stopSources();
    startTimeRef.current = ctx.currentTime - from;
    for (const chunk of chunksRef.current) {
      const end = chunk.start + chunk.duration;
      if (end <= from) continue;
      const skip = from > chunk.start ? from - chunk.start : 0;
      scheduleChunk(ctx, gain, chunk, startTimeRef.current + chunk.start + skip, skip);
    }
    store.land((draft) => {
      draft.set('ttsEnded', false);
      draft.set('ttsPaused', false);
    });
  }, [store, ensure, stopSources, scheduleChunk]);

  const reset = useCallback(() => {
    stopSources();
    chunksRef.current = [];
    totalRef.current = 0;
    pausedPosRef.current = 0;
    startTimeRef.current = 0;
    generatingRef.current = true;
    userPausedRef.current = false;
    store.land((draft) => {
      draft.set('ttsDuration', 0);
      draft.set('ttsPosition', 0);
      draft.set('ttsPaused', true);
      draft.set('ttsEnded', false);
      draft.set('ttsActiveSentenceIndex', -1);
      draft.set('ttsSentenceTexts', []);
    });
  }, [store, stopSources]);

  const append = useCallback((data: Float32Array, sampleRate: number, meta: ChunkMeta) => {
    const nodes = ensure();
    if (!nodes) return;
    const { ctx, gain } = nodes;
    const start = totalRef.current;
    const dur = data.length / sampleRate;
    const chunk: Chunk = { data, sampleRate, start, duration: dur, sentenceIndex: meta.sentenceIndex };
    chunksRef.current.push(chunk);
    totalRef.current = start + dur;

    // Record the spoken sentence text (needle for the highlighter); over-long sentences append
    // multiple audio chunks under one index — they carry the same text, so this is idempotent.
    const text = meta.text;
    store.land((draft) => {
      draft.set('ttsDuration', totalRef.current);
      if (text == null) return;
      draft.set('ttsSentenceTexts', (prev) => {
        if (prev[meta.sentenceIndex] === text) return prev;
        const next = prev.slice();
        next[meta.sentenceIndex] = text;
        return next;
      });
    });

    if (userPausedRef.current) return; // honor an explicit pause; the chunk waits in the buffer

    ctx.resume().catch(() => {});
    if (activeRef.current === 0 && pausedPosRef.current <= start) {
      // First chunk of a run (or resuming after a brief underrun): anchor position 0 to now.
      startTimeRef.current = ctx.currentTime - start;
    }
    scheduleChunk(ctx, gain, chunk, startTimeRef.current + start);
    store.land((draft) => {
      draft.set('ttsPaused', false);
      draft.set('ttsEnded', false);
    });
  }, [store, ensure, scheduleChunk]);

  const finalize = useCallback(() => {
    generatingRef.current = false;
    if (activeRef.current === 0 && !userPausedRef.current) {
      markEnded();
    }
  }, [markEnded]);

  const pause = useCallback(() => {
    pausedPosRef.current = currentPos();
    userPausedRef.current = true;
    stopSources();
    store.land((draft) => {
      draft.set('ttsPosition', pausedPosRef.current);
      draft.set('ttsPaused', true);
    });
  }, [store, currentPos, stopSources]);

  const play = useCallback(() => {
    userPausedRef.current = false;
    playFrom(store.get('ttsEnded') ? 0 : pausedPosRef.current);
  }, [store, playFrom]);

  const togglePlay = useCallback(() => { (store.get('ttsPaused') ? play : pause)(); }, [store, play, pause]);

  const seek = useCallback((seconds: number) => {
    const t = Math.min(Math.max(seconds, 0), totalRef.current);
    if (store.get('ttsPaused')) {
      pausedPosRef.current = t;
      store.land((draft) => {
        draft.set('ttsPosition', t);
        draft.set('ttsEnded', false); // so a later play resumes from here, not the start
      });
    } else {
      playFrom(t);
    }
  }, [store, playFrom]);

  // Drive the position readout from the AudioContext clock while playing, and derive the sentence under the
  // playhead from the position and duration (per frame while playing, on seek while paused).
  useEffect(() => {
    let raf = 0;
    let seen: { position: number; duration: number } | null = null;
    const tick = () => { setPosition(currentPos()); raf = requestAnimationFrame(tick); };
    const follow = () => {
      const position = store.get('ttsPosition');
      const duration = store.get('ttsDuration');
      if (seen?.position !== position || seen.duration !== duration) {
        seen = { position, duration };
        store.set('ttsActiveSentenceIndex', positionToSentenceIndex(chunksRef.current, position));
      }
      const playing = !store.get('ttsPaused') && duration !== 0;
      if (playing && !raf) raf = requestAnimationFrame(tick);
      if (!playing && raf) { cancelAnimationFrame(raf); raf = 0; }
    };
    follow();
    const unsubscribe = store.subscribe(follow);
    return () => { unsubscribe(); cancelAnimationFrame(raf); };
  }, [store, currentPos, setPosition]);

  // Keep the master gain in sync with the persisted TTS volume.
  useEffect(() => {
    volumeRef.current = ttsVolume;
    if (gainRef.current) gainRef.current.gain.value = ttsVolume;
  }, [ttsVolume]);

  // Release the AudioContext on unmount.
  useEffect(() => () => { ctxRef.current?.close().catch(() => {}); }, []);

  return useMemo(() => ({ reset, append, finalize, togglePlay, seek }), [reset, append, finalize, togglePlay, seek]);
}
