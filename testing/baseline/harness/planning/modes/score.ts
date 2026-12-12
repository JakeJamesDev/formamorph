// Joins a run's blind labels and prints the report, once per judge model. No network call.
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { joinById } from '../../narrationAb';
import { listedCounts, listedRecords, offerReport } from '../armReport';
import { planReport } from '../planReport';
import { judgesOf, loadEntries, loadRecords, readChoices, readKey, readLabels, readPage, runDir } from '../blindFiles';
import type { ModeArgs } from '../mode';
import {
  chanceSpread, countAgreement, entryId, joinOrders, judgeAgreement, reportOf, sceneId, scoresOf, SCORES, userAgreement, usesOf, wordCount,
  type DirectionLabel, type Entry, type Estimate, type JudgeLabel, type PlanLabel, type SceneLabel, type SidePair,
} from '../score';

export const summary = '--run <folder>: joins the blind labels and prints every score with its spread, per judge; no network';

const percent = (v: number | null) => (v === null ? '' : `${(100 * v).toFixed(0)}%`);
const number = (v: number) => (Math.abs(v) >= 100 ? v.toFixed(0) : v.toFixed(2));
const shown = ({ value, spread }: Estimate) => (value === null ? '' : `${number(value)} ± ${spread === null ? '?' : number(spread)}`);
const shownRate = ({ value, spread }: Estimate) => (value === null ? '' : `${percent(value)} ± ${spread === null ? '?' : percent(spread)}`);

/** The runs per arm the chance table is worked out for. */
const RUN_COUNTS = [1, 2, 3, 4, 5, 6, 8];

