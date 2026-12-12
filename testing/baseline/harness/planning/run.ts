// A planning run on disk: the Probe Viewer's records, and beside them every planned turn whole for the scorer.
import { appendFileSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { SOURCES } from '../capturedTurns';
import { openRun } from '../runRecord.mjs';
import { STORIES_FILE } from './cases';
import { SAMPLE_FILE } from './sample';
import { PLANNING_ARMS, PLANNING_METRICS, viewerRecords, type PlannedTurn, type PlanningArmId } from './shapes';

const PLANNED_FILE = 'planned.jsonl';

/** Opens a run for these arms. `header` adds the mode, the model and what else the run should show. */
export function openPlanningRun(header: { mode: string; model: string } & Record<string, unknown>, arms: readonly PlanningArmId[], options: Parameters<typeof openRun>[1]) {
  const out = openRun({
    probe: 'planning', sample: SAMPLE_FILE, stories: STORIES_FILE, sources: SOURCES, ...header,
    arms: PLANNING_ARMS.filter((a) => arms.includes(a.id)), metrics: PLANNING_METRICS,
  }, options);
  return {
    dir: out.dir,
    id: out.id,
    write(planned: PlannedTurn) {
      for (const record of viewerRecords(planned)) out.write(record);
      appendFileSync(path.join(out.dir, PLANNED_FILE), `${JSON.stringify(planned)}\n`);
    },
  };
}

/** Every planned turn of a run folder, in the order it was written. */
export const readPlanned = (dir: string) => readFileSync(path.join(dir, PLANNED_FILE), 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line) as PlannedTurn);
