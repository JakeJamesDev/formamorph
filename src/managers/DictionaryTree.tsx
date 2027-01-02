import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatNumber } from '@/i18n/formatLocale';
import { useDictionaries, useDictionaryCalls } from '@/contexts/dictionaryStoreHooks';
import { useWorldHistoryMovesOptional } from '@/contexts/worldRecorder';
import { usePlaceholders } from '@/contexts/placeholderStoreHooks';
import { EditorRow, EditorRowList } from '@/components/EditorRow';
import { VirtualRowList, VIRTUALIZE_AT } from '@/components/VirtualRowList';
import { X, ChevronRight, ChevronDown, Copy, FilePlus } from 'lucide-react';
import {
  closestCorners, useDroppable, MeasuringStrategy, type DragEndEvent, type DragStartEvent,
} from '@dnd-kit/core';
import { useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { EditorDndContext, StableSortableContext } from '@/components/dnd/EditorDndContext';
import { useEditorDragActive } from '@/components/dnd/dragInvariants';
import { reorderBooks, moveEntryInBooks, dictionaryEntryLabel, dictionaryZoneKey } from '@/lib/dictionaryTree';
import { EmptyListHint } from '@/components/EmptyListHint';
import type { Dictionary, DictionaryEntry } from '@/types';
import PlaceholderText from '@/components/prompt/PlaceholderText';
import { ContentLinkIcon } from '@/components/ContentLinkStatus';
import { useEditorMode } from '@/lib/editorMode';
import { fieldPath } from '@/lib/historyField';
import { cn } from '@/lib/utils';
import { useDictionaryActions, useDictionaryCollapse, type DictionaryCollapse } from './useDictionaryActions';
import { Meta } from '@/components/ui/typography';

/** One entry ("page") row inside a book zone: grip handle + enabled toggle + name + duplicate/delete. */
function EntryRow({ entry, selected, onSelect, onToggleEnabled, onDuplicate, onRemove }: {
  entry: DictionaryEntry;
  selected: boolean;
  onSelect: (id: string) => void;
  onToggleEnabled: (entry: DictionaryEntry, enabled: boolean) => void;
  onDuplicate: (id: string) => void;
  onRemove: (id: string) => void;
}) {
  const { t } = useTranslation(['editor', 'shared']);
  const placeholders = usePlaceholders();
  const { advanced } = useEditorMode();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: entry.id });
  const faded = entry.enabled === false;
  const style = {
    // Translate (not Transform): Transform bakes in a scale that resizes the dragged row to the target slot.
    transform: CSS.Translate.toString(transform),
    transition,
    opacity: isDragging || faded ? 0.5 : 1,
    zIndex: isDragging ? 1 : undefined,
  };
  return (
    <EditorRow
      setNodeRef={setNodeRef}
      style={style}
      gripProps={{ ...attributes, ...listeners }}
      gripTitle={t(($) => $.editor.dictionaryTree.entryGrip)}
      treeRowId={entry.id}
      selected={selected}
      onSelect={() => onSelect(entry.id)}
      checkbox={advanced ? { checked: entry.enabled !== false, onChange: (v) => onToggleEnabled(entry, v), field: fieldPath('rows', entry.id, 'enabled') } : undefined}
      label={<PlaceholderText text={dictionaryEntryLabel(entry)} placeholders={placeholders} />}
      actions={[
        { icon: <Copy className="h-4 w-4" />, title: t(($) => $.shared.buttons.duplicate), onClick: () => onDuplicate(entry.id) },
        { icon: <X className="h-4 w-4" />, destructive: true, title: t(($) => $.shared.buttons.delete), onClick: () => onRemove(entry.id) },
      ]}
    />
  );
}

/**
 * Windowed entry rows for a large zone. Big imported books (tens of thousands of entries) crash the
 * renderer if all rows mount at once. The dragged row stays mounted so a drag survives auto-scroll.
 */
