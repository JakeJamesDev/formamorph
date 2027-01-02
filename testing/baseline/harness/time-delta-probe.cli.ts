// Time-delta probe: does the clock pass ('timePassed') land the story clock where the scene ends?
//
// Each case in ../time-delta-cases.json (or --cases ../time-delta-short-cases.json, the dialogue set) is an
// (action, narration) pair with a start hour and a ground-truth range in hours. `anchor-` cases run until a time
// of day, so their right answer depends on the start hour. time-delta-sleep-cases.json holds the hard ones: a night's
// sleep, falling asleep, naps, and a time of day someone only says.
// time-delta-aimed-cases.json aims at two known faults of the 31B: falling asleep, and a spoken time of day.
// time-delta-mixed-cases.json holds longer scenes by an author who saw no prompt: hours of activity, then sleep,
// broken nights, journeys, and ordinary turns.
//
// Arms, dispatched together per run so model drift lands on both:
//   shipped  the in-batch control: the clock prompt and parser at --ref (default: the commit before anchors),
//            over the same user message
//   schema   the app's own request with its response schema, built by the real pass record, scored by the
//            real parser and anchor math
//   text     the schema request's text fallback, scored the same way
//
// Usage: npx vite-node testing/baseline/harness/time-delta-probe.cli.ts --
//          [--endpoint URL] [--model ID] [--runs 12] [--cases time-delta-short-cases.json] [--only id,id]
//          [--arms schema,text] [--parallel 1] [--ref <sha>] [--show]
// Each reply is a record in runs/time-delta/<time>/.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { transform } from 'esbuild';
import { defaultTimePassedPrompt, defaultTimePassedUserPrompt } from '@/components/game/GamePrompts';
import { CLOCK_TEXT_FORMAT, FLAT_HOURS_PER_TURN, readingHours, type ClockReading } from '@/lib/gameClock';
import { responseFormat, type ResponseFormat } from '@/lib/aiRequest/responseSchema';
import { PROMPT_SAMPLER_PINS } from '@/lib/promptSamplers';
import { TURN_PASSES } from '@/lib/turnPipeline/turnPasses';
import { emptyTurnMaterial } from '@/lib/turnPipeline/turnPlan';
import { testInput, TEST_PROMPTS } from '@/lib/turnPipeline/turnTestInputs';
import type { ChatMessage } from '@/types';
import { openRun } from './runRecord.mjs';
import { SENT_PROMPTS } from './sent-prompts';

const args = process.argv.slice(2);
const argVal = (flag: string, fallback: string) => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : fallback;
};
const endpoint = argVal('--endpoint', 'https://api.lyonade.net/v1/chat/completions');
const model = argVal('--model', 'default');
const runs = Number(argVal('--runs', '12'));
const casesFile = argVal('--cases', 'time-delta-cases.json');
const only = argVal('--only', '');
const ref = argVal('--ref', '8b9ea6e4e');
const parallel = Number(argVal('--parallel', '1'));
const armIds = argVal('--arms', 'shipped,schema,text').split(',');
const show = args.includes('--show');

interface Case { id: string; start: number; action: string; narration: string; min: number; max: number }
const cases = (JSON.parse(readFileSync(path.resolve('testing/baseline', casesFile), 'utf8')) as Case[])
  .filter((c) => !only || only.split(',').includes(c.id));

