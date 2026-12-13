// Reads run folders for the viewer server and fills each run's token cache.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { distinctTexts, parseRecords, textKey } from './runLoader.mjs';

export const TOKEN_ENDPOINT = 'https://api.lyonade.net/v1/chat/completions';
const PARALLEL = 6;
const TRIES = 3;
const TIMEOUT_MS = 15_000;
const CHECK_TIMEOUT_MS = 4_000;
const RUN_ID = /^[\w.-]+\/[\w.-]+$/;

/** Parsed JSON of a file, or null when it is missing or does not parse. */
function readJson(file) {
  try {
    return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
  } catch {
    return null;
  }
}

const readRecords = (dir) => {
  const file = path.join(dir, 'records.jsonl');
  return existsSync(file) ? readFileSync(file, 'utf8') : '';
};

/** A run folder's header, or null when the folder holds no readable run. */
const readHeader = (dir) => {
  const header = readJson(path.join(dir, 'run.json'));
  return header && typeof header === 'object' && typeof header.probe === 'string' ? header : null;
};

/** Every readable run folder under `root`, newest first. */
export function listRuns(root) {
  if (!existsSync(root)) return [];
  const runs = [];
  for (const probe of readdirSync(root, { withFileTypes: true })) {
    if (!probe.isDirectory()) continue;
    for (const stamp of readdirSync(path.join(root, probe.name), { withFileTypes: true })) {
      const dir = path.join(root, probe.name, stamp.name);
      const header = stamp.isDirectory() ? readHeader(dir) : null;
      if (!header) continue;
      const { records } = parseRecords(readRecords(dir));
      runs.push({
        id: `${probe.name}/${stamp.name}`,
        probe: header.probe,
        date: header.date,
        commit: header.commit,
        dirty: header.dirty,
        model: header.model,
        arms: (header.arms ?? []).map((arm) => arm.id),
        cases: new Set(records.map((r) => r.case)).size,
        records: records.length,
      });
    }
  }
  return runs.sort((a, b) => String(b.date).localeCompare(String(a.date)));
}

/** Prompt tokens of one user message on the endpoint, or null after every try fails. */
async function promptTokens(text, { fetchImpl, endpoint, tries = TRIES, timeoutMs = TIMEOUT_MS }) {
  for (let i = 0; i < tries; i++) {
    try {
      const response = await fetchImpl(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: 'default', max_tokens: 1, reasoning_effort: 'none', messages: [{ role: 'user', content: text }] }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!response.ok) continue;
      const tokens = (await response.json())?.usage?.prompt_tokens;
      if (typeof tokens === 'number') return tokens;
    } catch {
      // next try
    }
  }
  return null;
}

/** Measures each text the cache lacks as its prompt tokens minus an empty-message baseline; `failed` counts the texts left unmeasured. */
export async function measureTokens(texts, cache, { fetchImpl = fetch, endpoint = TOKEN_ENDPOINT } = {}) {
  const counts = { ...(cache?.counts ?? {}) };
  const todo = [...new Set(texts)].filter((text) => counts[textKey(text)] == null);
  if (todo.length === 0) return { cache: { baseline: cache?.baseline ?? null, counts }, measured: 0, failed: 0 };
  // One try at the empty message doubles as the reachability check, so a down endpoint costs one timeout.
  const empty = await promptTokens('', { fetchImpl, endpoint, tries: 1, timeoutMs: CHECK_TIMEOUT_MS });
  const baseline = empty == null ? null : (cache?.baseline ?? empty);
  if (baseline == null) return { cache: { baseline: null, counts }, measured: 0, failed: todo.length };
  let next = 0;
  let measured = 0;
  const worker = async () => {
    while (next < todo.length) {
      const text = todo[next++];
      const tokens = await promptTokens(text, { fetchImpl, endpoint });
      if (tokens != null) {
        counts[textKey(text)] = Math.max(0, tokens - baseline);
        measured++;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(PARALLEL, todo.length) }, worker));
  return { cache: { baseline, counts }, measured, failed: todo.length - measured };
}

