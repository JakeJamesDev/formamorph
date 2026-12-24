import { expect, test, type Page, type Route } from '@playwright/test';
import { DOWNLOAD_SAMPLES, type DownloadSample } from '../src/lib/downloads/downloadSampleNames';
import voicePin from '../src/lib/tts/kokoroModelPin.json' with { type: 'json' };
import { gotoDev, openApp } from './app';

// Settings › Data › Downloads. A row's line changes to progress, an error or a reason, and its button to Cancel,
// Retry or nothing. No control in the list or under it may move when that happens. Only a real layout shows that.
test.beforeEach(async ({ page }, { project }) => {
  await page.setViewportSize(project.name === 'mobile' ? { width: 390, height: 844 } : { width: 1280, height: 800 });
});

const list = (page: Page) => page.locator('[data-surface-target="settings.data#downloads"]');

const show = (page: Page, sample: DownloadSample) =>
  gotoDev(page, 'mainMenu', { modal: 'settings', tab: 'data', subtab: 'downloads', mode: 'advanced', fixture: `downloads-${sample}` });

/** Where each control of the tab is. An item's Download, Cancel and Retry are one control, and the slot it stands in can be empty. */
const positions = (page: Page, item = 'Character Mentions') => page.getByRole('tabpanel', { name: 'Data' }).evaluate((panel, name) => {
  const at = (element: Element) => {
    const { x, y, width, height } = element.getBoundingClientRect();
    return [x, y, width, height].map((n) => Math.round(n * 10) / 10).join(' ');
  };
  const downloads = panel.querySelector('[data-surface-target="settings.data#downloads"]')!;
  const action = [...downloads.querySelectorAll('button')].find((button) => new RegExp(`^(Download|Cancel|Retry) ${name}`).test(button.getAttribute('aria-label') ?? ''));
  return {
    action: action ? at(action) : null,
    rest: [...panel.querySelectorAll('button, [role=checkbox], [role=slider], h3')]
      // The text of a cut error is a button too, over its own line.
      .filter((control) => control !== action && !control.getAttribute('aria-label')?.startsWith('Download failed'))
      .map((control) => `${control.getAttribute('aria-label') ?? control.textContent ?? ''} ${at(control)}`),
  };
}, item);

/** The positions once the dialog's zoom and the landing scroll are over. */
async function settledPositions(page: Page, item?: string) {
  let last = await positions(page, item);
  await expect(async () => {
    const before = last;
    await page.waitForTimeout(200);
    last = await positions(page, item);
    expect(last).toEqual(before);
  }).toPass();
  return last;
}

test('no control moves between any two states', async ({ page }) => {
  await openApp(page);
  await show(page, 'absent');
  await expect(list(page).getByRole('button', { name: 'Download Character Mentions' })).toBeVisible();
  const before = await settledPositions(page);
  expect(before.action).not.toBeNull();
  expect(before.rest.length).toBeGreaterThan(5);
  const actions: Record<(typeof DOWNLOAD_SAMPLES)[number], string | null> = {
    absent: 'Download', preparing: 'Cancel', progress: 'Cancel', installing: null, update: 'Cancel', ready: null, failed: 'Retry',
    longError: 'Retry', unsupported: 'Download', unsupportedWithFiles: 'Download',
  };
  for (const sample of DOWNLOAD_SAMPLES) {
    await show(page, sample);
    const name = actions[sample];
    const action = list(page).getByRole('button', { name: /^(Download|Cancel|Retry) Character Mentions/ });
    if (name) await expect(action, sample).toHaveText(name);
    else await expect(action, sample).toHaveCount(0);
    const now = await positions(page);
    expect(now.rest, sample).toEqual(before.rest);
    if (name) expect(now.action, sample).toBe(before.action);
  }
});

