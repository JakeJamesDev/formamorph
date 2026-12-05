// Lists, through vitest's own selection, the test files each key's paths select. keyTests.mjs starts it as a child.
// Usage: node scripts/catalog/keyTestsListing.mjs <request.json> <answer.json>
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { createVitest } from 'vitest/node';

const [requestFile, answerFile] = process.argv.slice(2);
/** @type {Record<string, string[]>} key → repo paths */
const selections = JSON.parse(readFileSync(requestFile, 'utf8'));

const vitest = await createVitest({ watch: false, run: true, reporters: [] });
const { root } = vitest.config;
const names = (specifications) => [...new Set(specifications.map(({ moduleId }) => path.relative(root, moduleId).replace(/\\/g, '/')))].sort();

const answer = {};
// One instance answers every key, so later walks reuse the earlier transforms.
for (const [key, paths] of Object.entries(selections)) {
  if (!paths.length) {
    answer[key] = [];
    continue;
  }
  vitest.config.related = paths.map((file) => path.posix.join(root, file));
  answer[key] = names(await vitest.getRelevantTestSpecifications());
}

writeFileSync(answerFile, JSON.stringify(answer));
process.exit(0);
