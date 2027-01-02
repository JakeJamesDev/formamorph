// Memory group ranking: replays the retirements stored by memory-group-probe through the app's own memory list
// (Limit Memories, Memory Priority, the memory filter), and ranks a replaced memory lower instead of removing it.
// No model calls: the verdicts come from the stored run.
//
// Marks, set before scoring (2026-12-26), each against `today`: current facts in the list fall by at most 2 points,
// and finished memories in the list fall by at least 50%.
//
// `--run gold` replaces the verdicts with the hand labels: the most a perfect judge could gain.
//
// Usage: npx vite-node testing/baseline/harness/memory-group-rank.cli.ts -- --run memory-group/<stamp>|gold [--floor 0.55] [--limit 100]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { DEFAULT_MEMORY_LIMIT, DEFAULT_MEMORY_PRIORITY } from '@/contexts/settingsDefaults';
import { contentHash } from '@/lib/contentHash';
import { minorMemories } from '@/lib/memoryFilter';
import { buildRelevanceScores, cosineSimilarity, EMBEDDING_MODEL_ID, vectorKey } from '@/lib/memoryRelevance';
import { buildBandedHistory, type BandTurn } from '@/lib/turnBanding';
import { nodeTextEmbedder } from './help-node-embedder';
import { loadLongScript, LONG_SCRIPTS } from './memory-long';
import { scriptTurns } from './memory-long-arms';
import { openRun, RUNS_DIR } from './runRecord.mjs';

const argv = process.argv.slice(2).filter((a) => a !== '--');
const arg = (flag: string, fallback: string) => { const i = argv.indexOf(flag); return i >= 0 ? argv[i + 1] : fallback; };
const SOURCE = arg('--run', '');
const FLOOR = Number(arg('--floor', '0.55'));
const LIMIT = Number(arg('--limit', String(DEFAULT_MEMORY_LIMIT)));
const TURNS = 480;
const VERBATIM = 2;
/** The turns whose own action asks for the list, for how often a finished memory is sent in play. */
const PLAY_FROM = 100;

// A number multiplies the relevance of a replaced memory. `last`: it only takes a place nobody else wants. `out`: removed.
const ARMS = { today: 1, half: 0.5, quarter: 0.25, zero: 0, last: 'last', out: 'out' } as const;
type ArmId = keyof typeof ARMS;
const arms = Object.keys(ARMS) as ArmId[];

