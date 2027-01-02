import { test, expect, type Locator, type Page } from '@playwright/test';
import { openApp } from './app';

interface DevRouter {
  putWorld(world: unknown): Promise<string>;
  editWorld(id: string): Promise<void>;
  goto(view: string, opts: Record<string, string | boolean>): void;
}

// A 1×1 PNG, so the entity's gallery has a frame to hang a rule on.
const PIXEL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

const trait = (id: string, name: string, extra: Record<string, unknown> = {}) => ({ id, name, statChanges: [], ...extra });
// Long names, so a Requirement of four Conditions wraps in the trait panel.
const LONG = ['The Oath of the Burning Dawn', 'The Covenant of Quiet Waters', 'The Pact of the Hollow Crown', 'The Vow of the Last Lantern'];
const many = Array.from({ length: 24 }, (_, i) => trait(`t${i}`, `Trait ${String(i).padStart(2, '0')}`));

const WORLD = {
  id: 'e2e-requires-sentences',
  worldOverview: { name: 'E2E Requires', description: '', author: '' },
  locations: [{ id: 'hall', name: 'Hall' }],
  stats: [],
  statUpdates: [],
  items: [{ id: 'lamp', name: 'Lantern' }],
  entities: [
    {
      id: 'mira', name: 'Mira', playerDescription: '', aiDescription: '', locations: ['hall'],
      traits: [trait('squire', 'Squire')],
      images: [{ data: PIXEL, requires: [{ all: [{ kind: 'trait', id: 't0' }] }] }],
    },
    {
      id: 'albus', name: 'Albus', persona: true, playerDescription: '', aiDescription: '', locations: ['hall'],
      traits: [trait('rally', 'Rally', { requires: [{ all: [{ kind: 'trait', id: 'squire' }] }] })],
    },
  ],
  traits: [
    trait('dusk', 'Dusk', {
      requires: [{ all: [
        { kind: 'item', id: 'lamp', status: 'owned', owner: { kind: 'entity', id: 'mira', name: 'Mira' }, state: 'lit', identity: 'identified' },
        { kind: 'time', dayparts: ['morning', 'evening'] },
      ] }],
    }),
    ...LONG.map((name, i) => trait(`long${i}`, name)),
    ...many,
    trait('smite', 'Smite', {
      requires: [
        { all: LONG.map((_, i) => ({ kind: 'trait', id: `long${i}` })) },
        { all: [{ kind: 'trait', id: 'squire' }, { kind: 'playingAs', id: 'albus' }] },
      ],
    }),
  ],
};

const stat = (id: string, name: string) => ({ id, name, type: 'number', description: '', min: 0, max: 100, value: 50, regen: 0, descriptors: [] });

// A trait whose Requirements read a global stat, an entity's stat and each World Option type.
const NUMBERS_WORLD = {
  id: 'e2e-requires-numbers',
  worldOverview: { name: 'E2E Numbers', description: '', author: '' },
  locations: [{ id: 'hall', name: 'Hall' }],
  stats: [stat('rage', 'Rage')],
  statUpdates: [],
  options: [
    { id: 'diff', name: 'Difficulty', type: 'choice', shownToPlayer: true, midGame: false, values: [{ id: 'easy', name: 'Easy' }, { id: 'hard', name: 'Hard' }], default: 'easy' },
    { id: 'perma', name: 'Permadeath', type: 'boolean', shownToPlayer: true, midGame: false, default: false },
    { id: 'party', name: 'Party Size', type: 'number', shownToPlayer: true, midGame: false, min: 1, max: 6, default: 2 },
  ],
  entities: [
    { id: 'albus', name: 'Albus', persona: true, playerDescription: '', aiDescription: '', locations: ['hall'], stats: [stat('health', 'Health')], traits: [] },
  ],
  traits: [
    trait('smite', 'Smite', {
      requires: [
        { all: [
          { kind: 'stat', id: 'rage', operator: '>=', value: 50, unit: 'raw' },
          { kind: 'stat', id: 'health', owner: { kind: 'entity', id: 'albus', name: 'Albus' }, operator: '>', value: 40, unit: 'percent' },
        ] },
        { all: [
          { kind: 'option', id: 'diff', name: 'Difficulty', valueId: 'hard', valueName: 'Hard' },
          { kind: 'option', id: 'perma', name: 'Permadeath' },
          { kind: 'option', id: 'party', name: 'Party Size', operator: '>=', value: 3 },
        ] },
      ],
    }),
  ],
};

