// Stat invention probe — how often does the Stats pass move a stat on a turn that moved none? It sends the shipped
// Stats prompt over labeled turns from stat-invention-cases.json, each with the request context it was played with.
//
// Paths are the request's forms. `confirm` is what a world with a Stats Script Tool sends: the function offered with no
// JSON schema, since a schema blocks the call, then the schema request when the first reply claims a change. `tool`
// lets that first reply stand. `schema` is what every other world sends. `bare` offers neither, to
// part the tool from the missing schema. A `tool` case is one whose world offers a function, and the `tool` and
// `confirm` paths run those cases alone. An unreadable reply, or a call, is always followed by the schema request.
//
// Variants are the wordings in stat-invention-wordings.ts; `current` is the source as it stands.
//
// Invented: idle turns with any move (`recorded` and `gold`), and gold moves no label allows. Caught: changed turns
// with any move, and gold cells moved the right way. Both directions count; a prompt that only quiets the pass fails.
//
// Usage: npx vite-node testing/baseline/harness/stat-invention-probe.cli.ts --
//          [--endpoint URL] [--model ID] [--runs 5] [--pool 4] [--paths tool,confirm,schema,bare] [--variants current]
//          [--shipped] [--only id,id] [--worlds emberwatch,vane] [--show]
// --shipped runs each case on the one path its world sends, `confirm` or `schema`, as one arm per variant.
import { readFileSync } from 'node:fs';
import { defaultStatUpdatesPrompt, defaultStatUpdatesUserPrompt } from '@/components/game/GamePrompts';
import { responseFormat, type ResponseSchema, type ResponseSchemaNode } from '@/lib/aiRequest/responseSchema';
import { statSchemaCap } from '@/lib/turnPipeline/turnPasses';
import type { GoldCells } from './entity-stats-score';
import { pairedDiff } from './focus-classifier-score';
import { openRun } from './runRecord.mjs';
import { gradeMoves, readMoves, type Grade, type Moves } from './stat-invention-score';
import { STAT_WORDINGS } from './stat-invention-wordings';

const args = process.argv.slice(2);
const argVal = (flag: string, fallback: string) => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : fallback;
};
const endpoint = argVal('--endpoint', 'https://api.lyonade.net/v1/chat/completions');
const model = argVal('--model', 'default');
const runs = Number(argVal('--runs', '5'));
const pool = Number(argVal('--pool', '4'));
const shipped = args.includes('--shipped');
type Path = 'tool' | 'confirm' | 'schema' | 'bare';
const paths: Array<Path | 'shipped'> = shipped ? ['shipped'] : argVal('--paths', 'tool,confirm').split(',') as Path[];
const variants = argVal('--variants', 'current').split(',');
const only = argVal('--only', '').split(',').filter(Boolean);
const worldsAsked = argVal('--worlds', '').split(',').filter(Boolean);

interface Case {
  id: string; source: 'recorded' | 'gold'; world: string; want: 'yes' | 'no' | 'either'; narration: string; context: string; tail?: string;
  owners: Record<string, string[]>; expect?: GoldCells; allow?: GoldCells; tool?: true;
  /** The turn does what the offered function records, so a call is right. */
  call?: true;
}
const file = JSON.parse(readFileSync('testing/baseline/stat-invention-cases.json', 'utf8')) as {
  worlds: Record<string, string>; tools: Record<string, object[]>; cases: Case[];
};
const cases = file.cases.filter((c) => (!only.length || only.includes(c.id)) && (!worldsAsked.length || worldsAsked.includes(c.world)) && (c.want !== 'either' || c.call));

const wordingOf = (variant: string) => {
  let pair = { system: defaultStatUpdatesPrompt, user: defaultStatUpdatesUserPrompt };
  if (variant === 'current') return pair;
  const wording = STAT_WORDINGS[variant];
  if (!wording) throw new Error(`No wording ${variant}.`);
  for (const { side, from, to } of wording.swaps ?? []) {
    const out = pair[side].replace(from, () => to);
    if (out === pair[side]) throw new Error(`Stat prompt drifted: ${from.slice(0, 60)} not found.`);
    pair = { ...pair, [side]: out };
  }
  return pair;
};
/** The template's chip runs: the world block, then the block of readings. */
const WORLD_CHIP = /<WORLD DESCRIPTION[^\n]*\n/;
const READING_CHIPS = /<STATS DESCRIPTION[\s\S]*<NOTES[^\n]*\n/;
const messagesFor = (c: Case, variant: string, path: Path) => {
  const { system, user } = wordingOf(variant);
  const rider = path !== 'schema' ? STAT_WORDINGS[variant]?.rider?.(c.owners) ?? '' : '';
  const place = STAT_WORDINGS[variant]?.place;
  return [
    { role: 'system', content: system.replace(WORLD_CHIP, () => file.worlds[c.world]).replace(READING_CHIPS, () => c.context) + (place === 'system' ? rider : '') + (c.tail ?? '') },
    { role: 'user', content: user.replace('<NARRATION>', () => c.narration) + (place ? '' : rider) },
  ];
};
const fixed = (properties: Record<string, ResponseSchemaNode>): ResponseSchemaNode => ({ type: 'object', additionalProperties: false, required: Object.keys(properties), properties });
const schemaFor = (c: Case): ResponseSchema => ({
  name: 'stat_changes',
  schema: fixed(Object.fromEntries(Object.entries(c.owners).map(([owner, stats]) =>
    [owner, fixed(Object.fromEntries(stats.flatMap((stat) => [[stat, { type: 'integer' }], [`${stat} max`, { type: 'integer' }]])))]))),
});

