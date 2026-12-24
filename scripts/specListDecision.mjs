// Whether a change can stop a browser spec from loading (scripts/specListGate.mjs).
import path from 'node:path';

/** Everything Playwright reads to list the specs: the specs, their helpers and config, and the `src/` they import. */
export const SPEC_INPUTS = ['e2e/**', 'src/**', 'playwright.config.ts', 'tsconfig.json', 'package.json', 'package-lock.json'];
/** The Vitest side of `src/`, which no spec imports, and the notes beside the specs. */
export const NEVER_LOADED = ['src/**/*.test.{ts,tsx}', 'src/test/**', 'e2e/**/*.md'];

const matches = (file, globs) => globs.some((glob) => path.posix.matchesGlob(file, glob));

/** The changed files that can stop a spec from loading. */
export const listingInputs = (changed) => changed.filter((file) => matches(file, SPEC_INPUTS) && !matches(file, NEVER_LOADED));
