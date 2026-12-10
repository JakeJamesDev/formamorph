// Shared run-record writer: each record is appended synchronously, so a crashed run keeps what it already wrote.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const RUNS_DIR = fileURLToPath(new URL('../runs/', import.meta.url));
const REPO_ROOT = fileURLToPath(new URL('../../../', import.meta.url));

/** Short content hash of one prompt text, so two runs show whether they sent the same prompt. */
export const promptHash = (text) => createHash('sha256').update(text).digest('hex').slice(0, 12);

/** HEAD commit plus the tracked files that differ from it; untracked files never count as dirty. */
export function gitState(cwd = REPO_ROOT) {
  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
  const dirtyFiles = git('diff', '--name-only', 'HEAD').split('\n').filter(Boolean);
  return { commit: git('rev-parse', 'HEAD'), dirty: dirtyFiles.length > 0, dirtyFiles };
}

/** A filesystem-safe folder name from the run's start time. */
export const runStamp = (date) => date.toISOString().replace(/[:.]/g, '-');

/** Opens `<root>/<probe>/<start time>/` and writes the header at once; `prompts` maps each prompt name to the text used. */
export function openRun(header, { prompts = {}, root = RUNS_DIR, now = new Date(), git = gitState } = {}) {
  if (!header?.probe || !/^[\w.-]+$/.test(header.probe)) throw new Error(`openRun: probe must be a plain name, got ${JSON.stringify(header?.probe)}`);
  if (!Array.isArray(header.arms) || header.arms.length === 0) throw new Error('openRun: header.arms needs at least one arm');
  const base = path.join(root, header.probe);
  mkdirSync(base, { recursive: true });
  let dir = path.join(base, runStamp(now));
  for (let n = 2; ; n++) {
    try {
      mkdirSync(dir);
      break;
    } catch (error) {
      if (!(error instanceof Error && 'code' in error && error.code === 'EEXIST')) throw error;
      dir = path.join(base, `${runStamp(now)}-${n}`);
    }
  }
  const full = {
    ...header,
    date: now.toISOString(),
    ...git(),
    prompts: Object.fromEntries(Object.entries(prompts).map(([name, text]) => [name, promptHash(text)])),
    metrics: header.metrics ?? [],
    legend: header.legend ?? [],
  };
  writeFileSync(path.join(dir, 'run.json'), `${JSON.stringify(full, null, 2)}\n`);
  const recordsFile = path.join(dir, 'records.jsonl');
  writeFileSync(recordsFile, '');
  const arms = new Set(header.arms.map((arm) => arm.id));
  return {
    dir,
    id: `${header.probe}/${path.basename(dir)}`,
    header: full,
    /** Appends one record; `case` and a declared `arm` are required. */
    write(record) {
      if (typeof record?.case !== 'string' || !record.case) throw new Error('write: record.case must be a non-empty string');
      if (!arms.has(record.arm)) throw new Error(`write: arm ${JSON.stringify(record.arm)} is not declared in the header`);
      appendFileSync(recordsFile, `${JSON.stringify(record)}\n`);
    },
  };
}
