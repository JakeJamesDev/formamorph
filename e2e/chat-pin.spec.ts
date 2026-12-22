import { test, expect, type Page } from '@playwright/test';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { openApp } from './app';
import { seedActionList } from './actionList';

/**
 * Chat layout's pin, stream, Jump to Latest, and its view under a growing tray, in a real browser: jsdom has no
 * layout and no scroll.
 * The model is a local server that streams the narration in timed chunks, so the reply grows over many
 * frames the way a real one does. `page.route` can only answer a request in one piece.
 */

const PARAGRAPH = 'The White Room hums around you, and the seam in the far wall widens by a finger. ' +
  'A cold draft slides out of it and carries the smell of rain on stone. ';
// Long enough to go well past the fold at both viewport sizes.
const LONG_REPLY = Array.from({ length: 14 }, () => PARAGRAPH.repeat(3)).join('\n\n');
const SHORT_REPLY = 'The console blinks once.';
const CHUNK_CHARS = 48;
const CHUNK_GAP_MS = 25;
// Frames a view must hold still to count as settled, and frames a pin gets to land.
const STILL_FRAMES = 30;
const PIN_FRAMES = 90;
/** A layout read can stall for seconds on a loaded machine. */
const SETTLE = { timeout: 20_000 };

let server: Server;
let endpoint = '';
let reply = LONG_REPLY;
// While set, a reply stops after its first chunk until this resolves.
let hold: Promise<void> | null = null;

