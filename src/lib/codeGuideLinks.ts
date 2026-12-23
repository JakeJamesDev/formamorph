/**
 * Where each global's hover card sends a reader in the Guide: one table per code surface, global to page and
 * heading. `console` has no row: it only logs, so no section explains it.
 */

import type { DocTarget } from '@/lib/docs/docsLinks';

/** A heading of the Scripts Reference. */
// eslint-disable-next-line i18next/no-literal-string -- a Guide page id
const scripts = (anchor: string): DocTarget => ({ page: 'Scripts-Reference', anchor });

/** A heading of the Tools doc. */
// eslint-disable-next-line i18next/no-literal-string -- a Guide page id
const tools = (anchor: string): DocTarget => ({ page: 'Tools', anchor });

/** The Scripts Reference heading of each script global. A script's timing decides which of them it reads. */
/* eslint-disable no-restricted-syntax -- Guide heading anchors */
export const STAT_CODE_GUIDE_LINKS: Readonly<Record<string, DocTarget>> = {
  self: scripts('self'),
  stats: scripts('stats'),
  owner: scripts('owner'),
  clock: scripts('the-story-clock'),
  turn: scripts('turn'),
  opening: scripts('opening'),
  // The Location section covers both until the Guide gains its own Locations heading.
  locations: scripts('location'),
  location: scripts('location'),
  discover: scripts('discover'),
  // The Memory section covers the list and its verbs.
  memories: scripts('memory'),
  notes: scripts('notes'),
  traits: scripts('traits'),
  placeholders: scripts('placeholders'),
  entities: scripts('entities'),
  persona: scripts('persona'),
  dictionaries: scripts('dictionaries'),
  items: scripts('items'),
  currencies: scripts('currencies'),
  effects: scripts('effects'),
  skills: scripts('skills'),
  options: scripts('world-options'),
  world: scripts('media'),
  narration: scripts('narration'),
  player: scripts('player'),
  trait: scripts('trait'),
  args: scripts('args'),
  instance: scripts('instance'),
};
/* eslint-enable no-restricted-syntax */

/** The Tools doc heading of `args`, which only a Tool's script reads. */
// eslint-disable-next-line no-restricted-syntax -- a Guide heading anchor
export const ARGS_GUIDE_LINK: DocTarget = tools('args');

/** The Guide heading of each user Tool script global: `args` in the Tools doc, the script surface's in the Scripts
 *  Guide, as a Script's card links them (Q24). */
export const TOOL_GUIDE_LINKS: Readonly<Record<string, DocTarget>> = {
  args: ARGS_GUIDE_LINK,
  // eslint-disable-next-line no-restricted-syntax -- script global names
  ...Object.fromEntries((['stats', 'clock', 'turn', 'opening', 'locations', 'location', 'memories', 'notes', 'placeholders', 'traits', 'entities', 'persona', 'dictionaries', 'items', 'currencies', 'effects', 'skills', 'options', 'world'] as const)
    .map((name) => [name, STAT_CODE_GUIDE_LINKS[name]])),
};

/** The Guide heading of each World Tool script global: every script global's, and `args`. */
export const WORLD_TOOL_GUIDE_LINKS: Readonly<Record<string, DocTarget>> = { ...STAT_CODE_GUIDE_LINKS, args: ARGS_GUIDE_LINK };
