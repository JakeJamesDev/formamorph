import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';
import { TEST_LANGUAGE } from '../src/test/testLanguage';

export type Catalog = { [key: string]: string | Catalog };

const HOSTING = new URL('../hosting', import.meta.url);

/** What `markedCatalog` puts in front of every text. */
export const TEST_MARK = `[${TEST_LANGUAGE}]`;

/** The test-only language: the English catalog with every text marked, tags and placeholders intact. */
export const markedCatalog = (catalog: Catalog): Catalog => Object.fromEntries(
  Object.entries(catalog).map(([key, value]) => [key, typeof value === 'string' ? `${TEST_MARK} ${value}` : markedCatalog(value)]),
);

/**
 * A generated page with the scripts it loads from `/site/` and its script text run in it, under reduced motion
 * so the hero stands finished. `showStep` brings one tour step to the middle of the viewport.
 */
export function runLandingScripts(html: string) {
  const { window } = new JSDOM(html, { runScripts: 'outside-only' });
  const observers: { notify: IntersectionObserverCallback; targets: Element[] }[] = [];
  Object.assign(window, {
    matchMedia: () => ({ matches: true }),
    setInterval: () => 0,
    ResizeObserver: class { observe() {} },
    IntersectionObserver: class {
      targets: Element[] = [];
      constructor(public notify: IntersectionObserverCallback) { observers.push(this); }
      observe(target: Element) { this.targets.push(target); }
      disconnect() {}
    },
  });
  for (const script of window.document.querySelectorAll('script')) {
    const src = script.getAttribute('src');
    if (src?.startsWith('/site/')) window.eval(readFileSync(fileURLToPath(`${HOSTING.href}${src}`), 'utf8'));
    else if (script.hasAttribute('data-landing-text')) window.eval(script.textContent ?? '');
  }
  const stepObserver = observers.find((observer) => observer.targets[0]?.classList.contains('step'));
  if (!stepObserver) throw new Error('The tour script observes no step.');
  const showStep = (index: number) => stepObserver.notify(
    [{ isIntersecting: true, target: stepObserver.targets[index] } as IntersectionObserverEntry],
    {} as IntersectionObserver,
  );
  return { document: window.document, showStep };
}
