import { expect, test, type Page } from '@playwright/test';
import { openApp } from '../app';

/**
 * The Script Chain on the generated few-huge-Scripts world (`scriptLandingBig`): two turns against the mock endpoint, a
 * fixed reply of K sentences, and a dev hook that answers each prompt. For the second turn it prints the runs per Timing,
 * program sizes and per-run evaluation times, the longest slice, the During AI Output runs, the long tasks and the largest
 * frame gap over each landing. It fails when any slice of the second turn's Script Chains, During AI Output runs
 * included, passes 50 ms (Q10, Q16), when a count, the Scripts' source size or a per-run time leaves its stated target, or a
 * prompt goes unanswered.
 *
 *   $env:E2E_PERF = '1'; npx playwright test e2e/perf/script-landing-big.spec.ts --project=desktop
 *
 * Off unless `E2E_PERF` is set, so the normal e2e run skips it.
 */

interface Run { programBytes: number; evalMs: number; hostMs: number; waitMs: number }
interface Chain { timing: string; wallMs: number; runs: Run[]; slices: { ms: number; hostMs: number; runMs: number; runs: number }[] }
interface Summary { timings: Record<string, { runs: number; avgProgramKb: number; avgEvalMs: number }>; longestSliceMs: number }
interface Landing { name: string; start: number; end: number; longTasks: number[]; gapMs: number }
interface Turn { turnMs: number; chains: Chain[]; summary: Summary; landings: Landing[]; answered: number }

/** The reply's sentence count; each completed sentence runs the During AI Output Script once. */
const K = 15;
const REPLY = Array.from({ length: K }, (_, i) => `The forest holds still for step ${i + 1}.`).join(' ');

/** Stated targets: runs per Timing, and the per-run evaluation time in ms, ±25% around each range. */
const BAND = 0.25;
const TARGETS = {
  // Low ends and Before's high end from post-diet runs: Before 18 and 224–269 ms, After 7 ms.
  before: { runs: 6, evalMs: [18, 270] },
  after: { runs: 8, evalMs: [7, 74] },
  output: { runs: K, evalMs: [59, 77] },
} as const;
/** The Scripts' summed source size before any diet: 2540 KB today, floored with ticket 04's margin. */
const MIN_SOURCE_KB = 2450;
/** The longest uninterrupted stretch a Script Chain or a During AI Output run may hold the main thread for. */
const SLICE_GATE_MS = 50;
/** The Scripts that wait on the player each turn: 2 Before, 4 After. */
const PROMPTS_PER_TURN = 6;

const SETTINGS = {
  FORMAMORPH_endpointUrl: 'http://127.0.0.1:5190/v1/chat/completions',
  FORMAMORPH_thinkingMode: 'off', FORMAMORPH_choicesEnabled: false,
  FORMAMORPH_locationChangeEnabled: false, FORMAMORPH_memoryDigests: false, FORMAMORPH_aiClock: false,
};

async function mockModel(page: Page) {
  await page.route('**/api/v0/models', (route) => route.fulfill({ status: 404 }));
  await page.route('**/v1/models', (route) => route.fulfill({ json: { data: [{ id: 'e2e-model' }] } }));
  await page.route('**/chat/completions', async (route) => {
    const { messages } = route.request().postDataJSON();
    const system = messages.find((message: { role: string }) => message.role === 'system')?.content ?? '';
    const text = system.includes('stat tracker') ? 'Coin: +0' : REPLY;
    await route.fulfill({
      contentType: 'text/event-stream',
      body: `data: ${JSON.stringify({ choices: [{ delta: { content: text }, finish_reason: null }] })}\n\ndata: [DONE]\n\n`,
    });
  });
}

// Long tasks and frame times, kept for the whole page life; a turn reads the part inside its landing windows.
const OBSERVE = `
  window.__longTasks = [];
  window.__frameLog = [];
  const keep = (list) => { for (const e of list) window.__longTasks.push([e.startTime, e.startTime + e.duration]); };
  window.__longTaskObserver = new PerformanceObserver((list) => keep(list.getEntries()));
  window.__longTaskObserver.observe({ type: 'longtask', buffered: true });
  window.__takeLongTasks = () => keep(window.__longTaskObserver.takeRecords());
  let last = performance.now();
  const tick = (now) => { window.__frameLog.push([last, now]); last = now; requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
`;

async function playTurn(page: Page, action: string): Promise<Turn> {
  return page.evaluate(async (text) => {
    const w = window as unknown as {
      __fmDev: { scriptSlices(): { chains: Chain[]; summary: Summary }; resetScriptSlices?(): void; answeredPrompts(): number };
      __baseline: { runScript(actions: string[]): Promise<void> };
      __longTasks: [number, number][]; __frameLog: [number, number][];
    };
    w.__fmDev.resetScriptSlices?.();
    performance.clearMeasures();
    const answeredBefore = w.__fmDev.answeredPrompts();
    const t0 = performance.now();
    await w.__baseline.runScript([text]);
    const turnMs = performance.now() - t0;
    // The frame after a long task and the task's own entry arrive after it ends.
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    (window as unknown as { __takeLongTasks(): void }).__takeLongTasks();
    const { chains, summary } = w.__fmDev.scriptSlices();
    const overlaps = ([a, b]: [number, number], start: number, end: number) => a < end && b > start;
    const landings = performance.getEntriesByType('measure').filter((m) => m.name.startsWith('scriptLanding:')).map((m) => {
      const start = m.startTime;
      const end = m.startTime + m.duration;
      return {
        name: m.name, start, end,
        longTasks: w.__longTasks.filter((task) => overlaps(task, start, end)).map(([a, b]) => b - a),
        gapMs: Math.max(0, ...w.__frameLog.filter((frame) => overlaps(frame, start, end)).map(([a, b]) => b - a)),
      };
    });
    return { turnMs, chains, summary, landings, answered: w.__fmDev.answeredPrompts() - answeredBefore };
  }, action);
}

