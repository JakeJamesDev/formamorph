import type { Page } from '@playwright/test';
import { TUTORIALS } from '../src/lib/tutorials';
import { AGE_GATE_VERSION } from '../src/lib/ageGate';

/** Dev-router surface installed by `src/lib/devRouter.ts` (DEV builds only). */
export interface DevRouter {
  goto(view?: string, opts?: { modal?: string; tab?: string; subtab?: string; surface?: string; bench?: string; fixture?: string; downloads?: string; mode?: string; fullscreen?: boolean }): void;
  listWorlds(): Promise<{ id: string; name: string }[]>;
  editWorld(id: string): Promise<void>;
  /** Take Me There for a surface id. */
  requestSurface(route: { id: string }): void;
  /** What the surface registry says is open. */
  surface(): { screen: string | null; dialog: string | null; tabs: string[] };
}

/**
 * localStorage the app reads before the first paint. Seeded so a run lands on the Main Menu instead of
 * the first-run intro or the AI setup gate — neither is what these specs are measuring, and both would
 * make every spec start with the same two dismissals.
 */
const BASE_SEED: Record<string, string> = {
  FORMAMORPH_introSeen: 'true',
  FORMAMORPH_useCustomEndpoint: 'true',
  // Never contacted: no spec makes an AI call. It only has to be non-empty so the gate stays shut.
  FORMAMORPH_endpointUrl: 'http://127.0.0.1:9/v1/chat/completions',
  FORMAMORPH_apiToken: 'e2e',
  FORMAMORPH_modelName: 'e2e-model',
  // No setting uses the on-device model, so opening a game downloads nothing. A spec about it turns one on.
  FORMAMORPH_memoryDefaultsMigrated: '1',
  FORMAMORPH_memoryPriority: '0',
  FORMAMORPH_semanticLore: 'false',
  // Every tutorial pre-dismissed, read from the registry so a new one can't start covering a control.
  // A spec that wants one back clears it through `openApp`'s `extra`.
  'formamorph.tutorialsSeen': JSON.stringify(TUTORIALS.map((t) => t.id)),
  // Advanced, not the first-run Simple: Simple hides whole tabs and fields, and no spec here is
  // measuring what Simple hides. One that is should set it back.
  'formamorph.worldEditorMode': 'advanced',
  // The age attestation pre-answered, read from the live version so a bumped one cannot quietly leave the
  // gate standing in front of every community spec. It gates the catalog fetch itself rather than only the
  // browser opening, so without this a spec reaches the browser and finds it empty. A spec measuring the
  // gate clears this key through `openApp`'s `extra`.
  FORMAMORPH_ageGate: JSON.stringify({
    accepted: true, acceptanceVersion: AGE_GATE_VERSION, acceptedAt: '2026-01-01T00:00:00.000Z',
  }),
};

/**
 * Load the app with a known localStorage baseline. `extra` overrides or adds keys — strings are stored
 * raw and everything else JSON-encoded, matching the app's own persistence codecs.
 */
export async function openApp(
  page: Page,
  extra: Record<string, unknown> = {},
  opts: { liveEvents?: boolean; url?: string } = {},
): Promise<void> {
  const seed = { ...BASE_SEED } as Record<string, string>;
  for (const [k, v] of Object.entries(extra)) seed[k] = typeof v === 'string' ? v : JSON.stringify(v);
  // A live event's poster is modal over the Main Menu and its id isn't known statically, so it can't be
  // pre-dismissed through the seed like the intro and tutorials — answer the fetches with no events
  // instead. Both feeds, because the menu's poster reads two: `/events/active` for what is running and
  // `/events?slim=1` for the contests waiting on results. Leaving the second live lets a real judging
  // contest raise a modal over every spec that only wanted the Main Menu.
  // Contest specs, which are about events, opt back in with `liveEvents`.
  if (!opts.liveEvents) {
    await page.route(/\/events(\/active)?(\?|$)/, (route) => route.fulfill({ json: { data: [] } }));
  }
  await page.addInitScript((s: Record<string, string>) => {
    for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v);
  }, seed);
  await page.goto(opts.url ?? '/');
  await page.waitForFunction(() => '__fmDev' in window);
}

/** Jump to a screen/modal/tab in one call, rather than clicking through the menus. */
export async function gotoDev(
  page: Page,
  view: string,
  opts?: { modal?: string; tab?: string; subtab?: string; surface?: string; fixture?: string; downloads?: string; mode?: string; fullscreen?: boolean },
): Promise<void> {
  await page.evaluate(
    ([v, o]) => (window as unknown as { __fmDev: DevRouter }).__fmDev.goto(v as string, o as Parameters<DevRouter['goto']>[1]),
    [view, opts] as const,
  );
}

/**
 * Open Settings on a prompt, with an editable (non-built-in) preset selected.
 *
 * The shipped presets are read-only, and a read-only editor takes no caret — so any spec that types or
 * places a cursor needs a user preset first. Made through the real UI so it carries the same prompt text
 * an author would be editing.
 */
