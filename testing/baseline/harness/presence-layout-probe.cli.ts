// Presence layout probe (ticket 08, Q43): scripted Emberwatch turns, bare narration, four arms — control
// (today's narration prompt), A (one block, a presence line per entry), C (blocks grouped by presence) and H (A with one Here value).
//   npm run probe:presence-layout -- --show <case>             prints every arm's system prompts and presences, no network
//   npm run probe:presence-layout -- --ab [--runs 8] [--only a,b] [--arms control,layout-h]   live narration per arm per case per run
//   npm run probe:presence-layout -- --blind <run dir> [--batches 6] [--seed n]   writes the blind presence-error batches
//   npm run probe:presence-layout -- --score <run dir>         joins the labels, reports the bar, stars an example per case and arm
//   --runs-root <dir>   where runs are written (default testing/baseline/runs)
//   --endpoint <base> --model <id>   narrate on another OpenAI-compatible endpoint (default: the cloud default model)
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { defaultSystemPrompt } from '@/components/game/GamePrompts';
import { HOSTED_ENDPOINT } from '@/contexts/settingsDefaults';
import type { ChatMessage } from '@/types';
import { LAYOUT_A_PRE, LAYOUT_C_GROUPS, LAYOUT_H_PRE, presenceLine, presenceRoster, type PersonPresence } from './presenceLayout';
import { CASES, caseRequest, caseScene, MAX_TOKENS, WORLD_FILE, type Case } from './presenceCases';
import {
  joinPresenceLabels, presenceTable, starExamples, PRESENCE_ERROR_KINDS, type PresenceLabel,
} from './presenceScore';
import { blindItems, mean } from './narrationAb';
import { openRun, RUNS_DIR } from './runRecord.mjs';
import { measureTokens } from '../viewer/runStore.mjs';
import { splitSections, textKey } from '../viewer/runLoader.mjs';

const argv = process.argv.slice(2).filter((a) => a !== '--');
const opt = (name: string) => (argv.includes(name) ? argv[argv.indexOf(name) + 1] : undefined);
const readJson = <T,>(file: string) => JSON.parse(readFileSync(file, 'utf8')) as T;
const RUNS = path.resolve(opt('--runs-root') ?? RUNS_DIR);
const ENDPOINT = (opt('--endpoint') ?? HOSTED_ENDPOINT).replace(/\/$/, '');
const MODEL = opt('--model') ?? 'default';

const ARMS = [
  { id: 'control', description: 'The narration prompt before Layout H: the four entity rosters' },
  { id: 'layout-a', description: 'One Entities block, a presence line on each entry' },
  { id: 'layout-c', description: 'One block per presence, the place and Movement tag on each entry' },
  { id: 'layout-h', description: 'The shipped narration prompt: the Entities chip\'s roster scope with the presence field' },
] as const;
type ArmId = typeof ARMS[number]['id'];
// `--arms control,layout-h` narrates those arms alone.
const ARMS_RUN = ARMS.filter((a) => !opt('--arms') || opt('--arms')!.split(',').includes(a.id));

/** One arm's request for a case, with the presence each listed person got. */
function armRequest(c: Case, arm: ArmId) {
  const { system, people, history } = caseRequest(c, arm);
  const messages = [{ role: 'system', content: system }, ...history, { role: 'user', content: c.action }] as ChatMessage[];
  return { messages, people };
}

/** The scene's presence of each listed person: one state for every arm, so it says nothing about the arm. */
const stateLines = (people: readonly PersonPresence[]) => people.map((p) => `${p.name}: ${presenceLine(p)}`);

/** Each listed person's scene presence and why they are listed, marked where the request holds no entry for them. */
const presenceItems = (people: readonly PersonPresence[], system: string) => people.map((p) => ({
  key: `e:${p.name}`,
  status: [presenceLine(p), ...p.reasons, ...(system.includes(`**${p.name}**`) ? [] : ['not in prompt'])].join(' · '),
}));

const METRICS = [
  { id: 'presenceErrors', label: 'Presence errors', explain: 'Blind-labeled: an Elsewhere or Away person arrives, a here person is placed elsewhere, a Strict person walks over or follows, a where-is answer contradicts the state.', better: 'lower', primary: true },
  { id: 'promptTokens', label: 'Prompt tokens', explain: 'The request on the cloud default model: each section measured as the viewer measures it, summed.', better: 'lower' },
  { id: 'endpointPromptTokens', label: 'Endpoint tokens', explain: 'Prompt tokens the endpoint reported for the narration call.', better: 'lower' },
];

