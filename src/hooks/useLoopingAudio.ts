import { useEffect, useRef } from 'react';

/**
 * Loops `src` at `volume` (0 to 1) while it is set and stops it on change or unmount. A volume change
 * keeps the track playing where it is. A source the browser can't play stays silent: the `play()`
 * rejection is logged, never thrown to the global error toast.
 */
export function useLoopingAudio(src: string | null | undefined, volume = 1): void {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const volumeRef = useRef(volume);
  volumeRef.current = volume;

  useEffect(() => {
    if (!src) return;
    const audio = new Audio(src);
    audio.loop = true;
    audio.volume = volumeRef.current;
    audioRef.current = audio;
    audio.play().catch((e: unknown) => console.warn('Audio did not play:', e));
    return () => {
      audio.pause();
      audioRef.current = null;
    };
  }, [src]);

  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = volume;
  }, [volume]);
}
