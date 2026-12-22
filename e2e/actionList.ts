import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';

/** Serves the White Room save with a list of `count` travel rows, newest "Place <count>". Call before the app opens. */
export async function seedActionList(page: Page, count: number) {
  const save = JSON.parse(readFileSync('src/lib/devFixtures/whiteRoomSave.json', 'utf8'));
  // Undo restores a snapshot, which holds the state under its current names.
  const state = { ...save.currentState, globalStats: save.currentState.playerStats, globalTraits: save.currentState.playerTraits.map((trait: object) => ({ ...trait, modifiers: [] })) };
  save.actionList = Array.from({ length: count }, (_, i) => ({
    id: `row-${i + 1}`,
    facts: { kind: 'travel', from: null, to: { id: `place-${i + 1}`, name: `Place ${i + 1}` } },
    count: 1,
    hidden: false,
    snapshots: [{ state, persona: null }],
  }));
  await page.route('**/whiteRoomSave.json*', (route) => route.fulfill({
    contentType: 'application/javascript', body: `export default ${JSON.stringify(save)}`,
  }));
}