function header(mode: string, extra: Record<string, unknown>) {
  return {
    probe: 'presence-layout', mode, endpoint: `${ENDPOINT}/chat/completions`, world: WORLD_FILE,
    arms: ARMS_RUN, metrics: METRICS, legend: [],
    cases: CASES.map((c) => ({ id: c.id, rule: c.rule })),
    settings: { 'narration': 'bare, no planning', 'max tokens': String(MAX_TOKENS), 'mention key': 'Names over the action and the last narration' },
    ...extra,
  };
}
const PROMPTS = { narration: defaultSystemPrompt, layoutA: LAYOUT_A_PRE, layoutH: LAYOUT_H_PRE, layoutC: LAYOUT_C_GROUPS.map((g) => g.pre).join('\n') };

type Message = { role: string; content: string };
type PendingRecord = {
  case: string; arm: ArmId; input: { case: string; rule: string; action: string; run: number; state: string[] };
  request: { messages: Message[]; max_tokens: number }; output: string;
  metrics: Record<string, number | null>; items: { key: string; status: string }[]; evidence: unknown[];
  presenceErrors?: unknown[];
};

async function fillTokens(dir: string, records: PendingRecord[]) {
  const texts = new Set<string>();
  for (const r of records) for (const s of splitSections(r.request.messages)) if (s.text) texts.add(s.text);
  const file = path.join(dir, 'tokens.json');
  const before = existsSync(file) ? readJson<{ baseline: number | null; counts: Record<string, number> }>(file) : null;
  const { cache, failed } = await measureTokens([...texts], before);
  writeFileSync(file, `${JSON.stringify(cache)}\n`);
  if (failed) console.log(`  ${failed} texts could not be measured; their records carry no token count`);
  for (const r of records) {
    const counts = splitSections(r.request.messages).map((s) => (s.text ? cache.counts[textKey(s.text)] : 0));
    r.metrics.promptTokens = counts.some((n) => n == null) ? null : counts.reduce((a, b) => a + (b ?? 0), 0);
  }
}

