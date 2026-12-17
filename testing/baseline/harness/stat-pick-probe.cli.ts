// Stat pick probe — can one call name the stats a turn moved, so the Stats pass sets amounts for those alone and an
// empty pick skips it? Offline: it sends the draft picker in stat-pick-prompt.ts over stat-invention-cases.json.
//
// Arms are the reply forms (stat-pick-prompt.ts). An empty pick skips the whole Stats pass, its Tool included, so the
// turns that earn a Tool call are scored on whether the pick lets them through. An unreadable reply lets every stat
// through, as a skip-on-doubt gate would.
//
// Skipped: idle turns with an empty pick (the saving). Let through: changed turns with any pick (a miss loses the
// change). Gold turns are graded per stat: cells picked, and picks no label allows.
//
// Usage: npx vite-node testing/baseline/harness/stat-pick-probe.cli.ts --
//          [--endpoint URL] [--model ID] [--runs 5] [--pool 4] [--forms list,flags,text] [--no-world]
//          [--only id,id] [--worlds emberwatch,vane] [--show]
import { readFileSync } from 'node:fs';
import type { GoldCells } from './entity-stats-score';
import { pairedDiff } from './focus-classifier-score';
import { openRun } from './runRecord.mjs';
import { pickFormat, pickSystemPrompt, pickUserPrompt, statIds, type PickForm } from './stat-pick-prompt';
import { gradePick, readPick, type PickGrade } from './stat-pick-score';

const args = process.argv.slice(2);
const argVal = (flag: string, fallback: string) => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : fallback;
};
const endpoint = argVal('--endpoint', 'https://api.lyonade.net/v1/chat/completions');
const model = argVal('--model', 'default');
const runs = Number(argVal('--runs', '5'));
const pool = Number(argVal('--pool', '4'));
const forms = argVal('--forms', 'list,flags,text').split(',') as PickForm[];
const withWorld = !args.includes('--no-world');
const only = argVal('--only', '').split(',').filter(Boolean);
const worldsAsked = argVal('--worlds', '').split(',').filter(Boolean);

interface Case {
  id: string; source: 'recorded' | 'gold'; world: string; want: 'yes' | 'no' | 'either'; narration: string; context: string; tail?: string;
  owners: Record<string, string[]>; expect?: GoldCells; allow?: GoldCells; tool?: true; call?: true;
}
const file = JSON.parse(readFileSync(argVal('--file', 'testing/baseline/stat-invention-cases.json'), 'utf8')) as { worlds: Record<string, string>; cases: Case[] };
const cases = file.cases.filter((c) => (!only.length || only.includes(c.id)) && (!worldsAsked.length || worldsAsked.includes(c.world)) && (c.want !== 'either' || c.call));

const messagesFor = (c: Case, form: PickForm) => [
  { role: 'system', content: pickSystemPrompt(form, withWorld ? file.worlds[c.world] : '', c.context, c.tail ?? '') },
  { role: 'user', content: pickUserPrompt(c.narration) },
];

interface Reply { text: string; promptTokens: number; ms: number }
async function send(c: Case, form: PickForm, messages: object[]): Promise<Reply> {
  const stats = statIds(c.owners).length;
  for (let attempt = 0; ; attempt++) {
    const t0 = performance.now();
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model, temperature: 0.2, reasoning_effort: 'none', stream: false, messages, max_tokens: 40 + 16 * stats,
        ...(pickFormat(form, c.owners) && { response_format: pickFormat(form, c.owners) }),
      }),
    });
    if (res.ok) {
      const body = await res.json() as { choices: Array<{ message: { content: string | null } }>; usage?: { prompt_tokens: number } };
      return { text: body.choices[0].message.content ?? '', promptTokens: body.usage?.prompt_tokens ?? 0, ms: performance.now() - t0 };
    }
    if (res.status < 500 || attempt >= 2) throw new Error(`${res.status} ${await res.text()}`);
  }
}

interface Row { form: PickForm; c: Case; picks: string[]; readable: boolean; grade: PickGrade; promptTokens: number; ms: number }
const rows: Row[] = [];
let failed = 0;
const record = openRun({
  probe: 'stat-pick', endpoint, model, runs, arms: forms.map((id) => ({ id, label: id })),
  metrics: [
    { id: 'invented', label: 'Invented', explain: 'Stats picked that the turn did not move.', better: 'lower', primary: true },
    { id: 'caught', label: 'Caught', explain: 'Share of the moved stats the pick named.', better: 'higher' },
    { id: 'ms', label: 'Time (ms)', explain: 'Time for the pick.', better: 'lower' },
  ],
}, { prompts: Object.fromEntries(forms.map((form) => [form, pickSystemPrompt(form, '<WORLD>', '<READINGS>')])) });
const jobs = Array.from({ length: runs }, (_, run) => cases.flatMap((c) => forms.map((form) => ({ run, c, form })))).flat();
console.log(`run ${record.id}\nmodel ${model} · ${cases.length} cases · runs ${runs} · ${jobs.length} requests · world ${withWorld ? 'on' : 'off'}`);