function VirtualEntryRows({ entries, listClassName, setDropRef, selectedId, onSelectEntry, onToggleEntryEnabled, onDuplicateEntry, onRemoveEntry }: {
  entries: DictionaryEntry[];
  listClassName?: string;
  /** The zone's droppable ref; goes on the list element, same as the non-virtual path. */
  setDropRef: (el: HTMLElement | null) => void;
  selectedId: string | null;
  onSelectEntry: (id: string) => void;
  onToggleEntryEnabled: (entry: DictionaryEntry, enabled: boolean) => void;
  onDuplicateEntry: (id: string) => void;
  onRemoveEntry: (id: string) => void;
}) {
  // A book drag matches no entry, so nothing is pinned then.
  const draggingId = useEditorDragActive();
  const activeIndex = draggingId ? entries.findIndex((e) => e.id === draggingId) : -1;
  const rowKey = useCallback((i: number) => entries[i].id, [entries]);
  return (
    <VirtualRowList
      count={entries.length}
      rowKey={rowKey}
      pinned={activeIndex >= 0 ? [activeIndex] : undefined}
      className={listClassName}
      listRef={setDropRef}
      renderRow={(i) => (
        <EntryRow
          entry={entries[i]}
          selected={selectedId === entries[i].id}
          onSelect={onSelectEntry}
          onToggleEnabled={onToggleEntryEnabled}
          onDuplicate={onDuplicateEntry}
          onRemove={onRemoveEntry}
        />
      )}
    />
  );
}

/** One droppable, collapsible zone (Background/Foreground) within a book; empty zones still accept a drop.
 *  `flat` (Simple mode) drops the heading and the dashed frame so a book's two zones read as one list —
 *  each zone still owns its own drops, so an entry never silently changes where it sits in the prompt. */
function DictZone({ bookId, position, entries, collapsed, onToggleCollapse, flat, selectedId, onSelectEntry, onToggleEntryEnabled, onDuplicateEntry, onRemoveEntry }: {
  bookId: string;
  position: 'before' | 'after';
  /** Simple mode: render as part of one flat list rather than a labeled zone. */
  flat?: boolean;
  entries: DictionaryEntry[];
  collapsed: boolean;
  onToggleCollapse: () => void;
  selectedId: string | null;
  onSelectEntry: (id: string) => void;
  onToggleEntryEnabled: (entry: DictionaryEntry, enabled: boolean) => void;
  onDuplicateEntry: (id: string) => void;
  onRemoveEntry: (id: string) => void;
}) {
  const { t } = useTranslation('editor');
  const { setNodeRef, isOver } = useDroppable({ id: `zone:${bookId}:${position}` });

  // An empty zone is a drop target only; with no heading to explain it there is nothing to show.
  if (flat && entries.length === 0) return null;
  const listClassName = flat
    ? undefined
    : `rounded-md border border-dashed p-1 min-h-[2.5rem] transition-colors ${
        isOver ? 'border-primary bg-secondary/40' : 'border-border/50'
      }`;
  return (
    <div>
      {!flat && (
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); onToggleCollapse(); }}
        data-tree-row={dictionaryZoneKey(bookId, position)}
        className="flex items-center gap-1 mb-1 text-muted-foreground"
      >
        {collapsed ? <ChevronRight className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
        <span className="text-[0.65rem] font-semibold uppercase tracking-wide">
          {position === 'before' ? t(($) => $.editor.dictionaryTree.background) : t(($) => $.editor.dictionaryTree.foreground)}
        </span>
        <span className="text-[0.65rem]">({formatNumber(entries.length)})</span>
      </button>
      )}
      {(flat || !collapsed) && (
        <div data-tree-body={flat ? undefined : dictionaryZoneKey(bookId, position)}>
        <StableSortableContext items={entries} strategy={verticalListSortingStrategy}>
          {entries.length > VIRTUALIZE_AT ? (
            <VirtualEntryRows
              entries={entries}
              listClassName={listClassName}
              setDropRef={setNodeRef}
              selectedId={selectedId}
              onSelectEntry={onSelectEntry}
              onToggleEntryEnabled={onToggleEntryEnabled}
              onDuplicateEntry={onDuplicateEntry}
              onRemoveEntry={onRemoveEntry}
            />
          ) : (
          <EditorRowList ref={setNodeRef} className={listClassName}>
            {entries.map((entry) => (
              <EntryRow
                key={entry.id}
                entry={entry}
                selected={selectedId === entry.id}
                onSelect={onSelectEntry}
                onToggleEnabled={onToggleEntryEnabled}
                onDuplicate={onDuplicateEntry}
                onRemove={onRemoveEntry}
              />
            ))}
            {!flat && entries.length === 0 && <Meta as="p" className="px-2 py-1">{t(($) => $.editor.dictionaryTree.dragEntriesHere)}</Meta>}
          </EditorRowList>
          )}
        </StableSortableContext>
        </div>
      )}
    </div>
  );
}

