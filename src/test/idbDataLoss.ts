import { vi } from 'vitest';

/**
 * Have the next open of `name` report that the browser cleared the stored data, as Chromium does after it
 * deletes a corrupt store. The real open and its upgrade still run.
 *
 * @returns Puts the real open back
 */
export function clearOnNextOpen(name: string): () => void {
  const open = indexedDB.open.bind(indexedDB);
  const spy = vi.spyOn(indexedDB, 'open').mockImplementation((dbName: string, version?: number) => {
    const request = open(dbName, version);
    if (dbName !== name) return request;
    spy.mockRestore();
    let handler: ((event: Event) => void) | null = null;
    Object.defineProperty(request, 'onupgradeneeded', {
      get: () => handler,
      set: (next: ((event: Event) => void) | null) => {
        handler = next;
        request.addEventListener('upgradeneeded', (event) => {
          Object.defineProperty(event, 'dataLoss', { value: 'total' });
          Object.defineProperty(event, 'dataLossMessage', { value: 'Corrupt store' });
          next?.(event);
        }, { once: true });
      },
    });
    return request;
  });
  return () => spy.mockRestore();
}
