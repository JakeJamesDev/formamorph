// Retrieval probe: plays a world through the real app on the cloud default endpoint, once per action script
// (names, roles), and scores each labeled turn as it finishes: which needed records the narration prompt held,
// and which a pre-turn lookup would have fetched. Records go to the probe viewer's run folder during the capture.
//   npm run probe:retrieval -- --world emberwatch [--turns 60] [--arms names,roles]
//   npm run probe:retrieval -- --rescore <run dir>      re-scores a run's capture log into a new run
//   npm run probe:retrieval -- --tally <run dir> [...]   per-kind counts summed over runs
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { chromium, type Page, type Route } from 'playwright';
import { defaultSummaryPrompt, defaultSystemPrompt } from '@/components/game/GamePrompts';
import { HOSTED_ENDPOINT } from '@/contexts/settingsDefaults';
import { selectionEmbedText } from '@/lib/contextSelection';
import type { Embedder } from '@/lib/embedder';
import { enterWorld, startDevServer } from './appDriver.mjs';
import { nodeTextEmbedder } from './help-node-embedder';
import { openRun } from './runRecord.mjs';
import {
  addToTally, evidenceOf, findSnippet, indexWorld, loreVectorKey, scoreTurn, snippetWords,
  type MeaningVectors, type Message, type RetrievalWorld, type ScoredItem, type Tally, type TurnNeed,
} from './retrievalScore';

const ROOT = process.cwd();
const CASES = path.join(ROOT, 'testing/baseline');
const LABELS_FILE = 'testing/baseline/retrieval-labels.json';
const CONTEXT_WINDOW = 8192;
const ARMS = [
  { id: 'names', description: 'Scripted actions name records outright' },
  { id: 'roles', description: 'The same actions with names swapped for role words and pronouns' },
];
type ArmId = 'names' | 'roles';
const isArmId = (a: string): a is ArmId => ARMS.some((x) => x.id === a);

const argv = process.argv.slice(2).filter((a) => a !== '--');
const opt = (name: string) => (argv.includes(name) ? argv[argv.indexOf(name) + 1] : undefined);
const readJson = <T,>(file: string) => JSON.parse(readFileSync(file, 'utf8')) as T;

type Scripts = Record<string, { world: string; names: (string | null)[]; roles: (string | null)[] }>;
const scripts = readJson<Scripts>(path.join(CASES, 'retrieval-scripts.json'));
const labels = readJson<Record<string, Record<string, TurnNeed>>>(path.join(CASES, 'retrieval-labels.json'));

/** One line of the capture log: a narration request and reply, a summary digest when it lands, or the moment a turn was scored. */
type CaptureLine =
  | { arm: ArmId; turn: number; type: 'narration'; action: string; messages: Message[]; params?: Record<string, unknown>; reply: string }
  | { arm: ArmId; turn: number; type: 'digest'; digest: string }
  | { arm: ArmId; turn: number; type: 'scored' };

const systemText = (messages: Message[]) => {
  const sys = messages.find((m) => m.role === 'system')?.content;
  return typeof sys === 'string' ? sys : '';
};
const isNarration = (messages: Message[]) => /^(You are the narrator|You write the next reply)/.test(systemText(messages));
const isSummary = (messages: Message[]) => systemText(messages).startsWith('You are recording what one turn');

/** A reply's text from a JSON body or an SSE stream. */
function replyText(body: string): string {
  try {
    const json = JSON.parse(body) as { choices?: { message?: { content?: string } }[] };
    return json.choices?.[0]?.message?.content ?? '';
  } catch { /* SSE */ }
  let text = '';
  for (const line of body.split('\n')) {
    if (!line.startsWith('data:') || line.includes('[DONE]')) continue;
    try {
      text += (JSON.parse(line.slice(5)) as { choices?: { delta?: { content?: string } }[] }).choices?.[0]?.delta?.content ?? '';
    } catch { /* partial frame */ }
  }
  return text;
}

