import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { openApp } from './app';

/** The White Room with Coin (60 of 100) regenerating 1 a turn, the Brave trait off, and a Poison the Before the AI
 *  script gives The User. Its Each Turn script takes 1 Coin. */
async function poisonedRoom(page: Page, after: string) {
  for (const kind of ['World', 'Save'] as const) {
    const fixture = JSON.parse(readFileSync(`src/lib/devFixtures/whiteRoom${kind}.json`, 'utf8'));
    const visit = (value: unknown) => {
      if (!value || typeof value !== 'object') return;
      if ('id' in value && value.id === 'stat-coin' && 'name' in value) Object.assign(value, { regen: 1 });
      Object.values(value).forEach(visit);
    };
    visit(fixture);
    if (kind === 'World') {
      fixture.traits.push({ id: 'brave', name: 'Brave', modifiers: [] });
      fixture.effects = [{
        id: 'poison', name: 'Poison', description: '', duration: { kind: 'permanent' }, statRows: [], traitRows: [],
        scripts: [{ id: 'tick', timing: 'eachTurn', code: 'player.tell("tick read " + stats.Coin.value + " " + traits.Brave.enabled); stats.Coin.value -= 1;' }],
      }];
      fixture.scripts = [
        { id: 'give', timing: 'before', code: 'player.tell("turn starts at " + stats.Coin.value + " " + traits.Brave.enabled); effects.Poison.apply(Object.values(entities)[0]);' },
        ...(after ? [{ id: 'after', timing: 'after', code: after }] : []),
      ];
    }
    await page.route(`**/whiteRoom${kind}.json*`, (route) => route.fulfill({
      contentType: 'application/javascript', body: `export default ${JSON.stringify(fixture)}`,
    }));
  }
}

async function mockModel(page: Page) {
  let statCalls = 0;
  await page.route('**/api/v0/models', (route) => route.fulfill({ status: 404 }));
  await page.route('**/v1/models', (route) => route.fulfill({ json: { data: [{ id: 'e2e-model' }] } }));
  await page.route('**/chat/completions', async (route) => {
    const { messages } = route.request().postDataJSON();
    const system = messages.find((message: { role: string }) => message.role === 'system')?.content ?? '';
    const isStats = system.includes('stat tracker');
    if (isStats) statCalls += 1;
    const ask = statCalls > 2 ? 'Coin: -20' : 'Coin: -9';
    await route.fulfill({ contentType: 'text/event-stream', body:
      `data: ${JSON.stringify({ choices: [{ delta: { content: isStats ? ask : 'You count the coins twice.' }, finish_reason: null }] })}\n\ndata: [DONE]\n\n` });
  });
  return () => statCalls;
}

const settings = {
  FORMAMORPH_endpointUrl: 'http://127.0.0.1:5190/v1/chat/completions',
  FORMAMORPH_thinkingMode: 'off', FORMAMORPH_choicesEnabled: false,
  FORMAMORPH_locationChangeEnabled: false, FORMAMORPH_memoryDigests: false, FORMAMORPH_aiClock: false,
};

const play = (page: Page, action: string) => page.evaluate((a) => (window as unknown as { __baseline: { runScript(actions: string[]): Promise<void> } })
  .__baseline.runScript([a]), action);

for (const { name, after, turns, reroll, lines } of [
  {
    name: 'an After the AI script that switches a trait',
    after: 'stats.Coin.value += 3; traits.Brave.enabled = !traits.Brave.enabled;',
    // Each turn: -9 asked, +1 regen, +3 from the script, -1 from the tick. The re-roll asks -20.
    turns: [54, 48], reroll: 37,
    lines: ['turn starts at 60 false', 'tick read 55 true', 'turn starts at 54 true', 'tick read 49 false', 'tick read 38 false'],
  },
  {
    name: 'no After the AI script',
    after: '',
    turns: [51, 42], reroll: 31,
    lines: ['turn starts at 60 false', 'tick read 52 false', 'turn starts at 51 false', 'tick read 43 false', 'tick read 32 false'],
  },
]) {
  test(`an Each Turn script keeps the turn's own changes, with ${name}`, async ({ page }) => {
    test.skip(test.info().project.name !== 'desktop', 'no layout in this check');
    page.on('pageerror', (error) => console.error(error.message));
    await poisonedRoom(page, after);
    const statCalls = await mockModel(page);
    await openApp(page, settings, { url: '/#dev?view=gameViewer&fixture=whiteRoom' });
    await page.waitForFunction(() => '__baseline' in window);
    await expect(page.getByText(/60\s*\/\s*100/).first()).toBeVisible();

    for (const [index, coin] of turns.entries()) {
      await play(page, `Turn ${index + 1}.`);
      await expect(page.getByText(new RegExp(`\\b${coin}\\s*/\\s*100`)).first()).toBeVisible();
      await expect(page.getByText(lines[index * 2], { exact: true }).first()).toBeVisible();
      await expect(page.getByText(lines[index * 2 + 1], { exact: true }).first()).toBeVisible();
    }

    await page.getByRole('button', { name: 'Regenerate Stats', exact: true }).click();
    await expect.poll(statCalls).toBe(3);
    await expect(page.getByText(new RegExp(`\\b${reroll}\\s*/\\s*100`)).first()).toBeVisible();
    await expect(page.getByText(lines[4], { exact: true }).first()).toBeVisible();
  });
}
