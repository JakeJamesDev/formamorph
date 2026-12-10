// Reads run folders for the viewer server and fills each run's token cache on its first open.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { distinctTexts, parseRecords, textKey } from './runLoader.mjs';

export const TOKEN_ENDPOINT = 'https://api.lyonade.net/v1/chat/completions';
const PARALLEL = 6;
const TRIES = 3;
const TIMEOUT_MS = 15_000;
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
async function promptTokens(text, { fetchImpl, endpoint }) {
  for (let i = 0; i < TRIES; i++) {
    try {
      const response = await fetchImpl(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: 'default', max_tokens: 1, reasoning_effort: 'none', messages: [{ role: 'user', content: text }] }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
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
  const baseline = cache?.baseline ?? (await promptTokens('', { fetchImpl, endpoint }));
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

/** A run's files for the page, with its token cache filled first; null for an unknown, unreadable or unsafe id. */
export async function readRun(root, id, { log = console.log, ...measureOptions } = {}) {
  if (!RUN_ID.test(id) || id.includes('..')) return null;
  const dir = path.join(root, ...id.split('/'));
  const header = readHeader(dir);
  if (!header) return null;
  const records = readRecords(dir);
  const tokensFile = path.join(dir, 'tokens.json');
  const before = readJson(tokensFile);
  const result = await measureTokens(distinctTexts(parseRecords(records).records), before, measureOptions);
  if (result.failed > 0) log(`probe-viewer: ${result.failed} texts in ${id} could not be measured; they show "?" sizes`);
  if (result.measured > 0 || (before == null && result.cache.baseline != null)) writeFileSync(tokensFile, `${JSON.stringify(result.cache)}\n`);
  return { id, header, records, tokens: result.cache };
}
