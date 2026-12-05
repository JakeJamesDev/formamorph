import { type ReactNode, useEffect, useState } from 'react';
import { ENGLISH, i18n, LAZY_NAMESPACES, type LazyNamespace } from './instance';
import { useMountedRef } from '@/lib/useMountedRef';

// English is every language's fallback, so once its bundle is in, no key reads raw.
const englishIn = (namespaces: readonly LazyNamespace[]) => namespaces.every((namespace) => i18n.hasResourceBundle(ENGLISH, namespace));

/** Loads every screen group's namespace in the background. Call it once the first screen has rendered. */
export function preloadLazyNamespaces(): Promise<void> {
  return i18n.loadNamespaces([...LAZY_NAMESPACES]);
}

/** True once the namespaces' English is in. It stays true, so a language switch never unmounts the screen. */
export function useLazyNamespaces(namespaces: readonly LazyNamespace[]): boolean {
  const [ready, setReady] = useState(() => englishIn(namespaces));
  const mounted = useMountedRef();
  const key = namespaces.join();
  useEffect(() => {
    if (ready) return;
    // A failed chunk opens the gate anyway: raw keys beat a screen that never opens.
    void i18n.loadNamespaces(key.split(',')).finally(() => {
      if (mounted.current) setReady(true);
    });
  }, [ready, key, mounted]);
  return ready;
}

/** Renders its children once the screen group's text is in, and nothing before. */
export function LazyNamespaceGate({ namespaces, children }: { namespaces: readonly LazyNamespace[]; children: ReactNode }) {
  return useLazyNamespaces(namespaces) ? children : null;
}
