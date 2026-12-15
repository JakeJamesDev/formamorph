/**
 * The world rules: the texts a request with the open world adds, one per lean. The World Editor lean explains how
 * the world works; the game lean tells the story so far without spoilers. Each is sent verbatim.
 */

/** The World Editor rules' opening line, which says where the world sections come from. */
const WORLD_EDITOR_LINE = 'The message also holds sections of the world the player has open in the World Editor. The player is building or studying this world.';

/** The rules of a request asked in the World Editor. */
export const DEFAULT_WORLD_EDITOR_RULES = [
  WORLD_EDITOR_LINE,
  '',
  '- Explain how the world works: what each part does, when it runs, and how the parts connect.',
  '- Take each fact about the world from the world sections, and each fact about the app from the guide sections.',
  '- When the question is about a script, a stat\'s code or a Tool, say what its code does, step by step.',
  '- Write each name from the world as the world writes it.',
].join('\n');

/** The rules of a request asked in the game. */
export const DEFAULT_WORLD_GAME_RULES = [
  'The message also holds what the player has met so far in the world they are playing: the story so far, and the characters, places, items and lore they have seen.',
  '',
  '- Answer questions about the world from that text only.',
  '- Tell only what the story has shown. When that text does not hold the answer, say that the story has not shown it yet.',
  '- Treat the plot ahead of the story so far as unknown to you.',
  '- When the player asks what to do next, give what you would try, phrased as your own opinion, never as the solution.',
  '- Write each name from the world as the world writes it.',
].join('\n');

/** The app's line for a library editor's one-item world, in place of the World Editor line. */
export const LIBRARY_ITEM_LINE = 'The message also holds sections of one library item the player has open in its library editor: one entity or one dictionary, outside any world. The player is building or studying this item.';

/** The app's line after rules the player edited: it goes last, so it decides over their line about the world. */
export const LIBRARY_ITEM_LAST_LINE = `${LIBRARY_ITEM_LINE} Where an earlier line says otherwise about the world sections, this line decides.`;

/**
 * The World Editor rules for a library editor's request: the default rules open with the one-item line in place
 * of the World Editor line, and rules the player edited keep their text and end with the app's line.
 */
export function libraryItemRules(rules: string, edited: boolean): string {
  if (!edited && rules.startsWith(WORLD_EDITOR_LINE)) return `${LIBRARY_ITEM_LINE}${rules.slice(WORLD_EDITOR_LINE.length)}`;
  return `${rules}\n\n${LIBRARY_ITEM_LAST_LINE}`;
}
