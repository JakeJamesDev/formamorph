import { PLAYER_STORES } from '../../../electron/playerStores.cjs';

/** Every merge category's key, as the done marker and the desktop bridge name it. */
/* eslint-disable no-restricted-syntax -- category keys that define their union */
export const MERGE_KEYS = {
  settings: 'settings',
  modelFolder: 'modelFolder',
  statTemplates: PLAYER_STORES.statTemplates.mergeKey,
  dictionaries: PLAYER_STORES.dictionaries.mergeKey,
  entities: PLAYER_STORES.entities.mergeKey,
  mascotImages: PLAYER_STORES.mascotImages.mergeKey,
  avatars: PLAYER_STORES.avatars.mergeKey,
  worlds: PLAYER_STORES.worlds.mergeKey,
  saves: PLAYER_STORES.saves.mergeKey,
  models: 'models',
} as const;
/* eslint-enable no-restricted-syntax */

export type MergeKey = (typeof MERGE_KEYS)[keyof typeof MERGE_KEYS];