// The control: the clock prompt and parser as they stood at `ref`.
const atRef = (file: string) => execFileSync('git', ['show', `${ref}:${file}`], { encoding: 'utf8', maxBuffer: 1 << 26 });
const promptAtRef = (source: string, name: string): string => {
  const at = source.indexOf(`${name} = \``);
  if (at === -1) throw new Error(`${ref} has no ${name}`);
  const from = source.indexOf('`', at) + 1;
  return source.slice(from, source.indexOf('`;', from)).replaceAll('\\\n', '');
};
const refPrompts = atRef('src/components/game/GamePrompts.ts');
const SHIPPED_SYSTEM = promptAtRef(refPrompts, 'defaultTimePassedPrompt');
if (promptAtRef(refPrompts, 'defaultTimePassedUserPrompt') !== defaultTimePassedUserPrompt.replaceAll('\\\n', '')) {
  throw new Error(`the clock user prompt changed since ${ref}: the control would not share the text arm's user message`);
}
const { code } = await transform(atRef('src/lib/gameClock.ts'), { loader: 'ts', format: 'esm' });
const refClock = await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`) as {
  parseTimeDelta: (reply: string) => number | null;
};

const clockPass = TURN_PASSES.find((p) => p.id === 'timePassed');
if (!clockPass) throw new Error('no clock pass');
const input = testInput({ prompts: { ...TEST_PROMPTS, timePassed: defaultTimePassedPrompt, timePassedUser: SENT_PROMPTS.timePassedUserPrompt } }, { aiClock: true });
const requestFor = (c: Case) => clockPass.buildRequest(input, {
  ...emptyTurnMaterial({ action: c.action, effectiveAction: c.action, turnId: 'probe', baseCtx: {}, destinations: [] }),
  narration: c.narration,
});
const fallbackFor = (c: Case) => {
  const fallback = requestFor(c).textFallback;
  if (!fallback?.systemPrompt || !fallback.messages || !fallback.maxTokens) throw new Error('the clock request has no text fallback');
  return { systemPrompt: fallback.systemPrompt, messages: fallback.messages, maxTokens: fallback.maxTokens };
};
const schemaOf = (c: Case) => {
  const schema = requestFor(c).responseSchema;
  if (!schema) throw new Error('the clock request has no response schema');
  return responseFormat(schema);
};

/** Day 2 at the case's start hour, on a calendar that opens at midnight. */
const CALENDAR = { startHour: 0 };
const startOf = (c: Case) => 24 + c.start;

interface Arm {
  name: string; system: (c: Case) => string; messages: (c: Case) => ChatMessage[]; cap: (c: Case) => number;
  format?: (c: Case) => ResponseFormat; hours: (raw: string, c: Case) => number | null;
}
const appHours = (raw: string, c: Case) => {
  const reading = clockPass.parseResponse(raw, emptyTurnMaterial({ action: '', effectiveAction: '', turnId: 'probe', baseCtx: {}, destinations: [] })) as ClockReading | null;
  return reading && readingHours(reading, startOf(c), CALENDAR);
};
const ALL_ARMS: Arm[] = [
  {
    name: 'shipped',
    system: () => SHIPPED_SYSTEM,
    messages: (c) => fallbackFor(c).messages.map((m) => ({ ...m, content: m.content.replace(`\n\n${CLOCK_TEXT_FORMAT}`, '') })),
    cap: (c) => fallbackFor(c).maxTokens,
    hours: (raw) => refClock.parseTimeDelta(raw),
  },
  {
    name: 'schema',
    system: (c) => requestFor(c).systemPrompt,
    messages: (c) => requestFor(c).messages,
    cap: (c) => requestFor(c).maxTokens,
    format: schemaOf,
    hours: appHours,
  },
  {
    name: 'text',
    system: (c) => fallbackFor(c).systemPrompt,
    messages: (c) => fallbackFor(c).messages,
    cap: (c) => fallbackFor(c).maxTokens,
    hours: appHours,
  },
];
const ARMS = armIds.map((id) => {
  const arm = ALL_ARMS.find((a) => a.name === id);
  if (!arm) throw new Error(`no arm ${id}`);
  return arm;
});

if (show) {
  for (const arm of ARMS) {
    console.log(`--- ${arm.name}\n${arm.system(cases[0])}\n\n${arm.messages(cases[0]).map((m) => m.content).join('\n')}\n`);
    if (arm.format) console.log(`${JSON.stringify(arm.format(cases[0]))}\n`);
  }
  process.exit(0);
}

const pins = PROMPT_SAMPLER_PINS.timePassed ?? {};
async function post(system: string, messages: ChatMessage[], maxTokens: number, format?: ResponseFormat, attempt = 1): Promise<string> {
  const retry = async () => {
    await new Promise((done) => setTimeout(done, 2000 * attempt));
    return post(system, messages, maxTokens, format, attempt + 1);
  };
  let res: Response;
  try {
    res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model, max_tokens: maxTokens, temperature: pins.temperature ?? 0, reasoning_effort: 'none', stream: false,
        messages: [{ role: 'system', content: system }, ...messages],
        ...(format && { response_format: format }),
      }),
    });
  } catch (error) {
    // A dropped connection is the network, not the arm.
    if (attempt < 4) return retry();
    throw error;
  }
  if (res.status >= 500 && attempt < 4) return retry();
  if (!res.ok) throw new Error(`${res.status} ${(await res.text()).slice(0, 200)}`);
  const body = await res.json() as { choices: Array<{ message: { content: string | null } }> };
  return body.choices[0].message.content ?? '';
}

const fmt = (h: number) => (h >= 24 ? `${(h / 24).toFixed(1)}d` : h >= 1 ? `${h.toFixed(1)}h` : `${Math.round(h * 60)}m`);
const inRange = (h: number | null, c: Case) => h !== null && h >= c.min && h <= c.max;
const pct = (n: number, d: number) => `${Math.round((n / Math.max(1, d)) * 100)}%`;
const run = openRun({
  probe: 'time-delta', description: `Story time per turn, ${casesFile}`, endpoint, model, runs,
  arms: ARMS.map(({ name }) => ({ id: name, label: name })),
  metrics: [
    { id: 'right', label: 'Right', explain: 'The hours fall in the range the scene allows.', better: 'higher', primary: true },
    { id: 'hours', label: 'Hours', explain: 'Story hours the reply costs at the start hour of the case.' },
    { id: 'unreadable', label: 'Unreadable', explain: 'The reply has no reading, so the turn costs the flat hour.', better: 'lower' },
  ],
  settings: { cases: casesFile },
}, { prompts: { timePassed: defaultTimePassedPrompt } });

type Row = { arm: string; c: Case; n: number; hours: number | null; raw: string };
const rows: Row[] = [];
console.log(`run ${run.id} · arms ${armIds.join(', ')}${armIds.includes('shipped') ? ` · control at ${ref}` : ''} · ${casesFile} · ${cases.length} cases · model ${model} · runs ${runs}\n`);
const started = Date.now();
const jobs = cases.flatMap((c) => Array.from({ length: runs }, (_, n) => ({ c, n })));
let next = 0;
await Promise.all(Array.from({ length: parallel }, async () => {
  while (next < jobs.length) {
    const { c, n } = jobs[next++];
    // One round's arms go out together, so model drift lands on all of them.
    await Promise.all(ARMS.map(async (arm) => {
      const system = arm.system(c);
      const messages = arm.messages(c);
      const raw = await post(system, messages, arm.cap(c), arm.format?.(c));
      const hours = arm.hours(raw, c);
      rows.push({ arm: arm.name, c, n, hours, raw });
      run.write({
        case: `${c.id} r${n + 1}`, arm: arm.name, input: { case: c.id, start: c.start, min: c.min, max: c.max },
        request: { messages: [{ role: 'system', content: system }, ...messages], max_tokens: arm.cap(c) }, output: raw,
        metrics: { right: Number(inRange(hours, c)), hours, unreadable: Number(hours === null) }, evidence: [],
      });
    }));
  }
}));

for (const c of cases) {
  console.log(`${c.id.padEnd(16)} start ${String(c.start).padStart(2, '0')}:00  want ${fmt(c.min)}..${fmt(c.max)}`);
  for (const arm of ARMS) {
    const got = rows.filter((row) => row.arm === arm.name && row.c === c).sort((a, b) => a.n - b.n);
    const ok = got.filter((row) => inRange(row.hours, c)).length;
    const raws = ok === got.length ? '' : `  ${[...new Set(got.map((row) => row.raw.replace(/\s+/g, ' ').slice(0, 140)))].join(' | ')}`;
    console.log(`  ${ok === got.length ? 'OK  ' : ok === 0 ? 'MISS' : 'part'} ${arm.name.padEnd(8)} ${ok}/${got.length}  ${got.map((row) => (row.hours === null ? '??' : fmt(row.hours))).join(' ')}${raws}`);
  }
}

console.log('');
const tally = (picked: Row[]) => {
  const hit = picked.filter((row) => inRange(row.hours, row.c)).length;
  return `${pct(hit, picked.length)} (${hit}/${picked.length})`;
};
for (const arm of ARMS) {
  const mine = rows.filter((row) => row.arm === arm.name);
  const anchored = mine.filter((row) => row.c.id.startsWith('anchor-'));
  console.log(`${arm.name.padEnd(8)} in range ${tally(mine)}${anchored.length ? ` · anchored ${tally(anchored)} · unanchored ${tally(mine.filter((row) => !anchored.includes(row)))}` : ''} · unparseable ${pct(mine.filter((row) => row.hours === null).length, mine.length)}`);
}
const flatHits = cases.filter((c) => inRange(FLAT_HOURS_PER_TURN, c)).length;
console.log(`flat 1h  in range ${pct(flatHits, cases.length)} (${flatHits}/${cases.length} cases) · ${((Date.now() - started) / 1000).toFixed(0)}s`);