/** One book ("dictionary") — a collapsible, reorderable, selectable header over two entry zones. */
function BookRow({ book, pendingLinks, addEntryTourAnchor, collapsed, collapsedZones, selectedId, onToggleCollapse, onToggleZone, onSelect, onToggleEnabled, onAddEntry, onDeleteBook, entryHandlers }: {
  book: Dictionary;
  /** Library ids linked this session and not yet saved. */
  pendingLinks?: readonly string[];
  /** The Authoring Tour anchor on this book's Add entry button. */
  addEntryTourAnchor?: string;
  collapsed: boolean;
  collapsedZones: ReadonlySet<string>;
  selectedId: string | null;
  onToggleCollapse: (id: string) => void;
  onToggleZone: (key: string) => void;
  onSelect: (id: string) => void;
  onToggleEnabled: (book: Dictionary, enabled: boolean) => void;
  onAddEntry: (bookId: string) => void;
  onDeleteBook: (bookId: string) => void;
  entryHandlers: EntryHandlers;
}) {
  const { t } = useTranslation('editor');
  const { advanced } = useEditorMode();
  const placeholders = usePlaceholders();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: book.id });
  // Translate (not Transform): Transform bakes in a scale that resizes the dragged row to the target slot.
  const style = { transform: CSS.Translate.toString(transform), transition, opacity: isDragging ? 0.5 : 1, zIndex: isDragging ? 1 : undefined };
  const selected = selectedId === book.id;
  const faded = book.enabled === false;
  const enabledCount = book.entries.filter((e) => e.enabled !== false).length;

  return (
    <div ref={setNodeRef} style={style} className="rounded-md border border-border/60">
      <EditorRow
        attached
        className={faded ? 'opacity-50' : undefined}
        gripProps={{ ...attributes, ...listeners }}
        gripTitle={t(($) => $.editor.dictionaryTree.bookGrip)}
        treeRowId={book.id}
        selected={selected}
        onSelect={() => onSelect(book.id)}
        lead="chevron"
        collapsed={collapsed}
        onToggleCollapse={() => onToggleCollapse(book.id)}
        collapseLabels={[t(($) => $.editor.dictionaryTree.expandDictionary), t(($) => $.editor.dictionaryTree.collapseDictionary)]}
        checkbox={advanced ? { checked: book.enabled !== false, onChange: (v) => onToggleEnabled(book, v), field: fieldPath('rows', book.id, 'enabled') } : undefined}
        icon={<ContentLinkIcon link={book.link} pending={pendingLinks} />}
        label={<PlaceholderText text={book.name} placeholders={placeholders} />}
        labelClass="font-medium"
        meta={advanced ? `${formatNumber(enabledCount)}/${formatNumber(book.entries.length)}` : formatNumber(book.entries.length)}
        metaTitle={advanced ? t(($) => $.editor.dictionaryTree.enabledOfTotal) : t(($) => $.editor.dictionaryTree.entries)}
        actions={[
          {
            icon: <FilePlus className="h-4 w-4" />, title: t(($) => $.editor.dictionaryTree.addEntry), onClick: () => onAddEntry(book.id),
            tourAnchor: addEntryTourAnchor,
          },
          { icon: <X className="h-4 w-4" />, destructive: true, title: t(($) => $.editor.dictionaryTree.deleteDictionary), onClick: () => onDeleteBook(book.id) },
        ]}
      />
      {!collapsed && (
        <BookZones
          book={book} className="p-2 pl-6" collapsedZones={collapsedZones} selectedId={selectedId}
          onToggleZone={onToggleZone} entryHandlers={entryHandlers}
        />
      )}
    </div>
  );
}

