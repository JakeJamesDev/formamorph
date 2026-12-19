import type { Page } from '@playwright/test';

/** Shared setup for the Script Landing perf specs. */

export const SETTINGS = {
  FORMAMORPH_endpointUrl: 'http://127.0.0.1:5190/v1/chat/completions',
  FORMAMORPH_thinkingMode: 'off', FORMAMORPH_choicesEnabled: false,
  FORMAMORPH_locationChangeEnabled: false, FORMAMORPH_memoryDigests: false, FORMAMORPH_aiClock: false,
};

/** Routes the model list and chat completions to a mock that streams `reply` (the stat pass gets a no-op change). */
export async function mockModel(page: Page, reply: string) {
  await page.route('**/api/v0/models', (route) => route.fulfill({ status: 404 }));
  await page.route('**/v1/models', (route) => route.fulfill({ json: { data: [{ id: 'e2e-model' }] } }));
  await page.route('**/chat/completions', async (route) => {
    const { messages } = route.request().postDataJSON();
    const system = messages.find((message: { role: string }) => message.role === 'system')?.content ?? '';
    const text = system.includes('stat tracker') ? 'Coin: +0' : reply;
    await route.fulfill({
      contentType: 'text/event-stream',
      body: `data: ${JSON.stringify({ choices: [{ delta: { content: text }, finish_reason: null }] })}\n\ndata: [DONE]\n\n`,
    });
  });
}

// Long tasks and frame times, kept for the whole page life; a turn reads the part inside its landing windows.
export const OBSERVE = `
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

export const f = (n: number) => n.toFixed(1);
