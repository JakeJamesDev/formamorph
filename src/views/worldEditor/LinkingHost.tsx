import { memo, useCallback, useContext, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuthoredWorld, useDerivedWorld, useWorldActions } from '@/contexts/authoredWorldStore';
import { useEditorActions } from '@/contexts/editorActionsHost';
import { useRegisterEditorCommands } from '@/contexts/editorCommandsHost';
import { useEditorViewSetter } from '@/contexts/editorViewStore';
import { useLibraryLinking } from '@/lib/useLibraryLinking';
import { entityRootCount } from '@/lib/blankWorld';
import { openWorldBlock } from '@/lib/supporterCopy';
import { exportedComponentLinks } from '@/lib/componentExportLinks';
import { buildDictionaryFile } from '@/lib/dictionaryFile';
import { exportEntityCard } from '@/lib/entityFile';
import { traitWorldOf } from '@/lib/portableTraits';
import { labelPlaceholders } from '@/lib/placementLetters';
import { downloadBlob } from '@/lib/downloadBlob';
import { toastError } from '@/lib/linkToast';
import type { Dictionary, Entity } from '@/types';
import { BeginAddContext, LinkingContext, LinkingDialogsContext } from './editorParts';

/** The library links of the open world, always mounted. It draws its children, not itself. */
export function LinkingHostBody({ children }: { children: ReactNode }) {
  const { t } = useTranslation('editor');
  const worldOverview = useAuthoredWorld('worldOverview');
  const stats = useAuthoredWorld('stats');
  const statGroups = useAuthoredWorld('statGroups');
  const locations = useAuthoredWorld('locations');
  const entities = useAuthoredWorld('entities');
  const entityGroups = useAuthoredWorld('entityGroups');
  const traits = useAuthoredWorld('traits');
  const traitGroups = useAuthoredWorld('traitGroups');
  const dictionaries = useAuthoredWorld('dictionaries');
  const worldPlaceholders = useAuthoredWorld('placeholders');
  const placeholderGroups = useAuthoredWorld('placeholderGroups');
  const items = useAuthoredWorld('items');
  const worldOptions = useAuthoredWorld('options');
  const worldId = useDerivedWorld('worldId');
  const worldLoad = useDerivedWorld('worldLoad');
  const supporterCopy = useDerivedWorld('supporterCopy');
  const placeholders = useDerivedWorld('allPlaceholders');
  const placementLetters = useDerivedWorld('placementLetters');
  const placeholderOwners = useDerivedWorld('placeholderOwners');
  const {
    addEntity, addDictionary, addPlaceholder, updateWorldOverview, updateEntity, updateDictionary, addLocation,
    setEntities, setDictionaries, isLoadPending, setOwnedLibraryIds,
  } = useWorldActions();
  const { select } = useEditorActions();
  const setOpenDialog = useEditorViewSetter('openDialog');
  // Back out of the connection step reopens the picker on the picks already made rather than a clean one.
  const setResumePicker = useEditorViewSetter('resumePicker');
  const exportBlocks = useMemo(() => ({
    entity: openWorldBlock(supporterCopy, 'exportEntity'),
    dictionary: openWorldBlock(supporterCopy, 'exportDictionary'),
  }), [supporterCopy]);

  // Export one book to its own standalone `.json` (no image downscale — dictionaries are text only).
  const exportDictionary = async (book: Dictionary) => {
    if (exportBlocks.dictionary) return;
    try {
      // The book's own placeholders go as they are; the shared ones its entries use ride along so its chips
      // resolve after import elsewhere. The link record travels as file relationships, never as a world.
      const links = await exportedComponentLinks(book.link);
      const jsonData = JSON.stringify(buildDictionaryFile(book, placeholders, links), null, 2);
      // A chip in the name would otherwise put a raw placement id in the filename.
      downloadBlob(new Blob([jsonData], { type: 'application/json' }), `${labelPlaceholders(book.name, placeholders, { letters: placementLetters, owners: placeholderOwners }) || t(($) => $.editor.worldEditor.dictionaryFileName)}.json`);
    } catch (error) {
      toastError(error, t(($) => $.editor.worldEditor.exportDictionaryFailed));
    }
  };

  // Export one entity as a shareable WebP character card (its portrait carrying the text fields).
  const exportEntity = async (entity: Entity) => {
    if (exportBlocks.entity) return;
    try {
      // The card's own data keeps the chips; only the filename is flattened, since a placement id is not a name.
      const links = await exportedComponentLinks(entity.link);
      downloadBlob(await exportEntityCard(entity, placeholders, links, undefined, traitWorldOf({ traits, traitGroups, entities, stats, statGroups, items, options: worldOptions, placeholders: worldPlaceholders, placeholderGroups }), worldOverview?.vrmStore, worldOverview?.mediaList), `${labelPlaceholders(entity.name, placeholders, { letters: placementLetters, owners: placeholderOwners }) || t(($) => $.editor.worldEditor.characterFileName)}.webp`);
    } catch (error) {
      toastError(error, t(($) => $.editor.worldEditor.exportEntityFailed));
    }
  };

  // Arriving content goes ungrouped at the root — the folder id it carried names one this world lacks.
  // Its placeholders and its location membership are already resolved by the reference step above it.
  const addEntityToWorld = (entity: Entity) => {
    // A library entity goes at the root, after every root sibling.
    const placed = { ...entity, groupId: null, order: entityRootCount({ entities, entityGroups }) };
    addEntity(placed);
    select('entities', placed.id);
  };
  const addBookToWorld = (book: Dictionary) => {
    addDictionary(book);
    select('dictionary', book.id);
  };

  const linking = useLibraryLinking({
    worldId: worldId ?? '',
    worldName: worldOverview?.name || t(($) => $.editor.worldEditor.thisWorld),
    worldLoad, isLoadPending,
    entities, dictionaries, placeholders, worldPlaceholders, placeholderGroups, locations, traits, traitGroups, stats, statGroups, items, worldOptions,
    updateEntity, updateDictionary, setEntities, setDictionaries,
    addEntityToWorld, addBookToWorld, addPlaceholder, addLocation, setOwnedLibraryIds,
    vrmStore: worldOverview?.vrmStore, weather: worldOverview?.weather, defaultTime: worldOverview?.defaultTime,
    setVrmStore: (vrmStore) => updateWorldOverview({ vrmStore }),
    mediaList: worldOverview?.mediaList,
    setMediaList: (mediaList) => updateWorldOverview({ mediaList }),
    reopenPicker: (kind) => {
      setResumePicker(true);
      setOpenDialog(kind === 'dictionary' ? 'addDictionary' : 'addEntity');
    },
    exportEntity: (entity) => { void exportEntity(entity); },
    exportDictionary: (book) => { void exportDictionary(book); },
    exportBlocks,
    supporterCopy,
  });
  useRegisterEditorCommands({ clearPendingLinks: linking.clearPendingLinks });
  // The tabs read these, so a world edit that changes none of them redraws no reader.
  const { controlFor, openImportFile, clearPendingLinks, pendingLinks } = linking;
  const handle = useMemo(
    () => ({ controlFor, openImportFile, clearPendingLinks, pendingLinks }),
    [controlFor, openImportFile, clearPendingLinks, pendingLinks],
  );
  const addRef = useRef(linking.beginAdd);
  useLayoutEffect(() => { addRef.current = linking.beginAdd; });
  const beginAdd = useCallback<typeof linking.beginAdd>((...picks) => addRef.current(...picks), []);
  return (
    <BeginAddContext.Provider value={beginAdd}>
      <LinkingContext.Provider value={handle}>
        <LinkingDialogsContext.Provider value={linking.dialogs}>{children}</LinkingDialogsContext.Provider>
      </LinkingContext.Provider>
    </BeginAddContext.Provider>
  );
}

/** The library links' own dialogs. */
export function LinkingDialogsBody() {
  return <>{useContext(LinkingDialogsContext)}</>;
}
export const LinkingDialogs = memo(LinkingDialogsBody);
export const LinkingHost = memo(LinkingHostBody);