type EntryHandlers = {
  onSelectEntry: (id: string) => void;
  onToggleEntryEnabled: (entry: DictionaryEntry, enabled: boolean) => void;
  onDuplicateEntry: (id: string) => void;
  onRemoveEntry: (id: string) => void;
};

/** A book's two entry zones, under its row or, with the row hidden, at the top level. */
function BookZones({ book, className, collapsedZones, selectedId, onToggleZone, entryHandlers }: {
  book: Dictionary;
  className?: string;
  collapsedZones: ReadonlySet<string>;
  selectedId: string | null;
  onToggleZone: (key: string) => void;
  entryHandlers: EntryHandlers;
}) {
  const { advanced } = useEditorMode();
  // Memoized so a book's two zones keep one array each across a re-render, rather than re-filtering into
  // fresh ones every frame of a drag.
  const before = useMemo(() => book.entries.filter((e) => e.position === 'before'), [book.entries]);
  const after = useMemo(() => book.entries.filter((e) => e.position !== 'before'), [book.entries]);
  return (
    <div data-tree-body={book.id} className={cn('flex flex-col gap-2', className)}>
      <DictZone
        bookId={book.id} position="before" entries={before} flat={!advanced}
        collapsed={collapsedZones.has(dictionaryZoneKey(book.id, 'before'))} onToggleCollapse={() => onToggleZone(dictionaryZoneKey(book.id, 'before'))}
        selectedId={selectedId} {...entryHandlers}
      />
      <DictZone
        bookId={book.id} position="after" entries={after} flat={!advanced}
        collapsed={collapsedZones.has(dictionaryZoneKey(book.id, 'after'))} onToggleCollapse={() => onToggleZone(dictionaryZoneKey(book.id, 'after'))}
        selectedId={selectedId} {...entryHandlers}
      />
    </div>
  );
}

/** The Dictionary tab's book tree: reorderable books, each with Background/Foreground zones; entries drag
 *  within a zone, between zones, and across books (one unified drag context). `hideBookRow` drops the book
 *  rows and shows the entries at the top level, for a host that edits one book. A host that unmounts the tree
 *  passes its own `collapse`, so the folds survive. */