const gold = JSON.parse(readFileSync(new URL('./memory-group-gold.json', import.meta.url), 'utf8')) as Record<'finished' | 'ended', Record<string, number[]>>;
interface Stored { input: { story: string; turn: number; run: number; retired: number[] } }
const stored: Stored[] = SOURCE === 'gold'
  ? LONG_SCRIPTS.flatMap((story) => gold.finished[story].map((j, n) => ({ input: { story, turn: gold.ended[story][n], run: 1, retired: [j] } })))
  : readFileSync(path.join(RUNS_DIR, SOURCE, 'records.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l) as Stored);
const header = SOURCE === 'gold' ? { model: 'hand labels', endpoint: 'none', runs: 1 }
  : JSON.parse(readFileSync(path.join(RUNS_DIR, SOURCE, 'run.json'), 'utf8')) as { model: string; endpoint: string; runs: number };

async function vectorsOf(texts: string[], role: 'document' | 'query'): Promise<Float32Array[]> {
  const dir = path.join(RUNS_DIR, 'memory-group-vectors');
  const file = path.join(dir, `${contentHash(`${EMBEDDING_MODEL_ID}\n${role === 'query' ? 'query\n' : ''}${texts.join('\n')}`)}.json`);
  if (existsSync(file)) return (JSON.parse(readFileSync(file, 'utf8')) as number[][]).map((v) => Float32Array.from(v));
  const vectors = await (await nodeTextEmbedder())(texts, role);
  mkdirSync(dir, { recursive: true });
  writeFileSync(file, JSON.stringify(vectors.map((v) => Array.from(v))));
  return vectors;
}

/** The turn numbers of the memories a request holds, word for word turns included. */
function listed(turns: BandTurn[], query: Float32Array, byKey: Map<string, Float32Array>, over: Set<number>, arm: ArmId): Set<number> {
  const rule = ARMS[arm];
  const scores = buildRelevanceScores(turns, query, byKey)!;
  if (typeof rule === 'number') for (const j of over) scores.set(`t${j}`, scores.get(`t${j}`)! * rule);
  const build = (memoryLimit: number, drop: Set<string> | null) => new Set(buildBandedHistory({
    turns, contextWindow: 1_000_000, promptTokens: 0, maxTokens: 1000, verbatimFloor: VERBATIM, recapPrompt: 'Recap', rehydrateCap: 0,
    milestoneDrop: drop, memoryLimit, memoryPriority: DEFAULT_MEMORY_PRIORITY, relevanceScores: scores, minorIds: minorMemories(turns, byKey),
  }).bandTurnIds.map((id) => Number(id.slice(1))));
  const gone = new Set([...over].map((j) => `t${j}`));
  const held = build(LIMIT, typeof rule === 'number' ? null : gone);
  if (rule === 'last' && held.size < LIMIT) for (const j of [...build(turns.length, null)].filter((x) => over.has(x)).sort((a, b) => b - a).slice(0, LIMIT - held.size)) held.add(j);
  for (let j = turns.length - VERBATIM; j < turns.length; j++) held.add(j);
  return held;
}

const run = openRun({
  probe: 'memory-group-rank', endpoint: header.endpoint, model: header.model, runs: header.runs, source: SOURCE, floor: FLOOR, limit: LIMIT,
  arms: arms.map((id) => ({ id, description: `A replaced memory: ${typeof ARMS[id] === 'number' ? `relevance x${ARMS[id]}` : id === 'last' ? 'takes only a free place' : 'removed'}` })),
  metrics: [
    { id: 'current', label: 'Current fact listed', explain: 'The list for the question holds a memory with the fact as it is now.', better: 'higher', primary: true },
    { id: 'finished', label: 'Finished memories listed', explain: 'Finished memories in the list for the question.', better: 'lower' },
  ],
  legend: [],
}, { prompts: {} });

const zero = () => Object.fromEntries(arms.map((a) => [a, 0])) as Record<ArmId, number>;
const facts = zero(), old = zero(), oldLate = zero(), pairOld = zero(), pairNew = zero(), pairAlone = zero(), size = zero(), changed = zero();
let factN = 0, oldN = 0, lateN = 0, pairN = 0, playN = 0;
for (const name of LONG_SCRIPTS) {
  const script = loadLongScript(name);
  const all = scriptTurns(script).slice(0, TURNS);
  const text = all.map((t) => t.summary!.trim());
  const docs = await vectorsOf(text, 'document');
  const questions = await vectorsOf(script.checks.map((c) => c.question), 'query');
  const actions = await vectorsOf(all.map((t) => t.action), 'query');
  const byKey = new Map(text.map((t, i) => [vectorKey(t), docs[i]]));
  const ended = new Map(gold.finished[name].map((j, n) => [j, gold.ended[name][n]]));
  for (let r = 1; r <= header.runs; r++) {
    const at = new Map<number, number>();
    for (const { input } of stored) if (input.story === name && input.run === r) for (const j of input.retired) if (SOURCE === 'gold' || cosineSimilarity(docs[j], docs[input.turn]) >= FLOOR) at.set(j, input.turn);
    const overAt = (turn: number) => new Set([...at].filter(([, i]) => i < turn).map(([j]) => j));
    const doneAt = (turn: number) => [...ended].filter(([, i]) => i < turn).map(([j]) => j);
    script.checks.forEach((check, q) => {
      for (const turn of check.ask.filter((t) => t <= TURNS)) {
        const holders = text.flatMap((t, j) => (j < turn && new RegExp(check.captured, 'i').test(t) ? [j] : []));
        if (!holders.length) continue;
        factN++;
        const turns = all.slice(0, turn);
        const stale = doneAt(turn).filter((j) => holders.includes(ended.get(j)!));
        pairN += stale.length;
        let base: Set<number> | null = null;
        for (const arm of arms) {
          const held = listed(turns, questions[q], byKey, overAt(turn), arm);
          base ??= held;
          const has = holders.some((j) => held.has(j));
          if (has) facts[arm]++;
          pairOld[arm] += stale.filter((j) => held.has(j)).length;
          pairNew[arm] += stale.filter((j) => held.has(ended.get(j)!)).length;
          const left = [...base].filter((j) => !held.has(j)), came = [...held].filter((j) => !base!.has(j));
          pairAlone[arm] += stale.filter((j) => held.has(j) && !held.has(ended.get(j)!)).length;
          run.write({
            case: `${name} ${check.key} ${turn} r${r}`, arm, input: { story: name, turn, kind: check.kind, holders },
            request: { messages: [{ role: 'user', content: check.question }] },
            output: `Current fact listed: ${has}\n\nLeft the list:\n${left.map((j) => `${j}. ${text[j]}`).join('\n') || 'none'}\n\nCame in:\n${came.map((j) => `${j}. ${text[j]}`).join('\n') || 'none'}`,
            metrics: { current: has ? 1 : 0, finished: doneAt(turn).filter((j) => held.has(j)).length }, evidence: [],
          });
        }
      }
    });
    for (let turn = PLAY_FROM; turn < TURNS; turn += 4) {
      const done = doneAt(turn), turns = all.slice(0, turn);
      playN++; oldN += done.length; if (turn >= 260) lateN += done.length;
      let base: Set<number> | null = null;
      for (const arm of arms) {
        const held = listed(turns, actions[turn], byKey, overAt(turn), arm);
        base ??= held;
        const n = done.filter((j) => held.has(j)).length;
        old[arm] += n; if (turn >= 260) oldLate[arm] += n;
        size[arm] += held.size; changed[arm] += [...base].filter((j) => !held.has(j)).length;
      }
    }
  }
}
const pc = (a: number, b: number) => `${a}/${b} (${(100 * a / b).toFixed(1)}%)`;
console.log(`run ${run.id} · verdicts ${SOURCE} · ${header.model} · floor ${FLOOR} · limit ${LIMIT}`);
for (const a of arms) {
  console.log(`${a.padEnd(8)} current facts listed ${pc(facts[a], factN)} (${(100 * (facts[a] - facts.today) / factN).toFixed(1)} pt)`
    + ` · finished listed in play ${pc(old[a], oldN)} (${(100 * (old[a] / old.today - 1)).toFixed(0)}%), from turn 260 ${pc(oldLate[a], lateN)}`
    + ` · asked about a replaced fact: old ${pc(pairOld[a], pairN)}, new ${pc(pairNew[a], pairN)}, old without new ${pc(pairAlone[a], pairN)} · list ${(size[a] / playN).toFixed(0)}, changed ${(changed[a] / playN).toFixed(1)}`);
}