export async function run(args: ModeArgs) {
  const dir = runDir(args);
  const { entries, sides, noise } = loadEntries(dir);
  const key = readKey(dir);
  const judges = judgesOf(dir);
  if (!judges.length) throw new Error(`${dir} holds no labels; run the blind mode, then label its batches`);
  const recordsOf = await loadRecords(args.runs);
  const turns = [...new Map(entries.map((e) => [e.planned.turn.id, e.planned.turn])).values()];
  const pairs = [...new Map(Object.values(key.pairs).map((p) => [p.sides.join(), p.sides])).values()] as SidePair[];
  const words = new Map(entries.map((e) => [entryId(e), wordCount(e.planned.narration ?? '')]));
  const idOf = (ids: Record<string, Parameters<typeof sceneId>[0]>) => new Map(Object.entries(ids).map(([id, k]) => [sceneId(k), id]));
  const [sceneIds, planIds, directionIds] = [idOf(key.scenes), idOf(key.plans), idOf(key.directions)];

  const scored = judges.map((judge) => {
    const results = joinOrders(key.pairs, joinById(Object.keys(key.pairs), readLabels<JudgeLabel>(dir, judge, 'pairs')), (s) => words.get(sceneId(s)) ?? 0);
    const scenes = joinById(Object.keys(key.scenes), readLabels<SceneLabel>(dir, judge, 'scenes'));
    const plans = joinById(Object.keys(key.plans), readLabels<PlanLabel>(dir, judge, 'plans'));
    const directions = joinById(Object.keys(key.directions), readLabels<DirectionLabel>(dir, judge, 'directions'));
    const rows = entries.map((e) => {
      const at = entryId(e);
      return scoresOf(e, recordsOf(e.planned.turn.id), scenes.get(sceneIds.get(at) ?? '') ?? null, plans.get(planIds.get(at) ?? '') ?? null);
    });
    const parts = (['main', 'heldout'] as const).flatMap((part) => {
      const mine = entries.filter((e) => e.planned.turn.part === part);
      if (noise || !mine.length) return [];
      const listed = listedRecords(mine, recordsOf, (e) => {
        const label = scenes.get(sceneIds.get(entryId(e)) ?? '');
        const uses = label && usesOf(label.used, e.planned.narration ?? '', e.planned.turn, recordsOf(e.planned.turn.id));
        return uses ? [...uses.fresh, ...uses.named] : null;
      });
      const ids = new Set(mine.map((e) => e.planned.turn.id));
      const own = results.filter((r) => ids.has(r.turn));
      const labelAt = <T,>(labels: ReadonlyMap<string, T>, at: ReadonlyMap<string, string>) => (e: Entry) => labels.get(at.get(entryId(e)) ?? '') ?? null;
      const plansReport = planReport(mine, recordsOf, own, { plan: labelAt(plans, planIds), scene: labelAt(scenes, sceneIds), direction: labelAt(directions, directionIds) });
      return [{ part, listed, counts: listedCounts(mine, listed), offer: offerReport(mine, own), plans: plansReport }];
    });
    return { judge, results, rows, parts };
  });

  const report = scored.map(({ judge, results, rows, parts }) => {
    const groups = (['main', 'heldout'] as const).flatMap((part) => {
      const mine = turns.filter((t) => t.part === part);
      return mine.length ? reportOf(mine, results, rows, pairs).map((g) => ({ part, ...g })) : [];
    });
    const rejected = rows.flatMap((r) => r.rejected.map((why) => `${sceneId(r)}: ${why}`));
    return { judge, groups, parts, rejected, user: userAgreement(readPage(dir), readChoices(dir), results) };
  });

  for (const { judge, groups, parts, rejected, user } of report) {
    console.log(`\n=== judge: ${judge} ===\npreference: the first side's win rate, with half its 95% range`);
    console.table(groups.flatMap((g) => g.preference.map((p) => ({
      part: g.part, turns: g.group, pair: p.pair, pairs: p.pairs, 'win rate': shownRate(p.rate), 'orders disagree': shownRate(p.split),
      'similar length': p.similar.pairs ? `${shownRate(p.similar)} (${p.similar.pairs} pairs)` : '0 pairs', 'longer wins': shownRate(p.longer),
    }))));
    console.log('the mean of every score per side');
    console.table(groups.flatMap((g) => SCORES.flatMap((s) => {
      const cells = g.means.map((m) => [m.side, shown(m.scores[s.id])] as const);
      return cells.some(([, v]) => v) ? [{ part: g.part, turns: g.group, score: s.label, ...Object.fromEntries(cells) }] : [];
    })));
    console.log('the differences, turn by turn');
    console.table(groups.flatMap((g) => SCORES.flatMap((s) => {
      const cells = g.differences.map((d) => [d.pair, shown(d.scores[s.id])] as const);
      return cells.some(([, v]) => v) ? [{ part: g.part, turns: g.group, score: s.label, ...Object.fromEntries(cells) }] : [];
    })));
    if (noise) {
      const measured = Math.max(...entries.map((e) => e.run));
      console.log('how far chance alone moves each difference, by runs per arm');
      console.table(groups.flatMap((g) => [
        { turns: g.group, score: 'Win rate', ...Object.fromEntries(RUN_COUNTS.map((n) => [n, percent(chanceSpread(g.preference[0].rate, n, measured))])) },
        ...SCORES.flatMap((s) => {
          const at = g.differences[0].scores[s.id];
          return at.sd === null ? [] : [{ turns: g.group, score: s.label, ...Object.fromEntries(RUN_COUNTS.map((n) => [n, number(chanceSpread(at, n, measured)!)])) }];
        }),
      ]));
    }
    for (const { part, counts, offer, plans } of parts) {
      console.log(`${part}: the unused records the new planners list, and what becomes of them`);
      console.table(counts);
      if (sides.includes('code-picked')) console.log(`${part}: code-picked offers nothing on ${offer.nothingOffered.join(', ') || 'no turn'}; against off ${shownRate(offer.all)}, without those turns ${shownRate(offer.offered)}`);
      console.log(`${part}: what the plans get wrong, and where the facts of their broken records stood`);
      console.table(plans.broken);
      console.log(`${part}: preference against off by the plan's direction and beats`);
      console.table(plans.split.map(({ rate, ...row }) => ({ ...row, 'win rate': shownRate(rate) })));
      console.log(`${part}: the scenes' record errors, in the plan already or from narration`);
      console.table(plans.errors);
      if (plans.directions.length) {
        console.log(`${part}: the two-call planner's direction on its own`);
        console.table(plans.directions.map(({ followsAction, ...row }) => ({ ...row, 'follows the action': shown(followsAction) })));
      }
    }
    if (rejected.length) console.log(`${rejected.length} labels do not count:\n${rejected.join('\n')}`);
    if (user.length) { console.log("the user's blind sample beside these judges"); console.table(user); }
  }

  const agreement = scored.flatMap((a, i) => scored.slice(i + 1).map((b) => ({
    judges: `${a.judge} and ${b.judge}`, ...judgeAgreement(a.results, b.results), sameCount: countAgreement(a.rows, b.rows, ['freshUsed', 'namedUsed', 'errors', 'followsAction', 'beatsFollow', 'concrete', 'brokenFacts']),
  })));
  if (agreement.length) console.log(JSON.stringify(agreement, null, 2));
  writeFileSync(path.join(dir, 'score.json'), `${JSON.stringify({ report, agreement, rows: scored.map(({ judge, results, rows }) => ({ judge, results, rows })) }, null, 2)}\n`);
  console.log(`\nwhole report: ${path.join(dir, 'score.json')}`);
}
