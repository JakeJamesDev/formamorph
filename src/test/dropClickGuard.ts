// Tracks dnd-kit's own delay: @dnd-kit/core 6.3.1 `detach` (core.esm.js:1479) clears its click stopper 50 ms after a drop.
const DROP_CLICK_GUARD_MS = 50;

/** Waits until the last drop's click guard on the shared jsdom document has ended; it starts after dnd-kit's timer, so it fires after it. */
export const letDropClickGuardEnd = () => new Promise<void>((resolve) => { setTimeout(resolve, DROP_CLICK_GUARD_MS); });
