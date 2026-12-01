import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { gotoDev, openApp } from './app';
import { readTavernJson } from '../src/lib/tavernCard';

// Long flows on a fresh profile, which seeds the bundled worlds while the test runs.
test.describe.configure({ timeout: 90_000 });

/**
 * Open Chat with an imported card's entity picked, through the real game view. Only the view can show
 * that the world's narration prompt and its tone chip values reach the request together.
 * `OPEN_CHAT_LIVE=<completions URL>` and `OPEN_CHAT_MODEL=<id>` send the turn to a real model and print it.
 */

interface LoggedRequest { type: string; messages: { role: string; content: string }[] }
interface LoggedTurn { action: string; requests: LoggedRequest[] }

const LIVE = process.env.OPEN_CHAT_LIVE;
const MOCK_REPLY = 'Maren sets a mug in front of you. "Drink it while it is hot," she says.';

interface Placeholder { id: string; name: string; values: { id: string; text: string }[] }

const world = JSON.parse(readFileSync('src/defaultworlds/open-chat.json', 'utf8'));
const placeholder = (name: string): Placeholder => world.placeholders.find((ph: Placeholder) => ph.name === name);
// The chips the narration prompt places; the choice shape and the opening read elsewhere.
const narrationPlaceholders = ['Reply Length', 'Voice Block', 'Pacing'].map(placeholder);
const card = JSON.parse(readFileSync('testing/baseline/open-chat-cards.json', 'utf8'))[0];
// The library entity the player picked at Enter World, read by the card importer.
world.devPicked = [readTavernJson(JSON.stringify(card))!.entity];

const settings = {
  FORMAMORPH_endpointUrl: LIVE ?? 'http://127.0.0.1:5190/v1/chat/completions',
  ...(LIVE ? { FORMAMORPH_modelName: process.env.OPEN_CHAT_MODEL ?? 'default' } : {}),
  FORMAMORPH_narrationLayout: 'chat',
  // A live run keeps the choices request on, so the turn shows the world's message choices too.
  FORMAMORPH_thinkingMode: 'off', FORMAMORPH_choicesEnabled: Boolean(LIVE),
  FORMAMORPH_memoryDigests: false, FORMAMORPH_aiClock: false,
};

async function mockModel(page: Page) {
  page.on('pageerror', (error) => console.error(error.message));
  if (LIVE) return;
  await page.route('**/api/v0/models', (route) => route.fulfill({ status: 404 }));
  await page.route('**/v1/models', (route) => route.fulfill({ json: { data: [{ id: 'e2e-model' }] } }));
  await page.route('**/chat/completions', (route) => route.fulfill({ contentType: 'text/event-stream', body:
    `data: ${JSON.stringify({ choices: [{ delta: { content: MOCK_REPLY }, finish_reason: null }] })}\n\ndata: [DONE]\n\n` }));
}

async function startOpenChat(page: Page) {
  await mockModel(page);
  // The fixture loader boots whatever world file it is served, through the app's own load and migration.
  await page.route('**/whiteRoomWorld.json*', (route) => route.fulfill({
    contentType: 'application/javascript', body: `export default ${JSON.stringify(world)}`,
  }));
  await openApp(page, settings, { url: '/#dev?view=gameViewer&fixture=pickedOpening' });
  await page.waitForFunction(() => '__baseline' in window);
}

/** A fresh profile as a player reaches Open Chat: import a card, and the first library entity seeds the world. */
async function openWithLibraryEntity(page: Page, extra: Record<string, unknown>) {
  await openApp(page, extra);
  await page.getByText('Loaded default worlds').waitFor({ state: 'visible' });
  await gotoDev(page, 'mainMenu', { tab: 'entities' });
  await page.locator('input[type=file][accept*="image/jpeg"]').setInputFiles({
    name: 'card.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(card)),
  });
  await expect(page.locator('[data-tile-id]').filter({ hasText: card.data.name })).toBeVisible();
  await gotoDev(page, 'mainMenu', { tab: 'worlds' });
  await expect(openChatCard(page)).toBeVisible();
}

// A tile shows its thumbnail once the art loads and its title until then; either one selects the world.
const openChatCard = (page: Page) => page.getByRole('img', { name: 'Open Chat', exact: true })
  .or(page.getByRole('heading', { name: 'Open Chat', exact: true })).first();

const turns = (page: Page) =>
  page.evaluate(() => (window as unknown as { __baseline: { getDebugTurns(): LoggedTurn[] } }).__baseline.getDebugTurns());

/** Play one action, then return the turn log and the last turn's narration request. */
async function playTurn(page: Page, action: string) {
  await page.evaluate((text) => (window as unknown as { __baseline: { runScript(actions: string[]): Promise<void> } })
    .__baseline.runScript([text]), action);
  const log = await turns(page);
  return { log, narration: log[log.length - 1].requests.find((request) => request.type === 'narration')! };
}

const systemOf = (request: LoggedRequest) => request.messages.find((message) => message.role === 'system')!.content;

/** Quick Start the stored Open Chat world from the Main Menu and play one turn; returns its narration system prompt. */
async function quickStartTurn(page: Page): Promise<string> {
  await openChatCard(page).click();
  await page.getByRole('button', { name: 'Quick Start' }).click();
  await page.waitForFunction(() => '__baseline' in window);
  return systemOf((await playTurn(page, 'Hello.')).narration);
}

const QUICK_START_SKIP = 'in portrait the Quick Start button shows only its icon and has no accessible name';

