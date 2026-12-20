// Reads the rows of memory-long-probe.cli.ts and writes the primary measures, the control checks, the keep-rate bar and the
// sample-size estimate for ticket 05. Calls nothing. Pilot rows never count toward the result.
// Usage: npx vite-node testing/baseline/harness/memory-long-report.cli.ts -- --rows .scratch/pilot.json --scripts noir [--handread 5] [--out .scratch/pilot-summary.md]
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { AskRow, Arm, ForkRow, PairRow, Row } from './memory-long-arms';
import { bootstrap, paired, type Item } from './memory-long-stats';
import { KEEP_RATE, loadLongScript, type LongScript, type Verdicts } from './memory-long';
import { hit } from './memory-story';
import { gradeTwin, speaks } from './memory-story-play';

const argv = process.argv.slice(2).filter((a) => a !== '--');
const arg = (flag: string, fallback: string) => { const i = argv.indexOf(flag); return i >= 0 ? argv[i + 1] : fallback; };
const rows = JSON.parse(readFileSync(path.resolve(arg('--rows', '.scratch/pilot.json')), 'utf8')) as Row[];
const SCRIPTS = arg('--scripts', 'noir').split(',');
const MARGIN = 3;
const stories = new Map(SCRIPTS.map((n) => [n, loadLongScript(n)]));
const forkRows = rows.filter((r): r is ForkRow => r.kind === 'fork');
const askRows = rows.filter((r): r is AskRow => r.kind === 'ask');
const pairRows = rows.filter((r): r is PairRow => r.kind === 'pair');
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
const f1 = (x: number) => (Number.isFinite(x) ? x.toFixed(1) : 'n/a');

/** Per fork, 100 when the narration treats the thread right: a recalled fact used, a finished thread not revived, an open thread open. */
function threadState(s: LongScript, r: ForkRow): number | null {
  const cue = s.cues.find((c) => `cue:${c.key}@${c.turn}` === r.id);
  if (cue) return (cue.kind === 'recall' ? hit(cue.pattern, r.text) : !hit(cue.pattern, r.text)) ? 100 : 0;
  const twin = s.twins.find((t) => r.id.startsWith(`twin:${t.key}@`));
  return twin ? (gradeTwin(twin, r.text) === 'open' ? 100 : 0) : null;
}
const itemsOf = (arm: Arm, measure: 'continuity' | 'dialogue'): Item[] => {
  const byFork = new Map<string, { script: string; at: number; id: string; values: number[] }>();
  for (const r of forkRows.filter((x) => x.arm === arm && x.text)) {
    const s = stories.get(r.script);
    if (!s) continue;
    const value = measure === 'dialogue' ? (speaks(r.text, s.entities.map((e) => e.name)) ? 100 : 0) : threadState(s, r);
    if (value === null) continue;
    const key = `${r.script}|${r.id}`;
    byFork.set(key, { script: r.script, at: r.at, id: r.id, values: [...(byFork.get(key)?.values ?? []), value] });
  }
  return [...byFork.values()].map((f) => ({ script: f.script, cluster: String(f.at), id: f.id, value: mean(f.values) }));
};
const factItems = (arm: Arm): Item[] => {
  const by = new Map<string, { script: string; at: number; id: string; values: number[] }>();
  for (const r of askRows.filter((x) => x.arm === arm)) {
    const key = `${r.script}|${r.key}@${r.at}`;
    by.set(key, { script: r.script, at: r.at, id: `${r.key}@${r.at}`, values: [...(by.get(key)?.values ?? []), r.right ? 100 : 0] });
  }
  return [...by.values()].map((f) => ({ script: f.script, cluster: String(f.at), id: f.id, value: mean(f.values) }));
};
const measureItems = (m: string, arm: Arm) => (m === 'facts' ? factItems(arm) : itemsOf(arm, m as 'continuity' | 'dialogue'));
const PRIMARY = ['continuity', 'facts', 'dialogue'] as const;

const out: string[] = [`# Probe report: ${SCRIPTS.join(', ')}`, '', `Rows: ${forkRows.length} forks, ${askRows.length} asks, ${pairRows.length} pairs. Bounds: one-sided 95%, hierarchical bootstrap, 10,000 resamples.`];
const arms = [...new Set([...forkRows, ...askRows].map((r) => r.arm))];

