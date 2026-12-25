import { useSyncExternalStore } from 'react';
import { BASE_THEME_COLOR, THEME_COLORS, type ThemeColor } from '@/contexts/settingsDefaults';

/** The root attributes that switch the theme: the mode class and the theme name. */
// eslint-disable-next-line no-restricted-syntax -- attribute names
const THEME_ATTRIBUTES = ['class', 'data-theme'];

function subscribe(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: THEME_ATTRIBUTES });
  return () => observer.disconnect();
}

/** Re-reads `read` whenever the document root changes mode or theme. `read` must return a primitive. */
export function useRootSnapshot<T extends string | number | boolean>(read: () => T): T {
  return useSyncExternalStore(subscribe, read);
}

/** The mode the root renders in, as the theme provider's class sets it. */
export const readRootMode = (): 'light' | 'dark' =>
  // eslint-disable-next-line i18next/no-literal-string -- class name and theme ids
  document.documentElement.classList.contains('dark') ? 'dark' : 'light';

/** The color theme the root renders in. The base theme sets no attribute. */
export const readRootTheme = (): ThemeColor =>
  THEME_COLORS.find(({ value }) => value === document.documentElement.dataset.theme)?.value ?? BASE_THEME_COLOR;
