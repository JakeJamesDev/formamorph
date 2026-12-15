import { useEffect, useMemo, useRef, useState, type ComponentProps, type SetStateAction } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'react-toastify';
import { i18n, type LazyNamespace } from '@/i18n/instance';
import { LazyNamespaceGate } from '@/i18n/LazyNamespaces';
import { toastError } from '@/lib/linkToast';
import { focusOn } from '@/lib/formaquestion/helpFocus';
import { LibraryHelpWorld } from '@/lib/formaquestion/libraryWorld';
import { ListEditor } from '@/components/ListEditor';
import type { ListEditorAdapter } from '@/components/listEditorHooks';
import { ScrollArea } from '@/components/ui/scroll-area';
import { EmptyListHint } from '@/components/EmptyListHint';
import EditorModalShell from './EditorModalShell';
import { FieldColumn } from './FieldColumn';
import { DETAIL_PALETTE_CLASS, LIBRARY_EDITOR_CONTENT_CLASS } from './libraryEditorLayout';
import { DictionaryStoreProvider, useDictionaryStore, useDictionaryStoreState } from '@/contexts/DictionaryStoreContext';
import DictionaryTree from '@/managers/DictionaryTree';
import DictionaryOverviewManager from '@/managers/DictionaryOverviewManager';
import DictionaryManager from '@/managers/DictionaryManager';
import LibraryPlaceholdersEditor from '@/managers/LibraryPlaceholdersEditor';
import { dictionarySearchRows, useDictionaryActions, useDictionaryCollapse } from '@/managers/useDictionaryActions';
import PlaceholderPaletteBar from '@/components/prompt/PlaceholderPaletteBar';
import { ChipInsertTargetProvider } from '@/components/prompt/ChipInsertTarget';
import { EditorPreviewRollsProvider } from '@/contexts/EditorPreviewRollsContext';
import { placeholderStore, PlaceholderStoreProvider } from '@/contexts/PlaceholderStoreContext';
import { NoWorld } from '@/contexts/GameDataContext';
import { directChipTargets } from '@/lib/placeholders';
import { carriedPlaceholders, splitCarriedPlaceholders } from '@/lib/placeholderHomes';
import { dictionaryPlacementLetters, EMPTY_LETTERS, labelPlaceholders, type PlacementLetters } from '@/lib/placementLetters';
import { PlacementLettersProvider } from '@/contexts/PlacementLettersContext';
import { ALWAYS_ADVANCED, EditorModeContext } from '@/lib/editorMode';
import { dictionaryParentIds, dictionaryTreeRows, firstDictionaryEntryId } from '@/lib/dictionaryTree';
import { useTreeCollapseStore, type TreeCollapse } from '@/components/treeCollapse';
import { exportedLibraryLinks } from '@/lib/componentExportLinks';
import { buildDictionaryFile } from '@/lib/dictionaryFile';
import { downloadBlob } from '@/lib/downloadBlob';
import { canonicalStringify } from '@/lib/canonicalStringify';
import DictionaryStorageService from '@/services/DictionaryStorageService';
import type { DictionaryPanelTab } from '@/views/dictionaryPanelTabs';
import { DICTIONARY_EDITOR_TABS, dictionaryEditorTabLabel, type DictionaryEditorTab } from '@/views/dictionaryEditorTabs';
import { withTabLabels } from '@/views/tabLabels';
import type { Dictionary, DictionaryMetadata, Placeholder, LibraryDetails } from '@/types';
import { supporterCopyBlock } from '@/lib/supporterCopy';
import { Hint } from '@/components/ui/typography';

const editorNamespace: readonly LazyNamespace[] = ['editor'];

/** The baseline in the same canonical form the live value is compared in — a fresh cache each time, since
 *  a baseline is taken once and the graph it describes is about to be edited. */
const canon = (v: unknown) => canonicalStringify(v, new WeakMap()) ?? '';

/**
 * The book's entries on the List Editor, side by side: the tree with no book row, a flat search over the
 * entries, and the entry panel. Reads the modal's own store.
 */