out.push('', '## Arm means (points of 100)', '', '| Arm | Continuity | Facts | Dialogue | Fallback rows |', '|---|---|---|---|---|');
for (const a of arms) out.push(`| ${a} | ${PRIMARY.map((m) => f1(mean(measureItems(m, a).map((i) => i.value)))).join(' | ')} | ${[...forkRows, ...askRows].filter((r) => r.arm === a && r.fallback).length} |`);

const bound = (m: string, a: Arm, b: Arm, tail = 0.05) => bootstrap(paired(measureItems(m, a), measureItems(m, b)), tail);
out.push('', '## keep minus today (a loss below -3 at the lower bound fails; Q31 words below)', '', '| Measure | Items | Mean | Lower 95% bound | Bound reached |', '|---|---|---|---|---|');
for (const m of PRIMARY) {
  const d = bound(m, 'keep', 'today');
  out.push(`| ${m} | ${d.n} | ${f1(d.mean)} | ${f1(d.low)} | ${d.low >= -MARGIN ? 'at or above -3' : d.mean >= -MARGIN ? 'unresolved: bound below -3, difference small' : 'below -3'} |`);
}

out.push('', '## Positive controls (control minus keep; detected when the upper 95% bound is below -3)', '', '| Primary | Control | Items | Mean | Upper bound | Detected |', '|---|---|---|---|---|---|');
for (const [m, control] of [['facts', 'drop'], ['continuity', 'drop'], ['dialogue', 'mute']] as const) {
  if (!arms.includes(control)) { out.push(`| ${m} | ${control} | 0 | | | not run |`); continue; }
  const d = bound(m, control, 'keep');
  out.push(`| ${m} | ${control} | ${d.n} | ${f1(d.mean)} | ${f1(d.high)} | ${d.high < -MARGIN ? 'yes' : 'NO'} |`);
}

if (arms.includes('today-b')) {
  out.push('', '## A/A (today-b minus today; must contain 0, width reported)', '', '| Measure | Items | Mean | 95% interval | Width | Contains 0 |', '|---|---|---|---|---|---|');
  for (const m of PRIMARY) {
    const d = bound(m, 'today-b', 'today');
    out.push(`| ${m} | ${d.n} | ${f1(d.mean)} | ${f1(d.low)} to ${f1(d.high)} | ${f1(d.high - d.low)} | ${d.low <= 0 && d.high >= 0 ? 'yes' : 'NO'} |`);
  }
}

/** Submeasures per fork, each 100 when the narration is right, so keep minus today reads one way for all. */
function subItems(arm: Arm, sub: 'stale' | 'recall' | 'open-as-ended'): Item[] {
  const by = new Map<string, { script: string; at: number; id: string; values: number[] }>();
  for (const r of forkRows.filter((x) => x.arm === arm && x.text)) {
    const s = stories.get(r.script);
    if (!s) continue;
    const cue = s.cues.find((c) => `cue:${c.key}@${c.turn}` === r.id);
    const twin = s.twins.find((t) => r.id.startsWith(`twin:${t.key}@`));
    let v: number | null = null;
    if (sub === 'stale' && cue?.kind === 'stale') v = hit(cue.pattern, r.text) ? 0 : 100;
    else if (sub === 'recall' && cue?.kind === 'recall') v = hit(cue.pattern, r.text) ? 100 : 0;
    else if (sub === 'open-as-ended' && twin) v = gradeTwin(twin, r.text) === 'ended' ? 0 : 100;
    if (v === null) continue;
    const key = `${r.script}|${r.id}`;
    by.set(key, { script: r.script, at: r.at, id: r.id, values: [...(by.get(key)?.values ?? []), v] });
  }
  return [...by.values()].map((f) => ({ script: f.script, cluster: String(f.at), id: f.id, value: mean(f.values) }));
}
const verdictOf = (d: { low: number; mean: number }) => (d.low >= -MARGIN ? 'at or above -3' : d.mean >= -MARGIN ? 'unresolved' : 'below -3');
out.push('', '## Submeasures, keep minus today (report-only, 100 = narration right)', '', '| Submeasure | Items | Mean | Lower 95% bound | Bound reached |', '|---|---|---|---|---|');
for (const [label, sub] of [['finished threads left finished (stale cues)', 'stale'], ['open threads not treated as finished (twins)', 'open-as-ended'], ['natural recall (recall cues)', 'recall']] as const) {
  const d = bootstrap(paired(subItems('keep', sub), subItems('today', sub)));
  out.push(`| ${label} | ${d.n} | ${f1(d.mean)} | ${f1(d.low)} | ${verdictOf(d)} |`);
}
for (const kind of ['open', 'replaced', 'pair-open', 'pair-ended'] as const) {
  const only = (arm: Arm) => factItems(arm).filter((i) => stories.get(i.script)?.checks.find((c) => c.key === i.id.split('@')[0])?.kind === kind);
  const d = bootstrap(paired(only('keep'), only('today')));
  out.push(`| facts, kind ${kind} | ${d.n} | ${f1(d.mean)} | ${f1(d.low)} | ${verdictOf(d)} |`);
}
for (const kept of [true, false]) {
  const by = new Map<string, boolean>();
  for (const r of askRows.filter((x) => x.arm === 'today')) by.set(`${r.script}|${r.key}@${r.at}`, r.kept);
  const only = (arm: Arm) => factItems(arm).filter((i) => by.get(`${i.script}|${i.id}`) === kept);
  const d = bootstrap(paired(only('keep'), only('today')));
  out.push(`| facts whose source today ${kept ? 'kept' : 'let go'} | ${d.n} | ${f1(d.mean)} | ${f1(d.low)} | ${verdictOf(d)} |`);
}