test('Download, Cancel and the end of a download keep the pointer on the same spot', async ({ page }) => {
  await openApp(page);
  await show(page, 'absent');
  const download = list(page).getByRole('button', { name: 'Download Character Mentions' });
  await expect(download).toBeVisible();
  const before = await settledPositions(page);
  await download.click();
  const cancel = list(page).getByRole('button', { name: 'Cancel Character Mentions Download' });
  await expect(cancel).toBeVisible();
  expect(await positions(page)).toEqual(before);
  // A second click on the same spot undoes the first.
  await cancel.click();
  await expect(download).toBeVisible();
  expect(await positions(page)).toEqual(before);
  await download.click();
  await expect(cancel).toHaveCount(0, { timeout: 15_000 });
  expect((await positions(page)).rest).toEqual(before.rest);
  // Nothing stands under the pointer once the download is in.
  const [x, y, width, height] = before.action!.split(' ').map(Number);
  const under = await page.evaluate(([px, py]) => document.elementFromPoint(px, py)?.closest('button')?.textContent ?? null, [x + width / 2, y + height / 2]);
  expect(under).toBeNull();
});

test('a long error is cut in its line and opens in full on hover, on focus and on a press', async ({ page }, { project }) => {
  await openApp(page);
  // A fresh profile adds the default worlds first, and the page answers no poll while it does.
  await page.getByText('Loaded default worlds').waitFor({ state: 'visible' });
  await show(page, 'longError');
  const error = list(page).getByRole('button', { name: /^Download failed: The connection/ });
  await expect(error).toBeVisible();
  await settledPositions(page);
  const full = page.getByText(/no Retry-After header from the server/);
  const shown = () => full.evaluateAll((nodes) => nodes.filter((node) => !node.closest('[data-surface-target]')).length);
  // The landing focuses the first control, which is the error.
  const retry = list(page).getByRole('button', { name: 'Retry Character Mentions Download' });
  await retry.focus();
  await expect.poll(shown).toBe(0);
  const touch = project.name === 'mobile';
  // A touch screen has no hover; the press below is its way to the text.
  if (!touch) {
    await error.hover();
    await expect.poll(shown, 'hover').toBe(1);
    await page.mouse.move(1, 1);
    await expect.poll(shown).toBe(0);
  }
  await retry.focus();
  await page.keyboard.press('Shift+Tab');
  await expect(error).toBeFocused();
  await expect.poll(shown, 'focus').toBe(1);
  await (touch ? error.tap() : error.click());
  await expect(page.locator('[data-radix-popper-content-wrapper]').getByText(/no Retry-After header/)).toBeVisible();
});

test('the real row turns Character Mentions on, off with Cancel, and shows why a download failed', async ({ page }) => {
  let answer: (() => void) | undefined;
  const held = new Promise<void>((resolve) => { answer = resolve; });
  await page.route('**/coref-dev/manifest.json', async (route) => {
    await held;
    await route.fulfill({ status: 503, body: '' }).catch(() => {}); // a canceled request takes no answer
  });
  await openApp(page);
  await gotoDev(page, 'mainMenu', { modal: 'settings', tab: 'data', subtab: 'downloads', mode: 'simple' });
  const saved = () => page.evaluate(() => localStorage.getItem('FORMAMORPH_characterMentions'));
  const download = list(page).getByRole('button', { name: 'Download Character Mentions' });
  const cancel = list(page).getByRole('button', { name: 'Cancel Character Mentions Download' });
  await expect(download).toBeVisible();
  const before = await settledPositions(page);

  await download.click();
  await expect(cancel).toBeVisible();
  expect(await positions(page)).toEqual(before);
  expect(await saved()).toBe('true');
  await cancel.click();
  await expect(download).toBeVisible();
  expect(await saved()).toBe('false');

  await download.click();
  answer!();
  await expect(list(page).getByRole('button', { name: 'Retry Character Mentions Download' })).toBeVisible();
  await expect(list(page).getByText(/^Download failed: .*503/)).toBeVisible();
  expect(await positions(page)).toEqual(before);
  expect(await saved()).toBe('true');
});

