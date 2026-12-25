#!/usr/bin/env node
// Ticket spec gate: loads every browser spec, as CI's check job does, when a file changed since <base> can break one.
// Needs no server and no browser.
// Usage: node scripts/specListGate.mjs <base>
import { spawnSync } from 'node:child_process';
import { listingInputs } from './specListDecision.mjs';
import { touchedSince } from './testSelection.mjs';

const [base] = process.argv.slice(2);
if (!base) {
  console.error('Usage: node scripts/specListGate.mjs <base>');
  process.exit(2);
}

// Deleted files count: a spec can import a file that is gone.
const changed = touchedSince(base);
if (!listingInputs(changed).length) {
  console.log(`spec listing skipped: no spec input among ${changed.length} changed files since ${base}`);
  process.exit(0);
}

const result = spawnSync('npx playwright test --list', { encoding: 'utf8', shell: true, maxBuffer: 64 * 1024 * 1024 });
const output = `${result.stdout ?? ''}${result.stderr ?? ''}`.trim();
// A green listing is one line per test, so only its total prints.
console.log(result.status === 0 ? output.split('\n').findLast((line) => line.startsWith('Total:')) : output);
process.exit(result.status ?? 1);