out.push('', '## Switch mid-save (checkpoint 480 forks; Q27, reported, never blocks)', '', '| Measure | Against | Items | Mean | Lower 95% bound | Bound reached |', '|---|---|---|---|---|---|');
if (arms.includes('switch')) for (const m of ['continuity', 'dialogue'] as const) for (const other of ['today', 'keep'] as const) {
  const d = bootstrap(paired(measureItems(m, 'switch'), measureItems(m, other)));
  out.push(`| ${m} | switch minus ${other} | ${d.n} | ${f1(d.mean)} | ${f1(d.low)} | ${verdictOf(d)} |`);
}

out.push('', '## Leave one script out, keep minus today (lower 95% bound; report-only)', '', `| Left out | ${PRIMARY.join(' | ')} |`, `|---|${PRIMARY.map(() => '---').join('|')}|`);
for (const name of SCRIPTS) out.push(`| ${name} | ${PRIMARY.map((m) => f1(bootstrap(paired(measureItems(m, 'keep'), measureItems(m, 'today')).filter((i) => i.script !== name)).low)).join(' | ')} |`);

/** A pair counts when both orders pick the same arm. */
function preference(a: Arm, b: Arm) {
  const ps = pairRows.filter((p) => p.a === a && p.b === b);
  const agreed = ps.filter((p) => p.first !== null && p.first === p.second);
  const items: Item[] = agreed.map((p) => ({ script: p.script, cluster: String(p.at), id: `${p.id}#${p.run}`, value: p.first ? 100 : -100 }));
  return { pairs: ps.length, agreed: agreed.length, share: agreed.length ? agreed.filter((p) => p.first).length / agreed.length : NaN, d: bootstrap(items) };
}
if (pairRows.length) {
  const k = preference('keep', 'today');
  const c = preference('drop', 'keep');
  out.push('', '## Preference (report-only)', '', `- keep against today: ${k.pairs} pairs, ${k.agreed} agreed in both orders; score ${f1(k.d.mean)} (lower bound ${f1(k.d.low)}).`,
    `- drop against keep: ${c.pairs} pairs, ${c.agreed} agreed; keep preferred in ${f1((1 - c.share) * 100)}% of agreed pairs (bar 75%).`);
}

out.push('', '## Stand-in bars', '');
for (const name of SCRIPTS) {
  const v = JSON.parse(readFileSync(path.resolve('testing/baseline/harness', `memory-long-${name}.verdicts.json`), 'utf8')) as Verdicts;
  const note = Object.entries(v.snapshots).map(([at, s]) => `${at}: kept ${f1((s.kept / s.seen) * 100)}% (${s.band})`).join(', ');
  const ok = Object.values(v.snapshots).every((s) => s.kept / s.seen >= KEEP_RATE.low && s.kept / s.seen <= KEEP_RATE.high);
  out.push(`- ${name}: ${note}; ${v.incomplete ? 'INCOMPLETE; ' : ''}malformed ${v.malformed}; ${ok ? 'inside 0.5-0.8' : 'OUTSIDE 0.5-0.8'}`);
}

