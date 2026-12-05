// The tests a changed catalog key reaches, through the gate's per-key test selection (scripts/testSelection.mjs).
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ALWAYS_RUN, catalogReach, cjsRequirersOnDisk, keySourcesOnDisk, relatedFiles } from '../testSelection.mjs';

const LISTING = path.join(path.dirname(fileURLToPath(import.meta.url)), 'keyTestsListing.mjs');

/** Per key, the paths the gate hands `vitest related` for it alone; ALWAYS_RUN is left out, as no key selects it. */
export function keySelections(keys, sources, requirers) {
  return Object.fromEntries(
    keys.map(({ namespace, key }) => {
      const reached = catalogReach([{ namespace, keys: [key] }], sources);
      const paths = reached.length ? relatedFiles(reached, requirers).filter((file) => !(file in ALWAYS_RUN)) : [];
      return [`${namespace}:${key}`, paths];
    }),
  );
}

/** Per key (`namespace:key`), the test files vitest selects for it, read from the working tree. */
export function testsForKeys(keys) {
  if (!keys.length) return {};
  const selections = keySelections(keys, keySourcesOnDisk(), cjsRequirersOnDisk());
  if (Object.values(selections).every((paths) => !paths.length)) return Object.fromEntries(Object.keys(selections).map((key) => [key, []]));
  const dir = mkdtempSync(path.join(os.tmpdir(), 'key-tests-'));
  try {
    const request = path.join(dir, 'request.json');
    const answer = path.join(dir, 'answer.json');
    writeFileSync(request, JSON.stringify(selections));
    // The variables vitest's command line sets, so the listing resolves the plugins a run does.
    const env = { NODE_ENV: 'test', ...process.env, TEST: 'true', VITEST: 'true' };
    execFileSync(process.execPath, [LISTING, request, answer], { stdio: ['ignore', 'ignore', 'inherit'], env });
    return JSON.parse(readFileSync(answer, 'utf8'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
