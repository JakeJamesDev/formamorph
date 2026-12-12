// Story planning probe: one entry, one file per mode. A new file in planning/modes is a new mode; nothing here changes.
//   npm run probe:planning                          lists the modes
//   npm run probe:planning -- <mode> [options]      runs one
//   --runs-root <dir>   where the captures are read and runs written (default testing/baseline/runs)
import path from 'node:path';
import type { PlanningMode } from './planning/mode';
import { RUNS_DIR } from './runRecord.mjs';

const files = import.meta.glob<PlanningMode>('./planning/modes/*.ts');
const modes = new Map(Object.entries(files).map(([file, load]) => [path.basename(file, '.ts'), load]));

const [name, ...args] = process.argv.slice(2).filter((a) => a !== '--');
const load = modes.get(name ?? '');
if (load) {
  const opt = (flag: string) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : undefined);
  await (await load()).run({ flag: (f) => args.includes(f), opt, runs: path.resolve(opt('--runs-root') ?? RUNS_DIR) });
} else {
  for (const [id, read] of modes) console.log(`${id.padEnd(12)} ${(await read()).summary}`);
  if (name) throw new Error(`no planning mode is called ${name}`);
}
