/** Every merge category's key, as the done marker and the desktop bridge name it. */
/* eslint-disable no-restricted-syntax -- category keys that define their union */
export const MERGE_KEYS = {
  settings: 'settings',
  modelFolder: 'modelFolder',
  statTemplates: 'statTemplates',
  dictionaries: 'dictionaries',
  entities: 'entities',
  mascotImages: 'mascotImages',
  avatars: 'avatars',
  worlds: 'worlds',
  saves: 'saves',
  models: 'models',
} as const;
/* eslint-enable no-restricted-syntax */

export type MergeKey = (typeof MERGE_KEYS)[keyof typeof MERGE_KEYS];