test('the greeting is page one, and the next turn runs on the world narration prompt with its tone chips resolved', async ({ page }) => {
  test.setTimeout(LIVE ? 180_000 : 90_000);
  await startOpenChat(page);
  await expect(page.getByText(/You're dripping on the poetry/).first()).toBeVisible();

  const { log, narration } = await playTurn(page, '"Estate sale? Whose?" I pull a stool up to the counter.');
  expect(log[0].requests.map((request) => request.type)).not.toContain('narration');
  const system = systemOf(narration);
  const chat = narration.messages.filter((message) => message.role !== 'system');

  expect(chat.map((message) => message.role)).toEqual(['user', 'assistant', 'user']);
  expect(chat[1].content).toContain("You're dripping on the poetry");
  // The world's prompt, not the preset's: its opening words, and a listed value of every tone chip as plain
  // text. The fixture starts with no traits, so each chip reads its roll.
  expect(system).toContain('You write the next reply in a chat between the player');
  for (const ph of narrationPlaceholders) {
    expect(ph.values.filter((value) => system.includes(value.text)), ph.name).toHaveLength(1);
  }
  expect(system).not.toContain('{{ph:');

  if (LIVE) {
    const reply = await page.evaluate(() => document.querySelector('main')?.textContent ?? document.body.textContent ?? '');
    const choices = page.getByTestId('chat-choices').getByRole('button');
    await expect(choices.first()).toBeVisible({ timeout: 120_000 });
    console.log(`
--- live reply page ---
${reply.slice(-1500)}
--- live choices ---
${(await choices.allTextContents()).join('\n')}
`);
  }
});

// A clean profile: the bundled world as seeded, entered through Quick Start with no picks.
test('a Quick Start applies the middle setting of every tone group', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', QUICK_START_SKIP);
  await mockModel(page);
  await openWithLibraryEntity(page, settings);
  await openChatCard(page).click();
  await page.getByRole('button', { name: 'Quick Start' }).click();
  // The Plain opening pre-fills the action box.
  await expect(page.getByPlaceholder(/Type your action/)).toHaveValue(placeholder('Opening').values[1].text);
  await page.waitForFunction(() => '__baseline' in window);
  const system = systemOf((await playTurn(page, 'Hello.')).narration);

  for (const ph of narrationPlaceholders) {
    const [low, middle, high] = ph.values.map((value) => value.text);
    expect(system, ph.name).toContain(middle);
    expect(system, ph.name).not.toContain(low);
    expect(system, ph.name).not.toContain(high);
  }
});

// The Style Option carries the frame, so a switch reaches the voice block and the choice shape on the next turn.
test('switching Style mid-game changes the voice block and the choice shape on the next turn', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', QUICK_START_SKIP);
  await mockModel(page);
  await openWithLibraryEntity(page, { ...settings, FORMAMORPH_choicesEnabled: true });
  await openChatCard(page).click();
  await page.getByRole('button', { name: 'Quick Start' }).click();
  await page.waitForFunction(() => '__baseline' in window);
  const voice = placeholder('Voice Block').values.map((value) => value.text);
  const shape = placeholder('Choice Shape').values.map((value) => value.text);
  const systems = async (action: string) => {
    const { log } = await playTurn(page, action);
    const byType = (type: string) => systemOf(log[log.length - 1].requests.find((request) => request.type === type)!);
    return { narration: byType('narration'), choices: byType('choices') };
  };

  const plain = await systems('Hello.');
  expect(plain.narration).toContain(voice[1]);
  expect(plain.choices).toContain(shape[1]);

  // The gameplay readme shows once play starts; the World Options tab sits under it.
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
  await page.getByRole('tab', { name: 'World Options' }).click();
  await page.getByRole('radiogroup', { name: 'Style' }).getByRole('radio', { name: 'Chat' }).click();
  await expect(page.getByRole('radiogroup', { name: 'Style' }).getByRole('radio', { name: 'Chat' })).toBeChecked();
  const chat = await systems('Still there?');
  expect(chat.narration).toContain(voice[0]);
  expect(chat.narration).not.toContain(voice[1]);
  expect(chat.choices).toContain(shape[0]);
  expect(chat.choices).not.toContain(shape[1]);
});

// A pin names its value by id, so an author's edit of the text reaches play through the unchanged Option.
test('editing a pinned value in the World Editor changes what its Option sends', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', QUICK_START_SKIP);
  const edited = 'Keep each message to exactly one short paragraph.';
  await mockModel(page);
  await openWithLibraryEntity(page, settings);
  await page.evaluate(() => (window as unknown as { __fmDev: { editWorld(id: string): Promise<void> } }).__fmDev
    .editWorld('open-chat'));
  await gotoDev(page, 'mainMenu', { modal: 'worldEditor', tab: 'placeholders' });
  await page.getByText('Reply Length', { exact: true }).first().click();
  await page.getByRole('radio', { name: 'Multiline' }).click();
  // Multiline values start folded; each opens on its own header.
  await page.getByRole('button', { name: 'Expand value 2' }).click();
  await page.getByLabel('Value 2', { exact: true }).click();
  await page.keyboard.press('Control+A');
  await page.keyboard.type(edited);
  const save = page.getByRole('button', { name: 'Save', exact: true });
  await save.click();
  await expect(save).toBeDisabled();

  // The bare root, since a reload keeps the dev route and reopens the editor.
  await page.goto('/');
  const system = await quickStartTurn(page);
  expect(system).toContain(edited);
  // Every chip still reads its default value's pin: the edit moved one text, not the pins.
  const [replyLength, ...others] = narrationPlaceholders;
  for (const value of replyLength.values) expect(system).not.toContain(value.text);
  for (const ph of others) expect(system, ph.name).toContain(ph.values[1].text);
});