/** Whether a path's first request offers the world's function. */
const offers = (path: Path) => path === 'tool' || path === 'confirm';

interface Reply { text: string; called: boolean; promptTokens: number; ms: number }
async function send(c: Case, messages: object[], path: Path): Promise<Reply> {
  for (let attempt = 0; ; attempt++) {
    const t0 = performance.now();
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model, temperature: 0.2, reasoning_effort: 'none', stream: false, messages,
        max_tokens: statSchemaCap(Object.values(c.owners).flat().length, Object.keys(c.owners).length),
        ...(offers(path) && { tools: file.tools[c.world], tool_choice: 'auto' }),
        ...(path === 'schema' && { response_format: responseFormat(schemaFor(c)) }),
      }),
    });
    if (res.ok) {
      const body = await res.json() as { choices: Array<{ message: { content: string | null; tool_calls?: object[] } }>; usage?: { prompt_tokens: number } };
      const { content, tool_calls } = body.choices[0].message;
      return { text: content ?? '', called: !!tool_calls?.length, promptTokens: body.usage?.prompt_tokens ?? 0, ms: performance.now() - t0 };
    }
    if (res.status < 500 || attempt >= 2) throw new Error(`${res.status} ${await res.text()}`);
  }
}

// A wording that is a rider alone leaves the schema request as it was, so that arm runs once.
const arms = variants.flatMap((variant, i) => paths.filter((path) => path !== 'schema' || !i || STAT_WORDINGS[variant]?.swaps).map((path) => ({ id: paths.length === 1 ? variant : variants.length === 1 ? path : `${variant}-${path}`, variant, path })));
interface Row { arm: string; path: Path; c: Case; moves: Moves; grade: Grade; called: boolean; second: boolean; promptTokens: number; ms: number }
const rows: Row[] = [];
let failed = 0;
const record = openRun({
  probe: 'stat-invention', endpoint, model, runs, arms: arms.map(({ id }) => ({ id, label: id })),
  metrics: [
    { id: 'invented', label: 'Invented', explain: 'Stats the reply moved that the turn did not.', better: 'lower', primary: true },
    { id: 'caught', label: 'Caught', explain: 'Share of the real changes the reply recorded.', better: 'higher' },
    { id: 'ms', label: 'Time (ms)', explain: 'Time for the whole pass.', better: 'lower' },
  ],
}, { prompts: Object.fromEntries(variants.map((v) => [v, Object.values(wordingOf(v)).join('\n')])) });
const jobs = Array.from({ length: runs }, (_, run) => cases.flatMap((c) => arms.filter((a) => a.path === 'shipped' || !offers(a.path) || c.tool).map((arm) => ({ run, c, arm })))).flat();
console.log(`run ${record.id}\nmodel ${model} · ${cases.length} cases · runs ${runs} · ${jobs.length} requests`);

const caughtOf = (r: Pick<Row, 'c' | 'moves' | 'grade'>) => (r.c.expect ? r.grade.hits / r.grade.cells : Number(Object.keys(r.moves).length > 0));
const started = Date.now();
let next = 0;
await Promise.all(Array.from({ length: pool }, async () => {
  while (next < jobs.length) {
    const { run, c, arm } = jobs[next++];
    const path = arm.path === 'shipped' ? (c.tool ? 'confirm' : 'schema') : arm.path;
    const messages = messagesFor(c, arm.variant, path);
    try {
      const first = await send(c, messages, path);
      let moves = first.called ? null : readMoves(first.text, c.owners);
      const again = moves === null || (path === 'confirm' && Object.keys(moves).length) ? await send(c, messagesFor(c, arm.variant, 'schema'), 'schema') : undefined;
      if (again) moves = readMoves(again.text, c.owners);
      const row: Row = {
        arm: arm.id, path, c, moves: moves ?? {}, grade: gradeMoves(moves ?? {}, c.want, c.expect && { expect: c.expect, allow: c.allow ?? {} }),
        called: first.called, second: !!again, promptTokens: first.promptTokens + (again?.promptTokens ?? 0), ms: first.ms + (again?.ms ?? 0),
      };
      rows.push(row);
      record.write({
        case: `${c.id} r${run + 1}`, arm: arm.id, input: { case: c.id, world: c.world, want: c.want, path }, request: { messages },
        output: again ? `${first.text}\n\n[asked again]\n${again.text}` : first.text,
        metrics: { invented: row.grade.invented.length, ...(c.want === 'yes' && { caught: caughtOf(row) }), ms: Math.round(row.ms) },
        items: Object.entries(row.moves).map(([cell, change]) => ({ key: cell, status: `${change > 0 ? '+' : ''}${change}${row.grade.invented.includes(cell) ? ' invented' : ''}` })), evidence: [],
      });
      const bad = row.grade.invented.length || (c.want === 'yes' && caughtOf(row) < 1);
      console.log(`[${arm.id}] ${c.id} r${run + 1} ${c.want} ${JSON.stringify(row.moves)}${first.called ? ' CALLED' : ''}${again && !first.called ? ' UNREADABLE' : ''}${bad ? ' ✗' : ''}`);
      if (args.includes('--show')) console.log(`    ${first.text.replace(/\s+/g, ' ')}`);
    } catch (error) {
      failed++;
      console.log(`FAILED ${c.id} ${(error instanceof Error ? error.message : String(error)).slice(0, 200)}`);
    }
  }
}));

