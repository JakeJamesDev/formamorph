// Checks long story scripts against the bars: `npm run probe:long-check -- <name|path> ...`; with no argument, every script.
import { existsSync, readFileSync } from 'node:fs';
import { checkLongScript, LONG_SCRIPTS, loadLongScript, type LongScript } from './memory-long';

const args = process.argv.slice(2).filter((a) => a !== '--');
let failed = 0;
for (const arg of args.length ? args : LONG_SCRIPTS) {
  const story = existsSync(arg) ? (JSON.parse(readFileSync(arg, 'utf8')) as LongScript) : loadLongScript(arg);
  const problems = checkLongScript(story);
  console.log(`${arg}: ${problems.length ? `${problems.length} problems` : 'ok'}`);
  for (const p of problems) console.log(`  - ${p}`);
  failed += problems.length;
}
process.exit(failed ? 1 : 0);
