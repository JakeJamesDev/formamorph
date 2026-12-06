import { i18n } from '@/i18n/instance';
import { formatList } from '@/i18n/formatLocale';
import { findSavesUsingModel } from '@/lib/modelUsage';
import { replaceLibraryItemContent } from '@/lib/librarySources';
import EntityStorageService from '@/services/EntityStorageService';
import { withVrmPick } from '@/lib/worldVrmStore';

/** What a library Avatar delete reaches: the saves and the library entities that use it, by name. */
export interface ModelUsage {
  saves: string[];
  entities: string[];
}

/** Up to three names in quotes, and a count of the rest. */
export const listNames = (names: string[]): string => {
  const shown = names.slice(0, 3).map((name) => i18n.t(($) => $.game.libraryVrmDelete.quoted, { name }));
  const rest = names.length - shown.length;
  if (rest > 0) return i18n.t(($) => $.game.libraryVrmDelete.namesAndMore, { names: formatList(shown, 'unit'), count: rest });
  return formatList(shown);
};

/** The library entities that pick the Avatar `modelId`. */
const libraryUsers = async (modelId: string) =>
  (await EntityStorageService.getEntityMetadata()).filter((entity) => entity.vrmLibraryId === modelId);

/** The saves and library entities that use the Avatar `modelId`. */
export async function findModelUsage(modelId: string): Promise<ModelUsage> {
  const [saves, entities] = await Promise.all([findSavesUsingModel(modelId), libraryUsers(modelId)]);
  return { saves, entities: entities.map((entity) => entity.name || i18n.t(($) => $.game.libraryVrmDelete.unnamed)) };
}

/** What the delete confirmation says. `null` while the usage is still being read. Saves fall back by the resolver's
 *  order, the same on every build. */
export function deleteModelDescription(usage: ModelUsage | null): string {
  if (!usage) return i18n.t(($) => $.game.libraryVrmDelete.checking);
  const { saves, entities } = usage;
  const parts = [
    i18n.t(($) => $.game.libraryVrmDelete.deleted),
    ...(entities.length ? [i18n.t(($) => $.game.libraryVrmDelete.entitiesShowNone, { names: listNames(entities) })] : []),
    ...(saves.length === 1 ? [i18n.t(($) => $.game.libraryVrmDelete.oneSaveUses, { names: listNames(saves) })] : []),
    ...(saves.length > 1 ? [i18n.t(($) => $.game.libraryVrmDelete.savesUse, { count: saves.length, names: listNames(saves) })] : []),
    i18n.t(($) => $.game.libraryVrmDelete.cannotUndo),
  ];
  return parts.join(' ');
}

/** Set every library entity that picks the Avatar `modelId` to none. Each write is an edit, so linked world copies
 *  see it in their next review. */
export async function clearLibraryModelPicks(modelId: string): Promise<void> {
  const revision = new Date().toISOString();
  for (const meta of await libraryUsers(modelId)) {
    const entity = withVrmPick(await EntityStorageService.getEntityData(meta.id));
    await replaceLibraryItemContent('entity', meta.id, entity, revision);
  }
}
