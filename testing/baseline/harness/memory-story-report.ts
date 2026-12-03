// The memory replay's report: every arm's answers by script and by fact, the paired comparisons by story, each fact left
// out in turn, and the chains a comparison needs. Pure: rows in, text out.

export interface ReplayRow {
  script: string; chain: string; at: number; window: number; arm: string; key: string; kind?: string;
  /** The source turn's. */
  summary: string;
  captured: boolean; kept: boolean; right: number; asks: number; replies: string[];
  aged: number; dropped: number; eligible: number; trimmed: number;
}

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const mean = (xs: number[]) => (xs.length ? sum(xs) / xs.length : 0);
const uniq = <T>(xs: T[]) => [...new Set(xs)];
const points = (x: number) => `${x >= 0 ? '+' : ''}${x.toFixed(1)}`;

/** Asks, split by why they missed. `absent` had the fact in a summary that did not ride; `misread` had it in one that did.
 *  `rightUnheld` is right with no such memory riding: another turn, or the verbatim floor, says it. */
export function tally(rows: ReplayRow[]) {
  const wrong = (f: (r: ReplayRow) => boolean) => sum(rows.filter(f).map((r) => r.asks - r.right));
  return {
    asks: sum(rows.map((r) => r.asks)), right: sum(rows.map((r) => r.right)),
    notCaptured: wrong((r) => !r.captured), absent: wrong((r) => r.captured && !r.kept), misread: wrong((r) => r.captured && r.kept),
    rightUnheld: sum(rows.filter((r) => !r.captured || !r.kept).map((r) => r.right)),
    captured: rows.filter((r) => r.captured).length, kept: rows.filter((r) => r.captured && r.kept).length, facts: rows.length,
  };
}

/** Two-sided 95% t quantile, by the Cornish-Fisher expansion; good from 3 degrees of freedom. */
export function t975(df: number): number {
  const z = 1.959964;
  return z + (z ** 3 + z) / (4 * df) + (5 * z ** 5 + 16 * z ** 3 + 3 * z) / (96 * df ** 2) + (3 * z ** 7 + 19 * z ** 5 + 17 * z ** 3 - 15 * z) / (384 * df ** 3);
}

/** Two-sided exact sign-flip p of whole-number differences, each story's right answers unweighted. */
export function signFlip(diffs: number[]): number {
  let ways = new Map([[0, 1]]);
  for (const d of diffs) {
    const next = new Map<number, number>();
    for (const [total, n] of ways) for (const s of [d, -d]) next.set(total + s, (next.get(total + s) ?? 0) + n / 2);
    ways = next;
  }
  const seen = Math.abs(sum(diffs));
  return sum([...ways].filter(([total]) => Math.abs(total) >= seen).map(([, n]) => n));
}

export interface Paired { mean: number; low: number; high: number; sd: number; df: number; p: number; stories: number; byScript: Array<{ script: string; mean: number; low: number; high: number; sd: number; n: number }> }

/** Arm `a` minus arm `b` in points of 100, paired by story; each script counts the same. Scripts are fixed, stories vary. */
export function paired(rows: ReplayRow[], a: string, b: string): Paired {
  const byScript = uniq(rows.map((r) => r.script)).map((script) => {
    const stories = uniq(rows.filter((r) => r.script === script).map((r) => r.chain)).flatMap((chain) => {
      const of = (arm: string) => rows.filter((r) => r.script === script && r.chain === chain && r.arm === arm);
      const [x, y] = [of(a), of(b)];
      // A script that ran only one of the two arms takes no part.
      if (!x.length || !y.length) return [];
      if (x.map((r) => r.key).sort().join() !== y.map((r) => r.key).sort().join()) throw new Error(`${script} ${chain}: ${a} and ${b} asked different questions`);
      const diff = sum(x.map((r) => r.right)) - sum(y.map((r) => r.right));
      return [{ diff, points: diff / sum(x.map((r) => r.asks)) * 100 }];
    });
    const m = mean(stories.map((s) => s.points));
    const sd = stories.length > 1 ? Math.sqrt(sum(stories.map((s) => (s.points - m) ** 2)) / (stories.length - 1)) : 0;
    const own = stories.length > 3 ? t975(stories.length - 1) * sd / Math.sqrt(stories.length) : Infinity;
    return { script, mean: m, low: m - own, high: m + own, sd, n: stories.length, diffs: stories.map((s) => s.diff) };
  }).filter((s) => s.n > 0);
  const k = byScript.length;
  const df = sum(byScript.map((s) => s.n - 1));
  // Pooled within scripts: two chains a script give no spread to trust on their own.
  const sd = df ? Math.sqrt(sum(byScript.map((s) => s.sd ** 2 * (s.n - 1))) / df) : 0;
  const m = mean(byScript.map((s) => s.mean));
  const half = df >= 3 ? t975(df) * sd * Math.sqrt(sum(byScript.map((s) => 1 / s.n))) / k : Infinity;
  return { mean: m, low: m - half, high: m + half, sd, df, p: signFlip(byScript.flatMap((s) => s.diffs)), stories: sum(byScript.map((s) => s.n)), byScript };
}

