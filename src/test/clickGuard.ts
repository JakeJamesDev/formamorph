import { act } from '@testing-library/react';
import { DOUBLE_CLICK_GUARD_MS } from '@/lib/useLingering';

/** Waits out the time a new step ignores clicks, as a player who reads it does. */
export const pastClickGuard = () => act(() => new Promise((resolve) => setTimeout(resolve, DOUBLE_CLICK_GUARD_MS)));
