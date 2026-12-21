/**
 * Tells the auto backup that the library changed. A write point calls {@link raiseLibraryWrite}; the page's
 * listeners hear it at once, and a worker's or another window's raise arrives over the channel (a channel never
 * hears its own posts, so a raise reaches this context's listeners directly).
 */

export const LIBRARY_WRITE_CHANNEL = 'formamorph.libraryWritten';

const listeners = new Set<() => void>();
// Open only while something listens, so an idle context holds no channel.
let channel: BroadcastChannel | null = null;

const supported = () => typeof BroadcastChannel !== 'undefined';

/** Tells this context's listeners, and every other context's, that the library was written. */
export function raiseLibraryWrite(): void {
  for (const listener of [...listeners]) listener();
  if (!supported()) return;
  if (channel) {
    channel.postMessage(null);
    return;
  }
  // Nothing listens here, so a short-lived channel posts; the message is queued before it closes.
  const once = new BroadcastChannel(LIBRARY_WRITE_CHANNEL);
  once.postMessage(null);
  once.close();
}

/** Calls `listener` on each library write in any context. Returns the unsubscribe. */
export function onLibraryWrite(listener: () => void): () => void {
  listeners.add(listener);
  if (supported() && !channel) {
    channel = new BroadcastChannel(LIBRARY_WRITE_CHANNEL);
    channel.onmessage = () => { for (const heard of [...listeners]) heard(); };
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size > 0 || !channel) return;
    channel.close();
    channel = null;
  };
}