function LibraryEntriesEditor({ selectedId, onSelect, entryTab, onEntryTabChange, bookPlaceholders, letters, collapseState }: {
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  entryTab: DictionaryPanelTab;
  onEntryTabChange: (tab: DictionaryPanelTab) => void;
  bookPlaceholders: Placeholder[];
  letters: PlacementLetters;
  /** The books and zones the modal keeps folded while it is open. */
  collapseState: TreeCollapse;
}) {
  const { t } = useTranslation('game');
  const { dictionaries } = useDictionaryStore();
  // The modal holds the folds, so a search or a tab switch, which unmounts the tree, keeps them.
  const collapse = useDictionaryCollapse(collapseState);
  // The tree hides the book row, so only the zones fold.
  const parents = useMemo(() => dictionaryParentIds(dictionaries).filter((id) => !dictionaries.some((b) => b.id === id)), [dictionaries]);
  // With no book row, the zones are the top level.
  const treeRows = useMemo(
    () => dictionaryTreeRows(dictionaries, true).flatMap((row) => (row.depth ? [{ ...row, depth: row.depth - 1 }] : [])),
    [dictionaries],
  );
  const actions = useDictionaryActions({ selectedId, onSelect, collapse });
  const book = dictionaries[0];
  const selectedEntry = book?.entries.find((e) => e.id === selectedId);
  const adapter: ListEditorAdapter = {
    tree: <DictionaryTree selectedId={selectedId} onSelect={onSelect} hideBookRow collapse={collapse} />,
    collapse: { noun: 'entries', parents, rows: treeRows, state: collapseState },
    rows: () => dictionarySearchRows(dictionaries, actions, false),
    names: { placeholders: bookPlaceholders, letters },
    noun: 'entries',
    detail: () => (
      <FieldColumn fill>
        {selectedEntry ? (
          <DictionaryManager
            key={selectedEntry.id}
            entry={selectedEntry}
            placeholders={bookPlaceholders}
            tab={entryTab}
            onTabChange={onEntryTabChange}
            surfaceTabs="dictionaryEditorEntry"
          />
        ) : (
          <Hint>{t(($) => $.game.dictionaryEditor.selectEntry)}</Hint>
        )}
      </FieldColumn>
    ),
    // The entry panel keeps its tab strip above a body that scrolls itself.
    fills: () => true,
    add: { label: t(($) => $.game.dictionaryEditor.addEntry), onAdd: (typed) => { if (book) actions.addEntry(book.id, typed); } },
    placeholder: t(($) => $.game.dictionaryEditor.searchOrAdd),
    holds: (id) => !!book?.entries.some((e) => e.id === id),
    // The hint sits beside the + instead.
    isEmpty: false,
    emptyHint: null,
  };
  return (
    <>
      {/* The palette tops the detail pane whether or not an entry is open, as in the World Editor. */}
      <ChipInsertTargetProvider>
        <ListEditor
          adapter={adapter}
          layout="sideBySide"
          selectedId={selectedId}
          onSelect={onSelect}
          backLabel={t(($) => $.game.dictionaryEditor.backLabel)}
          toolbarChildren={book?.entries.length === 0 && <EmptyListHint noun="entries" />}
          detailHeader={<PlaceholderPaletteBar placeholders={bookPlaceholders} className={DETAIL_PALETTE_CLASS} />}
        />
      </ChipInsertTargetProvider>
      {actions.dialog}
    </>
  );
}

/**
 * Edit a single library dictionary in place. Reuses the World Editor's dictionary widgets, but binds them
 * to an ISOLATED `DictionaryStore` (this one book) so editing never touches the app's world store. Open ⇔
 * `dictionaryId !== null`; saves back to `DictionaryStorageService`. `onPublish` (when the user is signed
 * in) hands the book up to the publish dialog.
 */
