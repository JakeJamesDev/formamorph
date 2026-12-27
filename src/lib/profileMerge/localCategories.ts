/**
 * The merge categories for Avatars and Code Templates,. Avatars follow newer wins by
 * library revision; Code Templates have no stamps and copy only what the folder lacks.
 */
import { i18n } from '@/i18n/instance';
import { libraryRevision } from '@/lib/linkedContent';
import { LEGACY_DEFAULT_AVATAR_ID } from '@/lib/defaultAvatar';
import { wrappedAvatar, type FlatAvatar } from '@/lib/flatAvatar';
import { readTemplate } from '@/lib/statCodeTemplates';
import modelStorageService, { type StoredModelRecord } from '@/services/ModelStorageService';
import { listUserTemplates, saveUserTemplate } from '@/services/StatTemplateStorageService';
import type { MergeCategory } from './engine';
import type { ProfileMergeBridge } from './bridge';
import { readRecord, sourceItems, textOr } from './sourceRead';
import { MERGE_KEYS } from './keys';

function avatarsCategory(bridge: ProfileMergeBridge): MergeCategory {
  return {
    key: MERGE_KEYS.avatars,
    label: i18n.t(($) => $.game.profileMergeCopy.avatars),
    stamped: true,
    unit: 'items',
    target: async () => (await modelStorageService.getModelMetadata()).map((meta) => ({
      id: meta.id,
      label: textOr(meta.name, meta.id),
      stamp: libraryRevision(meta) || undefined,
      size: 0,
    })),
    // The old default is gone from every build; the library deletes it on load.
    source: () => sourceItems(bridge, MERGE_KEYS.avatars, (summary) => libraryRevision(summary) || undefined,
      (summary) => summary.id === LEGACY_DEFAULT_AVATAR_ID),
    copy: async (item) => {
      // The AppData profile wrote this record as a stored Avatar or the older flat shape.
      const stored = (await readRecord(bridge, MERGE_KEYS.avatars, item.id)) as unknown as StoredModelRecord | FlatAvatar;
      const record = wrappedAvatar(stored);
      if (!record.data?.blob) throw new Error(i18n.t(($) => $.game.profileMergeCopy.fileMissing));
      // The library keeps the folder's creation stamp; an edit stamp makes a repeat run tie.
      await modelStorageService.storeModel({ ...record, editedAt: record.editedAt ?? (libraryRevision(record) || undefined) });
    },
  };
}

function statTemplatesCategory(bridge: ProfileMergeBridge): MergeCategory {
  return {
    key: MERGE_KEYS.statTemplates,
    label: i18n.t(($) => $.game.profileMergeCopy.statTemplates),
    stamped: false,
    unit: 'items',
    target: async () => (await listUserTemplates()).map((template) => ({
      id: template.id,
      label: textOr(template.name, template.id),
      size: 0,
    })),
    source: () => sourceItems(bridge, MERGE_KEYS.statTemplates, () => undefined),
    copy: async (item) => {
      const template = readTemplate(await readRecord(bridge, MERGE_KEYS.statTemplates, item.id));
      if (!template) throw new Error(i18n.t(($) => $.game.profileMergeCopy.notStatTemplate));
      await saveUserTemplate(template);
    },
  };
}

/** The categories that live in their own databases beside the library stores. */
export const localStoreCategories = (bridge: ProfileMergeBridge): MergeCategory[] => [
  statTemplatesCategory(bridge),
  avatarsCategory(bridge),
];
