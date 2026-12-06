import { readFileSync } from 'node:fs';
import { posix } from 'node:path';
import { describe, expect, it } from 'vitest';
import { NON_UI_CATALOG_FILES } from './nonUiCatalogFiles.mjs';

// The sources whose catalog globs load namespaces.
const LOADERS = ['src/i18n/app.ts', 'src/i18n/siteStart.ts', 'src/i18n/workerStart.ts', 'src/test/i18nSetup.ts'];

/** The pattern lists of every `import.meta.glob` call in a source. */
const globsOf = (source: string): string[][] =>
  [...source.matchAll(/import\.meta\.glob(?:<[^>]*>)?\((\[[^\]]*\]|'[^']*')/g)].map(([, patterns]) => [...patterns.matchAll(/'([^']+)'/g)].map(([, pattern]) => pattern));

/** Whether a glob's pattern list takes a path. */
const takes = (patterns: string[], file: string) =>
  patterns.some((pattern) => !pattern.startsWith('!') && posix.matchesGlob(file, pattern)) &&
  !patterns.some((pattern) => pattern.startsWith('!') && posix.matchesGlob(file, pattern.slice(1)));

describe('the non-UI catalog files', () => {
  it('are no namespace for any catalog glob', () => {
    const taken = LOADERS.flatMap((file) => {
      const globs = globsOf(readFileSync(file, 'utf8'));
      expect(globs.length, file).toBeGreaterThan(0);
      return globs.flatMap((patterns) => {
        const folders = [...new Set(patterns.map((pattern) => posix.dirname(pattern.replace(/^!/, '')).replace(/\/[^/]+$/, '')))];
        return folders.flatMap((folder) =>
          NON_UI_CATALOG_FILES.map((name) => `${folder}/xx/${name}.json`).filter((path) => takes(patterns, path)).map((path) => `${file}: ${path}`),
        );
      });
    });
    expect(taken).toEqual([]);
  });

  it('leave every other namespace to the globs that load all of them', () => {
    const app = globsOf(readFileSync('src/i18n/app.ts', 'utf8'));
    expect(app.length).toBeGreaterThan(0);
    expect(app.every((patterns) => takes(patterns, `${posix.dirname(patterns[0]).replace(/\/\*$/, '')}/xx/game.json`))).toBe(true);
  });
});