const f = (n: number) => n.toFixed(1);
const runsOf = (turn: Turn, timing: string): Run[] => turn.chains.filter((chain) => chain.timing === timing).flatMap((chain) => chain.runs);

function report(label: string, turn: Turn): string {
  const lines = [`${label}: turn ${f(turn.turnMs)} ms, longest slice ${f(turn.summary.longestSliceMs)} ms, ${turn.answered} prompts answered`];
  for (const timing of Object.keys(TARGETS)) {
    const runs = runsOf(turn, timing);
    const kb = runs.map((run) => run.programBytes / 1024);
    const ms = runs.map((run) => run.evalMs);
    const waits = runs.reduce((sum, run) => sum + run.waitMs, 0);
    const hosts = runs.reduce((sum, run) => sum + run.hostMs, 0);
    lines.push(`  ${timing} runs (KB / ms): ${runs.map((run) => `${(run.programBytes / 1024).toFixed(0)}/${f(run.evalMs)}`).join(' ')}`);
    lines.push(`  ${timing}: ${runs.length} runs, program ${f(Math.min(...kb))}-${f(Math.max(...kb))} KB, evaluation ${f(Math.min(...ms))}-${f(Math.max(...ms))} ms, host ${f(hosts)} ms, waited ${f(waits)} ms`);
  }
  for (const chain of turn.chains.filter((c) => c.timing !== 'output')) {
    lines.push(`  chain ${chain.timing}: wall ${f(chain.wallMs)} ms, ${chain.slices.length} slices, longest ${f(Math.max(0, ...chain.slices.map((s) => s.ms)))} ms`);
  }
  const outputSlices = turn.chains.filter((c) => c.timing === 'output').flatMap((c) => c.slices.map((s) => s.ms));
  lines.push(`  output: ${outputSlices.length} slices, longest ${f(Math.max(0, ...outputSlices))} ms`);
  for (const landing of turn.landings) {
    lines.push(`  ${landing.name}: ${f(landing.end - landing.start)} ms, long tasks [${landing.longTasks.map(f).join(', ')}], largest frame gap ${f(landing.gapMs)} ms`);
  }
  return lines.join('\n');
}

test.describe('Script Chain on the few-huge-Scripts world', () => {
  // eslint-disable-next-line no-empty-pattern -- Playwright requires a destructuring first argument.
  test.beforeEach(({}, testInfo) => {
    test.skip(!process.env.E2E_PERF, 'A measurement, not a check: set E2E_PERF=1');
    test.skip(testInfo.project.name !== 'desktop', 'One viewport is enough for a main-thread measure');
  });

  test('two turns: no slice of the second passes 50 ms, and runs, Script source size and evaluation times hold their targets', async ({ page }) => {
    test.setTimeout(240_000);
    const problems: string[] = [];
    page.on('pageerror', (error) => problems.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error' && /stat code|closed the prompt/i.test(message.text())) problems.push(message.text());
    });
    await mockModel(page);
    await openApp(page, SETTINGS, { url: '/#dev?view=gameViewer&fixture=scriptLandingBig' });
    await page.waitForFunction(() => '__baseline' in window && 'autoAnswerPrompts' in (window as unknown as { __fmDev: object }).__fmDev);
    await page.evaluate(() => (window as unknown as { __fmDev: { autoAnswerPrompts(): void } }).__fmDev.autoAnswerPrompts());
    await page.evaluate(OBSERVE);
    // The first turn loads both engines, so the second one is the steady state.
    const first = await playTurn(page, 'I walk on.');
    const second = await playTurn(page, 'I walk on again.');
    console.log(`\n${report('turn 1', first)}\n${report('turn 2', second)}`);

    for (const turn of [first, second]) {
      // No prompting run fails: each prompt got an answer and nothing logged a canceled run.
      expect(turn.answered).toBe(PROMPTS_PER_TURN);
    }
    expect(problems).toEqual([]);
    const sourceKb = await page.evaluate(() => (window as unknown as { __fmDev: { scriptSourceKb(): number } }).__fmDev.scriptSourceKb());
    expect(sourceKb, 'Script source').toBeGreaterThanOrEqual(MIN_SOURCE_KB);
    for (const [timing, target] of Object.entries(TARGETS)) {
      const runs = runsOf(second, timing);
      expect(runs.length, `${timing} runs`).toBe(target.runs);
      const [low, high] = target.evalMs;
      for (const run of runs) {
        expect(run.evalMs, `${timing} evaluation`).toBeGreaterThanOrEqual(low * (1 - BAND));
        expect(run.evalMs, `${timing} evaluation`).toBeLessThanOrEqual(high * (1 + BAND));
      }
      const slices = second.chains.filter((chain) => chain.timing === timing).flatMap((chain) => chain.slices.map((slice) => slice.ms));
      expect(Math.max(0, ...slices), `${timing} longest slice`).toBeLessThanOrEqual(SLICE_GATE_MS);
    }
    const others = second.chains.filter((chain) => !(chain.timing in TARGETS)).flatMap((chain) => chain.slices.map((slice) => slice.ms));
    expect(Math.max(0, ...others), 'other chains longest slice').toBeLessThanOrEqual(SLICE_GATE_MS);
  });
});
