import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { i18n } from '@/i18n/instance';
import { closestCorners, type DragEndEvent } from '@dnd-kit/core';
import { restrictToParentElement, restrictToVerticalAxis } from '@dnd-kit/modifiers';
import { useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ArrowDown, ArrowLeft, ArrowUp } from 'lucide-react';
import { DictionaryIcon, EntityIcon } from '@/lib/elementIcons';
import { EditorDndContext, StableSortableContext } from '@/components/dnd/EditorDndContext';
import { EditorRow, EditorRowList } from '@/components/EditorRow';
import { Button } from '@/components/ui/button';
import { BlockedActionTip } from '@/components/BlockedActionTip';
import { Checkbox } from '@/components/ui/checkbox';
import { useLibraryAddBlock } from '@/lib/useSupporterCopyBlock';
import { Hint, Meta } from '@/components/ui/typography';
import { SearchField } from '@/components/ui/search-field';
import { ScrollArea } from '@/components/ui/scroll-area';
import { CONTENT_LINK_LABELS } from '@/lib/contentLink';
import type { DictionarySelectionItem } from '@/lib/dictionarySelection';
import type { LibraryLines } from '@/lib/librarySources';
import { useElementSize } from '@/lib/useElementSize';
import { THUMB_FRAME, THUMB_INTRINSIC, type ThumbAspect } from '@/lib/thumbAspect';
import { useIsMobile } from '@/lib/useIsMobile';
import { usePrefersReducedMotion } from '@/lib/usePrefersReducedMotion';
import type { EntityMetadata } from '@/types';
import { cn } from '@/lib/utils';
import { ThumbPicture } from '@/components/PictureImg';
import type { Picture } from '@/lib/layeredImages';

/** One library character row: the metadata the card draws, plus the lines that tell same-named items apart. */
export type EntityAddition = EntityMetadata & Partial<LibraryLines>;

interface EnterWorldLibraryProps {
  entities: EntityAddition[];
  selectedEntityIds: Set<string>;
  dictionaryItems: DictionarySelectionItem[];
  /** Who wrote the world, for the provenance line on its own dictionaries. */
  worldAuthor?: string;
  onEntityToggle: (entityId: string, selected: boolean) => void;
  onDictionaryItemsChange: (items: DictionarySelectionItem[]) => void;
}

type InspectedAddition =
  | { kind: 'entity'; entity: EntityAddition }
  | { kind: 'dictionary'; item: DictionarySelectionItem; position: number };

/* eslint-disable i18next/no-literal-string -- inspection keys, not text */
const entityInspectionKey = (id: string) => `entity:${id}`;
const dictionaryInspectionKey = (key: string) => `dictionary:${key}`;
/* eslint-enable i18next/no-literal-string */
const displayName = (name: string) => name || i18n.t(($) => $.game.enterWorld.library.untitled);
// The dictionaries list is its own drag boundary: the ghost stays inside that list rather than the
// shared scroller, so it never travels up into Entities.
const DICTIONARY_LIST_MODIFIERS = [restrictToVerticalAxis, restrictToParentElement];

type AdditionSource = DictionarySelectionItem['source'];

const sourceLabel = (source: AdditionSource) => source === 'world' ? i18n.t(($) => $.game.enterWorld.library.fromWorld.source) : i18n.t(($) => $.game.enterWorld.library.fromLibrary.source);

