// Stat pick end-to-end probe — does the Stat Pick plus a stat pass narrowed to the picked stats land the same changes
// as today's full stat pass? Both arms run in one batch over stat-invention-cases.json (or --file), so the full arm is
// the in-batch control.
//
// `full` sends the shipped stat pass on the path its world sends: `confirm` for a world with a Stats Script Tool,
// `schema` otherwise. `picked` sends the shipped pick first (JSON list, no world text). An empty pick sends no stat pass;
// an unreadable one sends the full pass; any other sends the stat pass over the picked stats alone, on the same path.
// A case's readings are rendered markdown, so the picked arm drops each unpicked stat's line from them. Keys keep the
// numbering the full request gave them; the app renumbers a clash the narrowing removes.
//
// Exact: an idle turn moves nothing; a gold turn moves every gold cell the right way and nothing no label allows; any
// other changed turn moves something. Lost: a gold cell the full arm moved right in a run and the picked arm missed.
//
// Usage: npx vite-node testing/baseline/harness/stat-pick-e2e-probe.cli.ts --
//          [--endpoint URL] [--model ID] [--token T] [--runs 5] [--pool 4] [--file cases.json] [--only id,id]
//          [--worlds emberwatch,vane] [--show]
// --token sends the hosted route's bearer and its prompt type header, both calls as `statUpdates`.
import { readFileSync } from 'node:fs';
import { defaultStatUpdatesPrompt, defaultStatUpdatesUserPrompt } from '@/components/game/GamePrompts';
import { responseFormat, type ResponseSchema, type ResponseSchemaNode } from '@/lib/aiRequest/responseSchema';
import { statPickCap, statSchemaCap } from '@/lib/turnPipeline/turnPasses';
import { PROMPT_TYPE_HEADER } from '@/lib/hostedAi/hostedUrls';
import type { GoldCells } from './entity-stats-score';
import { pairedDiff } from './focus-classifier-score';
import { openRun } from './runRecord.mjs';
import { gradeMoves, isGoldOwner, readMoves, type Grade, type Moves } from './stat-invention-score';
import { pickFormat, pickSystemPrompt, pickUserPrompt, statIds } from './stat-pick-prompt';
import { readPick } from './stat-pick-score';

const args = process.argv.slice(2);
const argVal = (flag: string, fallback: string) => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : fallback;
};
const endpoint = argVal('--endpoint', 'https://api.lyonade.net/v1/chat/completions');
const model = argVal('--model', 'default');
const token = argVal('--token', process.env.PROBE_TOKEN ?? '');
const runs = Number(argVal('--runs', '5'));
const pool = Number(argVal('--pool', '4'));
const only = argVal('--only', '').split(',').filter(Boolean);
const worldsAsked = argVal('--worlds', '').split(',').filter(Boolean);

type Owners = Record<string, string[]>;
interface Case {
  id: string; source: 'recorded' | 'gold'; world: string; want: 'yes' | 'no' | 'either'; narration: string; context: string; tail?: string;
  owners: Owners; expect?: GoldCells; allow?: GoldCells; tool?: true; call?: true;
}
const file = JSON.parse(readFileSync(argVal('--file', 'testing/baseline/stat-invention-cases.json'), 'utf8')) as {
  worlds: Record<string, string>; tools?: Record<string, object[]>; cases: Case[];
};
const cases = file.cases.filter((c) => (!only.length || only.includes(c.id)) && (!worldsAsked.length || worldsAsked.includes(c.world)) && c.want !== 'either');

/** The rendered readings' owner sections. Global stats sit at the top level; every other stat sits under a `stats:` line. */
const SECTIONS: Record<string, 'global' | 'player' | 'inScene'> = { 'Global Stats': 'global', 'Player Character': 'player', 'In Scene': 'inScene' };
const STAT_LINE = /^(\s*)- \*\*(.+?):\*\*/;
const STATS_LINE = /^\s+- \*\*stats:\*\*\s*$/;