/** The world's meaning-key vectors, built once per world. */
async function meaningFor(world: RetrievalWorld, embed: Embedder['embed']) {
  const index = [...indexWorld(world)];
  const recs = index.filter(([, v]) => v.kind !== 'd');
  const lore = index.filter(([, v]) => v.kind === 'd');
  const recVecs = await embed(recs.map(([, v]) => selectionEmbedText(v.record)), 'document');
  const { entryEmbedText } = await import('@/lib/semanticDictionary');
  const loreVecs = await embed(lore.map(([, v]) => entryEmbedText(v.record as Parameters<typeof entryEmbedText>[0])), 'document');
  return {
    records: recs.map(([key], i) => ({ key, vec: recVecs[i] })),
    lore: new Map(lore.map(([, v], i) => [loreVectorKey(v.record), loreVecs[i]])),
  };
}

const METRICS = [
  { id: 'covered', label: 'Covered', explain: 'Needed records the narration had or would have had: in prompt plus pre-fetched, over needed.', better: 'higher', primary: true },
  { id: 'inPrompt', label: 'In prompt', explain: 'Needed records the narration prompt already held.', better: 'higher' },
  { id: 'prefetched', label: 'Pre-fetched', explain: 'Needed records missing from the prompt that a pre-turn key fetched.', better: 'higher' },
  { id: 'missing', label: 'Missing', explain: 'Needed records neither in the prompt nor fetched by any key.', better: 'lower' },
  { id: 'noise', label: 'Noise', explain: 'Records a key fetched that the turn did not need and the prompt did not hold.', better: 'lower' },
  { id: 'needed', label: 'Needed', explain: 'Records the pre-registered labels say this turn needs.', better: 'none' },
];
const LEGEND = [
  { label: 'in prompt', explain: 'A needed record, where the request already holds it.', tone: 'good' },
  { label: 'pre-fetched', explain: 'A needed record missing from the prompt that a key fetched; marked on the text that fetched it.', tone: 'good' },
  { label: 'noise', explain: 'A fetched record the turn did not need; marked on the text that fetched it.', tone: 'neutral' },
];

/** Opens a run for `world` and returns a scorer that writes each labeled turn as it lands. */
async function openScoring(worldKey: string, header: Record<string, unknown>, embed: Embedder['embed']) {
  const world = readJson<RetrievalWorld>(path.join(ROOT, scripts[worldKey].world));
  // The endpoint serves `default` under a drifting build; its `root` names the build this run hit.
  const served = await fetch(`${HOSTED_ENDPOINT}/models`).then((r) => r.json() as Promise<{ data?: { root?: string }[] }>).catch(() => null);
  const run = openRun({
    probe: 'retrieval',
    model: `default (${served?.data?.[0]?.root ?? 'build unknown'})`,
    endpoint: `${HOSTED_ENDPOINT}/chat/completions`,
    // Each record's request carries the sampler fields the app sent for that narration.
    samplers: { reasoning_effort: 'none', contextWindow: CONTEXT_WINDOW },
    labels: LABELS_FILE,
    world: scripts[worldKey].world,
    arms: ARMS,
    metrics: METRICS,
    legend: LEGEND,
    ...header,
  }, { prompts: { narration: defaultSystemPrompt, summary: defaultSummaryPrompt } });
  const meaning = await meaningFor(world, embed);
  const tallies: Record<string, Tally> = {};
  const state: Record<string, { actions: Map<number, string>; narrations: Map<number, string>; digests: Map<number, string> }> = {};
  const capturePath = path.join(run.dir, 'capture.jsonl');
  const armState = (arm: ArmId) => (state[arm] ??= { actions: new Map(), narrations: new Map(), digests: new Map() });
  return {
    run,
    capturePath,
    tallies,
    /** Appends a line to the capture log and keeps its action, narration or digest for later turns. */
    take(line: CaptureLine) {
      appendFileSync(capturePath, `${JSON.stringify(line)}\n`);
      const s = armState(line.arm);
      if (line.type === 'digest') s.digests.set(line.turn, line.digest);
      if (line.type !== 'narration') return;
      s.actions.set(line.turn, line.action);
      s.narrations.set(line.turn, line.reply);
    },
    /** Scores a finished turn of `arm` when it is labeled, and marks the moment in the log so a rescore sees the same digests. */
    async score(arm: ArmId, turn: number, request: { messages: Message[] } & Record<string, unknown>, reply: string) {
      const need = labels[worldKey]?.[String(turn)];
      const s = armState(arm);
      const action = s.actions.get(turn);
      if (!need || !action) return;
      appendFileSync(capturePath, `${JSON.stringify({ arm, turn, type: 'scored' })}\n`);
      const { messages } = request;
      const [query] = await embed([action], 'query');
      const vectors: MeaningVectors = { query, ...meaning };
      const input = { turn, action, messages, actions: s.actions, narrations: s.narrations, digests: s.digests, meaning: vectors };
      const score = scoreTurn(world, need, input);
      addToTally((tallies[arm] ??= {}), score.items);
      run.write({
        case: `${worldKey}#${turn}`,
        arm,
        input: { action },
        request,
        output: reply,
        metrics: score.metrics,
        evidence: evidenceOf(score, input),
        items: score.items.map(({ key, status, via }: ScoredItem) => ({ key, status, via })),
      });
    },
  };
}

