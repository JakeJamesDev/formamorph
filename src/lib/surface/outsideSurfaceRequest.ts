import type { SurfaceRoute } from './surfaceRoute';

type Listener = (route: SurfaceRoute) => void;
const listeners = new Set<Listener>();

/** Sends a Take Me There request from code outside the React tree, such as a toast's button. */
export function requestSurfaceOutside(route: SurfaceRoute): void {
  for (const listener of listeners) listener(route);
}

/** Answers requests sent with `requestSurfaceOutside`. Returns the unsubscribe. */
export function onOutsideSurfaceRequest(listener: Listener): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