/** `context` with every stat line `keep` does not hold dropped, and a heading or `stats:` line left empty with it. */
function narrowReadings(context: string, keep: Owners): { text: string; dropped: number } {
  const out: string[] = [];
  let section: 'global' | 'player' | 'inScene' | undefined;
  let owner: string | undefined;
  let inStats = false;
  let dropped = 0;
  for (const line of context.split('\n')) {
    const heading = /^## (.+?)\s*$/.exec(line);
    const entity = /^- \*\*([^*]+)\*\*\s*$/.exec(line);
    const stat = STAT_LINE.exec(line);
    if (heading) {
      section = SECTIONS[heading[1]];
      owner = section === 'global' ? 'Global Stats' : section === 'player' ? 'Player Character' : undefined;
      inStats = false;
    } else if (entity && section && section !== 'global') {
      if (section === 'inScene') owner = entity[1];
      inStats = false;
    } else if (STATS_LINE.test(line)) {
      inStats = section === 'player' || section === 'inScene';
    } else if (stat && owner && (section === 'global' ? stat[1] === '' : inStats && stat[1].length >= 4)) {
      if (!keep[owner]?.includes(stat[2])) { dropped++; continue; }
    } else if (inStats && !/^\s{4,}/.test(line)) {
      inStats = false;
    }
    out.push(line);
  }
  const pruned = out.filter((line, i) => {
    const next = out[i + 1] ?? '';
    if (STATS_LINE.test(line)) return /^\s{4,}- \*\*/.test(next);
    if (line.trim() === '## Global Stats') return /^- \*\*/.test(next);
    return true;
  });
  return { text: pruned.join('\n'), dropped };
}

/** The picked stats as owners, in the request's order. */
const ownersOf = (owners: Owners, picks: readonly string[]): Owners => Object.fromEntries(
  Object.entries(owners).map(([owner, stats]) => [owner, stats.filter((stat) => picks.includes(`${owner}/${stat}`))]).filter(([, stats]) => stats.length),
);

const WORLD_CHIP = /<WORLD DESCRIPTION[^\n]*\n/;
const READING_CHIPS = /<STATS DESCRIPTION[\s\S]*<NOTES[^\n]*\n/;
const statMessages = (c: Case, context: string) => [
  { role: 'system', content: defaultStatUpdatesPrompt.replace(WORLD_CHIP, () => file.worlds[c.world]).replace(READING_CHIPS, () => context) + (c.tail ?? '') },
  { role: 'user', content: defaultStatUpdatesUserPrompt.replace('<NARRATION>', () => c.narration) },
];
const fixed = (properties: Record<string, ResponseSchemaNode>): ResponseSchemaNode => ({ type: 'object', additionalProperties: false, required: Object.keys(properties), properties });
const schemaFor = (owners: Owners): ResponseSchema => ({
  name: 'stat_changes',
  schema: fixed(Object.fromEntries(Object.entries(owners).map(([owner, stats]) =>
    [owner, fixed(Object.fromEntries(stats.flatMap((stat) => [[stat, { type: 'integer' }], [`${stat} max`, { type: 'integer' }]])))]))),
});

