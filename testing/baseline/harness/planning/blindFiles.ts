// Where a run keeps its blind work. The labelers read only `blind/`; every file that names an arm stays outside it.
//   blind/<batch>.md, blind/HOW-TO-<KIND>.md   what a judge or labeler reads
//   blind-key.json                             what each blind id stands for
//   labels/<judge>/<batch>.json                one judge model's labels
//   page-key.json, page-choices.json           the user's page
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { readJson } from '../capturedTurns';
import { loadCases } from './cases';
import type { ModeArgs } from './mode';
import { sheetRecords, type BatchKind } from './blind';
import { readPlanned } from './run';
import { entriesOf, type BlindKey, type PageChoice, type PageKey, type SheetRecord, type Side } from './score';

export const NOISE_MODE = 'noise';

/** The run folder a mode was given: `--run <folder>`, or its name under the planning runs. */
export function runDir({ opt, runs }: ModeArgs): string {
  const given = opt('--run');
  if (!given) throw new Error('pass --run <run folder>');
  const dir = [path.resolve(given), path.join(runs, 'planning', given)].find((d) => existsSync(path.join(d, 'run.json')));
  if (!dir) throw new Error(`${given} is no run folder`);
  return dir;
}

/** A run's narrated turns by side. */
export function loadEntries(dir: string) {
  const { mode } = readJson<{ mode: string }>(path.join(dir, 'run.json'));
  const entries = entriesOf(readPlanned(dir), mode === NOISE_MODE);
  if (!entries.length) throw new Error(`${dir} holds no narrated turn`);
  return { entries, sides: [...new Set(entries.map((e) => e.side))] as Side[], noise: mode === NOISE_MODE };
}

/** The records of each sample turn, as its prompts show them. */
export async function loadRecords(runs: string): Promise<(turn: string) => SheetRecord[]> {
  const byTurn = new Map((await loadCases(runs)).map((c) => [c.turn.id, sheetRecords(c)]));
  return (turn) => {
    const records = byTurn.get(turn);
    if (!records) throw new Error(`${turn} is no turn of the sample`);
    return records;
  };
}

const write = (file: string, value: unknown) => writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
const readOr = <T,>(file: string, none: T): T => (existsSync(file) ? readJson<T>(file) : none);

export const blindFolder = (dir: string) => path.join(dir, 'blind');
export const readKey = (dir: string): BlindKey => ({ pairs: {}, scenes: {}, plans: {}, directions: {}, ...readOr<Partial<BlindKey>>(path.join(dir, 'blind-key.json'), {}) });
export const writeKey = (dir: string, key: BlindKey) => write(path.join(dir, 'blind-key.json'), key);
export const batchNames = (dir: string) => readdirSync(blindFolder(dir)).filter((f) => /^\w+-\d+\.md$/.test(f)).map((f) => path.basename(f, '.md')).sort();

export const judgesOf = (dir: string) => {
  const root = path.join(dir, 'labels');
  return existsSync(root) ? readdirSync(root).filter((name) => readdirSync(path.join(root, name)).length) : [];
};
/** One judge's labels for a kind of batch, every batch file it wrote. */
export function readLabels<T>(dir: string, judge: string, kind: BatchKind): T[] {
  const root = path.join(dir, 'labels', judge);
  return readdirSync(root).filter((f) => f.startsWith(`${kind}-`)).sort().flatMap((f) => {
    const list = JSON.parse(readFileSync(path.join(root, f), 'utf8')) as T[];
    if (!Array.isArray(list)) throw new Error(`${judge}/${f} holds no list of labels`);
    return list;
  });
}
export const makeLabelFolder = (dir: string, judge: string) => mkdirSync(path.join(dir, 'labels', judge), { recursive: true });

export const readPage = (dir: string) => readOr<PageKey>(path.join(dir, 'page-key.json'), {});
export const writePage = (dir: string, key: PageKey) => write(path.join(dir, 'page-key.json'), key);
export const readChoices = (dir: string) => readOr<Record<string, PageChoice>>(path.join(dir, 'page-choices.json'), {});
export const writeChoices = (dir: string, choices: Record<string, PageChoice>) => write(path.join(dir, 'page-choices.json'), choices);