export async function openPromptEditor(page: Page, prompt = 'narration'): Promise<void> {
  // Selecting a prompt lands on its Anatomy hub; these specs exercise the editor, so route past the hub
  // to the System Prompt surface directly.
  await gotoDev(page, 'mainMenu', { modal: 'settings', tab: 'prompts', subtab: prompt, surface: 'system' });
  await page.getByRole('combobox', { name: 'Preset' }).waitFor();
  await ensureEditablePreset(page);
}

async function ensureEditablePreset(page: Page): Promise<void> {
  const selector = page.getByRole('combobox', { name: 'Preset' });
  if ((await selector.textContent())?.includes('E2E')) return;
  await selector.click();
  await page.getByRole('option', { name: 'Add New Preset…' }).click();
  await page.getByPlaceholder('Preset name').fill('E2E');
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByRole('dialog', { name: 'New Preset' }).waitFor({ state: 'detached' });
}

/** The prompt editor's chrome buttons, named by the accessible labels the app already gives them. */
export const chrome = {
  enterFullscreen: (page: Page) => page.getByRole('button', { name: 'Edit full screen' }),
  exitFullscreen: (page: Page) => page.getByRole('button', { name: 'Exit full screen' }),
  toSplit: (page: Page) => page.getByRole('button', { name: 'Show edit and preview side by side' }),
  toTabs: (page: Page) => page.getByRole('button', { name: 'Show one pane at a time' }),
  editTab: (page: Page) => page.getByRole('tab', { name: 'Edit' }),
  previewTab: (page: Page) => page.getByRole('tab', { name: 'Preview' }),
};

/**
 * Open the World Editor on a stored world with its custom narration prompt switched on and its panel
 * open — the prompt field whose parent writes each keystroke through to GameDataContext.
 */
export async function openWorldNarrationPrompt(page: Page): Promise<void> {
  await openWorldEditor(page);
  await page.getByRole('tablist', { name: 'Overview Fields' }).getByRole('tab', { name: 'Custom Prompts' }).click();
  const toggle = page.getByRole('checkbox', { name: 'Use Narration Prompt' });
  if ((await toggle.getAttribute('data-state')) !== 'checked') await toggle.click();
  await page.getByLabel('World narration prompt').waitFor();
}

/** Open the World Editor on a stored world, without touching its narration prompt. */
export async function openWorldEditor(page: Page): Promise<void> {
  // The bundled worlds are seeded into IndexedDB after the menu mounts, and that seeding re-renders the
  // menu — opening the editor mid-seed gets it closed again. Wait for the library to settle first.
  await page.getByText('Loaded default worlds').waitFor({ state: 'visible' });
  await page.evaluate(async () => {
    const dev = (window as unknown as { __fmDev: DevRouter }).__fmDev;
    const worlds = await dev.listWorlds();
    await dev.editWorld(worlds[0].id);
  });
  await page.getByRole('tablist', { name: 'Overview Fields' }).waitFor();
}

/** Pick a World Editor section. Below the split layout the tabs fold into the Sections bar, so open it first. */
export async function openEditorSection(page: Page, name: string): Promise<void> {
  const bar = page.locator('button[aria-controls="world-editor-sections"]');
  const folding = await bar.isVisible();
  if (folding && (await bar.getAttribute('aria-expanded')) !== 'true') await bar.click();
  await page.getByRole('tablist', { name: 'Editor Sections' }).getByRole('tab', { name, exact: true }).click();
  // The pick folds the bar, which slides the list up; a box read before the fold ends is stale.
  if (folding) await page.waitForFunction(() => document.getElementById('world-editor-sections')?.getBoundingClientRect().height === 0);
}

/**
 * Sign in through the footer's account button, the way a player does.
 *
 * The token could be seeded into `localStorage` instead, but a session made that way never proves the
 * login round-trip works — and every flow that needs an account needs the server to have answered.
 *
 * The age attestation is answered here rather than in the seed. `openApp` pre-answers the device store,
 * but each account keeps its own answer under its own id, and that id does not exist until the account
 * does — so a fresh account raises the gate over the menu and every `getByRole` behind a modal goes
 * unreachable. Answered the way a player answers it, which is also the only thing that records it.
 */
export async function signIn(page: Page, username: string, password: string): Promise<void> {
  await page.getByRole('button', { name: 'Login' }).click();
  const dialog = page.getByRole('dialog').filter({ has: page.getByText('Log in with your username or email') });
  await dialog.getByLabel('Username').fill(username);
  await dialog.getByLabel('Password', { exact: true }).fill(password);
  await dialog.getByRole('button', { name: 'Login', exact: true }).click();

  const profile = page.getByRole('button', { name: /^User Profile/ });
  const gate = page.getByRole('dialog', { name: /Adult Content Ahead/ });
  // Whichever lands first: an account that has already attested never sees the gate at all.
  await profile.or(gate).first().waitFor();
  if (await gate.isVisible()) await gate.getByRole('button', { name: 'Accept', exact: true }).click();
  await profile.waitFor();
}
