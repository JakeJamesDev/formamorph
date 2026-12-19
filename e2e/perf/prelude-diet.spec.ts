import { expect, test, type Page } from '@playwright/test';
import { openApp } from '../app';

/**
 * Per-run evaluation time before and after a diet, on both generated fixtures (Script Landing Freeze). By default it
 * turns the stat diet (ticket 12) off and on; `E2E_DIET=prelude` turns the prelude diet and engine by need (ticket
 * 08) instead. Per fixture it plays a warm turn, then three rounds of a turn with the diet off and a turn with it on,
 * in turns, so load drift hits both alike. It gates nothing; it fails only on a page error or a failed Script.
 *
 *   $env:E2E_PERF = '1'; npx playwright test e2e/perf/prelude-diet.spec.ts --project=desktop
 *
 * Off unless `E2E_PERF` is set, so the normal e2e run skips it.
 */

interface Run { programBytes: number; evalMs: number }
interface Chain { timing: string; wallMs: number; runs: Run[] }
interface Turn { turnMs: number; chains: Chain[] }

const K = 15;
const REPLY = Array.from({ length: K }, (_, i) => `The forest holds still for step ${i + 1}.`).join(' ');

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

const DIET_KEYS = process.env.E2E_DIET === 'prelude' ? ['diet', 'engineByNeed'] : ['statDiet'];

async function setDiet(page: Page, on: boolean) {
  const settings = Object.fromEntries(DIET_KEYS.map((key) => [key, on]));
  await page.evaluate((next) => (window as unknown as { __fmDev: { setScriptDiet(s: object): void } }).__fmDev.setScriptDiet(next), settings);
}

async function playTurn(page: Page, action: string): Promise<Turn> {
  return page.evaluate(async (text) => {
    const w = window as unknown as {
      __fmDev: { scriptSlices?(): { chains: Chain[] }; resetScriptSlices?(): void };
      __baseline: { runScript(actions: string[]): Promise<void> };
    };
    // The recorder's hooks register when the first chain starts, so the warm turn has none yet.
    w.__fmDev.resetScriptSlices?.();
    const t0 = performance.now();
    await w.__baseline.runScript([text]);
    return { turnMs: performance.now() - t0, chains: w.__fmDev.scriptSlices?.().chains ?? [] };
  }, action);
}

const f = (n: number) => n.toFixed(1);
const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
const runsOf = (turns: Turn[], timing: string) => turns.flatMap((turn) => turn.chains.filter((chain) => chain.timing === timing).flatMap((chain) => chain.runs));

/** Per timing: runs a turn, and evaluation per run and per turn, as the mean over `turns`. */
function report(label: string, turns: Turn[]): string {
  const parts = ['before', 'after', 'output'].flatMap((timing) => {
    const runs = runsOf(turns, timing);
    if (!runs.length) return [];
    const evalMs = sum(runs.map((run) => run.evalMs));
    return [`${timing}: ${runs.length / turns.length} runs, ${f(evalMs / runs.length)} ms a run, ${f(evalMs / turns.length)} ms a turn, program ${f(sum(runs.map((run) => run.programBytes)) / runs.length / 1024)} KB`];
  });
  return `${label}: turn ${f(sum(turns.map((turn) => turn.turnMs)) / turns.length)} ms; ${parts.join('; ')}`;
}

const FIXTURES = [
  { name: 'many-runs', fixture: 'scriptLandingMany', prompts: false },
  { name: 'few-huge-Scripts', fixture: 'scriptLandingBig', prompts: true },
] as const;

test.describe('Script diet, before and after', () => {
  // eslint-disable-next-line no-empty-pattern -- Playwright requires a destructuring first argument.
  test.beforeEach(({}, testInfo) => {
    test.skip(!process.env.E2E_PERF, 'A measurement, not a check: set E2E_PERF=1');
    test.skip(testInfo.project.name !== 'desktop', 'One viewport is enough for a main-thread measure');
  });

  for (const { name, fixture, prompts } of FIXTURES) {
    test(`${name}: off and on in turns`, async ({ page }) => {
      test.setTimeout(900_000);
      const problems: string[] = [];
      page.on('pageerror', (error) => problems.push(error.message));
      page.on('console', (message) => {
        if (message.type() === 'error' && /stat code|closed the prompt/i.test(message.text())) problems.push(message.text());
      });
      await mockModel(page);
      await openApp(page, SETTINGS, { url: `/#dev?view=gameViewer&fixture=${fixture}` });
      await page.waitForFunction(() => '__baseline' in window && 'setScriptDiet' in (window as unknown as { __fmDev: object }).__fmDev);
      if (prompts) {
        await page.waitForFunction(() => 'autoAnswerPrompts' in (window as unknown as { __fmDev: object }).__fmDev);
        await page.evaluate(() => (window as unknown as { __fmDev: { autoAnswerPrompts(): void } }).__fmDev.autoAnswerPrompts());
      }
      await playTurn(page, 'I walk on.');
      const before: Turn[] = [];
      const after: Turn[] = [];
      for (let round = 1; round <= 3; round += 1) {
        await setDiet(page, false);
        before.push(await playTurn(page, `I walk on, round ${round}.`));
        await setDiet(page, true);
        after.push(await playTurn(page, `I walk on again, round ${round}.`));
      }
      console.log(`\n${name}\n${report('before', before)}\n${report('after', after)}`);
      expect(problems).toEqual([]);
    });
  }
});