/** Gold turns: share of cells picked. Other changed turns: whether anything was picked. */
const caughtOf = (r: Row) => (r.c.expect ? r.grade.hits / r.grade.cells : Number(r.picks.length > 0));
const started = Date.now();
let next = 0;
await Promise.all(Array.from({ length: pool }, async () => {
  while (next < jobs.length) {
    const { run, c, form } = jobs[next++];
    const messages = messagesFor(c, form);
    try {
      const reply = await send(c, form, messages);
      const read = readPick(form, reply.text, c.owners);
      const picks = read ?? statIds(c.owners);
      const row: Row = {
        form, c, picks, readable: read !== null, promptTokens: reply.promptTokens, ms: reply.ms,
        grade: gradePick(picks, c.want, c.expect && { expect: c.expect, allow: c.allow ?? {} }),
      };
      rows.push(row);
      record.write({
        case: `${c.id} r${run + 1}`, arm: form, input: { case: c.id, world: c.world, want: c.want, call: !!c.call }, request: { messages },
        output: reply.text,
        metrics: { invented: row.grade.invented.length, ...(c.want === 'yes' && { caught: caughtOf(row) }), ms: Math.round(row.ms) },
        items: picks.map((id) => ({ key: id, status: row.grade.invented.includes(id) ? 'invented' : 'picked' })), evidence: [],
      });
      const bad = row.grade.invented.length || (c.want === 'yes' && caughtOf(row) < 1) || (c.call && !picks.length);
      console.log(`[${form}] ${c.id} r${run + 1} ${c.want}${c.call ? ' call' : ''} ${JSON.stringify(picks)}${read ? '' : ' UNREADABLE'}${bad ? ' ✗' : ''}`);
      if (args.includes('--show')) console.log(`    ${reply.text.replace(/\s+/g, ' ')}`);
    } catch (error) {
      failed++;
      console.log(`FAILED ${c.id} ${(error instanceof Error ? error.message : String(error)).slice(0, 200)}`);
    }
  }
}));

const pct = (n: number, of: number) => (of ? `${((100 * n) / of).toFixed(1)}% (${n}/${of})` : 'n/a');
const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] ?? 0;
const GROUPS: Array<[string, (c: Case) => boolean]> = [['tool worlds', (c) => !!c.tool], ['other worlds', (c) => !c.tool && c.source === 'recorded'], ['gold', (c) => c.source === 'gold']];
for (const form of forms) {
  const mine = rows.filter((r) => r.form === form);
  if (!mine.length) continue;
  console.log(`\n=== ${form} · unreadable ${pct(mine.filter((r) => !r.readable).length, mine.length)} · mean ${(mine.reduce((n, r) => n + r.promptTokens, 0) / mine.length).toFixed(0)} in, median ${median(mine.map((r) => r.ms)).toFixed(0)} ms`);
  const idleAll = mine.filter((r) => r.c.want === 'no');
  const movedAll = mine.filter((r) => r.c.want === 'yes');
  console.log(`  all          idle turns skipped ${pct(idleAll.filter((r) => !r.picks.length).length, idleAll.length)} · changed turns let through ${pct(movedAll.filter((r) => r.picks.length).length, movedAll.length)}`);
  for (const [label, inGroup] of GROUPS) {
    const of = mine.filter((r) => inGroup(r.c));
    if (!of.length) continue;
    const idle = of.filter((r) => r.c.want === 'no');
    const moved = of.filter((r) => r.c.want === 'yes');
    const cells = moved.filter((r) => r.c.expect);
    console.log(`  ${label.padEnd(12)} idle turns skipped ${pct(idle.filter((r) => !r.picks.length).length, idle.length)} · changed turns let through ${pct(moved.filter((r) => r.picks.length).length, moved.length)}`
      + (cells.length ? ` · cells picked ${pct(cells.reduce((n, r) => n + r.grade.hits, 0), cells.reduce((n, r) => n + r.grade.cells, 0))} · extra picks on them ${cells.reduce((n, r) => n + r.grade.invented.length, 0)}` : ''));
  }
  const calls = mine.filter((r) => r.c.call);
  if (calls.length) console.log(`  tool turns   let through ${pct(calls.filter((r) => r.picks.length).length, calls.length)}`);
  const picked = mine.filter((r) => r.picks.length && r.readable);
  console.log(`  pick size    mean ${(picked.reduce((n, r) => n + r.picks.length, 0) / (picked.length || 1)).toFixed(2)} stats when not empty, of ${(mine.reduce((n, r) => n + statIds(r.c.owners).length, 0) / mine.length).toFixed(1)} offered`);
  const tally = new Map<string, number>();
  for (const r of mine) for (const cell of r.grade.invented) tally.set(cell, (tally.get(cell) ?? 0) + 1);
  console.log(`  invented: ${[...tally].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([cell, n]) => `${cell} ${n}`).join(', ') || 'none'}`);
}
const share = (form: PickForm, c: Case, of: (r: Row) => number) => {
  const own = rows.filter((r) => r.form === form && r.c === c);
  return own.reduce((sum, r) => sum + of(r), 0) / own.length;
};
for (const other of forms.slice(1)) {
  for (const [want, label, of] of [['no', 'idle turns skipped', (r: Row) => Number(!r.picks.length)], ['yes', 'changes caught', caughtOf]] as const) {
    const own = cases.filter((c) => c.want === want && [forms[0], other].every((form) => rows.some((r) => r.form === form && r.c === c)));
    if (own.length < 2) continue;
    const { mean, low, high } = pairedDiff(own.map((c) => share(forms[0], c, of)), own.map((c) => share(other, c, of)));
    console.log(`\n${other} − ${forms[0]} · ${label}: ${(100 * mean).toFixed(1)} points [${(100 * low).toFixed(1)}, ${(100 * high).toFixed(1)}] over ${own.length} cases`);
  }
}
console.log(`\nfailed ${failed} · duration ${((Date.now() - started) / 1000).toFixed(0)}s`);
