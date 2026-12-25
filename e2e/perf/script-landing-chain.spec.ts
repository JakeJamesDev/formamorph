import { expect, test, type Page } from '@playwright/test';
import { openApp } from '../app';
import { f, mockModel, OBSERVE, SETTINGS } from './scriptLandingPerf';

/**
 * The Script Chain on the generated many-runs world (`scriptLandingMany`): two turns, then, for the second one, the
 * longest slice the chain's recorder saw, the long tasks and the largest frame gap over each landing, and the chain and
 * turn wall times. It fails when the second turn's longest slice passes 50 ms (Q3, Q5), when the first turn waits on a
 * QuickJS load, or when the fixture's run counts drift. The rest it prints.
 *
 *   $env:E2E_PERF = '1'; npx playwright test e2e/perf/script-landing-chain.spec.ts --project=desktop
 *
 * Off unless `E2E_PERF` is set, so the normal e2e run skips it.
 */

interface Chain { timing: string; wallMs: number; runs: { programBytes: number; evalMs: number; hostMs: number }[]; slices: { ms: number; hostMs: number; runMs: number; runs: number }[] }
interface Summary { timings: Record<string, { runs: number; avgProgramKb: number; avgEvalMs: number }>; longestSliceMs: number; engineLoadMs: number }
interface Landing { name: string; start: number; end: number; longTasks: number[]; gapMs: number }
interface Turn { turnMs: number; chains: Chain[]; summary: Summary; landings: Landing[] }

const REPLY = 'You walk on through the quiet room.';

async function playTurn(page: Page, action: string): Promise<Turn> {
  return page.evaluate(async (text) => {
    const w = window as unknown as {
      __fmDev: { scriptSlices(): { chains: Chain[]; summary: Summary }; resetScriptSlices(): void };
      __baseline: { runScript(actions: string[]): Promise<void> };
      __longTasks: [number, number][]; __frameLog: [number, number][];
    };
    w.__fmDev.resetScriptSlices?.();
    performance.clearMeasures();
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
    return { turnMs, chains, summary, landings };
  }, action);
}

/** The longest uninterrupted stretch a Script Chain may hold the main thread for. */
const SLICE_GATE_MS = 50;

function report(label: string, turn: Turn): string {
  const lines = [`${label}: turn ${f(turn.turnMs)} ms, longest slice ${f(turn.summary.longestSliceMs)} ms, engine load ${f(turn.summary.engineLoadMs)} ms`];
  for (const [timing, s] of Object.entries(turn.summary.timings)) {
    lines.push(`  ${timing}: ${s.runs} runs, avg program ${s.avgProgramKb.toFixed(1)} KB, avg evaluation ${f(s.avgEvalMs)} ms`);
  }
  for (const chain of turn.chains) {
    const hostMs = chain.slices.reduce((sum, slice) => sum + slice.hostMs, 0);
    const longest = chain.slices.map((s, i) => ({ s, i })).sort((x, y) => y.s.ms - x.s.ms).slice(0, 3).map(({ s, i }) => `#${i}:${f(s.ms)}/${s.runs}`).join(' ');
    lines.push(`  chain ${chain.timing}: wall ${f(chain.wallMs)} ms, ${chain.slices.length} slices, longest ms/runs ${longest}, host ${f(hostMs)} ms`);
  }
  for (const landing of turn.landings) {
    lines.push(`  ${landing.name}: ${f(landing.end - landing.start)} ms, long tasks [${landing.longTasks.map(f).join(', ')}], largest frame gap ${f(landing.gapMs)} ms`);
  }
  return lines.join('\n');
}

test.describe('Script Chain on the many-runs world', () => {
  // eslint-disable-next-line no-empty-pattern -- Playwright requires a destructuring first argument.
  test.beforeEach(({}, testInfo) => {
    test.skip(!process.env.E2E_PERF, 'A measurement, not a check: set E2E_PERF=1');
    test.skip(testInfo.project.name !== 'desktop', 'One viewport is enough for a main-thread measure');
  });

  test('two turns: no slice of the second passes 50 ms, and the first waits on no engine load', async ({ page }) => {
    test.setTimeout(180_000);
    page.on('pageerror', (error) => console.error(error.message));
    await mockModel(page, REPLY);
    await openApp(page, SETTINGS, { url: '/#dev?view=gameViewer&fixture=scriptLandingMany' });
    await page.waitForFunction(() => '__baseline' in window);
    await page.evaluate(OBSERVE);
    // The player reads the opening while the mount's preload loads QuickJS; no preload fails here.
    expect(await page.evaluate(() => (window as unknown as { __fmDev: { scriptEnginesPreloaded?(): Promise<boolean> } }).__fmDev.scriptEnginesPreloaded?.() ?? false)).toBe(true);
    // The second turn is the steady state; the first shows whether the mount preloaded the engine.
    const first = await playTurn(page, 'I walk on.');
    const second = await playTurn(page, 'I walk on again.');
    console.log(`\n${report('turn 1', first)}\n${report('turn 2', second)}`);
    // The fixture's shape, so a broken world cannot pass as a fast chain.
    const { before, after } = second.summary.timings;
    expect([before?.runs, after?.runs]).toEqual([21, 52]);
    expect(first.summary.engineLoadMs).toBe(0);
    expect(second.summary.longestSliceMs).toBeLessThanOrEqual(SLICE_GATE_MS);
  });
});
