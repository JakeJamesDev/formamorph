/**
 * The Docs Index over the docs bundled into this build. Load it through `loadDocsIndex`, so the docs stay
 * out of the start bundle. The `docs-index` query (see `vite.config.js`) trims the changelog at build time.
 */
import sidebar from '../../../docs/_Sidebar.md?raw';
import { createDocsIndex, type DocsIndex } from './docsIndex';
import { pageNameOf, type DocsPages } from './docsChecks';

// Glob patterns must be literals; `isNonGuidePage` names the same pages and a test keeps them equal.
/* eslint-disable no-restricted-syntax -- docs glob and import query; a comment inside the call hides the glob from buildDecision */
const FILES = import.meta.glob<string>(
  ['../../../docs/*.md', '!**/_Sidebar.md', '!**/Design-System.md', '!**/Writing-Guide.md', '!**/StatCodeGuide.md', '!**/Changelog-v*.md'],
  { query: '?docs-index', import: 'default', eager: true },
);
/* eslint-enable no-restricted-syntax */

/** The bundled docs pages by wiki page name. */
export const BUNDLED_DOCS: DocsPages = Object.fromEntries(
  Object.entries(FILES).map(([path, markdown]) => [pageNameOf(path), markdown]),
);

let index: DocsIndex | null = null;

/** The index over {@link BUNDLED_DOCS}, built on first use. */
export function bundledDocsIndex(): DocsIndex {
  index ??= createDocsIndex({ pages: BUNDLED_DOCS, sidebar });
  return index;
}