type Scoring = Awaited<ReturnType<typeof openScoring>>;

/** Plays one arm's script, logging every narration and digest and scoring each labeled turn as it goes idle. */
async function captureArm(page: Page, scoring: Scoring, worldKey: string, arm: ArmId, turns: number) {
  const script = scripts[worldKey][arm];
  let turn = 0;
  const actions: string[] = [];
  const pending = new Set<Promise<void>>();
  const lastNarration = new Map<number, { request: { messages: Message[] } & Record<string, unknown>; reply: string }>();

  await page.route('**/chat/completions', (route: Route) => {
    const p = (async () => {
      let body: { messages?: Message[] } & Record<string, unknown>;
      try { body = JSON.parse(route.request().postData() ?? ''); } catch { return route.continue(); }
      // Probes pin reasoning off, so native-reasoning drift never empties the reply.
      const sent = { ...body, reasoning_effort: 'none' };
      const response = await route.fetch({ postData: JSON.stringify(sent) });
      const text = await response.text();
      await route.fulfill({ response, body: text });
      const { messages = [], ...params } = sent;
      const at = turn;
      if (at > 0 && isNarration(messages)) {
        const reply = replyText(text);
        lastNarration.set(at, { request: { ...params, messages }, reply });
        scoring.take({ arm, turn: at, type: 'narration', action: actions[at - 1], messages, params, reply });
      } else if (isSummary(messages)) {
        // A digest lands for the turn whose action its request quotes, which may be an earlier one; the latest turn wins a repeated action.
        const user = messages.filter((m) => m.role === 'user').map((m) => String(m.content)).join('\n');
        const t = actions.findLastIndex((a) => user.includes(a.trim())) + 1;
        const digest = replyText(text).trim();
        if (t > 0 && digest) scoring.take({ arm, turn: t, type: 'digest', digest });
      }
    })();
    pending.add(p);
    return p.finally(() => pending.delete(p));
  });

  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
  type Hook = { __baseline: { getDebugTurns: () => { requests: { type: string; response?: string }[] }[]; runScript: (a: string[]) => Promise<void>; isTurnRunning: () => boolean; isGameStarted: () => boolean } };
  const waitIdle = async () => {
    for (let i = 0; i < 600; i++) {
      if (!(await page.evaluate(() => (window as unknown as Hook).__baseline.isTurnRunning())) && pending.size === 0) return;
      await sleep(500);
    }
    throw new Error('turn never went idle');
  };
  const firstChoice = async () => {
    const reply = await page.evaluate(() => (window as unknown as Hook).__baseline.getDebugTurns().at(-1)?.requests.find((r) => r.type === 'choices')?.response ?? null);
    for (const raw of reply?.split('\n') ?? []) {
      const line = raw.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').replace(/\*\*/g, '').trim();
      if (line.length > 8 && !/^continue\b/i.test(line) && !/^choices?:?$/i.test(line)) return line;
    }
    return null;
  };

  await sleep(20_000);
  if (!(await page.evaluate(() => (window as unknown as Hook).__baseline.isGameStarted()))) {
    await page.evaluate(() => (window as unknown as Hook).__baseline.runScript(['START GAME']));
  }
  await waitIdle();
  for (turn = 1; turn <= turns; turn++) {
    const action = script[turn - 1] ?? (await firstChoice()) ?? 'I look around and decide what to do next.';
    actions.push(action);
    const t0 = Date.now();
    await page.evaluate((a) => (window as unknown as Hook).__baseline.runScript([a]), action);
    await waitIdle();
    const narration = lastNarration.get(turn);
    if (narration) await scoring.score(arm, turn, narration.request, narration.reply);
    console.log(`${arm} turn ${turn}: ${Math.round((Date.now() - t0) / 1000)}s${narration ? '' : ' (no narration captured)'} | ${action.slice(0, 60)}`);
  }
}

