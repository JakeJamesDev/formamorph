// A planning run on disk: the Probe Viewer's records, and beside them every planned turn whole for the scorer.
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { SOURCES } from '../capturedTurns';
import { openRun, promptHash } from '../runRecord.mjs';
import { STORIES_FILE } from './cases';
import { SAMPLE_FILE } from './sample';
import { PLANNING_ARMS, PLANNING_METRICS, viewerRecords, type PlannedTurn, type PlanningArmId } from './shapes';

const PLANNED_FILE = 'planned.jsonl';

/** What a run's header says beside its arms and prompts: the mode, the model and what else the run should show. */
type RunHeader = { mode: string; model: string } & Record<string, unknown>;

const planningRun = (dir: string, id: string, writeRecord: (record: ReturnType<typeof viewerRecords>[number]) => void) => ({
  dir,
  id,
  write(planned: PlannedTurn) {
    for (const record of viewerRecords(planned)) writeRecord(record);
    appendFileSync(path.join(dir, PLANNED_FILE), `${JSON.stringify(planned)}\n`);
  },
});

/** Opens a run for these arms. */
export function openPlanningRun(header: RunHeader, arms: readonly PlanningArmId[], options: Parameters<typeof openRun>[1]) {
  const out = openRun({
    probe: 'planning', sample: SAMPLE_FILE, stories: STORIES_FILE, sources: SOURCES, ...header,
    arms: PLANNING_ARMS.filter((a) => arms.includes(a.id)), metrics: PLANNING_METRICS,
  }, options);
  return planningRun(out.dir, out.id, (record) => out.write(record));
}

/** Goes on with a run folder. Another header, other prompts or other arms than the ones it started with stop the run. */
export function resumePlanningRun(dir: string, header: RunHeader, arms: readonly PlanningArmId[], prompts: Readonly<Record<string, string>>) {
  const started = JSON.parse(readFileSync(path.join(dir, 'run.json'), 'utf8')) as Record<string, unknown> & { arms: { id: string }[]; prompts: Record<string, string> };
  const other = Object.keys(header).filter((name) => header[name] !== started[name]);
  if (other.length) throw new Error(`${dir} started with another ${other.join(', ')}`);
  const hashes = Object.fromEntries(Object.entries(prompts).map(([name, text]) => [name, promptHash(text)]));
  const changed = [...new Set([...Object.keys(hashes), ...Object.keys(started.prompts)])].filter((name) => hashes[name] !== started.prompts[name]);
  if (changed.length) throw new Error(`${dir} started with other prompts: ${changed.join(', ')}`);
  if (started.arms.map((a) => a.id).sort().join() !== [...arms].sort().join()) throw new Error(`${dir} started with other arms`);
  return planningRun(dir, `planning/${path.basename(dir)}`, (record) => appendFileSync(path.join(dir, 'records.jsonl'), `${JSON.stringify(record)}\n`));
}

/** Every planned turn of a run folder, in the order it was written; none before the first one is. */
export function readPlanned(dir: string): PlannedTurn[] {
  const file = path.join(dir, PLANNED_FILE);
  return existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line) as PlannedTurn) : [];
}