/** The sentences that name a dictionary row by where it comes from, one whole sentence per source. */
const sourceSentences = (source: AdditionSource, name: string) => source === 'world'
  ? {
    drag: i18n.t(($) => $.game.enterWorld.library.fromWorld.drag, { name }),
    enable: i18n.t(($) => $.game.enterWorld.library.fromWorld.enable, { name }),
    inspect: i18n.t(($) => $.game.enterWorld.library.fromWorld.inspect, { name }),
    enableInGame: i18n.t(($) => $.game.enterWorld.library.fromWorld.enableInGame, { name }),
    moveUp: i18n.t(($) => $.game.enterWorld.library.fromWorld.moveUp, { name }),
    moveDown: i18n.t(($) => $.game.enterWorld.library.fromWorld.moveDown, { name }),
    dictionary: i18n.t(($) => $.game.enterWorld.library.fromWorld.dictionary),
  }
  : {
    drag: i18n.t(($) => $.game.enterWorld.library.fromLibrary.drag, { name }),
    enable: i18n.t(($) => $.game.enterWorld.library.fromLibrary.enable, { name }),
    inspect: i18n.t(($) => $.game.enterWorld.library.fromLibrary.inspect, { name }),
    enableInGame: i18n.t(($) => $.game.enterWorld.library.fromLibrary.enableInGame, { name }),
    moveUp: i18n.t(($) => $.game.enterWorld.library.fromLibrary.moveUp, { name }),
    moveDown: i18n.t(($) => $.game.enterWorld.library.fromLibrary.moveDown, { name }),
    dictionary: i18n.t(($) => $.game.enterWorld.library.fromLibrary.dictionary),
  };

/** Where a dictionary the world ships with came from, in the same words the library rows use. */
const worldSourceLine = () => i18n.t(($) => $.game.enterWorld.library.thisWorld);

/** The line under a row's name. Two items can share a name, so this is what tells them apart. */
const provenance = (authorLine: string | undefined, sourceLine: string | undefined): string | null => {
  if (!sourceLine) return authorLine ?? null;
  return authorLine ? `${authorLine} · ${sourceLine}` : sourceLine;
};

/** The provenance line for one dictionary row. A world book carries the world's own author. */
const dictionaryProvenance = (item: DictionarySelectionItem, worldAuthor?: string): string | null => (
  item.source === 'world'
    ? provenance(worldAuthor?.trim() || undefined, worldSourceLine())
    : provenance(item.authorLine, item.sourceLine)
);

// Entities frame as portraits and dictionaries as landscapes, the same ratios the library cards use,
// so the detail pane keeps one box whether or not the item has art.
// eslint-disable-next-line no-restricted-syntax -- aspect ids, not text
const ARTWORK_ASPECT: Record<'portrait' | 'cover', ThumbAspect> = { portrait: 'portrait', cover: 'landscape' };

function Artwork({ src, name, fallback, large = false }: {
  src?: Picture;
  name: string;
  fallback: 'portrait' | 'cover';
  large?: boolean;
}) {
  // Re-renders the catalog text below on a language change.
  useTranslation();
  const aspect = ARTWORK_ASPECT[fallback];
  return (
    <span className={cn(
      'flex shrink-0 items-center justify-center overflow-hidden rounded-md border bg-muted',
      large ? cn('w-full self-start', THUMB_FRAME[aspect], aspect === 'portrait' ? 'max-w-40' : 'max-w-64') : 'h-10 w-10',
    )}>
      {src ? (
        <ThumbPicture
          src={src}
          aspect={aspect}
          alt={fallback === 'portrait' ? i18n.t(($) => $.game.enterWorld.library.portraitAlt, { name }) : i18n.t(($) => $.game.enterWorld.library.coverAlt, { name })}
          {...(large ? THUMB_INTRINSIC[aspect] : {})}
          className="h-full w-full"
        />
      ) : (
        <span role="img" aria-label={fallback === 'portrait' ? i18n.t(($) => $.game.enterWorld.library.noPortrait, { name }) : i18n.t(($) => $.game.enterWorld.library.noCover, { name })}>
          {fallback === 'portrait'
            ? <EntityIcon aria-hidden className={cn('text-muted-foreground', large ? 'h-12 w-12' : 'h-5 w-5')} />
            : <DictionaryIcon aria-hidden className={cn('text-muted-foreground', large ? 'h-12 w-12' : 'h-5 w-5')} />}
        </span>
      )}
    </span>
  );
}