async function openWorld(page: Page, tab: string, world: unknown = WORLD) {
  await openApp(page);
  await page.evaluate(async ([w, t]) => {
    const dev = (window as unknown as { __fmDev: DevRouter }).__fmDev;
    const id = await dev.putWorld(w);
    await dev.editWorld(id);
    dev.goto('mainMenu', { modal: 'worldEditor', tab: t as string });
  }, [world, tab] as const);
}

async function openTrait(page: Page, name: string, world: unknown = WORLD) {
  await openWorld(page, 'traits', world);
  await page.getByRole('dialog').getByText(name, { exact: true }).first().click();
  await page.getByRole('tab', { name: 'Availability' }).click();
  await page.locator('[data-requirement]').first().waitFor();
}

const boxes = async (locator: Locator) => {
  const out: { x: number; y: number; width: number; height: number }[] = [];
  for (const el of await locator.all()) {
    const box = await el.boundingBox();
    if (box) out.push(box);
  }
  return out;
};

test.describe('Requires sentences', () => {
  test('a Condition that does not fit starts the next line, its "and" left on the line above', async ({ page }) => {
    await openTrait(page, 'Smite');
    const row = page.locator('[data-requirement]').first();
    const clauses = row.locator('[data-clause]');
    const rects = await boxes(clauses);
    expect(rects).toHaveLength(4);
    const lineHeight = Math.min(...rects.map((r) => r.height));
    // Each box stays one piece: no box is taller than one line.
    for (const r of rects) expect(r.height).toBeLessThan(lineHeight * 1.5);
    const wrapped = rects.findIndex((r, i) => i > 0 && r.y > rects[i - 1].y + lineHeight / 2);
    expect(wrapped).toBeGreaterThan(0);
    // The wrapped box starts its line at the Requirement's left edge, and the box above ends in "and".
    const paragraph = await row.locator('p').boundingBox();
    expect(Math.abs(rects[wrapped].x - paragraph!.x)).toBeLessThan(2);
    expect((await clauses.nth(wrapped - 1).textContent())?.trim()).toMatch(/ and$/);
    expect((await clauses.nth(wrapped).textContent())?.trim()).not.toMatch(/^and/);
  });

  test('a selection never moves or resizes the choices of the owner list or the target list', async ({ page }) => {
    test.setTimeout(180_000);
    // Rally sits on Albus and requires Mira's Squire, so every owner choice keeps a subject.
    await openTrait(page, 'Rally');
    const row = page.locator('[data-requirement]').first();

    const measure = async (token: RegExp) => {
      await row.getByRole('button', { name: token }).click();
      const options = page.getByRole('option');
      await options.first().waitFor();
      // The popover follows its token, which moves when the words before it change; the choices are read
      // against the list's own corner. The popover zooms in on open, so read once two reads agree.
      const list = page.getByRole('listbox');
      const read = async () => {
        const origin = (await list.boundingBox())!;
        return [{ width: origin.width, height: origin.height }, ...(await boxes(options)).map((r) => ({ ...r, x: r.x - origin.x, y: r.y - origin.y }))];
      };
      let rects = await read();
      for (let tries = 0; tries < 40; tries++) {
        await page.waitForTimeout(50);
        const next = await read();
        if (JSON.stringify(next) === JSON.stringify(rects)) break;
        rects = next;
      }
      return { options, rects, names: await options.allTextContents() };
    };

    for (const token of [/^Owner:/, /^Target:/]) {
      const first = await measure(token);
      await page.keyboard.press('Escape');
      for (let i = 0; i < first.names.length; i++) {
        const now = await measure(token);
        expect(now.rects).toEqual(first.rects);
        const option = now.options.nth(i);
        if (await option.getAttribute('aria-disabled') === 'true') {
          await page.keyboard.press('Escape');
          continue;
        }
        await option.click();
        await expect(page.getByRole('listbox')).toHaveCount(0);
      }
    }
  });

  test('a selection in the comparison list never moves or resizes its six choices', async ({ page }) => {
    test.setTimeout(120_000);
    await openTrait(page, 'Smite', NUMBERS_WORLD);
    const row = page.locator('[data-requirement]').first();
    const options = page.getByRole('option');
    const read = async () => {
      await options.first().waitFor();
      const list = page.getByRole('listbox');
      let last = '';
      // The popover zooms in on open, so read once two reads agree.
      for (let tries = 0; tries < 40; tries++) {
        const origin = (await list.boundingBox())!;
        const rects = (await boxes(options)).map((r) => ({ x: r.x - origin.x, y: r.y - origin.y, width: r.width, height: r.height }));
        const now = JSON.stringify([origin.width, origin.height, rects]);
        if (now === last) return { rects: now, names: await options.allTextContents() };
        last = now;
        await page.waitForTimeout(50);
      }
      throw new Error('the list never settled');
    };
    await row.getByRole('button', { name: /^Comparison:/ }).first().click();
    const first = await read();
    expect(first.names).toEqual(['above', 'below', 'at least', 'at most', 'exactly', 'different from']);
    await page.keyboard.press('Escape');
    for (let i = 0; i < first.names.length; i++) {
      await row.getByRole('button', { name: /^Comparison:/ }).first().click();
      expect((await read()).rects).toBe(first.rects);
      await options.nth(i).click();
      await expect(page.getByRole('listbox')).toHaveCount(0);
    }
  });

  test('a token popover inside the image rule popover scrolls with the wheel', async ({ page }) => {
    await openWorld(page, 'entities');
    await page.getByRole('dialog').getByText('Mira', { exact: true }).first().click();
    await page.locator('[data-image-rule-button]').first().click();
    await page.getByRole('button', { name: /^Target: Trait 00/ }).click();
    const list = page.locator('[cmdk-list]').last();
    await list.waitFor();
    const before = await list.evaluate((el) => el.scrollTop);
    const box = await list.boundingBox();
    await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
    await page.mouse.wheel(0, 400);
    await expect.poll(() => list.evaluate((el) => el.scrollTop)).toBeGreaterThan(before);
  });
  test('a toggle in the time set popover never moves or resizes the other toggles', async ({ page }) => {
    await openTrait(page, 'Dusk');
    await page.getByRole('button', { name: /^Time of day:/ }).click();
    const toggles = page.getByRole('toolbar', { name: 'Time of day' }).getByRole('button');
    await expect(toggles).toHaveCount(6);
    const read = async () => (await boxes(toggles)).map((r) => ({ ...r, y: Math.round(r.y), x: Math.round(r.x) }));
    // The popover zooms in on open, so read once two reads agree.
    let before = await read();
    for (let tries = 0; tries < 40; tries++) {
      await page.waitForTimeout(50);
      const next = await read();
      if (JSON.stringify(next) === JSON.stringify(before)) break;
      before = next;
    }
    for (let i = 0; i < 6; i++) {
      await toggles.nth(i).click();
      // The sentence behind the popover changes width, so the popover may follow its token; compare the toggles to each other.
      const now = await read();
      const origin = (b: typeof now) => b.map((r) => ({ width: r.width, height: r.height, dx: r.x - b[0].x, dy: r.y - b[0].y }));
      expect(origin(now)).toEqual(origin(before));
    }
  });
});
