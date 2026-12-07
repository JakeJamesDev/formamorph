import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { ENGLISH, i18n, LAZY_NAMESPACES, type LazyNamespace } from './instance';
import { TextLoadFailedCard } from '@/components/TextLoadFailedCard';
import { useMountedRef } from '@/lib/useMountedRef';

// English is every language's fallback, so once its bundle is in, no key reads raw.
const englishIn = (namespaces: readonly string[]) => namespaces.every((namespace) => i18n.hasResourceBundle(ENGLISH, namespace));

/** Loads every screen group's namespace in the background. Call it once the first screen has rendered. */
export function preloadLazyNamespaces(): Promise<void> {
  return i18n.loadNamespaces([...LAZY_NAMESPACES]);
}

/** A failed load stays failed in i18next, so a retry asks for English and the UI Language's bundles again. */
const reload = (namespaces: readonly string[]): Promise<boolean> =>
  i18n.reloadResources([...new Set([ENGLISH, i18n.language])], [...namespaces]).then(() => englishIn(namespaces));

export type LazyNamespaceState = 'loading' | 'ready' | 'failed';

/**
 * The state of the namespaces' English, and a retry for a failed load. A failed load retries once by itself.
 * Ready stays ready, so a language switch never unmounts the screen.
 */
export function useLazyNamespaces(namespaces: readonly LazyNamespace[]): { state: LazyNamespaceState; retry: () => void } {
  const [state, setState] = useState<LazyNamespaceState>(() => (englishIn(namespaces) ? 'ready' : 'loading'));
  const mounted = useMountedRef();
  const key = namespaces.join();
  const settle = useCallback((loaded: boolean) => {
    if (mounted.current) setState(loaded ? 'ready' : 'failed');
  }, [mounted]);
  useEffect(() => {
    if (state !== 'loading') return;
    const list = key.split(',');
    void i18n.loadNamespaces(list).then(() => (englishIn(list) ? true : reload(list))).then(settle);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the first load only; a retry loads on its own
  }, [key, settle]);
  const retry = useCallback(() => {
    setState('loading');
    void reload(key.split(',')).then(settle);
  }, [key, settle]);
  return { state, retry };
}

/**
 * Renders its children once the screen group's text is in, nothing while it loads, and the error card if it fails.
 * `hideOnFailure` shows nothing instead, for a gate whose children are not a screen of their own.
 */
export function LazyNamespaceGate({ namespaces, hideOnFailure = false, children }: {
  namespaces: readonly LazyNamespace[];
  hideOnFailure?: boolean;
  children: ReactNode;
}) {
  const { state, retry } = useLazyNamespaces(namespaces);
  if (state === 'ready') return children;
  return state === 'failed' && !hideOnFailure ? <TextLoadFailedCard onTryAgain={retry} /> : null;
}