/** A move this big is a level written as a change: every labeled stat runs to about 100, and no labeled turn moves one this far. */
const OVERSIZED = 30;
const pct = (n: number, of: number) => (of ? `${((100 * n) / of).toFixed(1)}% (${n}/${of})` : 'n/a');
const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] ?? 0;
const GROUPS: Array<[string, (c: Case) => boolean]> = [['tool worlds', (c) => !!c.tool], ['other worlds', (c) => !c.tool && c.source === 'recorded'], ['gold', (c) => c.source === 'gold']];
for (const { id } of arms) {
  const mine = rows.filter((r) => r.arm === id);
  console.log(`\n=== ${id} · calls ${mine.filter((r) => r.called).length} · asked again ${mine.filter((r) => r.second).length}/${mine.length} · mean ${(mine.reduce((n, r) => n + r.promptTokens, 0) / mine.length).toFixed(0)} in, median ${median(mine.map((r) => r.ms)).toFixed(0)} ms`);
  for (const [label, inGroup] of GROUPS) {
    const of = mine.filter((r) => inGroup(r.c));
    if (!of.length) continue;
    const idle = of.filter((r) => r.c.want === 'no');
    const moved = of.filter((r) => r.c.want === 'yes');
    const cells = moved.filter((r) => r.c.expect);
    console.log(`  ${label.padEnd(12)} idle turns with an invented change ${pct(idle.filter((r) => r.grade.invented.length).length, idle.length)} · changed turns caught ${pct(moved.filter((r) => caughtOf(r) > 0).length, moved.length)}`
      + (cells.length ? ` · cells ${pct(cells.reduce((n, r) => n + r.grade.hits, 0), cells.reduce((n, r) => n + r.grade.cells, 0))} · extra moves on them ${cells.reduce((n, r) => n + r.grade.invented.length, 0)}` : ''));
  }
  const oversized = mine.filter((r) => Object.values(r.moves).some((change) => Math.abs(change) >= OVERSIZED));
  console.log(`  oversized    ${pct(oversized.length, mine.length)} replies move a stat by ${OVERSIZED} or more`);
  const offered = mine.filter((r) => offers(r.path));
  if (offered.length) console.log(`  tool calls   ${pct(offered.filter((r) => r.c.call && r.called).length, offered.filter((r) => r.c.call).length)} where the turn earns one · ${pct(offered.filter((r) => !r.c.call && r.called).length, offered.filter((r) => !r.c.call).length)} where it doesn't`);
  const tally = new Map<string, number>();
  for (const r of mine) for (const cell of r.grade.invented) tally.set(cell, (tally.get(cell) ?? 0) + 1);
  console.log(`  invented: ${[...tally].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([cell, n]) => `${cell} ${n}`).join(', ') || 'none'}`);
}
const share = (arm: string, c: Case, of: (r: Row) => number) => {
  const own = rows.filter((r) => r.arm === arm && r.c === c);
  return own.reduce((sum, r) => sum + of(r), 0) / own.length;
};
for (const other of arms.slice(1)) {
  for (const [want, label, of] of [['no', 'idle turns with an invented change', (r: Row) => Number(r.grade.invented.length > 0)], ['yes', 'changes caught', caughtOf]] as const) {
    const own = cases.filter((c) => c.want === want && [arms[0].id, other.id].every((arm) => rows.some((r) => r.arm === arm && r.c === c)));
    if (own.length < 2) continue;
    const { mean, low, high } = pairedDiff(own.map((c) => share(arms[0].id, c, of)), own.map((c) => share(other.id, c, of)));
    console.log(`\n${other.id} − ${arms[0].id} · ${label}: ${(100 * mean).toFixed(1)} points [${(100 * low).toFixed(1)}, ${(100 * high).toFixed(1)}] over ${own.length} cases`);
  }
}
console.log(`\nfailed ${failed} · duration ${((Date.now() - started) / 1000).toFixed(0)}s`);
