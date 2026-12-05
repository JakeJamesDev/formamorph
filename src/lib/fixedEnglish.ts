/** Marks text that stays English by ruling, such as a prompt's copy of a player-facing sentence; the literal guard passes it. */
export const fixedEnglish = <T extends string>(text: T): T => text;