// eslint-disable-next-line no-restricted-syntax -- tab id
const DictionaryEditorModal = ({ dictionaryId, draft, onClose, onPublish, initialTab = 'dictionary', initialEntryTab = 'details' }: {
  dictionaryId: string | null;
  draft?: Dictionary | null;
  initialTab?: DictionaryEditorTab;
  initialEntryTab?: DictionaryPanelTab;
  onClose: () => void;
  onPublish?: (book: Dictionary, libraryDetails?: LibraryDetails) => void;
}) => {
  const { t } = useTranslation('game');
  const store = useDictionaryStoreState([]);
  const { dictionaries, setDictionaries } = store;
  const [book, setBook] = useState<Dictionary | null>(null);
  const [libraryDetails, setLibraryDetails] = useState<LibraryDetails | undefined>();
  // The stored item's marker, read with its metadata. A draft has none.
  const [marker, setMarker] = useState<DictionaryMetadata['supporterCopy']>();
  const detailsBaselineRef = useRef('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // Opens on Dictionary: the entries are the work, the Overview is set once.
  const [tab, setTab] = useState<DictionaryEditorTab>(initialTab);
  // The entry panel's own tabs. The modal has no editor slot, so it holds the choice itself for as long as
  // it is open: the tab survives selecting another entry and resets with the next open.
  const [entryTab, setEntryTab] = useState<DictionaryPanelTab>(initialEntryTab);
  const baselineRef = useRef('');
  // Reuses cached serialization for unedited entries on each keystroke; matches the JSON.stringify baseline.
  const stringifyCache = useRef(new WeakMap<object, string>());
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const isOpen = dictionaryId !== null || !!draft;
  // Folds last while the modal shows one dictionary.
  const treeCollapse = useTreeCollapseStore();
  const resetTreeCollapse = treeCollapse.reset;

  // Seed the isolated store from the draft, or load a stored book; clear when closed. Each book's trees fit fresh.
  useEffect(() => {
    setLibraryDetails(undefined);
    detailsBaselineRef.current = canon(undefined);
    // Opens on the first entry the tree shows, or on nothing for an empty book.
    const seed = (b: Dictionary) => {
      resetTreeCollapse();
      setDictionaries([b]); setBook(b); setSelectedId(firstDictionaryEntryId(b)); baselineRef.current = canon([b]);
    };
    setMarker(undefined);
    if (draft) { seed(draft); return; }
    // No book while the next one loads: the store still holds the last one, which the help must not read.
    setBook(null);
    if (dictionaryId === null) { resetTreeCollapse(); return; }
    let cancelled = false;
    Promise.all([DictionaryStorageService.getDictionaryData(dictionaryId), DictionaryStorageService.getDictionaryMetadata()])
      .then(([b, records]) => {
        if (cancelled) return;
        const details = records.find((record) => record.id === dictionaryId)?.libraryDetails;
        setMarker(records.find((record) => record.id === dictionaryId)?.supporterCopy);
        setLibraryDetails(details);
        detailsBaselineRef.current = canon(details);
        seed(b);
      })
      .catch((error: unknown) => {
        if (!cancelled) { toastError(error, { headline: i18n.t(($) => $.game.dictionaryEditor.loadFailed) }); onCloseRef.current(); }
      });
    return () => { cancelled = true; };
  }, [dictionaryId, draft, setDictionaries, resetTreeCollapse]);

  // The modal stays mounted between opens, so the tabs are reset here rather than by unmounting.
  useEffect(() => { setTab(initialTab); setEntryTab(initialEntryTab); }, [dictionaryId, draft, initialTab, initialEntryTab]);

  const hasUnsavedChanges = book != null && (canonicalStringify(dictionaries, stringifyCache.current) !== baselineRef.current
    || canon(libraryDetails) !== detailsBaselineRef.current);
  // The book's carried placeholders live on the sole book (index 0): its own plus the shared ones it
  // carries from the world it was exported from. Its entries' chips resolve against both.
  const bookPlaceholders = carriedPlaceholders(dictionaries[0] ?? {});
  // Isolated placeholder store backed by the sole book's `placeholders` field (empty ⇒ undefined).
  // `placedIds` is the book's own chip-bearing fields, so a drag never takes a placeholder an entry names.
  // It reads the entries through a ref rather than closing over them, so a keystroke in an entry does not
  // rebuild the store and, with it, every chip field's vocabulary.
  const dictionariesRef = useRef(dictionaries);
  dictionariesRef.current = dictionaries;
  const phStore = useMemo(() => ({
    ...placeholderStore(bookPlaceholders, (action: SetStateAction<Placeholder[]>) =>
      setDictionaries((prev) => prev.map((b, i) => {
        if (i !== 0) return b;
        const cur = carriedPlaceholders(b);
        return splitCarriedPlaceholders(b, typeof action === 'function' ? action(cur) : action);
      }))),
    placedIds: () => directChipTargets(
      dictionariesRef.current.flatMap((b) => b.entries).flatMap((e) =>
        [e.name ?? '', ...(e.key ?? []), ...(e.secondaryKeys ?? []), e.value ?? '']),
    ),
  }), [bookPlaceholders, setDictionaries]);

  // A library book is its own document: its Unique chips letter from a walk of its entries alone.
  const letters = useMemo(
    () => (dictionaries[0] ? dictionaryPlacementLetters(dictionaries[0]) : EMPTY_LETTERS),
    [dictionaries],
  );

  // Returns whether the save succeeded, so a save-and-exit caller only closes on success.
  const handleSave = async (): Promise<boolean> => {
    const current = dictionaries[0];
    if (!current) return true;
    // Normalize the book id back to the record id (a delete-reseed can change it) so the record isn't orphaned.
    const recordId = dictionaryId ?? current.id;
    const normalized: Dictionary[] = dictionaries.map((b, i) => (i === 0 ? { ...b, id: recordId } : b));
    try {
      // A save means this copy diverged from whatever it was downloaded from; the store read-merges the rest.
      await DictionaryStorageService.storeDictionary({
        id: recordId, name: normalized[0].name, data: normalized[0], libraryDetails,
        dirty: true, editedAt: new Date().toISOString(),
      });
      setDictionaries(normalized);
      baselineRef.current = canon(normalized);
      detailsBaselineRef.current = canon(libraryDetails);
      toast.success(t(($) => $.game.dictionaryEditor.saved));
      return true;
    } catch (error) {
      toastError(error, { headline: t(($) => $.game.dictionaryEditor.saveFailed) });
      return false;
    }
  };

  // A loaded book's marker is unread until it loads.
  const helpMarker = draft ? null : book ? marker ?? null : undefined;
  const helpBook = book ? dictionaries[0] ?? null : null;

  const exportBlock = supporterCopyBlock({ supporterCopy: marker }, 'exportDictionary');
  const publishBlock = supporterCopyBlock({ supporterCopy: marker }, 'publish');

  const handleExport = async () => {
    const current = dictionaries[0];
    if (!current || exportBlock) return;
    // A library item is its own source, so the file names it and the worlds that hold a linked copy.
    const links = await exportedLibraryLinks('dictionary', current.id);
    const blob = new Blob([JSON.stringify(buildDictionaryFile(current, undefined, links, libraryDetails), null, 2)], { type: 'application/json' });
    // A chip in the name would otherwise put a raw placement id in the filename.
    downloadBlob(blob, `${labelPlaceholders(current.name, bookPlaceholders, { letters }) || t(($) => $.game.dictionaryEditor.untitledName)}.json`);
  };

  return (
    <NoWorld>
    {/* Library editing offers every entry field, independent of the World Editor's mode. */}
    <EditorModeContext.Provider value={ALWAYS_ADVANCED}>
    <EditorPreviewRollsProvider>
    <PlacementLettersProvider letters={letters}>
    {/* Around the whole body, so no field reads the world's placeholder store. */}
    <PlaceholderStoreProvider value={phStore}>
      {isOpen && <LibraryHelpWorld book={helpBook} focus={helpBook ? focusOn('book', helpBook, bookPlaceholders) : undefined} marker={helpMarker} />}
      <EditorModalShell
        surface="dictionaryEditor"
        surfaceTabs="dictionaryEditor"
        open={isOpen}
        // A library book has no world behind it, so its own carried defs render the chips — the same
        // treatment its card and its listing get.
        title={labelPlaceholders(dictionaries[0]?.name ?? book?.name ?? '', bookPlaceholders, { letters }) || t(($) => $.game.dictionaryEditor.untitledName)}
        contentClassName={LIBRARY_EDITOR_CONTENT_CLASS}
        loading={!book}
        tabs={withTabLabels(DICTIONARY_EDITOR_TABS, dictionaryEditorTabLabel)}
        tab={tab}
        onTabChange={(v) => setTab(v as DictionaryEditorTab)}
        hasUnsavedChanges={hasUnsavedChanges}
        onSave={handleSave}
        onClose={onClose}
        onExport={handleExport}
        exportBlock={exportBlock}
        publishBlock={publishBlock}
        onPublish={onPublish ? () => { if (dictionaries[0]) onPublish(dictionaries[0], libraryDetails); } : undefined}
      >
        <DictionaryStoreProvider value={store}>
          {tab === 'overview' ? (
            <ScrollArea className="flex-1 min-h-0">
              {dictionaries[0] && <DictionaryOverviewManager book={dictionaries[0]} author={libraryDetails?.author} onAuthorChange={(author) => setLibraryDetails((prev) => ({ ...prev, author }))} />}
            </ScrollArea>
          ) : tab === 'placeholders' ? (
            // A value is a chip field too, so the palette tops the detail pane, as an entry's does.
            <ChipInsertTargetProvider>
              <LibraryPlaceholdersEditor
                ownerName={labelPlaceholders(dictionaries[0]?.name ?? '', bookPlaceholders, { letters })}
                // eslint-disable-next-line i18next/no-literal-string -- fold-state key
                collapse={treeCollapse.stateFor('placeholders')}
                detailHeader={<PlaceholderPaletteBar placeholders={bookPlaceholders} className={DETAIL_PALETTE_CLASS} />}
              />
            </ChipInsertTargetProvider>
          ) : (
            <LibraryEntriesEditor
              selectedId={selectedId}
              onSelect={setSelectedId}
              entryTab={entryTab}
              onEntryTabChange={setEntryTab}
              bookPlaceholders={bookPlaceholders}
              letters={letters}
              // eslint-disable-next-line i18next/no-literal-string -- fold-state key
              collapseState={treeCollapse.stateFor('entries')}
            />
          )}
        </DictionaryStoreProvider>
      </EditorModalShell>
    </PlaceholderStoreProvider>
    </PlacementLettersProvider>
    </EditorPreviewRollsProvider>
    </EditorModeContext.Provider>
    </NoWorld>
  );
};

/** Opens once the editor's text is in: the managers inside read the `editor` namespace. */
const GatedDictionaryEditorModal = (props: ComponentProps<typeof DictionaryEditorModal>) => (
  <LazyNamespaceGate namespaces={editorNamespace}>
    <DictionaryEditorModal {...props} />
  </LazyNamespaceGate>
);

export default GatedDictionaryEditorModal;
