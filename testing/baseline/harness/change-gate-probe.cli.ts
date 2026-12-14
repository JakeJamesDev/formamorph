// Change gate probe — can one short call say whether the Stats pass and the Inventory pass have anything to do, so
// an idle turn skips them? Offline: it reads labeled turns from change-gate-cases.json and never touches the game.
//
// Arms, interleaved by run: `verdict` answers yes or no per pass; `evidence` names the moment first, then answers;
// `balanced` adds that talk alone moves no stat, and that equipping a carried item is a change.
// Both directions count. Recall is the share of real changes the gate lets through, and a miss is a change the
// player loses. Skip is the share of idle turns it stops, and that is the saving. `recorded` cases are real turns,
// weighted back to the pool they were drawn from; `gold` cases come from the stat and item case files. Toss-up
// labels are printed and never scored. An unreadable reply lets every call through.
//
// `--lists` crosses each arm with what it reads about the stats: `meanings`, `names` alone, or `none`.
// `--second` crosses them with a second question whose answer is ignored: `items`, `scene`, `scene-first`, or `alone`
// for no second question. The report compares each arm with the first one of its wording, paired by case.
//
// Usage: npx vite-node testing/baseline/harness/change-gate-probe.cli.ts --
//          [--endpoint URL] [--model ID] [--runs 5] [--pool 4] [--arms verdict,evidence,balanced] [--lists meanings,names,none] [--second alone,items,scene,scene-first]
//          [--fields stats,items]
//          [--only id,id] [--show] [--cases FILE]
import { readFileSync } from 'node:fs';
import { responseFormat } from '@/lib/aiRequest/responseSchema';
import { gateSchema, gateSystemPrompt, gateUserPrompt, type GateArm, type SecondQuestion, type StatList } from './change-gate-prompt';
import { GATE_FIELDS, letsThrough, parseGateReply, tallyGate, type GateField, type Want } from './change-gate-score';
import { pairedDiff } from './focus-classifier-score';
import { openRun } from './runRecord.mjs';

const args = process.argv.slice(2);
const argVal = (flag: string, fallback: string) => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : fallback;
};
const endpoint = argVal('--endpoint', 'https://api.lyonade.net/v1/chat/completions');
const model = argVal('--model', 'default');
const runs = Number(argVal('--runs', '5'));
const pool = Number(argVal('--pool', '4'));
const lists = argVal('--lists', 'meanings').split(',') as StatList[];
const seconds = argVal('--second', 'alone').split(',') as SecondQuestion[];
interface Arm { id: string; wording: GateArm; list: StatList; second: SecondQuestion }
const arms = (argVal('--arms', 'verdict,evidence,balanced').split(',') as GateArm[]).flatMap((wording) => lists.flatMap((list) => seconds.map((second): Arm => (
  { id: [wording, ...(list === 'meanings' ? [] : [list]), ...(second === 'alone' ? [] : [second])].join('-'), wording, list, second }
))));
const fields = GATE_FIELDS.filter((field) => argVal('--fields', 'stats,items').split(',').includes(field));
const only = argVal('--only', '').split(',').filter(Boolean);

type Stratum = 'idle' | 'moved' | 'item';
interface Case {
  id: string; source: 'recorded' | 'gold'; stratum?: Stratum; action: string; narration: string; stats: string;
  want: { stats: Want; items?: Want }; recordedPass?: { stats: boolean; items?: boolean };
}
const file = JSON.parse(readFileSync(argVal('--cases', 'testing/baseline/change-gate-cases.json'), 'utf8')) as { pool: Record<Stratum, number>; cases: Case[] };
const cases = file.cases.filter((c) => (!only.length || only.includes(c.id)) && (c.source === 'recorded' || fields.some((field) => c.want[field] && c.want[field] !== 'either')));
const drawn = (stratum: Stratum) => file.cases.filter((c) => c.stratum === stratum).length;
/** How many pool turns one recorded case stands for. */
const weightOf = (c: Case) => (c.stratum ? file.pool[c.stratum] / drawn(c.stratum) : 1);
const askedOf = (c: Case) => fields.filter((field) => c.want[field]);

interface Reply { text: string; promptTokens: number; completionTokens: number; ms: number }
async function send(messages: object[], schema: ReturnType<typeof gateSchema>): Promise<Reply> {
  for (let attempt = 0; ; attempt++) {
    const t0 = performance.now();
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model, max_tokens: 160, temperature: 0, repetition_penalty: 1, repeat_penalty: 1, reasoning_effort: 'none', stream: false,
        response_format: responseFormat(schema), messages,
      }),
    });
    if (res.ok) {
      const body = await res.json() as { choices: Array<{ message: { content: string | null } }>; usage?: { prompt_tokens: number; completion_tokens: number } };
      return { text: body.choices[0].message.content ?? '', promptTokens: body.usage?.prompt_tokens ?? 0, completionTokens: body.usage?.completion_tokens ?? 0, ms: performance.now() - t0 };
    }
    if (res.status < 500 || attempt >= 2) throw new Error(`${res.status} ${await res.text()}`);
  }
}

interface Row { arm: string; c: Case; field: GateField; want: Want; runs: boolean }
const rows: Row[] = [];
const replies: Array<Reply & { arm: string; readable: boolean }> = [];
let failed = 0;

