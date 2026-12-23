// The landing hero's turn as the English page draws it, for the screenshot capture.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { renderEnglishLanding } from '../../landing/generate.mjs';

const WORLD_DATA_FILE = fileURLToPath(new URL('../../hosting/site/hero-turn.js', import.meta.url));
const TEXT_SCRIPT = /<script data-landing-text>([\s\S]*?)<\/script>/;

/** The story text from the generated page, with the world data from `hero-turn.js`. */
export function heroTurn() {
  const text = renderEnglishLanding().match(TEXT_SCRIPT)?.[1];
  if (!text) throw new Error('The landing page has no <script data-landing-text> to read the hero story from.');
  const sandbox = { window: {} };
  runInNewContext(text, sandbox);
  runInNewContext(readFileSync(WORLD_DATA_FILE, 'utf8'), sandbox);
  const { action, narration, choices } = sandbox.window.FM_LANDING_TEXT.hero;
  // A round trip, so the result holds no object of the sandbox's realm.
  return JSON.parse(JSON.stringify({ ...sandbox.window.FM_HERO_TURN, action, narration: narration.join('\n\n'), choices }));
}

export const HERO_WORLD = 'src/defaultworlds/emberwatch.json';
// The new item lands between the gear and the coin.
const HERO_GEAR = [['Healing Draught', 1], ['Hooded Lantern', 1]];
const HERO_COIN = [['Silver', 3], ['Copper', 12]];

/** The hero's scenes for `prepareGame`: before the turn's new item, and with it. */
export function heroScenes(turn) {
  const scene = { location: 'The Cinder and Crown', entity: 'Wenna Tallow', opening: 'Firelight and noise fill the Cinder and Crown.',
    action: turn.action, narration: turn.narration, choices: turn.choices, items: [...HERO_GEAR, ...HERO_COIN], noGlobalStats: true };
  return { scene, withItem: { ...scene, items: [...HERO_GEAR, [turn.newItem, 1], ...HERO_COIN] } };
}