// Text to Speech is one item of the list and of the game's window. Both read the same download.
test.describe('the voice model', () => {
  test.slow(); // each test waits for a fresh profile's default worlds
  const WEIGHTS = /Kokoro[^?]*\/onnx\/model\.onnx$/;

  /** Gives the page a graphics card, and answers every voice file but the large one, which `weights` answers. */
  async function openWithVoiceHost(page: Page, weights: (route: Route) => Promise<void>) {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'gpu', { configurable: true, value: { requestAdapter: async () => ({}) } });
    });
    await page.route(/huggingface\.co/, async (route) => {
      const { pathname } = new URL(route.request().url());
      const file = voicePin.files.find(({ path }) => pathname.endsWith(`/${path}`));
      if (WEIGHTS.test(pathname)) await weights(route);
      else await route.fulfill({ body: Buffer.alloc(file?.size ?? 1024) });
    });
    // The game asks the endpoint for its models, and covers the window when none answers.
    await page.route('**/v1/models', (route) => route.fulfill({ json: { data: [{ id: 'e2e-model' }] } }));
    await openApp(page, { FORMAMORPH_endpointUrl: 'http://localhost:9999/v1/chat/completions' });
    // A fresh profile adds the default worlds first, and the page answers no poll while it does.
    await page.getByText('Loaded default worlds').waitFor({ state: 'visible' });
  }

  const openList = (page: Page) => gotoDev(page, 'mainMenu', { modal: 'settings', tab: 'data', subtab: 'downloads', mode: 'simple' });

  test('its row holds no room for the WebGPU reason on a device with a graphics card', async ({ page }, { project }) => {
    await openWithVoiceHost(page, (route) => route.abort());
    await openList(page);
    await expect(list(page).getByRole('button', { name: 'Download Text to Speech' })).toBeEnabled();
    await settledPositions(page, 'Text to Speech');
    const rows = await list(page).evaluate((section) => [...section.querySelectorAll('button[aria-label^="Delete "]')].map((button) => {
      const row = button.closest('.grid')!;
      const middle = (element: Element) => { const { top, height } = element.getBoundingClientRect(); return top + height / 2; };
      const lines = row.querySelector('[data-download-lines]')!;
      return { name: button.getAttribute('aria-label'), height: row.getBoundingClientRect().height, off: Math.abs(middle(lines) - middle(button)) };
    }));
    expect(rows.map(({ name }) => name)).toContain('Delete Text to Speech');
    for (const { name, off } of rows) expect(off, name!).toBeLessThan(1);
    // A mobile screen wraps the errors that each row does hold room for.
    if (project.name !== 'mobile') expect(new Set(rows.map(({ height }) => Math.round(height))).size).toBe(1);
  });

  test('its row downloads, cancels and shows a failure without moving a control', async ({ page }) => {
    let answer: (() => void) | undefined;
    const held = new Promise<void>((resolve) => { answer = resolve; });
    await openWithVoiceHost(page, async (route) => {
      await held;
      await route.fulfill({ status: 503, body: '' }).catch(() => {}); // a canceled request takes no answer
    });
    await openList(page);
    const download = list(page).getByRole('button', { name: 'Download Text to Speech' });
    const cancel = list(page).getByRole('button', { name: 'Cancel Text to Speech Download' });
    await expect(download).toBeEnabled();
    const before = await settledPositions(page, 'Text to Speech');
    expect(before.action).not.toBeNull();

    await download.click();
    await expect(cancel).toBeVisible();
    await expect(list(page).getByText(/ \/ 310 MB$/)).toBeVisible();
    expect((await positions(page, 'Text to Speech')).action).toBe(before.action);
    await cancel.click();
    await expect(download).toBeVisible();

    await download.click();
    answer!();
    await expect(list(page).getByRole('button', { name: 'Retry Text to Speech Download' })).toBeVisible();
    await expect(list(page).getByText(/^Download failed: .*503/)).toBeVisible();
    expect((await positions(page, 'Text to Speech')).action).toBe(before.action);
  });

  test('its row gives the reason when the browser has no WebGPU', async ({ page }) => {
    await page.addInitScript(() => { Object.defineProperty(navigator, 'gpu', { configurable: true, value: undefined }); });
    await openApp(page);
    await openList(page);
    await expect(list(page).getByText(/^This browser doesn't support WebGPU/)).toBeVisible();
    await expect(list(page).getByRole('button', { name: 'Download Text to Speech' })).toBeDisabled();
  });

  test('its window keeps Load Model in place, and the list shows the same download', async ({ page }) => {
    let answer: (() => void) | undefined;
    const held = new Promise<void>((resolve) => { answer = resolve; });
    await openWithVoiceHost(page, async (route) => {
      await held;
      await route.fulfill({ status: 503, body: '' }).catch(() => {});
    });
    await gotoDev(page, 'gameViewer', { modal: 'tts' });
    const dialog = page.getByRole('dialog', { name: 'Text to Speech' });
    const load = dialog.getByRole('button', { name: 'Load Model' });
    await expect(load).toBeEnabled();
    await page.waitForTimeout(400); // the dialog's zoom
    const before = await load.boundingBox();
    await load.click();
    await expect(dialog.getByText(/ \/ 310 MB$/)).toBeVisible();
    expect(await load.boundingBox()).toEqual(before);

    // Leaving the game leaves the download running, and the list shows it.
    await openList(page);
    await expect(list(page).getByRole('button', { name: 'Cancel Text to Speech Download' })).toBeVisible();
    answer!();
    await expect(list(page).getByText(/^Download failed: .*503/)).toBeVisible();

    await gotoDev(page, 'gameViewer', { modal: 'tts' });
    const error = dialog.getByText(/^Download failed: .*503/);
    await expect(error).toBeVisible();
    await page.waitForTimeout(400);
    // The line wraps on a narrow screen, so the whole text shows.
    expect(await error.evaluate((p) => p.scrollHeight - p.clientHeight)).toBeLessThanOrEqual(1);
    expect(await load.boundingBox()).toEqual(before);
  });
});