function printTally(title: string, tallies: Record<string, Tally>) {
  console.log(title);
  for (const [arm, tally] of Object.entries(tallies)) {
    for (const [kind, row] of Object.entries(tally)) {
      const { needed, inPrompt, missing, noise, ...keys } = row;
      const recovered = Object.entries(keys).map(([k, n]) => `${k} ${n}`).join(', ') || 'none';
      console.log(`  ${arm.padEnd(6)} ${kind.padEnd(9)} needed ${needed} · in prompt ${inPrompt} · missing ${missing} → recovered: ${recovered} · noise ${noise}`);
    }
  }
}

/**
 * Re-reads a run's evidence: an in-prompt span holds its record's text (or the earlier turn's narration or digest), a
 * names span is one of the record's names, and no missing record has a span.
 */
function checkEvidence(runDir: string, worldKey: string) {
  const index = indexWorld(readJson<RetrievalWorld>(path.join(ROOT, scripts[worldKey].world)));
  const capture = readFileSync(path.join(runDir, 'capture.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as CaptureLine);
  const turnTexts = (arm: string, turn: number) => capture.filter((l) => l.arm === arm && l.turn === turn)
    .flatMap((l) => (l.type === 'narration' ? [l.reply] : l.type === 'digest' ? [l.digest] : []));
  let checked = 0;
  const bad: string[] = [];
  for (const line of readFileSync(path.join(runDir, 'records.jsonl'), 'utf8').split('\n').filter(Boolean)) {
    const record = JSON.parse(line) as { case: string; arm: string; request: { messages: Message[] }; items: ScoredItem[]; evidence: { key: string; message: number; start: number; end: number; label: string }[] };
    for (const e of record.evidence) {
      const content = record.request.messages[e.message]?.content;
      const span = [{ role: 'span', content: (typeof content === 'string' ? content : JSON.stringify(content)).slice(e.start, e.end) }];
      const item = record.items.find((i) => i.key === e.key);
      const r = index.get(e.key)?.record;
      const holds = (texts: (string | undefined)[]) => texts.some((x) => !!findSnippet(span, snippetWords(x)));
      checked++;
      const ok = !item || item.status === 'missing' ? false
        : item.status === 'in prompt' ? holds(e.key.startsWith('t:') ? turnTexts(record.arm, Number(e.key.slice(2))) : [r?.aiDescription, r?.aiSummary, r?.value])
        : item.via[0] === 'names' ? [r?.name, ...(r?.aliases ?? []), ...(r?.key ?? [])].some((n) => !!n && n.toLowerCase() === String(span[0].content).toLowerCase())
        : String(span[0].content).length > 0;
      if (!ok) bad.push(`${record.case} ${record.arm}: ${e.label} ${e.key} → "${String(span[0].content).slice(0, 60)}"`);
    }
  }
  console.log(`evidence spans checked: ${checked}, bad: ${bad.length}`);
  for (const b of bad.slice(0, 20)) console.log(`  ${b}`);
}

async function capture(worldKey: string) {
  if (!scripts[worldKey]) throw new Error(`--world must be one of ${Object.keys(scripts).join(', ')}`);
  const turns = Number(opt('--turns') ?? 60);
  const requested = (opt('--arms') ?? 'names,roles').split(',');
  const bad = requested.filter((a) => !isArmId(a));
  if (bad.length) throw new Error(`--arms takes ${ARMS.map((a) => a.id).join(', ')}; got ${bad.join(', ')}`);
  const arms = requested.filter(isArmId);
  const embed = await nodeTextEmbedder();
  const scoring = await openScoring(worldKey, { turns }, embed);
  console.log(`run ${scoring.run.id}`);
  const dev = await startDevServer(ROOT, 0);
  const browser = await chromium.launch();
  const seed = {
    FORMAMORPH_textEndpointPresets: JSON.stringify({
      activeId: 'harness',
      presets: [{ id: 'harness', name: 'Harness', values: { endpoint: HOSTED_ENDPOINT, apiToken: '', model: 'default', contextWindowOverride: CONTEXT_WINDOW } }],
    }),
    FORMAMORPH_engineIsPresetMigrated: '1',
    FORMAMORPH_firstRunStepSeen: '1',
    FORMAMORPH_thinkingMode: 'off',
    FORMAMORPH_choicesEnabled: 'true',
    FORMAMORPH_statUpdatesEnabled: 'true',
  };
  try {
    for (const arm of arms) {
      const context = await browser.newContext();
      await context.addInitScript((s) => { for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); }, seed);
      const page = await context.newPage();
      page.setDefaultTimeout(60_000);
      await page.goto(dev.baseUrl);
      await enterWorld(page, path.join(ROOT, scripts[worldKey].world), `${worldKey} ${arm}`);
      await captureArm(page, scoring, worldKey, arm, turns);
      await context.close();
    }
  } finally {
    await browser.close();
    dev.stop();
  }
  printTally(`${worldKey}:`, scoring.tallies);
  checkEvidence(scoring.run.dir, worldKey);
  console.log(`viewer: npm run probe-viewer, then open ${scoring.run.id}`);
}

async function rescore(sourceDir: string) {
  const source = readJson<{ world: string; turns?: number }>(path.join(sourceDir, 'run.json'));
  const worldKey = Object.keys(scripts).find((k) => scripts[k].world === source.world);
  if (!worldKey) throw new Error(`no script entry for ${source.world}`);
  const scoring = await openScoring(worldKey, { turns: source.turns, rescoredFrom: path.basename(sourceDir) }, await nodeTextEmbedder());
  const lines = readFileSync(path.join(sourceDir, 'capture.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as CaptureLine);
  // Replays the log in capture order and scores each turn at its `scored` line, so it sees the digests the live run saw.
  // A log without those lines scores a turn when its arm's next narration line arrives.
  const marked = lines.some((l) => l.type === 'scored');
  const last = new Map<string, Extract<CaptureLine, { type: 'narration' }>>();
  const scoreTurnOf = async (arm: ArmId, turn: number) => {
    const n = last.get(`${arm}#${turn}`);
    if (n) await scoring.score(arm, turn, { ...n.params, messages: n.messages }, n.reply);
  };
  let open: { arm: ArmId; turn: number } | null = null;
  for (const line of lines) {
    if (line.type === 'scored') { await scoreTurnOf(line.arm, line.turn); continue; }
    if (!marked && line.type === 'narration' && open && (open.arm !== line.arm || open.turn !== line.turn)) await scoreTurnOf(open.arm, open.turn);
    scoring.take(line);
    if (line.type === 'narration') { last.set(`${line.arm}#${line.turn}`, line); open = { arm: line.arm, turn: line.turn }; }
  }
  if (!marked && open) await scoreTurnOf(open.arm, open.turn);
  printTally(`${worldKey} (rescored):`, scoring.tallies);
  checkEvidence(scoring.run.dir, worldKey);
  console.log(`viewer: open ${scoring.run.id}`);
}

function tally(dirs: string[]) {
  const total: Record<string, Tally> = {};
  for (const dir of dirs) {
    for (const line of readFileSync(path.join(dir, 'records.jsonl'), 'utf8').split('\n').filter(Boolean)) {
      const record = JSON.parse(line) as { arm: string; items: ScoredItem[] };
      addToTally((total[record.arm] ??= {}), record.items.map((i) => ({ ...i, kind: i.key.slice(0, 1) as ScoredItem['kind'] })));
    }
  }
  printTally(`summed over ${dirs.length} runs:`, total);
}

const rescoreDir = opt('--rescore');
if (argv.includes('--tally')) {
  const dirs = argv.slice(argv.indexOf('--tally') + 1);
  const absent = dirs.filter((d) => !existsSync(path.join(d, 'records.jsonl')));
  if (absent.length) throw new Error(`no run at ${absent.join(', ')}`);
  tally(dirs);
}
else if (rescoreDir) await rescore(rescoreDir);
else await capture(opt('--world') ?? '');