test.beforeAll(async () => {
  server = createServer((req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', '*');
    if (req.method === 'OPTIONS') { res.writeHead(204).end(); return; }
    if (req.url?.endsWith('/v1/models')) { res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ data: [{ id: 'e2e-model' }] })); return; }
    if (!req.url?.endsWith('/chat/completions')) { res.writeHead(404).end(); return; }
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      const system = JSON.parse(body).messages.find((m: { role: string }) => m.role === 'system')?.content ?? '';
      const text = system.includes('stat tracker') ? 'No changes.' : reply;
      res.writeHead(200, { 'Content-Type': 'text/event-stream' });
      const chunks = text.match(new RegExp(`[\\s\\S]{1,${CHUNK_CHARS}}`, 'g')) ?? [];
      const send = async (i: number) => {
        if (i === 1) await hold;
        if (i === chunks.length) { res.end('data: [DONE]\n\n'); return; }
        res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: chunks[i] }, finish_reason: null }] })}\n\n`);
        setTimeout(() => send(i + 1), CHUNK_GAP_MS);
      };
      send(0);
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  endpoint = `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1/chat/completions`;
});

test.afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

test.beforeEach(() => { reply = LONG_REPLY; hold = null; });

/** Start recording the scroll offset on every frame; `stop` ends it and returns the offsets. */
async function recordFrames(page: Page, limit = Infinity) {
  await page.evaluate((max) => {
    const sc = document.querySelector<HTMLElement>('[data-chat-scroller]')!;
    const w = window as unknown as { __frames: number[]; __recording: boolean };
    w.__frames = [];
    w.__recording = true;
    const tick = () => {
      w.__frames.push(sc.scrollTop);
      if (w.__recording && w.__frames.length < max) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, limit);
  return {
    filled: (count: number) => page.waitForFunction((n) => (window as unknown as { __frames: number[] }).__frames.length >= n, count),
    stop: () => page.evaluate(() => {
      const w = window as unknown as { __frames: number[]; __recording: boolean };
      w.__recording = false;
      return w.__frames;
    }),
  };
}

/** Frames in which the offset moved by a pixel or more. */
const movingFrames = (frames: number[]) => frames.filter((v, i) => i > 0 && Math.abs(v - frames[i - 1]) >= 1).length;

/**
 * Offsets strictly between where the frames start and where they land: the path of a glide. A resize clamp
 * (the action input shrinks on submit) moves away from the landing, so it is not one.
 */
const glideFrames = (frames: number[]) => {
  const [from, to] = [frames[0], frames[frames.length - 1]];
  return frames.filter((v) => v > Math.min(from, to) + 1 && v < Math.max(from, to) - 1).length;
};

/** The scroll offsets over the next `count` frames. */
async function nextFrames(page: Page, count: number): Promise<number[]> {
  const frames = await recordFrames(page, count);
  await frames.filled(count);
  return frames.stop();
}

async function openChat(page: Page) {
  page.on('pageerror', (error) => console.error(error.message));
  await page.route('**/api/v0/models', (route) => route.fulfill({ status: 404 }));
  await openApp(page, {
    FORMAMORPH_endpointUrl: endpoint,
    FORMAMORPH_narrationLayout: 'chat',
    FORMAMORPH_thinkingMode: 'off', FORMAMORPH_choicesEnabled: false,
    FORMAMORPH_locationChangeEnabled: false, FORMAMORPH_memoryDigests: false, FORMAMORPH_aiClock: false,
  }, { url: '/#dev?view=gameViewer&fixture=whiteRoom' });
  await page.locator('[data-chat-scroller] article').first().waitFor();
  // The list opens at the bottom over a few frames; start once it rests there.
  await expect.poll(async () => {
    const frames = await nextFrames(page, 10);
    return movingFrames(frames) === 0 && (await geometry(page)).atBottom;
  }, SETTLE).toBe(true);
}

/** The scroller's offset, and the latest turn's top and content end relative to the viewport top. */
const geometry = (page: Page) => page.evaluate(() => {
  const sc = document.querySelector<HTMLElement>('[data-chat-scroller]')!;
  const top = sc.getBoundingClientRect().top;
  const turns = sc.querySelectorAll('article');
  const latest = turns[turns.length - 1];
  return {
    scrollTop: sc.scrollTop,
    viewportHeight: sc.clientHeight,
    atBottom: Math.abs(sc.scrollTop + sc.clientHeight - sc.scrollHeight) < 2,
    latestLabel: latest.getAttribute('aria-label'),
    latestTop: latest.getBoundingClientRect().top - top,
    latestEnd: latest.querySelector('[data-content-end]')!.getBoundingClientRect().top - top,
  };
});

const streaming = (page: Page) => page.getByRole('button', { name: /New Text Below/ });
const jump = (page: Page) => page.getByRole('button', { name: /^Jump to Latest/ });
const send = (page: Page) => page.getByRole('button', { name: 'Send' });

async function submit(page: Page, action: string) {
  const input = page.getByPlaceholder(/Type your action/);
  await input.fill(action);
  await input.press('Enter');
}

async function pinnedAtTop(page: Page) {
  await expect.poll(async () => Math.abs((await geometry(page)).latestTop), { timeout: 10_000 }).toBeLessThan(2);
}

/** Wheel up into history, far enough that the latest turn leaves the view. */
async function scrollIntoHistory(page: Page) {
  const box = (await page.locator('[data-chat-scroller]').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  for (let i = 0; i < 12; i++) await page.mouse.wheel(0, -400);
  await expect(jump(page)).toBeVisible();
}

test('a submit pins its turn to the viewport top, and the view holds through a long stream', async ({ page }) => {
  await openChat(page);

  // Frames from the submit: the smooth pin moves over more than one of them.
  const pinFrames = await recordFrames(page, PIN_FRAMES);
  await submit(page, 'I step through the seam.');
  await expect.poll(async () => (await geometry(page)).latestLabel).toBe('Turn 9');
  await pinnedAtTop(page);
  await pinFrames.filled(PIN_FRAMES);
  expect(movingFrames(await pinFrames.stop())).toBeGreaterThan(1);

  // The action bubble sits at the top of the viewport, inside the turn's padding.
  const action = await page.locator('[data-chat-scroller] article').last().getByText('I step through the seam.').boundingBox();
  const scroller = await page.locator('[data-chat-scroller]').boundingBox();
  expect(action!.y - scroller!.y).toBeGreaterThanOrEqual(0);
  expect(action!.y - scroller!.y).toBeLessThan(32);

  // From the pin to the end of the stream the offset never moves, while the reply grows past the fold.
  const pinned = (await geometry(page)).scrollTop;
  const stream = await recordFrames(page);
  await expect(send(page)).toBeEnabled({ timeout: 60_000 });
  const samples = await stream.stop();
  expect(samples.length).toBeGreaterThan(10);
  expect(Math.max(...samples.map((s) => Math.abs(s - pinned)))).toBeLessThan(1);
  const done = await geometry(page);
  expect(done.latestTop).toBeCloseTo(0, 0);
  expect(done.latestEnd).toBeGreaterThan(done.viewportHeight);
});

test('Regenerate pins the new reply to the viewport top', async ({ page }) => {
  reply = SHORT_REPLY;
  await openChat(page);
  await submit(page, 'I tap the console.');
  await expect(send(page)).toBeEnabled({ timeout: 30_000 });
  await pinnedAtTop(page);
  // Scroll up a little, so the pin has to move the view while the latest bubble's row stays in reach.
  const box = (await page.locator('[data-chat-scroller]').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, -150);
  await expect.poll(async () => (await geometry(page)).latestTop).toBeGreaterThan(100);

  await page.locator('[data-chat-scroller] article').last().getByRole('button', { name: 'Regenerate Narration' }).click();
  await expect(send(page)).toBeEnabled({ timeout: 30_000 });
  await pinnedAtTop(page);
  expect((await geometry(page)).latestLabel).toBe('Turn 9');
});

test('Jump to Latest shows while the reply runs past the fold, lands on its end, and hides', async ({ page }) => {
  await openChat(page);
  await expect(jump(page)).toBeHidden();
  await submit(page, 'I step through the seam.');
  // The reply grows below the fold while it streams, and the button says so.
  await expect(streaming(page)).toBeVisible({ timeout: 30_000 });
  await expect(send(page)).toBeEnabled({ timeout: 60_000 });
  await expect(jump(page)).toHaveText('Jump to Latest');

  await jump(page).click();
  // A long turn lands with its end at the viewport bottom.
  await expect.poll(async () => {
    const g = await geometry(page);
    return Math.abs(g.latestEnd - g.viewportHeight);
  }, { timeout: 10_000 }).toBeLessThan(2);
  await expect(jump(page)).toBeHidden();
});

test('under reduced motion the pin and Jump to Latest land without a glide', async ({ page }) => {
  reply = SHORT_REPLY;
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openChat(page);
  const pinFrames = await recordFrames(page, PIN_FRAMES);
  await submit(page, 'I tap the console.');
  await pinnedAtTop(page);
  await pinFrames.filled(PIN_FRAMES);
  expect(glideFrames(await pinFrames.stop())).toBe(0);

  await expect(send(page)).toBeEnabled({ timeout: 30_000 });
  // Up past the short turn's end but not so far that it unmounts, so the jump is one direct scroll.
  const box = (await page.locator('[data-chat-scroller]').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, -700);
  await expect(jump(page)).toBeVisible();
  const jumpFrames = await recordFrames(page, PIN_FRAMES);
  await jump(page).click();
  await pinnedAtTop(page);
  await jumpFrames.filled(PIN_FRAMES);
  expect(glideFrames(await jumpFrames.stop())).toBe(0);
});

test('a player scroll during Jump to Latest keeps the view where the player left it', async ({ page }) => {
  await openChat(page);
  await submit(page, 'I step through the seam.');
  await expect(send(page)).toBeEnabled({ timeout: 60_000 });
  await scrollIntoHistory(page);

  // The smooth jump is under way when the player wheels back up.
  const start = (await geometry(page)).scrollTop;
  await jump(page).click();
  await expect.poll(async () => (await geometry(page)).scrollTop).toBeGreaterThan(start + 1);
  await page.mouse.wheel(0, -300);
  await nextFrames(page, 2);
  // No re-aim pulls the view back down after the player took over.
  expect(movingFrames(await nextFrames(page, STILL_FRAMES * 2))).toBe(0);
  await expect(jump(page)).toBeVisible();
});

test('a short reply keeps its action at the top and shows no Jump to Latest', async ({ page }) => {
  reply = SHORT_REPLY;
  await openChat(page);
  await submit(page, 'I tap the console.');
  await expect(send(page)).toBeEnabled({ timeout: 30_000 });
  await pinnedAtTop(page);
  await expect(jump(page)).toBeHidden();
});

test('after a player scroll into history, Jump to Latest returns to a short turn with its action at the top', async ({ page }) => {
  reply = SHORT_REPLY;
  await openChat(page);
  await submit(page, 'I tap the console.');
  await expect(send(page)).toBeEnabled({ timeout: 30_000 });
  await pinnedAtTop(page);

  await scrollIntoHistory(page);
  // The view stays where the player left it.
  expect(movingFrames(await nextFrames(page, STILL_FRAMES))).toBe(0);

  await jump(page).click();
  await pinnedAtTop(page);
  await expect(jump(page)).toBeHidden();
});

test('a Regenerate that reopens the list leaves the end of the turn before in view, the tray buttons on', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'the stat edit that lists an action sits in a drawer on mobile');
  await openChat(page);

  await page.getByRole('button', { name: 'Edit Stats' }).click();
  const coin = page.getByRole('spinbutton', { name: 'Coin' });
  await coin.fill('70');
  await coin.press('Enter');
  await expect(tray(page)).toBeVisible();
  await submit(page, 'I step through the seam.');
  await expect.poll(async () => (await geometry(page)).latestLabel).toBe('Turn 9');
  await expect(tray(page)).toBeHidden();
  await expect(send(page)).toBeEnabled({ timeout: 60_000 });
  await jump(page).click();
  await expect.poll(async () => movingFrames(await nextFrames(page, 10)) === 0 && !(await jump(page).isVisible())).toBe(true);
  // Read a little way up: the Regenerate button stays on screen.
  const box = (await page.locator('[data-chat-scroller]').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, -60);

  await page.getByRole('button', { name: 'Regenerate Narration' }).click();

  await expect(page.getByPlaceholder(/Type your action/)).toHaveValue('I step through the seam.');
  await expect.poll(async () => (await geometry(page)).latestLabel).toBe('Turn 8');
  await expect.poll(async () => {
    const { latestEnd, viewportHeight } = await geometry(page);
    return latestEnd > 0 && latestEnd <= viewportHeight;
  }).toBe(true);
  await expect(undo(page)).toBeEnabled();
});

const ROWS = 10;
const tray = (page: Page) => page.getByTestId('action-list-tray');
const trayHeader = (page: Page) => tray(page).locator('button[aria-controls]');
const undo = (page: Page) => tray(page).getByRole('button', { name: 'Undo' });
const isMobile = (page: Page) => page.viewportSize()!.width < 768;

const seedList = (page: Page) => seedActionList(page, ROWS);

/** A panel action that lists a row: a stat edit. On mobile the stats sit on a panel of their own. */
async function addRow(page: Page) {
  if (isMobile(page)) await page.getByRole('tab', { name: 'Status' }).click();
  const coin = page.getByRole('spinbutton', { name: 'Coin' });
  if (!(await coin.isVisible())) await page.getByRole('button', { name: 'Edit Stats' }).click();
  await coin.fill('70');
  await coin.press('Enter');
  if (isMobile(page)) await page.getByRole('tab', { name: 'Game' }).click();
  await expect(tray(page)).toBeVisible();
}

/** The frames the tray's open or close takes, and then some. */
const trayRest = (page: Page) => nextFrames(page, STILL_FRAMES);

const atBottomWithEndInView = (page: Page) => expect.poll(async () => {
  const { atBottom, latestEnd, viewportHeight } = await geometry(page);
  return atBottom && latestEnd <= viewportHeight + 1;
}, SETTLE).toBe(true);

/** Shortens the window until the latest turn's content ends just above the foot of the list. */
async function leaveLittleRoom(page: Page) {
  const { latestEnd, viewportHeight } = await geometry(page);
  const size = page.viewportSize()!;
  await page.setViewportSize({ width: size.width, height: Math.round(size.height - (viewportHeight - latestEnd) + 8) });
  await expect.poll(async () => {
    const g = await geometry(page);
    return g.viewportHeight - g.latestEnd;
  }, SETTLE).toBeLessThan(12);
}

test('a new row and an unfold keep the end of the latest turn in view', async ({ page }) => {
  await openChat(page);
  // Jump to Latest leaves a long turn's end at the foot, a little above the bottom, where the browser holds nothing.
  await submit(page, 'I step through the seam.');
  await expect(send(page)).toBeEnabled({ timeout: 60_000 });
  await jump(page).click();
  await expect.poll(async () => {
    const g = await geometry(page);
    return !g.atBottom && Math.abs(g.latestEnd - g.viewportHeight) < 2;
  }, SETTLE).toBe(true);
  const before = (await geometry(page)).viewportHeight;

  await addRow(page);
  await expect.poll(async () => (await geometry(page)).viewportHeight).toBeLessThan(before);
  await atBottomWithEndInView(page);
  await expect(undo(page)).toBeEnabled();

  await trayHeader(page).click();
  await trayRest(page);
  await atBottomWithEndInView(page);

  await trayHeader(page).click();
  await trayRest(page);
  await atBottomWithEndInView(page);
  await expect(undo(page)).toBeEnabled();
});

test('a player above the end of the latest turn keeps their place while the tray folds and unfolds', async ({ page }) => {
  await seedList(page);
  await openChat(page);
  await trayHeader(page).click();
  await trayRest(page);
  const box = (await page.locator('[data-chat-scroller]').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, -150);
  await expect.poll(async () => { const g = await geometry(page); return g.latestEnd - g.viewportHeight; }, SETTLE).toBeGreaterThan(100);
  await nextFrames(page, STILL_FRAMES);
  const at = (await geometry(page)).scrollTop;

  for (let press = 0; press < 2; press++) {
    await trayHeader(page).click();
    await trayRest(page);
    expect((await geometry(page)).scrollTop).toBe(at);
  }
});

test('a Send that closes the tray still glides the new turn to the top', async ({ page }) => {
  await seedList(page);
  await openChat(page);
  await expect(tray(page)).toBeVisible();
  const pinFrames = await recordFrames(page, PIN_FRAMES);
  await submit(page, 'I step through the seam.');
  await expect(tray(page)).toHaveCount(0);
  await pinnedAtTop(page);
  await pinFrames.filled(PIN_FRAMES);
  expect(glideFrames(await pinFrames.stop())).toBeGreaterThan(0);
});

test('a short pinned turn stays pinned while its end fits under a new row', async ({ page }) => {
  reply = SHORT_REPLY;
  await openChat(page);
  await submit(page, 'I tap the console.');
  await expect(send(page)).toBeEnabled({ timeout: 30_000 });
  await pinnedAtTop(page);

  await addRow(page);
  await trayRest(page);
  const after = await geometry(page);
  expect(Math.abs(after.latestTop)).toBeLessThan(2);
  expect(after.latestEnd).toBeLessThan(after.viewportHeight);
});

test('a short pinned turn gives way when a new row would cover its end', async ({ page }) => {
  reply = SHORT_REPLY;
  await openChat(page);
  await submit(page, 'I tap the console.');
  await expect(send(page)).toBeEnabled({ timeout: 30_000 });
  await pinnedAtTop(page);
  await leaveLittleRoom(page);

  await addRow(page);
  await atBottomWithEndInView(page);
  expect((await geometry(page)).latestTop).toBeLessThan(-2);
  await expect(undo(page)).toBeEnabled();
});

// A turn takes no new rows, so the tray grows here by unfolding under a running stats re-roll.
test('an unfold never scrolls the view while a request runs', async ({ page }) => {
  await seedList(page);
  await openChat(page);
  await trayHeader(page).click();
  await trayRest(page);
  await atBottomWithEndInView(page);
  const at = (await geometry(page)).scrollTop;

  let release = () => {};
  hold = new Promise<void>((resolve) => { release = resolve; });
  if (isMobile(page)) await page.getByRole('tab', { name: 'Status' }).click();
  await page.getByRole('button', { name: 'Regenerate Stats' }).click();
  if (isMobile(page)) await page.getByRole('tab', { name: 'Game' }).click();
  try {
    await expect(undo(page)).toBeDisabled();
    await trayHeader(page).click();
    await trayRest(page);
    const running = await geometry(page);
    expect(running.scrollTop).toBe(at);
    expect(running.latestEnd).toBeGreaterThan(running.viewportHeight);
  } finally {
    release();
  }
});

// The fixture's short latest turn leaves an older turn on the reading line, so only the bottom keeps it viewed.
test('an unfold at the bottom leaves the latest turn viewed, the tray buttons on', async ({ page }) => {
  await seedList(page);
  await openChat(page);
  await trayHeader(page).click();
  await trayRest(page);

  await trayHeader(page).click();
  await trayRest(page);
  await atBottomWithEndInView(page);
  await expect(undo(page)).toBeEnabled();
});

test('a past viewed turn keeps its place under an unfold, though the latest end is in view', async ({ page }) => {
  test.skip(isMobile(page), 'the latest turn is tall enough on a phone to stay on the reading line');
  // Tall enough that the reading line sits above the short latest turn once the view leaves the bottom.
  await page.setViewportSize({ width: page.viewportSize()!.width, height: 1100 });
  await seedList(page);
  await openChat(page);
  await trayHeader(page).click();
  await trayRest(page);
  const box = (await page.locator('[data-chat-scroller]').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, -8);
  await expect(undo(page)).toBeDisabled();
  await nextFrames(page, STILL_FRAMES);
  const start = await geometry(page);
  expect(start.latestEnd).toBeLessThanOrEqual(start.viewportHeight);

  await trayHeader(page).click();
  await trayRest(page);
  expect((await geometry(page)).scrollTop).toBe(start.scrollTop);
});

test('a first row leaves a player reading inside a long latest turn where they are', async ({ page }) => {
  await openChat(page);
  await submit(page, 'I step through the seam.');
  await expect(send(page)).toBeEnabled({ timeout: 60_000 });
  await jump(page).click();
  await expect.poll(async () => {
    const g = await geometry(page);
    return Math.abs(g.latestEnd - g.viewportHeight) < 2;
  }, SETTLE).toBe(true);
  const box = (await page.locator('[data-chat-scroller]').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, -150);
  await expect.poll(async () => { const g = await geometry(page); return g.latestEnd - g.viewportHeight; }, SETTLE).toBeGreaterThan(100);
  await nextFrames(page, STILL_FRAMES);
  const at = (await geometry(page)).scrollTop;

  await addRow(page);
  await trayRest(page);
  expect((await geometry(page)).scrollTop).toBe(at);
  await expect(undo(page)).toBeEnabled();
});