// The desktop app on Windows has one more row. Its state comes from the main process, which the test plays.
test.describe('the CUDA engine', () => {
  type Status = Record<string, unknown>;
  const BASE = { nvidia: true, support: { supported: true }, downloadBytes: 597_095_257, storedBytes: 0 };
  const ABSENT = { ...BASE, state: 'not-installed', partialBytes: 0 };
  const running = (received: number, phase: string) => ({ ...BASE, state: 'downloading', received, total: BASE.downloadBytes, phase, storedBytes: received });
  const INSTALLED = { ...BASE, state: 'installed', tag: 'b9', storedBytes: 779_369_069 };
  const OLD_DRIVER = { supported: false, reason: 'driver-too-old', driverFloor: 580, cardName: 'NVIDIA GeForce RTX 3060' };

  async function openDesktop(page: Page, first: Status) {
    await page.addInitScript((status) => {
      const listeners = new Set<(s: unknown) => void>();
      let now: unknown = status;
      const engine = { status: 'stopped', modelPath: null, modelId: null, port: null, error: null };
      Object.assign(window, {
        __pushCuda(next: unknown) { now = next; listeners.forEach((listener) => listener(next)); },
        formamorphDesktop: {
          fetch: async () => ({ ok: false, status: 503, body: '' }),
          cuda: {
            status: async () => now, install: async () => now, cancel: async () => true, remove: async () => now, retry: async () => now,
            onStatus(listener: (s: unknown) => void) { listeners.add(listener); return () => listeners.delete(listener); },
          },
          llm: {
            status: async () => engine, onStatus: () => () => {}, setOptions: async () => engine, setContextOverflow: async () => engine,
            listModels: async () => [], listInstalled: async () => [], listPartials: async () => [],
            listDevices: async () => ({ backend: null, devices: [], autoPick: null }),
          },
        },
      });
    }, first);
    await openApp(page);
  }
  const push = (page: Page, status: Status) =>
    page.evaluate((next) => { (window as unknown as { __pushCuda: (s: unknown) => void }).__pushCuda(next); }, status);
  const openList = (page: Page) => gotoDev(page, 'mainMenu', { modal: 'settings', tab: 'data', subtab: 'downloads', mode: 'simple' });

  test('no state of its row moves a control', async ({ page }) => {
    await openDesktop(page, ABSENT);
    await openList(page);
    await expect(list(page).getByRole('button', { name: 'Download CUDA Engine' })).toBeVisible();
    const before = await settledPositions(page, 'CUDA Engine');
    expect(before.action).not.toBeNull();
    const failed = (error: Status) => ({ ...ABSENT, partialBytes: 2e8, storedBytes: 2e8, error });
    const states: [Status, RegExp, string | null][] = [
      [running(2e8, 'download'), /^200 MB of 597 MB$/, 'Cancel'],
      [running(BASE.downloadBytes, 'verify'), /^Checking the files/, null],
      [running(BASE.downloadBytes, 'unpack'), /^Installing/, null],
      [INSTALLED, /^779 MB on this device$/, null],
      [{ ...ABSENT, partialBytes: 2e8, storedBytes: 2e8 }, /^200 MB of 597 MB downloaded$/, 'Download'],
      [{ ...ABSENT, state: 'stale', tag: 'b8', storedBytes: 779e6 }, /^CUDA needs new files/, 'Download'],
      [failed({ kind: 'no-space', neededBytes: 1_363_265_321, freeBytes: 8e8 }), /^Not enough free space/, 'Retry'],
      [failed({ kind: 'digest', asset: 'a.zip' }), /^The download was damaged/, 'Retry'],
      [failed({ kind: 'failed', message: 'HTTP 503' }), /^The download failed \(HTTP 503\)/, 'Retry'],
    ];
    for (const [status, text, action] of states) {
      await push(page, status);
      await expect(list(page).getByText(text), String(text)).toBeVisible();
      const now = await positions(page, 'CUDA Engine');
      expect(now.rest, String(text)).toEqual(before.rest);
      expect(now.action, String(text)).toBe(action && before.action);
      if (action) await expect(list(page).getByRole('button', { name: new RegExp(`^${action} CUDA Engine`) })).toBeVisible();
    }
  });

  test('Delete on a card that cannot use the files moves no row', async ({ page }) => {
    await openDesktop(page, { ...INSTALLED, support: OLD_DRIVER });
    await openList(page);
    await expect(list(page).getByText(/^Your NVIDIA driver is too old/)).toBeVisible();
    const before = await settledPositions(page, 'CUDA Engine');
    await push(page, { ...BASE, support: OLD_DRIVER, state: 'unsupported' });
    await expect(list(page).getByRole('button', { name: 'Delete CUDA Engine' })).toBeDisabled();
    expect(await positions(page, 'CUDA Engine')).toEqual(before);
  });

  test('a list that is open when the card is found keeps its rows', async ({ page }) => {
    await openDesktop(page, { ...BASE, nvidia: false, support: { supported: false, reason: 'no-nvidia-card' }, state: 'unsupported' });
    await openList(page);
    await expect(list(page).getByRole('button', { name: 'Delete Linked Images' })).toBeVisible();
    const before = await settledPositions(page);
    await push(page, ABSENT);
    await page.waitForTimeout(200);
    expect(await positions(page)).toEqual(before);
    await page.keyboard.press('Escape');
    await expect(list(page)).toHaveCount(0);
    await gotoDev(page, 'mainMenu'); // the same route twice opens nothing
    await openList(page);
    await expect(list(page).getByRole('button', { name: 'Download CUDA Engine' })).toBeVisible();
  });
});