const DictionaryTree = ({ selectedId, onSelect, hideBookRow = false, collapse: hostCollapse, pendingLinks }: {
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  hideBookRow?: boolean;
  collapse?: DictionaryCollapse;
  /** Library ids linked this session and not yet saved, for the book markers. */
  pendingLinks?: readonly string[];
}) => {
  const { setDictionaries, updateDictionary } = useDictionaryCalls();
  const dictionaries = useDictionaries();
  const worldHistory = useWorldHistoryMovesOptional();
  const ownCollapse = useDictionaryCollapse();
  const collapse = hostCollapse ?? ownCollapse;
  // A newly selected entry opens its book and zone, so a row chosen from outside the tree shows.
  const { revealed, reveal } = collapse;
  useEffect(() => {
    if (!selectedId || revealed === selectedId) return;
    const book = dictionaries.find((b) => b.entries.some((e) => e.id === selectedId));
    const entry = book?.entries.find((e) => e.id === selectedId);
    if (!book || !entry) return;
    reveal(selectedId, [book.id, dictionaryZoneKey(book.id, entry.position)]);
  }, [selectedId, revealed, reveal, dictionaries]);
  const actions = useDictionaryActions({ selectedId, onSelect, collapse });
  // While a book is being dragged, collapse every book: they can be large and can't nest, so a compact
  // list reorders cleanly. This is transient (doesn't touch the persistent `collapsed` set).
  const [draggingBook, setDraggingBook] = useState(false);

  const isBook = (id: string) => dictionaries.some((b) => b.id === id);
  // Locate an entry by id across all books; returns its owning book id and position.
  const findEntry = (id: string): { bookId: string; position: 'before' | 'after' } | null => {
    for (const b of dictionaries) {
      const e = b.entries.find((x) => x.id === id);
      if (e) return { bookId: b.id, position: e.position === 'before' ? 'before' : 'after' };
    }
    return null;
  };
  // The book that owns a drag target (book id, `zone:bookId:pos`, or an entry id), for book reordering.
  const bookOf = (id: string): string | null => {
    if (isBook(id)) return id;
    if (id.startsWith('zone:')) return id.split(':')[1];
    return findEntry(id)?.bookId ?? null;
  };

  const handleDragStart = ({ active }: DragStartEvent) => {
    const id = String(active.id);
    if (isBook(id)) setDraggingBook(true);
  };

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    setDraggingBook(false);
    if (!over) return;
    const activeId = String(active.id);
    const overId = String(over.id);

    if (isBook(activeId)) {
      const overBookId = bookOf(overId);
      if (overBookId) setDictionaries(reorderBooks(dictionaries, activeId, overBookId));
      return;
    }

    // Entry drag: resolve the target book + position + insertion anchor from what we're over.
    let targetBookId: string | null;
    let targetPosition: 'before' | 'after';
    let overEntryId: string | null = null;
    if (overId.startsWith('zone:')) {
      const [, bookId, pos] = overId.split(':');
      targetBookId = bookId;
      targetPosition = pos === 'before' ? 'before' : 'after';
    } else if (isBook(overId)) {
      targetBookId = overId; // dropped onto a (possibly collapsed) book header → its Foreground
      targetPosition = 'after';
    } else {
      const loc = findEntry(overId);
      if (!loc) return;
      targetBookId = loc.bookId;
      targetPosition = loc.position;
      overEntryId = overId;
    }
    if (!targetBookId) return;
    setDictionaries(moveEntryInBooks(dictionaries, activeId, targetBookId, targetPosition, overEntryId));
  };

  const entryHandlers = {
    onSelectEntry: onSelect,
    onToggleEntryEnabled: (entry: DictionaryEntry, enabled: boolean) => {
      // eslint-disable-next-line i18next/no-literal-string -- history field key, not text
      worldHistory?.keyNext({ slice: 'dictionaries', id: entry.id, field: 'enabled' });
      setDictionaries(dictionaries.map((b) => ({
        ...b, entries: b.entries.map((e) => (e.id === entry.id ? { ...e, enabled } : e)),
      })));
    },
    onDuplicateEntry: actions.duplicateEntry,
    onRemoveEntry: actions.removeEntry,
  };

  if (!dictionaries.length) {
    return <EmptyListHint noun="dictionaries" />;
  }

  return (
    <>
      <EditorDndContext
        collisionDetection={closestCorners}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        onDragCancel={() => setDraggingBook(false)}
        // Re-measure continuously so the drag tracks the layout as books collapse/expand mid-drag.
        measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
      >
        {hideBookRow ? (
          <div className="flex flex-col gap-3">
            {dictionaries.map((book) => (
              <BookZones
                key={book.id} book={book} collapsedZones={collapse.zones} selectedId={selectedId}
                onToggleZone={collapse.toggleZone} entryHandlers={entryHandlers}
              />
            ))}
          </div>
        ) : (
        <StableSortableContext items={dictionaries} strategy={verticalListSortingStrategy}>
          <div className="flex flex-col gap-3">
            {dictionaries.map((book, i) => (
              <BookRow
                key={book.id}
                book={book}
                pendingLinks={pendingLinks}
                addEntryTourAnchor={i === 0 ? 'dictionary-add-entry' : undefined}
                collapsed={draggingBook || collapse.collapsed.has(book.id)}
                collapsedZones={collapse.zones}
                selectedId={selectedId}
                onToggleCollapse={collapse.toggle}
                onToggleZone={collapse.toggleZone}
                onSelect={onSelect}
                onToggleEnabled={(b, enabled) => updateDictionary({ ...b, enabled })}
                onAddEntry={actions.addEntry}
                onDeleteBook={actions.askRemoveBook}
                entryHandlers={entryHandlers}
              />
            ))}
          </div>
        </StableSortableContext>
        )}
      </EditorDndContext>
      {actions.dialog}
    </>
  );
};

export default DictionaryTree;
