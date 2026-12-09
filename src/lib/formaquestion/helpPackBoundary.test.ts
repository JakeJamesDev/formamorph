// The help pack is for the Discord bot: no app source imports it, so it stays out of every bundle.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** Every source file under `dir`. */
const sourceFiles = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.(tsx?|jsx?|mjs)$/.test(entry.name) ? [path] : [];
  });

const IMPORTS_PACK = /(from\s+|import\(\s*)['"][^'"]*helpPack\.json['"]/;

describe('the app sources', () => {
  it('never import the help pack file', () => {
    expect(['src', 'site', 'electron'].flatMap(sourceFiles).filter((file) => IMPORTS_PACK.test(readFileSync(file, 'utf8')))).toEqual([]);
  });
});