interface Reply { text: string; called: boolean; inTok: number; outTok: number }
async function send(body: object): Promise<Reply> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}`, [PROMPT_TYPE_HEADER]: 'statUpdates' }) },
      body: JSON.stringify({ model, temperature: 0.2, reasoning_effort: 'none', stream: false, ...body }),
    });
    if (res.ok) {
      const json = await res.json() as {
        choices: Array<{ message: { content: string | null; tool_calls?: object[] } }>; usage?: { prompt_tokens: number; completion_tokens: number };
      };
      const { content, tool_calls } = json.choices[0].message;
      return { text: content ?? '', called: !!tool_calls?.length, inTok: json.usage?.prompt_tokens ?? 0, outTok: json.usage?.completion_tokens ?? 0 };
    }
    if (res.status < 500 || attempt >= 2) throw new Error(`${res.status} ${await res.text()}`);
  }
}

/** The stat pass over `owners` and `context` on the path the case's world sends, as the app reads it. */
async function statPass(c: Case, owners: Owners, context: string): Promise<{ moves: Moves; replies: Reply[] }> {
  const messages = statMessages(c, context);
  const cap = statSchemaCap(Object.values(owners).flat().length, Object.keys(owners).length);
  const schema = { messages, max_tokens: cap, response_format: responseFormat(schemaFor(owners)) };
  if (!c.tool) {
    const reply = await send(schema);
    return { moves: readMoves(reply.text, owners) ?? {}, replies: [reply] };
  }
  const first = await send({ messages, max_tokens: cap, tools: file.tools?.[c.world], tool_choice: 'auto' });
  const read = first.called ? null : readMoves(first.text, owners);
  if (read && !Object.keys(read).length) return { moves: read, replies: [first] };
  const again = await send(schema);
  return { moves: readMoves(again.text, owners) ?? {}, replies: [first, again] };
}

type Arm = 'full' | 'picked';
interface Row {
  arm: Arm; run: number; c: Case; moves: Moves; grade: Grade; signWrong: number; exact: boolean; inTok: number; outTok: number;
  statCalled: boolean; statInTok: number; statOutTok: number;
}
const rows: Row[] = [];
let failed = 0;
let drift = 0;

/** Moved gold cells whose sign the label contradicts. */
const signErrors = (c: Case, moves: Moves) => Object.entries(moves).filter(([cell, change]) => {
  const at = cell.indexOf('/');
  const owner = cell.slice(0, at);
  const stat = cell.slice(at + 1);
  return Object.entries(c.expect ?? {}).some(([key, stats]) => isGoldOwner(key, owner) && stats[stat] && stats[stat] !== (change > 0 ? '+' : '-'));
}).length;

const exactOf = (c: Case, moves: Moves, grade: Grade) => {
  const moved = Object.keys(moves).length > 0;
  if (c.want === 'no') return !moved;
  if (c.expect) return grade.hits === grade.cells && !grade.invented.length;
  return moved;
};

// --dry checks the readings narrowing on every case, keeping each stat alone in turn, and sends nothing.
if (args.includes('--dry')) {
  let off = 0;
  for (const c of cases) {
    for (const id of statIds(c.owners)) {
      const { dropped } = narrowReadings(c.context, ownersOf(c.owners, [id]));
      if (dropped !== statIds(c.owners).length - 1) { off++; console.log(`DRIFT ${c.id} keep ${id}: dropped ${dropped}/${statIds(c.owners).length - 1}`); }
    }
  }
  console.log(`${cases.length} cases · drift ${off}`);
  process.exit(off ? 1 : 0);
}

const record = openRun({
  probe: 'stat-pick-e2e', endpoint, model, runs, arms: [{ id: 'full', label: 'full stat pass' }, { id: 'picked', label: 'pick + narrowed' }],
  metrics: [
    { id: 'exact', label: 'Exact', explain: 'The turn moved exactly what its label says.', better: 'higher', primary: true },
    { id: 'invented', label: 'Invented', explain: 'Moves no label allows.', better: 'lower' },
    { id: 'inTok', label: 'Input tokens', explain: 'Prompt tokens over every call the arm sent.', better: 'lower' },
  ],
}, { prompts: { full: defaultStatUpdatesPrompt, picked: pickSystemPrompt('list', '', '<READINGS>') } });

const jobs = Array.from({ length: runs }, (_, run) => cases.flatMap((c) => (['full', 'picked'] as const).map((arm) => ({ run, c, arm })))).flat();
console.log(`run ${record.id}\nmodel ${model} · ${cases.length} cases · runs ${runs} · ${jobs.length} jobs`);
const started = Date.now();
let next = 0;
await Promise.all(Array.from({ length: pool }, async () => {
  while (next < jobs.length) {
    const { run, c, arm } = jobs[next++];
    try {
      const calls: Reply[] = [];
      let moves: Moves = {};
      let statReplies: Reply[] = [];
      let note = '';
      if (arm === 'full') {
        ({ moves, replies: statReplies } = await statPass(c, c.owners, c.context));
      } else {
        const pick = await send({
          messages: [{ role: 'system', content: pickSystemPrompt('list', '', c.context, c.tail ?? '') }, { role: 'user', content: pickUserPrompt(c.narration) }],
          max_tokens: statPickCap(statIds(c.owners).length), response_format: pickFormat('list', c.owners),
        });
        calls.push(pick);
        const picks = readPick('list', pick.text, c.owners);
        note = picks === null ? ' UNREADABLE' : ` pick ${JSON.stringify(picks)}`;
        if (picks === null) ({ moves, replies: statReplies } = await statPass(c, c.owners, c.context));
        else if (picks.length) {
          const keep = ownersOf(c.owners, picks);
          const narrowed = narrowReadings(c.context, keep);
          const expected = statIds(c.owners).length - picks.length;
          if (narrowed.dropped !== expected) { drift++; note += ` DRIFT dropped ${narrowed.dropped}/${expected}`; }
          ({ moves, replies: statReplies } = await statPass(c, keep, narrowed.text));
        }
      }
      calls.push(...statReplies);
      const grade = gradeMoves(moves, c.want, c.expect && { expect: c.expect, allow: c.allow ?? {} });
      const row: Row = {
        arm, run, c, moves, grade, signWrong: signErrors(c, moves), exact: exactOf(c, moves, grade),
        inTok: calls.reduce((n, r) => n + r.inTok, 0), outTok: calls.reduce((n, r) => n + r.outTok, 0),
        statCalled: statReplies.length > 0, statInTok: statReplies.reduce((n, r) => n + r.inTok, 0), statOutTok: statReplies.reduce((n, r) => n + r.outTok, 0),
      };
      rows.push(row);
      record.write({
        case: `${c.id} r${run + 1}`, arm, input: { case: c.id, world: c.world, want: c.want }, request: {}, output: JSON.stringify(moves),
        metrics: { exact: Number(row.exact), invented: grade.invented.length, inTok: row.inTok },
        items: Object.entries(moves).map(([cell, change]) => ({ key: cell, status: `${change > 0 ? '+' : ''}${change}${grade.invented.includes(cell) ? ' invented' : ''}` })), evidence: [],
      });
      console.log(`[${arm}] ${c.id} r${run + 1} ${c.want} ${JSON.stringify(moves)}${note}${row.exact ? '' : ' ✗'}`);
      if (args.includes('--show')) console.log(`    ${calls.map((r) => r.text.replace(/\s+/g, ' ')).join(' | ')}`);
    } catch (error) {
      failed++;
      console.log(`FAILED ${c.id} ${arm} ${(error instanceof Error ? error.message : String(error)).slice(0, 200)}`);
    }
  }
}));

const pct = (n: number, of: number) => (of ? `${((100 * n) / of).toFixed(1)}% (${n}/${of})` : 'n/a');
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
for (const arm of ['full', 'picked'] as const) {
  const mine = rows.filter((r) => r.arm === arm);
  const gold = mine.filter((r) => r.c.expect);
  const stat = mine.filter((r) => r.statCalled);
  console.log(`\n=== ${arm}`);
  console.log(`  exact        ${pct(mine.filter((r) => r.exact).length, mine.length)} · idle ${pct(mine.filter((r) => r.c.want === 'no' && r.exact).length, mine.filter((r) => r.c.want === 'no').length)} · changed ${pct(mine.filter((r) => r.c.want === 'yes' && r.exact).length, mine.filter((r) => r.c.want === 'yes').length)}`);
  console.log(`  gold cells   ${pct(gold.reduce((n, r) => n + r.grade.hits, 0), gold.reduce((n, r) => n + r.grade.cells, 0))} · invented ${mine.reduce((n, r) => n + r.grade.invented.length, 0)} · sign errors ${mine.reduce((n, r) => n + r.signWrong, 0)}`);
  console.log(`  tokens/turn  in ${mean(mine.map((r) => r.inTok)).toFixed(0)} · out ${mean(mine.map((r) => r.outTok)).toFixed(0)} · stat calls ${pct(stat.length, mine.length)}, per call in ${mean(stat.map((r) => r.statInTok)).toFixed(0)} out ${mean(stat.map((r) => r.statOutTok)).toFixed(0)}`);
  for (const [label, inGroup] of [['entity owners', (c: Case) => Object.keys(c.owners).some((o) => o !== 'Global Stats' && o !== 'Player Character')], ['player stats', (c: Case) => 'Player Character' in c.owners], ['tool worlds', (c: Case) => !!c.tool]] as const) {
    const of = mine.filter((r) => inGroup(r.c));
    const cells = of.filter((r) => r.c.expect);
    if (of.length) console.log(`  ${label.padEnd(14)}exact ${pct(of.filter((r) => r.exact).length, of.length)} · gold cells ${pct(cells.reduce((n, r) => n + r.grade.hits, 0), cells.reduce((n, r) => n + r.grade.cells, 0))}`);
  }
}

// Gold cells the full arm moved right in a run and the picked arm missed in the same run.
const hitCells = (r: Row) => Object.entries(r.c.expect ?? {}).flatMap(([key, stats]) => Object.entries(stats).filter(([stat, sign]) =>
  Object.entries(r.moves).some(([cell, change]) => isGoldOwner(key, cell.slice(0, cell.indexOf('/'))) && cell.slice(cell.indexOf('/') + 1) === stat && (change > 0 ? '+' : '-') === sign)).map(([stat, sign]) => `${key}/${stat}${sign}`));
const lost = new Map<string, number>();
for (const full of rows.filter((r) => r.arm === 'full' && r.c.expect)) {
  const picked = rows.find((r) => r.arm === 'picked' && r.c === full.c && r.run === full.run);
  if (!picked) continue;
  const kept = new Set(hitCells(picked));
  for (const cell of hitCells(full)) if (!kept.has(cell)) lost.set(`${full.c.id} ${cell}`, (lost.get(`${full.c.id} ${cell}`) ?? 0) + 1);
}
console.log(`\nlost against full: ${[...lost].map(([cell, n]) => `${cell} ${n}/${runs}`).join(', ') || 'none'}`);
const share = (arm: Arm, c: Case) => mean(rows.filter((r) => r.arm === arm && r.c === c).map((r) => Number(r.exact)));
const paired = cases.filter((c) => (['full', 'picked'] as const).every((arm) => rows.some((r) => r.arm === arm && r.c === c)));
if (paired.length > 1) {
  const diff = pairedDiff(paired.map((c) => share('full', c)), paired.map((c) => share('picked', c)));
  console.log(`picked − full · exact: ${(100 * diff.mean).toFixed(1)} points [${(100 * diff.low).toFixed(1)}, ${(100 * diff.high).toFixed(1)}] over ${paired.length} cases`);
}
console.log(`\nfailed ${failed} · readings drift ${drift} · duration ${((Date.now() - started) / 1000).toFixed(0)}s`);
