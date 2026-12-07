import { useEffect, useState } from 'react';
import { COUNTDOWN_SECONDS, COUNTDOWN_TICK_MS, secondsToMidnight } from '@/lib/newYearCountdown';

// A computer that sleeps delays a long timeout, so the wake reads the time again at least this often.
const RECHECK_SECONDS = 60;

interface ClockState {
  /** The forced start this offset was taken for. */
  forced: Date | null;
  /** Whether `now` is kept current; a stopped clock reads the time again when it starts. */
  running: boolean;
  /** Forced time minus real time, in milliseconds. */
  offset: number;
  now: number;
}

const startAt = (forced: Date | null, running: boolean): ClockState => {
  const real = Date.now();
  return { forced, running, offset: forced ? forced.getTime() - real : 0, now: forced ? forced.getTime() : real };
};

/**
 * The scene's local time, run on from `forced` when given. While `running` it reads the time when it starts and when
 * the document shows again. On December 31 it reads the time once a minute, ticks through the last 60 seconds with
 * `motion`, and wakes at midnight.
 */
export function useSceneClock({ forced, running, motion }: { forced: Date | null; running: boolean; motion: boolean }): Date {
  const [clock, setClock] = useState(() => startAt(forced, running));
  if ((clock.forced?.getTime() ?? null) !== (forced?.getTime() ?? null)) setClock(startAt(forced, running));
  else if (running !== clock.running) setClock({ ...clock, running, now: Date.now() + clock.offset });
  const { offset } = clock;

  useEffect(() => {
    if (!running) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let tick: ReturnType<typeof setInterval> | undefined;
    const read = () => {
      const now = Date.now() + offset;
      setClock((c) => (c.offset === offset ? { ...c, now } : c));
      return new Date(now);
    };
    const stop = () => {
      clearTimeout(timer);
      clearInterval(tick);
      timer = tick = undefined;
    };
    const wake = () => {
      stop();
      const left = secondsToMidnight(read());
      if (left === null || document.visibilityState !== 'visible') return;
      if (motion && left <= COUNTDOWN_SECONDS) {
        tick = setInterval(() => { if (secondsToMidnight(read()) === null) stop(); }, COUNTDOWN_TICK_MS);
        return;
      }
      const until = motion ? left - COUNTDOWN_SECONDS : left;
      timer = setTimeout(wake, Math.min(until, RECHECK_SECONDS) * 1000);
    };
    wake();
    document.addEventListener('visibilitychange', wake);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', wake);
    };
  }, [running, motion, offset]);

  return new Date(clock.now);
}
