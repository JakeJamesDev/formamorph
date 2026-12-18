import { expect, test, type Page } from '@playwright/test';
import { openApp } from '../app';

/**
 * The prelude-diet spike's measurements on both generated fixtures (Script Landing Freeze, ticket 07). Per fixture it
 * plays a warm turn, a baseline turn, a turn with engine by need on, and a turn with the prelude probe on. The probe
 * evaluates each run's built-in code in full, without the preludes its code cannot reach, and with those kept as text,
 * and prints each prelude's size and marginal cost. It gates nothing; it fails only on a probe error or an unanswered
 * prompt.
 *
 *   $env:E2E_PERF = '1'; npx playwright test e2e/perf/prelude-diet.spec.ts --project=desktop
 *
 * Off unless `E2E_PERF` is set, so the normal e2e run skips it.
 */

interface Run { programBytes: number; evalMs: number }
interface Chain { timing: string; wallMs: number; runs: Run[] }
interface Probe {
  codeBytes: number; programBytes: number; segments: { name: string; bytes: number }[]; dropped: string[]; dynamic: boolean;
  fullMs: number; dietMs: number; dietBytes: number; lazyMs: number; marginal?: { name: string; bytes: number; ms: number }[]; error?: string;
}
interface Turn { turnMs: number; chains: Chain[]; probes: Probe[]; answered: number }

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

async function setDiet(page: Page, settings: { engineByNeed?: boolean; probe?: boolean; probeMarginal?: boolean }) {
  await page.evaluate((next) => (window as unknown as { __fmDev: { setScriptDiet(s: object): void } }).__fmDev.setScriptDiet(next), settings);
}

async function playTurn(page: Page, action: string): Promise<Turn> {
  return page.evaluate(async (text) => {
    const w = window as unknown as {
      __fmDev: {
        scriptSlices?(): { chains: Chain[] }; resetScriptSlices?(): void; answeredPrompts?(): number;
        preludeProbe(): Probe[]; resetPreludeProbe(): void;
      };
      __baseline: { runScript(actions: string[]): Promise<void> };
    };
    // The recorder's hooks register when the first chain starts, so the warm turn has none yet.
    w.__fmDev.resetScriptSlices?.();
    w.__fmDev.resetPreludeProbe();
    const answeredBefore = w.__fmDev.answeredPrompts?.() ?? 0;
    const t0 = performance.now();
    await w.__baseline.runScript([text]);
    const turnMs = performance.now() - t0;
    return { turnMs, chains: w.__fmDev.scriptSlices?.().chains ?? [], probes: w.__fmDev.preludeProbe(), answered: (w.__fmDev.answeredPrompts?.() ?? 0) - answeredBefore };
  }, action);
}

const f = (n: number) => n.toFixed(1);
const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
const avg = (values: number[]) => (values.length ? sum(values) / values.length : 0);
const runsOf = (turn: Turn, timing: string) => turn.chains.filter((chain) => chain.timing === timing).flatMap((chain) => chain.runs);

function turnLine(label: string, turn: Turn): string {
  const parts = ['before', 'after', 'output'].flatMap((timing) => {
    const runs = runsOf(turn, timing);
    return runs.length ? [`${timing} ${runs.length} runs, evaluation ${f(sum(runs.map((run) => run.evalMs)))} ms`] : [];
  });
  return `${label}: turn ${f(turn.turnMs)} ms; ${parts.join('; ')}; ${turn.answered} prompts answered`;
}

function probeReport(probes: Probe[]): string {
  const lines = [`probe: ${probes.length} runs, ${probes.filter((p) => p.dynamic).length} reach dynamically, ${probes.filter((p) => p.error).length} errors`];
  const rows = probes.length <= 40 ? probes : [];
  for (const p of rows) {
    lines.push(`  code ${(p.codeBytes / 1024).toFixed(0)} KB, program ${(p.programBytes / 1024).toFixed(0)} KB -> diet ${(p.dietBytes / 1024).toFixed(0)} KB; prelude eval full ${f(p.fullMs)} / diet ${f(p.dietMs)} / lazy ${f(p.lazyMs)} ms; drops ${p.dropped.join(',') || 'none'}`);
  }
  const ok = probes.filter((p) => !p.error);
  const drops = new Map<string, number>();
  for (const p of probes) drops.set(p.dropped.join(',') || 'none', (drops.get(p.dropped.join(',') || 'none') ?? 0) + 1);
  for (const [dropped, runs] of drops) lines.push(`  ${runs} runs drop: ${dropped}`);
  const full = sum(ok.map((p) => p.fullMs));
  const diet = sum(ok.map((p) => p.dietMs));
  const lazy = sum(ok.map((p) => p.lazyMs));
  lines.push(`  totals over ${ok.length} runs: full ${f(full)} ms, diet ${f(diet)} ms (${f(100 * (1 - diet / full))}% less, ${f((full - diet) / ok.length)} ms a run), lazy ${f(lazy)} ms (${f(100 * (1 - lazy / full))}% less)`);
  lines.push(`  average program ${f(avg(ok.map((p) => p.programBytes)) / 1024)} KB, diet ${f(avg(ok.map((p) => p.dietBytes)) / 1024)} KB`);
  const names = [...new Set(ok.flatMap((p) => (p.marginal ?? []).map((m) => m.name)))];
  lines.push('  prelude: average KB / marginal ms (a negative step is noise)');
  for (const name of names) {
    const steps = ok.flatMap((p) => (p.marginal ?? []).filter((m) => m.name === name));
    lines.push(`    ${name.padEnd(13)} ${f(avg(steps.map((s) => s.bytes)) / 1024).padStart(7)} KB ${f(avg(steps.map((s) => s.ms))).padStart(7)} ms (${steps.length} runs)`);
  }
  return lines.join('\n');
}

const FIXTURES = [
  { name: 'many-runs', fixture: 'scriptLandingMany', prompts: false },
  { name: 'few-huge-Scripts', fixture: 'scriptLandingBig', prompts: true },
] as const;

test.describe('Prelude diet and engine by need', () => {
  // eslint-disable-next-line no-empty-pattern -- Playwright requires a destructuring first argument.
  test.beforeEach(({}, testInfo) => {
    test.skip(!process.env.E2E_PERF, 'A measurement, not a check: set E2E_PERF=1');
    test.skip(testInfo.project.name !== 'desktop', 'One viewport is enough for a main-thread measure');
  });

  for (const { name, fixture, prompts } of FIXTURES) {
    test(`${name}: baseline, engine by need, prelude probe`, async ({ page }) => {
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
      // Alternate the two engine settings, so load drift hits both alike.
      const pairs: string[] = [];
      for (let round = 1; round <= 3; round += 1) {
        await setDiet(page, { engineByNeed: false });
        pairs.push(turnLine(`baseline ${round}`, await playTurn(page, `I walk on, round ${round}.`)));
        await setDiet(page, { engineByNeed: true });
        pairs.push(turnLine(`engine by need ${round}`, await playTurn(page, `I walk on again, round ${round}.`)));
      }
      await setDiet(page, { engineByNeed: false, probe: true, probeMarginal: true });
      const probed = await playTurn(page, 'I walk on at last.');
      await setDiet(page, { probe: false, probeMarginal: false });
      console.log(`\n${name}\n${pairs.join('\n')}\n${probeReport(probed.probes)}`);
      expect(problems).toEqual([]);
      expect(probed.probes.filter((p) => p.error)).toEqual([]);
    });
  }
});