function AdditionLabel({ name, provenanceLine, selected, ariaLabel, buttonRef, onInspect }: {
  name: string;
  provenanceLine: string | null;
  selected: boolean;
  ariaLabel: string;
  buttonRef: (node: HTMLButtonElement | null) => void;
  onInspect: () => void;
}) {
  return (
    <button
      ref={buttonRef}
      type="button"
      aria-label={ariaLabel}
      className="block w-full min-w-0 rounded-sm text-left outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
      onClick={(event) => { event.stopPropagation(); onInspect(); }}
    >
      <span className="block truncate">{name}</span>
      {provenanceLine && (
        // The row inverts when it is selected, so the line follows its chrome rather than staying muted.
        <span className={cn('block truncate text-meta', selected ? 'text-primary-foreground/80' : 'text-muted-foreground')}>
          {provenanceLine}
        </span>
      )}
    </button>
  );
}

function EmptySection({ children }: { children: string }) {
  return <Hint className="rounded-md border border-dashed p-3">{children}</Hint>;
}

function reorderVisibleItems(
  items: DictionarySelectionItem[],
  visibleKeys: string[],
  fromKey: string,
  toKey: string,
): DictionarySelectionItem[] {
  const from = visibleKeys.indexOf(fromKey);
  const to = visibleKeys.indexOf(toKey);
  if (from < 0 || to < 0 || from === to) return items;

  const reorderedKeys = [...visibleKeys];
  const [moved] = reorderedKeys.splice(from, 1);
  reorderedKeys.splice(to, 0, moved);
  const visibleSet = new Set(visibleKeys);
  const itemsByKey = new Map(items.map((item) => [item.key, item]));
  let visibleIndex = 0;
  return items.map((item) => (
    visibleSet.has(item.key) ? itemsByKey.get(reorderedKeys[visibleIndex++]) ?? item : item
  ));
}

function DictionaryRow({ item, selected, blocked, worldAuthor, buttonRef, onInspect, onToggle }: {
  item: DictionarySelectionItem;
  selected: boolean;
  /** Why the book can't join this game, null when it can. */
  blocked: string | null;
  worldAuthor?: string;
  buttonRef: (node: HTMLButtonElement | null) => void;
  onInspect: () => void;
  onToggle: (enabled: boolean) => void;
}) {
  // Re-renders the catalog text below on a language change.
  useTranslation();
  const name = displayName(item.book.name);
  const sentences = sourceSentences(item.source, name);
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: item.key });
  return (
    <div
      role="listitem"
      ref={setNodeRef}
      style={{
        transform: CSS.Translate.toString(transform),
        transition,
        opacity: isDragging ? 0.5 : 1,
        zIndex: isDragging ? 1 : undefined,
        position: 'relative',
      }}
    >
      <BlockedActionTip reason={blocked}>
      <EditorRow
        gripProps={{ ...attributes, ...listeners }}
        gripTitle={sentences.drag}
        selected={selected}
        onSelect={onInspect}
        checkbox={{ checked: item.enabled, onChange: onToggle, ariaLabel: sentences.enable, disabled: !!blocked }}
        icon={<Artwork src={item.book.thumbnail ?? undefined} name={name} fallback="cover" />}
        label={(
          <AdditionLabel
            name={name}
            provenanceLine={dictionaryProvenance(item, worldAuthor)}
            selected={selected}
            ariaLabel={sentences.inspect}
            buttonRef={buttonRef}
            onInspect={onInspect}
          />
        )}
        meta={item.linked ? CONTENT_LINK_LABELS.linked : sourceLabel(item.source)}
        metaTitle={item.linked
          ? i18n.t(($) => $.game.enterWorld.library.linkedCopy)
          : item.source === 'world' ? i18n.t(($) => $.game.enterWorld.library.bundled) : i18n.t(($) => $.game.enterWorld.library.fromYourLibrary)}
      />
      </BlockedActionTip>
    </div>
  );
}

function DetailChoice({ id, checked, disabled, ariaLabel, label, onChange }: {
  id: string;
  checked: boolean;
  disabled?: boolean;
  ariaLabel: string;
  label: string;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label htmlFor={id} className="flex w-fit cursor-pointer items-center gap-2 text-label">
      <Checkbox
        id={id}
        checked={checked}
        disabled={disabled}
        aria-label={ariaLabel}
        className="shrink-0"
        onCheckedChange={(value) => onChange(value === true)}
      />
      {label}
    </label>
  );
}

