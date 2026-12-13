/** The pass limits for LEAF on a phone (embedder-upgrade spec, Q10 and Q15). MiniLM is shown for comparison only. */
export const LIMITS = { actionMs: 2000, batchMs: 10_000, top12: 95 };

const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
const over = (values, limit) => values.filter((value) => value > limit).length;
const round = (value) => Math.round(value * 10) / 10;

/**
 * The place, counted from 1, of the best right memory among one action's scores. A wrong memory with an equal
 * score goes first, and a score that is not a number throws, so broken vectors cannot look like a perfect run.
 */
export function rankOfRight(scores, right) {
  if (!scores.every(Number.isFinite)) throw new Error('The model gave a vector that is not made of numbers.');
  const best = Math.max(...right.map((index) => scores[index]));
  return 1 + scores.filter((score, index) => score >= best && !right.includes(index)).length;
}

/** The share of the actions, in percent, whose best right memory ranks in the top `count`. */
export const topShare = (ranks, count) => (100 * ranks.filter((rank) => rank <= count).length) / ranks.length;

/**
 * Turns one model's raw run into the numbers on the page. `run` is either `{ error }` or the worker's result:
 * loadMs, firstActionMs, actionMs (one per action), batchMs (one per full call of eight), ranks and batchRanks.
 */
export function summarize(run, limits = LIMITS) {
  if (run.error) return { name: run.name, error: run.error, checks: [{ label: 'The model runs', pass: false }], pass: false };
  const top12 = topShare(run.ranks, 12);
  const slowestAction = Math.max(...run.actionMs);
  const slowestBatch = Math.max(...run.batchMs);
  const checks = [
    { label: `First action after load, ${limits.actionMs} ms or less`, pass: run.firstActionMs <= limits.actionMs },
    { label: `Slowest action, ${limits.actionMs} ms or less`, pass: slowestAction <= limits.actionMs },
    { label: `Slowest call of eight memories, ${limits.batchMs} ms or less`, pass: slowestBatch <= limits.batchMs },
    { label: `Right memory in the top 12, ${limits.top12}% or more`, pass: top12 >= limits.top12 },
  ];
  return {
    name: run.name,
    loadMs: Math.round(run.loadMs),
    firstActionMs: round(run.firstActionMs),
    actionMedianMs: round(median(run.actionMs)),
    actionSlowestMs: round(slowestAction),
    actionsOverLimit: over(run.actionMs, limits.actionMs),
    batchMedianMs: round(median(run.batchMs)),
    batchSlowestMs: round(slowestBatch),
    batchesOverLimit: over(run.batchMs, limits.batchMs),
    actions: run.ranks.length,
    batches: run.batchMs.length,
    top2: round(topShare(run.ranks, 2)),
    top12: round(top12),
    top12CallsOfEight: round(topShare(run.batchRanks, 12)),
    heapMB: run.heapMB,
    checks,
    pass: checks.every((check) => check.pass),
  };
}