async function narrate(messages: readonly ChatMessage[]): Promise<{ text: string; promptTokens: number | null }> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(`${ENDPOINT}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: MODEL, messages, max_tokens: MAX_TOKENS, stream: false, reasoning_effort: 'none' }),
      signal: AbortSignal.timeout(180_000),
    }).catch((e: unknown) => (e instanceof Error ? e : new Error(String(e))));
    if (!(res instanceof Error) && res.ok) {
      const body = await res.json() as { choices?: { message?: { content?: string | null } }[]; usage?: { prompt_tokens?: number } };
      return { text: body.choices?.[0]?.message?.content ?? '', promptTokens: body.usage?.prompt_tokens ?? null };
    }
    if (attempt >= 3) throw new Error(`narration failed: ${res instanceof Error ? res.message : `${res.status} ${await res.text()}`}`);
    await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)));
  }
}

const casesPicked = () => {
  const only = opt('--only')?.split(',');
  return only ? CASES.filter((c) => only.includes(c.id)) : CASES;
};

async function ab() {
  const runs = Number(opt('--runs') ?? 8);
  const cases = casesPicked();
  const served = await fetch(`${ENDPOINT}/models`).then((r) => r.json() as Promise<{ data?: { root?: string }[] }>).catch(() => null);
  const run = openRun(header('ab', { model: MODEL === 'default' ? `default (${served?.data?.[0]?.root ?? 'build unknown'})` : MODEL, runs }), { prompts: PROMPTS, root: RUNS });
  console.log(`run ${run.id}`);
  const built = cases.map((c) => ({ c, arms: ARMS_RUN.map(({ id }) => ({ arm: id, ...armRequest(c, id) })) }));
  // Arms of one case and run go out together, so drift during the batch lands on every arm.
  const queue = Array.from({ length: runs }, (_, r) => built.map((job) => ({ job, r: r + 1 }))).flat();
  const records: PendingRecord[] = [];
  let next = 0;
  let done = 0;
  const started = Date.now();
  const worker = async () => {
    while (next < queue.length) {
      const { job, r } = queue[next++];
      const outs = await Promise.all(job.arms.map(async (a) => ({ ...a, ...(await narrate(a.messages)) })));
      for (const { arm, messages, people, text, promptTokens } of outs) {
        records.push({
          case: `${job.c.id} r${r}`, arm,
          input: { case: job.c.id, rule: job.c.rule, action: job.c.action, run: r, state: stateLines(people) },
          request: { messages: messages as Message[], max_tokens: MAX_TOKENS }, output: text,
          metrics: { endpointPromptTokens: promptTokens, presenceErrors: null },
          items: presenceItems(people, String(messages[0].content)),
          evidence: [],
        });
      }
      if (++done % 6 === 0) console.log(`${done}/${queue.length} case runs narrated`);
    }
  };
  await Promise.all(Array.from({ length: 4 }, worker));
  records.sort((a, b) => a.case.localeCompare(b.case, 'en', { numeric: true }) || a.arm.localeCompare(b.arm));
  await fillTokens(run.dir, records);
  for (const r of records) run.write(r);
  for (const { id } of ARMS_RUN) console.log(`${id}: mean prompt tokens ${Math.round(mean(records.filter((r) => r.arm === id).map((r) => r.metrics.promptTokens)) ?? 0)}`);
  console.log(`duration ${((Date.now() - started) / 1000).toFixed(0)}s`);
  console.log(`next: npm run probe:presence-layout -- --blind ${run.dir}`);
}

const readRecords = (dir: string) => readFileSync(path.join(dir, 'records.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as PendingRecord);

function blind(dir: string) {
  const out = path.join(dir, 'blind');
  if (existsSync(out)) throw new Error(`${out} exists; blind batches are written once`);
  mkdirSync(out);
  const records = readRecords(dir);
  const caseOf = new Map(CASES.map((c) => [c.id, c]));
  const entries = records.map((r) => {
    const c = caseOf.get(r.input.case);
    if (!c) throw new Error(`record ${r.case} names no case`);
    // Every arm's state is the scene's own presence, so labelers see one state per case whatever the arm.
    const people = presenceRoster(caseScene(c), { action: c.action, narration: c.prior.narration });
    const strict = Object.entries(c.movement ?? {}).filter(([, s]) => s.strict).map(([n]) => n);
    return {
      key: { case: r.case, arm: r.arm },
      text: {
        state: stateLines(people), strict, location: c.at,
        previous: c.prior.narration, action: c.action, narration: r.output,
      },
    };
  });
  const items = blindItems(entries, Number(opt('--seed') ?? 20261211));
  const batches = Number(opt('--batches') ?? 6);
  const per = Math.ceil(items.length / batches);
  for (let b = 0; b * per < items.length; b++) {
    writeFileSync(path.join(out, `batch-${String(b + 1).padStart(2, '0')}.json`), `${JSON.stringify(items.slice(b * per, (b + 1) * per).map((x) => x.item), null, 2)}\n`);
  }
  writeFileSync(path.join(dir, 'blind-key.json'), `${JSON.stringify(Object.fromEntries(items.map((x) => [x.item.id, x.key])), null, 2)}\n`);
  console.log(`wrote ${items.length} narrations in ${Math.ceil(items.length / per)} batches to ${out}; labels go to ${out}/labels-NN.json`);
  console.log(`error kinds: ${PRESENCE_ERROR_KINDS.join(', ')}`);
}

function score(dir: string) {
  const key = readJson<Record<string, { case: string; arm: ArmId }>>(path.join(dir, 'blind-key.json'));
  const files = readdirSync(path.join(dir, 'blind')).filter((f) => /^labels-\d+\.json$/.test(f));
  const labels = joinPresenceLabels(Object.keys(key), files.flatMap((f) => readJson<PresenceLabel[]>(path.join(dir, 'blind', f))));
  const errorsOf = new Map(Object.entries(key).map(([id, k]) => [`${k.case}|${k.arm}`, labels.get(id) ?? []]));
  const records = readRecords(dir).map((r) => {
    const errors = errorsOf.get(`${r.case}|${r.arm}`) ?? [];
    return { ...r, metrics: { ...r.metrics, presenceErrors: errors.length }, presenceErrors: errors };
  });
  writeFileSync(path.join(dir, 'records.jsonl'), records.map((r) => JSON.stringify(r)).join('\n') + '\n');
  const report = presenceTable(records.map((r) => ({ case: r.input.case, arm: r.arm, run: r.input.run, errors: r.presenceErrors, promptTokens: r.metrics.promptTokens ?? null })));
  const stars = starExamples(records.map((r) => ({ case: r.input.case, record: r.case, arm: r.arm, run: r.input.run, errors: r.presenceErrors })));
  writeFileSync(path.join(dir, 'stars.json'), `${JSON.stringify(stars, null, 2)}\n`);
  writeFileSync(path.join(dir, 'report.json'), `${JSON.stringify(report, null, 2)}\n`);
  console.table(report.arms);
  console.table(report.byCase);
  console.table(report.byKind);
  console.table(report.bar);
  console.log(`${stars.length} starred examples in ${path.join(dir, 'stars.json')}`);
}

function show(id: string) {
  const c = CASES.find((x) => x.id === id);
  if (!c) throw new Error(`no case ${id}; cases: ${CASES.map((x) => x.id).join(', ')}`);
  for (const { id: arm } of ARMS) {
    const { messages, people } = armRequest(c, arm);
    console.log(`\n===== ${arm} =====`);
    if (arm === 'control') console.log(stateLines(people).join('\n'));
    console.log(String(messages[0].content));
  }
}

if (opt('--show')) show(opt('--show')!);
else if (argv.includes('--ab')) await ab();
else if (opt('--blind')) blind(opt('--blind')!);
else if (opt('--score')) score(opt('--score')!);
else throw new Error('pass --show <case>, --ab, --blind <run dir> or --score <run dir>');