function AdditionDetails({ addition, entitySelected, blocked, dictionaryTotal, worldAuthor, headingRef, showBack, onEntityToggle, onDictionaryToggle, onMove, onBack }: {
  addition: InspectedAddition | null;
  entitySelected: boolean;
  /** Why the inspected item can't join this game, null when it can. */
  blocked: string | null;
  dictionaryTotal: number;
  worldAuthor?: string;
  headingRef: RefObject<HTMLHeadingElement | null>;
  showBack: boolean;
  onEntityToggle: (entityId: string, selected: boolean) => void;
  onDictionaryToggle: (key: string, enabled: boolean) => void;
  onMove: (key: string, offset: -1 | 1) => void;
  onBack: () => void;
}) {
  const { t } = useTranslation('game');
  if (!addition) {
    return (
      <Hint as="div" className="flex h-full min-h-48 items-center justify-center rounded-md border border-dashed p-6 text-center">
        {t(($) => $.game.enterWorld.library.selectToInspect)}
      </Hint>
    );
  }

  const name = displayName(addition.kind === 'entity' ? addition.entity.name : addition.item.book.name);
  const description = addition.kind === 'entity' ? addition.entity.description : addition.item.book.description;
  const artwork = addition.kind === 'entity' ? addition.entity.image : addition.item.book.thumbnail;
  const sentences = addition.kind === 'dictionary' ? sourceSentences(addition.item.source, name) : null;
  const provenanceLine = addition.kind === 'entity'
    ? provenance(addition.entity.authorLine, addition.entity.sourceLine)
    : dictionaryProvenance(addition.item, worldAuthor);
  return (
    <div className={cn('space-y-5', showBack ? 'p-4' : 'pb-4')}>
      {showBack && (
        <Button type="button" variant="ghost" className="-ml-2 min-h-11 gap-2" onClick={onBack}>
          <ArrowLeft aria-hidden className="h-4 w-4" />
          <span>{t(($) => $.game.enterWorld.library.backToAdditions)}</span>
        </Button>
      )}
      <div className="flex flex-col gap-4 lg:flex-row">
        <Artwork
          src={artwork ?? undefined}
          name={name}
          fallback={addition.kind === 'entity' ? 'portrait' : 'cover'}
          large
        />
        <div className="min-w-0 flex-1">
          <Meta as="p" className="mb-1 uppercase tracking-wide">
            {sentences ? sentences.dictionary : t(($) => $.game.enterWorld.library.entity)}
          </Meta>
          <h3 ref={headingRef} tabIndex={-1} className="break-words text-heading font-semibold outline-none">
            {name}
          </h3>
          {provenanceLine && <Meta className="mt-1 block break-words">{provenanceLine}</Meta>}
          <p className="mt-3 whitespace-pre-wrap text-body text-muted-foreground">
            {description?.trim() || t(($) => $.game.enterWorld.library.noDescription)}
          </p>
        </div>
      </div>

      {addition.kind === 'entity' ? (
        <DetailChoice
          id="addition-detail-entity-toggle"
          checked={entitySelected}
          disabled={!!blocked}
          ariaLabel={t(($) => $.game.enterWorld.library.includeInGame, { name })}
          label={t(($) => $.game.enterWorld.library.includedInGame)}
          onChange={(selected) => onEntityToggle(addition.entity.id, selected)}
        />
      ) : (
        <>
          <DetailChoice
            id="addition-detail-dictionary-toggle"
            checked={addition.item.enabled}
            disabled={!!blocked}
            ariaLabel={sentences?.enableInGame ?? ''}
            label={t(($) => $.game.enterWorld.library.enabledInGame)}
            onChange={(enabled) => onDictionaryToggle(addition.item.key, enabled)}
          />
          <div>
            <p className="text-label font-medium">{t(($) => $.game.enterWorld.library.dictionaryOrder)}</p>
            <Meta className="mt-1 block text-muted-foreground">
              {t(($) => $.game.enterWorld.library.position, { position: addition.position + 1, total: dictionaryTotal, count: addition.item.entryCount })}
            </Meta>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="min-h-11 gap-2 sm:min-h-9"
                aria-label={sentences?.moveUp}
                disabled={addition.position === 0}
                onClick={() => onMove(addition.item.key, -1)}
              >
                <ArrowUp aria-hidden className="h-4 w-4" /> {t(($) => $.game.enterWorld.library.moveUp)}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="min-h-11 gap-2 sm:min-h-9"
                aria-label={sentences?.moveDown}
                disabled={addition.position === dictionaryTotal - 1}
                onClick={() => onMove(addition.item.key, 1)}
              >
                <ArrowDown aria-hidden className="h-4 w-4" /> {t(($) => $.game.enterWorld.library.moveDown)}
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export default function EnterWorldLibrary(props: EnterWorldLibraryProps) {
  const { t } = useTranslation('game');
  const viewportMobile = useIsMobile();
  const [containerRef, containerSize] = useElementSize();
  const singlePane = containerSize.width > 0 ? containerSize.width < 44 * 16 : viewportMobile;
  const prefersReducedMotion = usePrefersReducedMotion();
  const [query, setQuery] = useState('');
  const [inspectedKey, setInspectedKey] = useState<string | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const openerRefs = useRef(new Map<string, HTMLButtonElement>());
  const restoreFocus = useRef(false);
  const entryFrame = useRef<number | null>(null);
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const matchesQuery = (name: string, description?: string) => (
    !normalizedQuery
    || name.toLocaleLowerCase().includes(normalizedQuery)
    || description?.toLocaleLowerCase().includes(normalizedQuery)
  );
  const addBlock = useLibraryAddBlock();
  const visibleEntities = props.entities.filter((entity) => matchesQuery(entity.name, entity.description));
  const visibleDictionaryItems = props.dictionaryItems.filter((item) => (
    matchesQuery(item.book.name, item.book.description)
  ));
  const visibleDictionaryKeys = visibleDictionaryItems.map((item) => item.key);
  const inspected = useMemo<InspectedAddition | null>(() => {
    if (!inspectedKey) return null;
    if (inspectedKey.startsWith('entity:')) {
      const entity = props.entities.find((candidate) => entityInspectionKey(candidate.id) === inspectedKey);
      return entity ? { kind: 'entity', entity } : null;
    }
    const position = props.dictionaryItems.findIndex(
      (candidate) => dictionaryInspectionKey(candidate.key) === inspectedKey,
    );
    return position >= 0 ? { kind: 'dictionary', item: props.dictionaryItems[position], position } : null;
  }, [inspectedKey, props.dictionaryItems, props.entities]);

  useEffect(() => {
    if (detailsOpen) headingRef.current?.focus({ preventScroll: true });
  }, [detailsOpen, inspectedKey]);
  useEffect(() => {
    if (!singlePane || detailsOpen || !restoreFocus.current || !inspectedKey) return;
    restoreFocus.current = false;
    (openerRefs.current.get(inspectedKey) ?? searchRef.current)?.focus({ preventScroll: true });
  }, [detailsOpen, inspectedKey, singlePane]);
  useEffect(() => () => {
    if (entryFrame.current !== null) cancelAnimationFrame(entryFrame.current);
  }, []);
  useEffect(() => {
    if (singlePane && !prefersReducedMotion) return;
    if (entryFrame.current === null) return;
    cancelAnimationFrame(entryFrame.current);
    entryFrame.current = null;
    setDetailsOpen(true);
  }, [prefersReducedMotion, singlePane]);

  const inspect = (key: string) => {
    if (entryFrame.current !== null) cancelAnimationFrame(entryFrame.current);
    setInspectedKey(key);
    if (!singlePane || prefersReducedMotion) {
      entryFrame.current = null;
      setDetailsOpen(true);
      return;
    }
    setDetailsOpen(false);
    entryFrame.current = requestAnimationFrame(() => {
      entryFrame.current = requestAnimationFrame(() => {
        entryFrame.current = null;
        setDetailsOpen(true);
      });
    });
  };
  const closeDetails = () => {
    if (entryFrame.current !== null) {
      cancelAnimationFrame(entryFrame.current);
      entryFrame.current = null;
    }
    restoreFocus.current = true;
    setDetailsOpen(false);
  };
  const setOpenerRef = (key: string) => (node: HTMLButtonElement | null) => {
    if (node) openerRefs.current.set(key, node);
    else openerRefs.current.delete(key);
  };
  const updateDictionary = (key: string, enabled: boolean) => props.onDictionaryItemsChange(
    props.dictionaryItems.map((item) => item.key === key ? { ...item, enabled } : item),
  );
  const reorder = (fromKey: string, toKey: string) => props.onDictionaryItemsChange(
    reorderVisibleItems(props.dictionaryItems, visibleDictionaryKeys, fromKey, toKey),
  );
  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    if (over) reorder(String(active.id), String(over.id));
  };
  const move = (key: string, offset: -1 | 1) => {
    const index = props.dictionaryItems.findIndex((item) => item.key === key);
    const destination = index + offset;
    if (index < 0 || destination < 0 || destination >= props.dictionaryItems.length) return;
    const next = [...props.dictionaryItems];
    [next[index], next[destination]] = [next[destination], next[index]];
    props.onDictionaryItemsChange(next);
  };
  const entityCount = props.entities.filter((entity) => props.selectedEntityIds.has(entity.id)).length;
  const dictionaryCount = props.dictionaryItems.filter((item) => item.enabled).length;
  const listVisible = !singlePane || !detailsOpen;
  const detailsVisible = !singlePane || detailsOpen;

  return (
    <div
      ref={containerRef}
      data-enter-world-container="library"
      data-pane-mode={singlePane ? 'single' : 'split'}
      data-testid="enter-world-library-layout"
      className={cn(
        'relative grid min-h-0 flex-1 grid-cols-1 overflow-hidden',
        !singlePane && 'grid-cols-[minmax(18rem,0.95fr)_minmax(20rem,1.05fr)] gap-4',
      )}
    >
      <section
        role="region"
        aria-label={t(($) => $.game.enterWorld.library.listRegion)}
        aria-hidden={!listVisible}
        inert={!listVisible}
        className={cn(
          'flex min-h-0 flex-col overflow-hidden',
          singlePane && 'col-start-1 row-start-1 transition-transform duration-200 ease-out motion-reduce:transition-none',
          singlePane && detailsOpen && '-translate-x-1/4 pointer-events-none',
        )}
      >
        <div className="shrink-0 pb-3">
          <SearchField
            ref={searchRef}
            aria-label={t(($) => $.game.enterWorld.library.searchLabel)}
            placeholder={t(($) => $.game.enterWorld.library.searchPlaceholder)}
            value={query}
            onChange={setQuery}
          />
        </div>
        <ScrollArea type="always" className="min-h-0 flex-1">
          <div className="space-y-6">
            <section aria-labelledby="library-entities-heading">
              <div className="mb-2 flex items-baseline justify-between gap-3">
                <h3 id="library-entities-heading" className="text-title font-semibold">{t(($) => $.game.enterWorld.library.entities)}</h3>
                <Meta as="p">
                  {t(($) => $.game.enterWorld.library.entitiesIncluded, { included: entityCount, count: props.entities.length })}
                </Meta>
              </div>
              {visibleEntities.length ? (
                <EditorRowList role="list" aria-label={t(($) => $.game.enterWorld.library.entities)}>
                  {visibleEntities.map((entity) => {
                    const key = entityInspectionKey(entity.id);
                    const name = displayName(entity.name);
                    const blocked = addBlock(entity);
                    return (
                      <div key={key} role="listitem">
                        <BlockedActionTip reason={blocked}>
                        <EditorRow
                          grip={false}
                          selected={inspectedKey === key}
                          onSelect={() => inspect(key)}
                          checkbox={{
                            checked: props.selectedEntityIds.has(entity.id),
                            onChange: (selected) => props.onEntityToggle(entity.id, selected),
                            ariaLabel: t(($) => $.game.enterWorld.library.include, { name }),
                            disabled: !!blocked,
                          }}
                          icon={<Artwork src={entity.image} name={name} fallback="portrait" />}
                          label={(
                            <AdditionLabel
                              name={name}
                              provenanceLine={provenance(entity.authorLine, entity.sourceLine)}
                              selected={inspectedKey === key}
                              ariaLabel={t(($) => $.game.enterWorld.library.inspect, { name })}
                              buttonRef={setOpenerRef(key)}
                              onInspect={() => inspect(key)}
                            />
                          )}
                          meta={props.selectedEntityIds.has(entity.id) ? t(($) => $.game.enterWorld.library.included) : t(($) => $.game.enterWorld.library.excluded)}
                        />
                        </BlockedActionTip>
                      </div>
                    );
                  })}
                </EditorRowList>
              ) : (
                <EmptySection>{props.entities.length ? t(($) => $.game.enterWorld.library.noEntitiesMatch) : t(($) => $.game.enterWorld.library.noEntities)}</EmptySection>
              )}
            </section>

            <section aria-labelledby="library-dictionaries-heading">
              <div className="mb-2 flex items-baseline justify-between gap-3">
                <h3 id="library-dictionaries-heading" className="text-title font-semibold">{t(($) => $.game.enterWorld.library.dictionaries)}</h3>
                <Meta as="p">
                  {t(($) => $.game.enterWorld.library.dictionariesEnabled, { enabled: dictionaryCount, count: props.dictionaryItems.length })}
                </Meta>
              </div>
              {visibleDictionaryItems.length ? (
                <EditorDndContext collisionDetection={closestCorners} modifiers={DICTIONARY_LIST_MODIFIERS} onDragEnd={handleDragEnd}>
                  <StableSortableContext
                    items={visibleDictionaryItems}
                    getId={(item) => item.key}
                    strategy={verticalListSortingStrategy}
                  >
                    <EditorRowList role="list" aria-label={t(($) => $.game.enterWorld.library.dictionaryOrder)}>
                      {visibleDictionaryItems.map((item) => {
                        const key = dictionaryInspectionKey(item.key);
                        return (
                          <DictionaryRow
                            key={item.key}
                            item={item}
                            selected={inspectedKey === key}
                            blocked={addBlock(item)}
                            worldAuthor={props.worldAuthor}
                            buttonRef={setOpenerRef(key)}
                            onInspect={() => inspect(key)}
                            onToggle={(enabled) => updateDictionary(item.key, enabled)}
                          />
                        );
                      })}
                    </EditorRowList>
                  </StableSortableContext>
                </EditorDndContext>
              ) : (
                <EmptySection>{props.dictionaryItems.length ? t(($) => $.game.enterWorld.library.noDictionariesMatch) : t(($) => $.game.enterWorld.library.noDictionaries)}</EmptySection>
              )}
            </section>
          </div>
        </ScrollArea>
      </section>

      <section
        role="region"
        aria-label={t(($) => $.game.enterWorld.library.detailsRegion)}
        aria-hidden={!detailsVisible}
        inert={!detailsVisible}
        className={cn(
          'z-10 min-h-0 overflow-hidden',
          singlePane && 'col-start-1 row-start-1 bg-background transition-transform duration-200 ease-out motion-reduce:transition-none',
          singlePane && (detailsOpen ? 'translate-x-0' : 'translate-x-full pointer-events-none'),
        )}
      >
        <ScrollArea type="always" className="h-full min-h-0">
          <AdditionDetails
            addition={inspected}
            entitySelected={inspected?.kind === 'entity' && props.selectedEntityIds.has(inspected.entity.id)}
            blocked={inspected ? addBlock(inspected.kind === 'entity' ? inspected.entity : inspected.item) : null}
            dictionaryTotal={props.dictionaryItems.length}
            worldAuthor={props.worldAuthor}
            headingRef={headingRef}
            showBack={singlePane}
            onEntityToggle={props.onEntityToggle}
            onDictionaryToggle={updateDictionary}
            onMove={move}
            onBack={closeDetails}
          />
        </ScrollArea>
      </section>
    </div>
  );
}