/** Chains in all for a two-sided 95% bound to rule out a loss over `margin` points at 80% power, when the true difference is `gain`. */
export function chainsNeeded(sd: number, gain: number, margin = 3): number {
  const z = (1.959964 + 0.841621) * sd / (margin + gain);
  return Math.max(2, Math.ceil(z ** 2));
}

const bound = (r: { low: number; high: number }) => `95% ${Number.isFinite(r.low) ? `${points(r.low)} to ${points(r.high)}` : 'not computed'}`;
const shown = (r: Paired) => `${points(r.mean)} (${bound(r)}), sign-flip p ${r.p.toFixed(3)}, sd ${r.sd.toFixed(1)}`;

/** What each comparison asks. */
export const COMPARISONS: Array<[string, string]> = [['keep', 'today'], ['keep+new', 'today+new'], ['today+new', 'today'], ['keep+new', 'keep'],
  ['keep+sem', 'today+semw'], ['keep+sem', 'keep+semw'], ['keep+semw', 'today+semw'], ['keep+sem', 'keep'],
];

export function report(rows: ReplayRow[]): string {
  const out: string[] = [];
  for (const at of uniq(rows.map((r) => r.at)).sort((a, b) => a - b)) {
    const here = rows.filter((r) => r.at === at);
    const arms = uniq(here.map((r) => r.arm));
    const scripts = uniq(here.map((r) => r.script));
    out.push(`\n## Turn ${at}: ${scripts.map((s) => `${s} ${uniq(here.filter((r) => r.script === s).map((r) => r.chain)).length}`).join(', ')} stories; window ${uniq(here.map((r) => `${r.script} ${r.window}`)).join(', ')}`);
    out.push('\n| Script | Arm | Right | Captured | Captured and rides | Wrong: not captured | Wrong: absent | Wrong: misread | Right, memory not riding | Let go | Left out by the window or cap |', '|---|---|---|---|---|---|---|---|---|---|---|');
    for (const script of [...scripts, 'all']) for (const arm of arms) {
      const rs = here.filter((r) => r.arm === arm && (script === 'all' || r.script === script));
      if (!rs.length) continue;
      const t = tally(rs);
      const once = [...new Map(rs.map((r) => [`${r.script}/${r.chain}`, r])).values()];
      out.push(`| ${script} | ${arm} | ${t.right}/${t.asks} | ${t.captured}/${t.facts} | ${t.kept} | ${t.notCaptured} | ${t.absent} | ${t.misread} | ${t.rightUnheld} | ${sum(once.map((r) => r.dropped))}/${sum(once.map((r) => r.aged))} | ${mean(once.map((r) => r.trimmed)).toFixed(1)} of ${mean(once.map((r) => r.eligible)).toFixed(1)} |`);
    }
    out.push('\n| Script | Fact | Kind | Arm | Right | Captured | Captured and rides | Wrong: not captured | Wrong: absent | Wrong: misread | Right, memory not riding |', '|---|---|---|---|---|---|---|---|---|---|---|');
    for (const script of scripts) for (const key of uniq(here.filter((r) => r.script === script).map((r) => r.key))) for (const arm of arms) {
      const rs = here.filter((r) => r.script === script && r.key === key && r.arm === arm);
      const t = tally(rs);
      if (rs.length) out.push(`| ${script} | ${key} | ${rs[0].kind ?? ''} | ${arm} | ${t.right}/${t.asks} | ${t.captured}/${t.facts} | ${t.kept} | ${t.notCaptured} | ${t.absent} | ${t.misread} | ${t.rightUnheld} |`);
    }
    for (const [a, b] of COMPARISONS) {
      if (!arms.includes(a) || !arms.includes(b)) continue;
      const pair = here.filter((r) => r.arm === a || r.arm === b);
      const full = paired(pair, a, b);
      out.push(`\n### ${a} minus ${b}, paired by story\n`, `All: ${shown(full)}, ${full.stories} stories.`);
      out.push(...full.byScript.map((s) => `- ${s.script}: ${points(s.mean)} (${bound(s)}), sd ${s.sd.toFixed(1)}, ${s.n} stories`));
      for (const kind of uniq(pair.map((r) => r.kind)).filter(Boolean)) out.push(`- ${kind} only: ${shown(paired(pair.filter((r) => r.kind === kind), a, b))}`);
      out.push('', `Chains for a 3-point bound at 80% power, by true difference: ${[0, 1, 2, 4].map((g) => `${points(g)} needs ${chainsNeeded(full.sd, g)}`).join(', ')}.`);
      out.push('\n| Left out | Difference |', '|---|---|');
      for (const script of scripts.length > 1 ? scripts : []) out.push(`| all of ${script} | ${shown(paired(pair.filter((r) => r.script !== script), a, b))} |`);
      for (const script of scripts) for (const key of uniq(pair.filter((r) => r.script === script).map((r) => r.key)))
        out.push(`| ${script} ${key} | ${shown(paired(pair.filter((r) => !(r.script === script && r.key === key)), a, b))} |`);
    }
  }
  return out.join('\n');
}