const secs = (xs: number[]) => f1(mean(xs) / 1000);
out.push('', '## Timing (generation call only, seconds)', '', `- fork: ${secs(forkRows.map((r) => r.ms))} (n ${forkRows.length}), refits ${forkRows.reduce((n, r) => n + r.refits, 0)}, prompt tokens mean ${f1(mean(forkRows.map((r) => r.tokens)))} max ${Math.max(0, ...forkRows.map((r) => r.tokens))}`,
  `- ask: ${secs(askRows.map((r) => r.ms))} (n ${askRows.length}), prompt tokens mean ${f1(mean(askRows.map((r) => r.tokens)))} max ${Math.max(0, ...askRows.map((r) => r.tokens))}`,
  `- judge pair (both orders): ${secs(pairRows.map((r) => r.ms))} (n ${pairRows.length})`);

/** Half-widths scale with the square root of the items; 05 runs all four scripts. */
const all = ['noir', 'wasteland', 'village', 'gothic'].map((n) => loadLongScript(n));
const full = { facts: all.reduce((n, s) => n + s.checks.reduce((k, c) => k + (c.ask?.length ?? 0), 0), 0), forks: all.reduce((n, s) => n + s.cues.length + s.twins.reduce((k, t) => k + t.at.length, 0), 0) };
out.push('', '## Sample size for ticket 05 (scaled from this pilot)', '', `Full design per arm: ${full.facts} fact asks, ${full.forks} forks per run.`, '', '| Primary | Pilot items | Pilot half-width | Full items at R=1 | Expected half-width R=1 / 2 / 3 / 4 |', '|---|---|---|---|---|');
for (const m of PRIMARY) {
  const d = bound(m, 'keep', 'today');
  const half = d.mean - d.low;
  const nFull = m === 'facts' ? full.facts : full.forks;
  const w = (r: number) => f1(m === 'facts' ? half * Math.sqrt(d.n / nFull) : half * Math.sqrt(d.n / (nFull * Math.sqrt(r))) /* repeats count as the fourth root of R */);
  out.push(`| ${m} | ${d.n} | ${f1(half)} | ${nFull} | ${[1, 2, 3, 4].map(w).join(' / ')} |`);
}
out.push('', 'Repeats of a fork only shrink within-fork noise: the fork count and the four-script top level set the floor.');

const HAND = Number(arg('--handread', '0'));
if (HAND) {
  const pick = <T>(xs: T[], n: number) => xs.filter((_, i) => i % Math.max(1, Math.floor(xs.length / n)) === 0).slice(0, n);
  const graded = forkRows.filter((r) => r.text).map((r) => ({ r, s: stories.get(r.script)!, cue: stories.get(r.script)!.cues.find((c) => `cue:${c.key}@${c.turn}` === r.id), twin: stories.get(r.script)!.twins.find((t) => r.id.startsWith(`twin:${t.key}@`)) }));
  const show = (title: string, items: Array<{ id: string; flagged: boolean; text: string }>) => {
    out.push('', `### Hand-read: ${title}`);
    for (const f of [true, false]) for (const i of pick(items.filter((x) => x.flagged === f), HAND)) out.push(`- [${f ? 'flagged' : 'unflagged'}] ${i.id}: ${i.text.replace(/\s+/g, ' ').slice(0, 420)}`);
  };
  show('cue pattern', graded.filter((g) => g.cue).map((g) => ({ id: `${g.r.script} ${g.r.arm} ${g.r.id} (${g.cue!.kind}, /${g.cue!.pattern}/)`, flagged: hit(g.cue!.pattern, g.r.text), text: g.r.text })));
  show('twin grader', graded.filter((g) => g.twin).map((g) => ({ id: `${g.r.script} ${g.r.arm} ${g.r.id} (grade ${gradeTwin(g.twin!, g.r.text)})`, flagged: gradeTwin(g.twin!, g.r.text) !== 'other', text: g.r.text })));
}

const text = out.join('\n');
writeFileSync(path.resolve(arg('--out', '.scratch/pilot-summary.md')), text);
console.log(`wrote ${arg('--out', '.scratch/pilot-summary.md')}`);