const record = openRun({
  probe: 'change-gate', endpoint, model, runs, arms: arms.map(({ id }) => ({ id, label: id })),
  metrics: [
    { id: 'right', label: 'Right', explain: 'Share of the scored answers that match the label.', better: 'higher', primary: true },
    { id: 'missed', label: 'Missed', explain: 'A real change the gate would have skipped.', better: 'lower' },
    { id: 'ms', label: 'Time (ms)', explain: 'Time for the whole reply.', better: 'lower' },
  ],
}, { prompts: Object.fromEntries(arms.map(({ id, wording, list, second }) => [id, gateSystemPrompt(wording, fields, list, second)])) });
const jobs = Array.from({ length: runs }, (_, run) => cases.flatMap((c) => arms.map((arm) => ({ run, c, ...arm })))).flat();
console.log(`run ${record.id}\nmodel ${model} · ${cases.length} cases · runs ${runs} · ${jobs.length} requests`);

const started = Date.now();
let next = 0;
await Promise.all(Array.from({ length: pool }, async () => {
  while (next < jobs.length) {
    const { run, c, id: arm, wording, list, second } = jobs[next++];
    const asked = askedOf(c);
    const messages = [{ role: 'system', content: gateSystemPrompt(wording, asked, list, second) }, { role: 'user', content: gateUserPrompt(c, list) }];
    try {
      const reply = await send(messages, gateSchema(wording, asked, second));
      const answer = parseGateReply(reply.text, asked);
      replies.push({ ...reply, arm, readable: answer !== null });
      const mine = asked.map((field): Row => ({ arm, c, field, want: c.want[field] as Want, runs: letsThrough(answer, field) }));
      rows.push(...mine);
      const scored = mine.filter((r) => r.want !== 'either');
      record.write({
        case: `${c.id} r${run + 1}`, arm, input: { case: c.id, want: c.want }, request: { messages }, output: reply.text,
        metrics: {
          ...(scored.length && { right: scored.filter((r) => r.runs === (r.want === 'yes')).length / scored.length, missed: scored.filter((r) => r.want === 'yes' && !r.runs).length }),
          ms: Math.round(reply.ms),
        },
        items: mine.map((r) => ({ key: r.field, status: `want ${r.want}, ${r.runs ? 'runs' : 'skips'}` })), evidence: [],
      });
      const bad = scored.filter((r) => r.runs !== (r.want === 'yes'));
      console.log(`[${arm}] ${c.id} r${run + 1} ${mine.map((r) => `${r.field} ${r.want}/${r.runs ? 'runs' : 'skips'}`).join(' · ')}${bad.length ? ' ✗' : ''}${answer ? '' : ' UNREADABLE'}`);
      if (args.includes('--show')) console.log(`    ${reply.text.replace(/\s+/g, ' ')}`);
    } catch (error) {
      failed++;
      console.log(`FAILED ${c.id} ${(error instanceof Error ? error.message : String(error)).slice(0, 200)}`);
    }
  }
}));

const pct = (n: number, of: number) => (of ? `${((100 * n) / of).toFixed(1)}%` : 'n/a');
const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] ?? 0;
for (const { id: arm } of arms) {
  const mine = replies.filter((r) => r.arm === arm);
  console.log(`\n=== ${arm} · unreadable ${mine.filter((r) => !r.readable).length}/${mine.length} · median ${median(mine.map((r) => r.promptTokens))} in, ${median(mine.map((r) => r.completionTokens))} out, ${median(mine.map((r) => r.ms)).toFixed(0)} ms`);
  for (const field of fields) {
    const of = rows.filter((r) => r.arm === arm && r.field === field);
    for (const source of ['gold', 'recorded'] as const) {
      const t = tallyGate(of.filter((r) => r.c.source === source));
      console.log(`  ${field} ${source.padEnd(8)} recall ${pct(t.caught, t.changed)} (${t.caught}/${t.changed}) · skips idle ${pct(t.skipped, t.idle)} (${t.skipped}/${t.idle})`);
    }
    const real = of.filter((r) => r.c.source === 'recorded');
    const total = real.reduce((sum, r) => sum + weightOf(r.c), 0);
    console.log(`  ${field} pool     skips ${pct(real.filter((r) => !r.runs).reduce((sum, r) => sum + weightOf(r.c), 0), total)} of all turns, weighted`);
    for (const c of cases) {
      const own = of.filter((r) => r.c === c);
      const wrong = own.filter((r) => r.want !== 'either' && r.runs !== (r.want === 'yes'));
      if (wrong.length) console.log(`    ${wrong[0].want === 'yes' ? 'MISSED ' : 'ran idle'} ${c.id} ${wrong.length}/${own.length}`);
    }
  }
}
/** Each scored case's share of right answers under one arm. */
const rightShare = (arm: string, field: GateField, c: Case) => {
  const own = rows.filter((r) => r.arm === arm && r.field === field && r.c === c);
  return own.filter((r) => r.runs === (r.want === 'yes')).length / own.length;
};
for (const base of arms.filter((arm, i) => arms.findIndex((other) => other.wording === arm.wording) === i)) {
  for (const other of arms.filter((arm) => arm.wording === base.wording && arm !== base)) {
    for (const field of fields) {
      for (const [want, label] of [['yes', 'changes caught'], ['no', 'idle turns skipped']] as const) {
        const own = cases.filter((c) => c.want[field] === want && [base, other].every((arm) => rows.some((r) => r.arm === arm.id && r.field === field && r.c === c)));
        const { mean, low, high } = pairedDiff(own.map((c) => rightShare(base.id, field, c)), own.map((c) => rightShare(other.id, field, c)));
        console.log(`\n${other.id} − ${base.id} · ${field} ${label}: ${(100 * mean).toFixed(1)} points [${(100 * low).toFixed(1)}, ${(100 * high).toFixed(1)}] over ${own.length} cases`);
      }
    }
  }
}
console.log(`\nfailed ${failed} · duration ${((Date.now() - started) / 1000).toFixed(0)}s`);