// The model of the semantic features. The game, the help window and the list wait for one download.
test.describe('the Semantic Model', () => {
  const VOICE_FILE = 'https://huggingface.co/voice/resolve/abc/onnx/model.onnx';
  const openList = (page: Page) => gotoDev(page, 'mainMenu', { modal: 'settings', tab: 'data', subtab: 'downloads', mode: 'advanced' });
  const cached = (page: Page) => page.evaluate(async () => (await (await caches.open('transformers-cache')).keys()).map(({ url }) => url));
  const saved = (page: Page, key: string) => page.evaluate((name) => localStorage.getItem(`FORMAMORPH_${name}`), key);

  test('its row downloads, cancels and shows a failure without moving a control or changing a setting', async ({ page }) => {
    let answer: (() => void) | undefined;
    const held = new Promise<void>((resolve) => { answer = resolve; });
    await page.route(/huggingface\.co/, async (route) => {
      await held;
      await route.fulfill({ status: 503, body: '' }).catch(() => {}); // a canceled request takes no answer
    });
    await openApp(page, { FORMAMORPH_semanticLore: true });
    await openList(page);
    const button = (action: string) => list(page).getByRole('button', { name: new RegExp(`^${action} Semantic Model`) });
    await expect(button('Download')).toBeEnabled();
    const before = await settledPositions(page, 'Semantic Model');
    expect(before.action).not.toBeNull();

    await button('Download').click();
    await expect(button('Cancel')).toBeVisible();
    expect(await positions(page, 'Semantic Model')).toEqual(before);
    await button('Cancel').click();
    await expect(button('Download')).toBeVisible();
    expect(await positions(page, 'Semantic Model')).toEqual(before);

    await button('Download').click();
    answer!();
    await expect(button('Retry')).toBeVisible();
    await expect(list(page).getByText(/^Download failed: /)).toBeVisible();
    expect(await positions(page, 'Semantic Model')).toEqual(before);
    // No game asked for the model, so nothing waited for the canceled download.
    expect(await saved(page, 'semanticLore')).toBe('true');
  });

  test('its Delete names what turns off, removes only its files, and the next session downloads nothing', async ({ page }) => {
    const requests: string[] = [];
    await page.context().route(/huggingface\.co/, async (route) => {
      requests.push(route.request().url());
      await route.abort();
    });
    await openApp(page, {
      FORMAMORPH_semanticLore: true, FORMAMORPH_memoryDigests: true, FORMAMORPH_memoryPriority: 0.5,
      FORMAMORPH_helpSettings: { semanticOffer: 'decided', sources: { semantic: true } },
    });
    const FILES = await page.evaluate(`import('/src/lib/embeddingModelFiles.ts').then((m) => m.EMBEDDING_MODEL_URLS)`) as string[];
    expect(FILES).toHaveLength(5);
    await page.evaluate(async (urls) => {
      const cache = await caches.open('transformers-cache');
      await Promise.all(urls.map((url) => cache.put(url, new Response(new Uint8Array(1048576)))));
    }, [...FILES, VOICE_FILE]);
    await openList(page);
    const size = `${FILES.length} MB`;
    await expect(list(page).getByText(`${size} on this device`)).toBeVisible();
    const before = await settledPositions(page, 'Semantic Model');
    expect(before.action).toBeNull();

    await list(page).getByRole('button', { name: 'Delete Semantic Model' }).click();
    const confirm = page.getByRole('alertdialog', { name: 'Delete Semantic Model?' });
    await expect(confirm).toContainText(`This turns off Memory Priority, Semantic Lore, and Semantic Search and frees ${size}.`);
    await confirm.getByRole('button', { name: 'Delete' }).click();
    await expect(list(page).getByRole('button', { name: 'Download Semantic Model' })).toBeVisible();
    expect((await settledPositions(page, 'Semantic Model')).rest).toEqual(before.rest);
    expect(await cached(page)).toEqual([VOICE_FILE]);
    expect(await saved(page, 'semanticLore')).toBe('false');
    expect(await saved(page, 'memoryPriority')).toBe('0');
    expect(JSON.parse((await saved(page, 'helpSettings'))!)).toMatchObject({ sources: { semantic: false } });

    // A second page starts from what is saved. A reload would write the settings of `openApp` again.
    const next = await page.context().newPage();
    await page.close();
    await next.goto('/');
    await next.waitForFunction(() => '__fmDev' in window);
    await gotoDev(next, 'gameViewer', {});
    await expect(next.getByPlaceholder(/Type your action/)).toBeVisible();
    await next.waitForTimeout(500);
    expect(requests.filter((url) => FILES.includes(url))).toEqual([]);
  });
});
