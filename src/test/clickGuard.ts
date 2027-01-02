import { passTime } from './fakeClock';
import { DOUBLE_CLICK_GUARD_MS } from '@/lib/useLingering';

/** Passes the time a new step ignores clicks, as a player who reads it does. The test runs on `useMovingClock`. */
export const pastClickGuard = () => passTime(DOUBLE_CLICK_GUARD_MS);
