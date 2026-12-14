import { createHash } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { gotoDev, openApp } from './app';

// Settings › Display › Character Mentions. The toggle's description line changes to the progress and to an error
// with Retry. Mentions Model under it may not move, or a second click on Retry picks a model. Only a real layout
// shows that. The models are made up, and a stand-in worker starts them.
test.beforeEach(async ({ page }, { project }) => {
  await page.setViewportSize(project.name === 'mobile' ? { width: 390, height: 844 } : { width: 1280, height: 800 });
});

test.slow(); // each test waits for a fresh profile's default worlds

type Model = 'big' | 'small';

const filesOf = (model: Model) => ({
  graph_a: Buffer.from(`${model} graph a`),
  graph_b: Buffer.from(`${model} graph b`),
  tokenizer: Buffer.from(JSON.stringify({ model: { vocab: {}, merges: [] }, added_tokens: [] })),
  hostConfig: Buffer.from(JSON.stringify({
    architecture: model === 'big' ? 'lingmess' : 'fcoref', top_lambda: 0.4, max_span_length: 30, max_segment_len: 512, graphContract: 1,
  })),
});

/** The model server and the worker, with what each one refuses. `hold` keeps a model's files on the way. */
async function serveModels(page: Page) {
  const server = { offline: new Set<Model>(), refuses: new Set<Model>(), hold: null as Promise<void> | null };
  await page.route('**/coref-dev/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/manifest.json')) {
      const entry = (model: Model) => ({
        version: 1, architecture: model === 'big' ? 'lingmess' : 'fcoref', minHostVersion: 1, scores: {},
        files: Object.fromEntries(Object.entries(filesOf(model)).map(([key, body]) => [
          key, { url: `/coref-dev/${model}/${key}`, size: body.length, sha256: createHash('sha256').update(body).digest('hex') },
        ])),
      });
      await route.fulfill({ json: { format: 1, models: { big: entry('big'), small: entry('small') } } });
      return;
    }
    const [model, key] = path.split('/').slice(-2) as [Model, keyof ReturnType<typeof filesOf>];
    await server.hold;
    // A canceled request takes no answer.
    await (server.offline.has(model) ? route.fulfill({ status: 503, body: '' }) : route.fulfill({ body: filesOf(model)[key] })).catch(() => {});
  });
  await page.route(/corefWorker\.ts/, (route) => route.fulfill({
    contentType: 'text/javascript',
    body: `self.onmessage = ({ data }) => {
      const refused = data.cmd === 'load' && ${JSON.stringify([...server.refuses])}.some((model) => new TextDecoder().decode(data.graphA).startsWith(model));
      self.postMessage(refused
        ? { type: 'error', id: data.id, error: { name: 'Error', message: 'Out of memory' } }
        : { type: 'success', id: data.id, result: data.cmd === 'resolve' ? [] : true });
    };`,
  }));
  return server;
}

const DESCRIPTION = 'Links each name and pronoun in the narration to its entity';
/** A row of options, or one dropdown on a narrow screen. */
const modelPicker = (page: Page) => page.getByRole('radiogroup', { name: 'Mentions Model' }).or(page.getByRole('combobox', { name: 'Mentions Model' }));
async function pickBig(page: Page) {
  const options = modelPicker(page).getByRole('radio', { name: 'Big' });
  if (await options.count()) return options.click();
  await modelPicker(page).click();
  await page.getByRole('option', { name: 'Big' }).click();
}
const retry = (page: Page) => page.getByRole('button', { name: 'Retry', exact: true });
const bar = (page: Page) => page.getByRole('progressbar', { name: 'Model Download' });

async function place(page: Page) {
  let last = await modelPicker(page).boundingBox();
  await expect(async () => {
    const before = last;
    await page.waitForTimeout(150);
    last = await modelPicker(page).boundingBox();
    expect(last).toEqual(before);
  }).toPass();
  return last;
}

async function openSettings(page: Page) {
  await openApp(page, { FORMAMORPH_characterMentions: 'true', FORMAMORPH_characterMentionsModel: 'small' });
  await page.getByText('Loaded default worlds').waitFor({ state: 'visible' });
  await gotoDev(page, 'mainMenu', { modal: 'settings', tab: 'display', mode: 'advanced' });
  await modelPicker(page).scrollIntoViewIfNeeded();
}

test('Mentions Model stays in place between the description, the progress and the error', async ({ page }) => {
  const server = await serveModels(page);
  await openSettings(page);
  await expect(page.getByText(DESCRIPTION)).toBeVisible();
  const before = await place(page);

  let release!: () => void;
  const holdFiles = () => { server.hold = new Promise((resolve) => { release = resolve; }); };
  server.offline.add('big');
  holdFiles();
  await pickBig(page);
  await expect(bar(page)).toBeVisible();
  expect(await place(page)).toEqual(before);
  release();
  await expect(page.getByText(/^Model download failed: .*503/)).toBeVisible();
  expect(await place(page)).toEqual(before);

  // Retry runs while the earlier model still reads.
  holdFiles();
  await retry(page).click();
  await expect(bar(page)).toBeVisible();
  expect(await place(page)).toEqual(before);
  server.offline.clear();
  release();
  await expect(page.getByText(DESCRIPTION)).toBeVisible();
  expect(await place(page)).toEqual(before);
});

test('Mentions Model stays in place when the new model arrives but does not start', async ({ page }) => {
  const server = await serveModels(page);
  server.refuses.add('big');
  await openSettings(page);
  await expect(page.getByText(DESCRIPTION)).toBeVisible();
  const before = await place(page);
  await pickBig(page);
  await expect(page.getByText("Couldn't start the model: Out of memory")).toBeVisible();
  expect(await place(page)).toEqual(before);
});
