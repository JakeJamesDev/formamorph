import { expect, test } from '@playwright/test';
import { openApp } from '../app';
import { OVERFLOW_ALLOW_LIST, UNREACHABLE_SCREENS } from './allowList';
import { expectLanguage, openRoute, readRoutes } from './routes';
import { formatReport, scanOverflow, type Overflow } from './scan';

// The layout check for one UI Language. Runs only with `OVERFLOW_LANG` set (`npm run test:e2e:overflow`).
const LANGUAGE = process.env.OVERFLOW_LANG;
/** Comma-separated screens to check alone, for a rerun after a fix. */
const ONLY = process.env.OVERFLOW_ONLY?.split(',').map((s) => s.trim()).filter(Boolean);

// The report is the evidence; a trace of a hundred page loads only slows the failure down.
test.use({ trace: 'off', screenshot: 'off' });

test.describe('overflow check', () => {
  test.skip(!LANGUAGE, 'Set OVERFLOW_LANG to a UI Language tag.');

  test('every screen opens and no text overflows its box', async ({ context }, info) => {
    const language = LANGUAGE!;
    test.setTimeout(60 * 60_000);
    const listPage = await context.newPage();
    await openApp(listPage, { FORMAMORPH_uiLanguage: language });
    await expectLanguage(listPage, language);
    const routes = (await readRoutes(listPage)).filter((route) => !ONLY || ONLY.includes(route.screen));
    await listPage.close();

    const listed = new Set(UNREACHABLE_SCREENS.map((entry) => entry.screen));
    const overflows: Overflow[] = [];
    const unreached: string[] = [];
    const nowReached: string[] = [];
    for (const route of routes) {
      const page = await context.newPage();
      const shown = await openRoute(page, language, route).catch((error: unknown) => `an error: ${error instanceof Error ? error.message.split('\n')[0] : String(error)}`);
      if (shown === null) {
        overflows.push(...await scanOverflow(page, route.screen, OVERFLOW_ALLOW_LIST));
        if (listed.has(route.screen)) nowReached.push(route.screen);
      } else if (!listed.has(route.screen)) {
        unreached.push(`${route.screen} (showed ${shown})`);
      }
      await page.close();
    }

    const report = formatReport(language, info.project.name, overflows, unreached, routes.length - unreached.length);
    console.log(report);
    await info.attach('overflow-report', { body: report, contentType: 'text/plain' });
    expect(overflows, report).toEqual([]);
    expect(unreached, report).toEqual([]);
    expect(nowReached, 'These screens open now: take them off UNREACHABLE_SCREENS.').toEqual([]);
  });
});