/** A run's folder under `root`, or null for an id that is unsafe or names no readable run. */
export function runFolder(root, id) {
  if (typeof id !== 'string' || !RUN_ID.test(id) || id.includes('..')) return null;
  const dir = path.join(root, ...id.split('/'));
  return readHeader(dir) ? dir : null;
}

const STARS_FILE = 'stars.json';

/** The stars sidecar of a run folder for the page; a missing or unreadable file shows as no stars. */
const readStars = (dir) => {
  const stars = readJson(path.join(dir, STARS_FILE));
  return Array.isArray(stars) ? stars : [];
};

/** Stars a recorded case of a run, or one declared arm of it, in the sidecar; records stay untouched. */
export function starCase(root, id, { case: caseId, arm, note }) {
  const dir = runFolder(root, id);
  if (!dir) throw new Error(`No run ${id}`);
  const header = readHeader(dir);
  const { records } = parseRecords(readRecords(dir));
  if (!records.some((r) => r.case === caseId)) throw new Error(`Run ${id} has no case ${caseId}`);
  if (arm !== undefined && !(header.arms ?? []).some((a) => a.id === arm))
    throw new Error(`Run ${id} declares no arm ${arm}; arms: ${(header.arms ?? []).map((a) => a.id).join(', ')}`);
  if (typeof note !== 'string' || !note.trim()) throw new Error('A star needs a note saying why the case is starred');
  const file = path.join(dir, STARS_FILE);
  const stars = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : [];
  if (!Array.isArray(stars)) throw new Error(`${file} does not hold a list`);
  stars.push(arm === undefined ? { case: caseId, note } : { case: caseId, arm, note });
  writeFileSync(file, `${JSON.stringify(stars, null, 2)}\n`);
  return stars;
}

const cacheOf = (dir) => readJson(path.join(dir, 'tokens.json'));

/** A run's files and the token counts cached so far, with how many texts are still unmeasured; null for an unknown, unreadable or unsafe id. */
export function runFiles(root, id) {
  const dir = runFolder(root, id);
  if (!dir) return null;
  const records = readRecords(dir);
  const tokens = cacheOf(dir) ?? { baseline: null, counts: {} };
  const unmeasured = distinctTexts(parseRecords(records).records).filter((text) => tokens.counts?.[textKey(text)] == null).length;
  return { id, header: readHeader(dir), records, tokens, unmeasured, stars: readStars(dir) };
}

/** The measurement in flight for each run folder, so a reload joins it. */
const filling = new Map();

/** Measures the texts a run's token cache lacks, saves the cache and returns it; null for an unknown id. */
export async function fillTokens(root, id, { log = console.log, ...measureOptions } = {}) {
  const dir = runFolder(root, id);
  if (!dir) return null;
  const fill = async () => {
    const before = cacheOf(dir);
    const result = await measureTokens(distinctTexts(parseRecords(readRecords(dir)).records), before, measureOptions);
    if (result.failed > 0) log(`probe-viewer: ${result.failed} texts in ${id} could not be measured; they show "?" sizes`);
    if (result.measured > 0 || (before == null && result.cache.baseline != null)) writeFileSync(path.join(dir, 'tokens.json'), `${JSON.stringify(result.cache)}\n`);
    return result.cache;
  };
  if (!filling.has(dir)) filling.set(dir, fill().finally(() => filling.delete(dir)));
  return filling.get(dir);
}

/** A run's files with its token cache filled first; null for an unknown, unreadable or unsafe id. */
export async function readRun(root, id, options = {}) {
  const tokens = await fillTokens(root, id, options);
  if (!tokens) return null;
  const { unmeasured: _unmeasured, ...run } = runFiles(root, id);
  return { ...run, tokens };
}
