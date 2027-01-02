import type { RefObject } from 'react';
import type { AuthoredWorldStore } from '@/contexts/authoredWorldStore';
import type { GameDataActions } from '@/contexts/GameDataContext';
import type { CodeUse } from '@/lib/codeUses';
import type { CodeCardItem } from '@/lib/codeCards';
import { clearCodeUseReveal, requestCodeUseReveal } from '@/lib/codeUseReveal';
import { clearCurrencyReveal, requestCurrencyReveal } from '@/lib/currencyReveal';
import { clearEquipmentReveal, requestEquipmentReveal } from '@/lib/equipmentReveal';
import { scriptEntryKey } from '@/lib/worldScripts';
import { newEntity, entityRootCount } from '@/lib/blankWorld';
import { randomUUID } from '@/lib/uuid';
import type { EntityDraft } from '@/lib/formaquestion/entityBlock';
import { chipsFromText } from '@/lib/formaquestion/worldIndex';
import { WORLD_KINDS } from '@/lib/formaquestion/worldKinds';
import type { WorldSource } from '@/lib/formaquestion/helpWorldSource';
import type { SearchMatch } from '@/lib/worldSearch';
import {
  revealEditorMatch, revealEditorChip, clearEditorMatch, revealSelectedRow, cancelEditorReveals,
} from '@/lib/editorFieldFocus';
import { readTourRecord } from '@/lib/authoringTour/progress';
import type { TourStep } from '@/lib/authoringTour/steps';
import { focusTourField } from '@/lib/authoringTour/useTourAnchor';
import { mediaParentSpec } from '@/lib/mediaParents';
import { placeholderOwners } from '@/lib/placeholderHomes';
import type { MediaParent } from '@/lib/mediaIndex';
import { forgetReveal } from '@/components/treeCollapse';
import { perTabKey, type EditorViewStore } from '@/lib/editorViewState';
import type { RevealTab } from '@/lib/historyReveal';
import type { EditorMode } from '@/lib/editorMode';
import { EQUIPMENT_SOURCE_ID } from '@/lib/formaquestion/sharedPages';
import { overviewPlaceFor, overviewPlaceForField } from '@/views/overviewPanelTabs';
import { CURRENCIES_ID, EQUIPMENT_ID } from '@/views/worldEditor/tabs/items/rules';
import type { PlaceholderPanelTab, placeholderPanelTabsFor } from '@/views/placeholderPanelTabs';
import { ENTITY_PANEL_TABS, type EntityPanelTab, type entityPanelTabsFor } from '@/views/entityPanelTabs';
import type { itemPanelTabsFor } from '@/views/itemPanelTabs';
import type { effectPanelTabsFor } from '@/views/effectPanelTabs';
import type { skillPanelTabsFor } from '@/views/skillPanelTabs';
import { LOCATION_PANEL_TABS, type locationPanelTabsFor } from '@/views/locationPanelTabs';
import type { statPanelTabsFor } from '@/views/statPanelTabs';
import { TRAIT_PANEL_TABS, type traitPanelTabsFor } from '@/views/traitPanelTabs';
import type { DictionaryPanelTab, dictionaryPanelTabsFor } from '@/views/dictionaryPanelTabs';
import type { DictionaryBookPanelTab, dictionaryBookPanelTabsFor } from '@/views/dictionaryBookPanelTabs';

/** The sub-tabs each panel offers in the current mode. */
export interface EditorSubTabs {
  entityTabs: ReturnType<typeof entityPanelTabsFor>;
  itemTabs: ReturnType<typeof itemPanelTabsFor>;
  effectTabs: ReturnType<typeof effectPanelTabsFor>;
  skillTabs: ReturnType<typeof skillPanelTabsFor>;
  locationTabs: ReturnType<typeof locationPanelTabsFor>;
  statTabs: ReturnType<typeof statPanelTabsFor>;
  traitTabs: ReturnType<typeof traitPanelTabsFor>;
  placeholderTabs: ReturnType<typeof placeholderPanelTabsFor>;
  entryTabs: ReturnType<typeof dictionaryPanelTabsFor>;
  bookTabs: ReturnType<typeof dictionaryBookPanelTabsFor>;
}

/** What the editor's last commit holds that no store does, and the world's store. */
export interface EditorActionInputs {
  isMobile: boolean;
  touring: boolean;
  isWorldDirty: boolean;
  worldId: string | null;
  /** Read when an action runs, so a list written in the same event reads new. */
  world: AuthoredWorldStore;
  addEntity: GameDataActions['addEntity'];
  setMode: (mode: EditorMode, options?: { store: boolean }) => void;
  subTabs: EditorSubTabs;
  afterSavesRender: (then: () => void) => void;
  /** Opens the unsaved-changes prompt, which runs `then` after its answer. */
  promptLeave: (then: () => void) => void;
  onClose: () => void;
  /** The editor's root, and the app bar's docked search. */
  editorRoot: RefObject<HTMLDivElement | null>;
  dockedSearch: RefObject<HTMLDivElement | null>;
}

export type EditorActions = ReturnType<typeof createEditorActions>['actions'];

/**
 * One mounted editor's calls, with one identity for its life. Each reads the view store and the world's lists
 * when it runs, and the rest from the inputs of the last commit.
 */
export function createEditorActions(store: EditorViewStore) {
  let current: EditorActionInputs | null = null;
  const inputs = (): EditorActionInputs => {
    if (!current) throw new Error('An editor action ran before the editor committed');
    return current;
  };
  // Where focus was when Find opened, so closing it puts the author back in the field they were typing in.
  let findOpener: HTMLElement | null = null;
  // The deferred reveal of the latest navigation, held so a newer one or the unmount can drop it.
  let revealTimer: ReturnType<typeof setTimeout> | null = null;
  const deferReveal = (reveal: () => void) => {
    if (revealTimer !== null) clearTimeout(revealTimer);
    revealTimer = setTimeout(() => {
      revealTimer = null;
      reveal();
    }, 0);
  };

  const showTab = (tab: RevealTab) => store.set('activeTab', tab);
  const clearFilter = () => store.set('listFilter', '');
  const select = (tab: RevealTab, id: string | null) => store.set(perTabKey('selection', tab), id);
  // A selection made from outside the list opens the closed groups above it, even when it is already selected.
  const selectFromOutside = (tab: RevealTab, id: string) => {
    select(tab, id);
    store.set(perTabKey('folds', tab), forgetReveal);
  };

  // ── Find & replace ──
  const openFind = (withReplace: boolean) => {
    const { isMobile, dockedSearch } = inputs();
    const active = document.activeElement;
    const control = active instanceof HTMLElement && active !== document.body ? active : null;
    if (!isMobile) {
      // A shortcut pressed inside the search keeps the control recorded before it.
      if (!dockedSearch.current?.contains(active)) findOpener = control;
      if (withReplace) store.set('dockedExpanded', true);
      store.set('dockedFocusSignal', (n) => n + 1);
      return;
    }
    // Only the first press records: Ctrl+H over an open bar would otherwise capture the bar's own field.
    if (!findOpener) findOpener = control;
    store.set('findWithReplace', withReplace);
    store.set('findOpen', true);
  };
  const takeOpener = () => {
    const opener = findOpener;
    findOpener = null;
    return opener;
  };
  const dropFindOpener = () => { findOpener = null; };
  const endDockedSearch = () => {
    clearEditorMatch();
    store.set('findField', null);
    store.set('dockedExpanded', false);
    const opener = takeOpener();
    // Otherwise focus stays in the emptied field.
    if (opener?.isConnected) opener.focus();
  };
  const closeFind = () => {
    store.set('findOpen', false);
    clearEditorMatch();
    // Dropped with the bar: a panel that opens the hit's own tab must not re-open it the next time the
    // author selects that item themselves.
    store.set('findField', null);
    const opener = takeOpener();
    // Before the unmount, not after: focus has to leave the bar's field while that field still exists,
    // or removing it drops focus on the body. A navigated hit can unmount the opener, hence the fallback.
    (opener?.isConnected ? opener : inputs().editorRoot.current)?.focus();
  };

  // ── Navigation ──
  // `itemId` says which item the hit belongs to — null for Overview's own fields, which sit in no item.
  const navigateToMatch = (match: SearchMatch | null) => {
    if (!match) { store.set('findField', null); clearEditorMatch(); return; }
    const tab = match.target.tab as RevealTab;
    showTab(tab);
    // Same reason as a Bench finding's Open: the list filter would hide the row the hit lives on.
    clearFilter();
    if (match.target.itemId) selectFromOutside(tab, match.target.itemId);
    else select(tab, match.target.itemId);
    // A panel that hides some of its fields behind its own tabs (the Readme pair) needs telling which one
    // was asked for; text alone can't reach a field that isn't rendered. A fresh object per navigation, so
    // two hits in one field re-open it.
    store.set('findField', { fieldKey: match.target.fieldKey, itemId: match.target.itemId });
    // A pinned Items entry holds its fields in cards, so the hit's card opens. Focus stays in the find bar.
    const row = match.target.row;
    if (row?.kind === 'currency') requestCurrencyReveal(row.id, { keepFocus: true });
    else if (row) requestEquipmentReveal({ kind: row.kind, id: row.id, keepFocus: true });
    // Here, not in the panel: a panel effect would replay the hit each time Overview remounts.
    if (tab === 'overview') {
      store.set('overviewPlace', (held) => overviewPlaceForField(match.target.fieldKey, held.kind) ?? held);
    }
    const hit = {
      value: match.target.value,
      matchText: match.target.value.slice(match.start, match.end),
      start: match.start,
      fieldLabel: match.target.fieldLabel,
      inChipList: match.target.inChipList,
    };
    deferReveal(() => {
      const root = inputs().editorRoot.current;
      // A chip hit rings the chip itself; a text hit marks the field holding it. The field marker is
      // dropped first either way, so a chip hit never leaves the previous field's ring behind.
      if (match.chip) {
        clearEditorMatch();
        revealEditorChip(match.chip);
      } else {
        revealEditorMatch(root, hit);
      }
      // The list is the other half of "go to this hit": without it the detail pane jumps and the tree
      // stays wherever it was, with the selected row off screen.
      revealSelectedRow(root);
    });
  };

  // A finding's item is a place in the editor: open its tab with it selected, and scroll the list to it
  // the same way a search hit does. A filter left in the list box would hide the very row being navigated to.
  // `entityTab` is for a caller that means one of the entity panel's own tabs — the Placeholders tab's owner
  // node opens the entity where its placeholders are. A finding names none and keeps the author's tab.
  const navigateToItem = (section: RevealTab, itemId: string, entityTab?: EntityPanelTab) => {
    showTab(section);
    clearFilter();
    selectFromOutside(section, itemId);
    if (entityTab) store.set('entityTab', entityTab);
    deferReveal(() => revealSelectedRow(inputs().editorRoot.current));
  };

  // A code card's Open. An entity's own stat or trait opens on the entity's tab with its row selected.
  const openCodeCardItem = (item: CodeCardItem) => {
    switch (item.kind) {
      case 'stat':
        if (!item.entityId) return navigateToItem('stats', item.statId);
        store.set('entityStatId', item.statId);
        return navigateToItem('entities', item.entityId, 'stats');
      case 'trait':
        if (!item.entityId) return navigateToItem('traits', item.traitId);
        store.set('entityTraitId', item.traitId);
        return navigateToItem('entities', item.entityId, 'traits');
      case 'placeholder': return navigateToItem('placeholders', item.placeholderId);
      case 'entity': return navigateToItem('entities', item.entityId);
      case 'dictionary': return navigateToItem('dictionary', item.dictionaryId);
      case 'location': return navigateToItem('locations', item.locationId);
      case 'worldOption': return navigateToItem('options', item.optionId);
      case 'effect': return navigateToItem('effects', item.effectId);
      case 'item': return navigateToItem('items', item.itemId);
      case 'skill': return navigateToItem('skills', item.skillId);
      // A Currency is a row of the Items tab's Currencies entry, which opens it.
      case 'currency':
        requestCurrencyReveal(item.currencyId);
        return navigateToItem('items', CURRENCIES_ID);
      // Bodies and Slots are rows of the Items tab's Equipment Settings entry.
      case 'body':
        requestEquipmentReveal({ kind: 'body', id: item.bodyId });
        return navigateToItem('items', EQUIPMENT_ID);
      case 'equipSlot':
        requestEquipmentReveal({ kind: 'equipSlot', id: item.slotId });
        return navigateToItem('items', EQUIPMENT_ID);
    }
  };

  // An owned placeholder opens under its owner; a shared one on the Placeholders tab.
  const openPlaceholder = (id: string) => {
    const owner = placeholderOwners(inputs().world.getSnapshot()).get(id);
    if (!owner) return navigateToItem('placeholders', id);
    switch (owner.kind) {
      case 'entity':
        store.set('entityPlaceholderId', id);
        return navigateToItem('entities', owner.id, 'placeholders');
      case 'item':
        store.set('itemPlaceholderId', id);
        store.set('itemTab', 'placeholders');
        return navigateToItem('items', owner.id);
      case 'dictionary':
        store.set('bookPlaceholderId', id);
        store.set('bookTab', 'placeholders');
        return navigateToItem('dictionary', owner.id);
    }
  };

  // A Formaquestion world source opens its item; an entity's own stat or trait opens on the entity.
  const openWorldSource = ({ worldKind, id }: WorldSource) => WORLD_KINDS[worldKind].open(id, {
    entities: () => inputs().world.get('entities'),
    // A source on a tab Simple hides is a request for Advanced, for this visit only. The tour keeps Simple.
    showAdvanced: () => { if (!inputs().touring) inputs().setMode('advanced', { store: false }); },
    openPlaceholder,
    select: navigateToItem,
    selectOwned: (kind, entityId, ownedId) => openCodeCardItem(kind === 'stat' ? { kind, statId: ownedId, entityId } : { kind, traitId: ownedId, entityId }),
    overviewPlace: store.get('overviewPlace'),
    showOverview: (place) => {
      store.set('overviewPlace', place);
      showTab('overview');
    },
  });

  // An entity card's Add: a blank entity at the root with the block's two fields, shown on the Entities tab.
  const addEntityDraft = ({ name, aiDescription }: EntityDraft) => {
    const world = inputs().world.getSnapshot();
    const chips = chipsFromText(world);
    const entity = { ...newEntity(randomUUID(), entityRootCount(world), chips(name)), aiDescription: chips(aiDescription) };
    inputs().addEntity(entity);
    navigateToItem('entities', entity.id);
  };

  // A Find All Uses row: select the box's stat or trait; its panel opens the Scripts tab and the box takes the caret.
  const goToCodeUse = ({ entityId, rowId, trait, world, tool, item, effect, skill, timing, scriptId, line }: CodeUse) => {
    requestCodeUseReveal({
      entityId, rowId, ...(trait && { trait }), ...(world && { world }), ...(tool && { tool }), ...(item && { item }), ...(effect && { effect }),
      ...(skill && { skill }), timing, scriptId, line,
    });
    // A world script's one place is its row on the Scripts tab, and a World Tool's is its row on the Tools tab.
    if (world) return navigateToItem('scripts', scriptEntryKey({ kind: 'world' }, scriptId));
    if (tool) return navigateToItem('tools', rowId);
    if (effect) return navigateToItem('effects', rowId);
    if (skill) return navigateToItem('skills', rowId);
    if (item) return navigateToItem('items', rowId);
    const tab: RevealTab = trait ? 'traits' : 'stats';
    if (!entityId) return navigateToItem(tab, rowId);
    store.set(trait ? 'entityTraitId' : 'entityStatId', rowId);
    navigateToItem('entities', entityId, tab);
  };

  const goToMediaParent = (parent: MediaParent) => {
    const target = mediaParentSpec(parent.kind).goTo;
    if (target.to === 'overview') showTab('overview');
    else if (target.to === 'equipment') {
      showTab('items');
      select('items', EQUIPMENT_SOURCE_ID);
    } else if (target.to === 'canvas') {
      showTab('locations');
      store.set('locationView', 'canvas');
    } else navigateToItem(target.tab, parent.id);
  };

  // A sub-tab the mode doesn't offer opens the tab's first one, which the held choice follows.
  const showSubTab = (tab: string, subTab: string) => {
    const tabs = inputs().subTabs;
    const offered = <T extends string>(list: readonly { value: T }[], fallback: T): T =>
      list.find((t) => t.value === subTab)?.value ?? fallback;
    switch (tab) {
      case 'overview': store.set('overviewPlace', (held) => overviewPlaceFor(subTab, held.kind)); break;
      case 'entities': store.set('entityTab', offered(tabs.entityTabs, 'profile')); break;
      case 'items': store.set('itemTab', offered(tabs.itemTabs, 'profile')); break;
      case 'effects': store.set('effectTab', offered(tabs.effectTabs, 'profile')); break;
      case 'skills': store.set('skillTab', offered(tabs.skillTabs, 'profile')); break;
      case 'locations': store.set('locationTab', offered(tabs.locationTabs, 'details')); break;
      case 'stats': store.set('statTab', offered(tabs.statTabs, 'details')); break;
      case 'traits': store.set('traitTab', offered(tabs.traitTabs, 'details')); break;
      case 'placeholders': store.set('placeholderTab', offered<PlaceholderPanelTab>(tabs.placeholderTabs, 'details')); break;
      case 'dictionary': {
        // One tab strip shows at a time, so the value goes to whichever panel offers it.
        const entry = tabs.entryTabs.some((t) => t.value === subTab);
        const book = tabs.bookTabs.some((t) => t.value === subTab);
        if (entry) store.set('entryTab', subTab as DictionaryPanelTab);
        if (book) store.set('bookTab', subTab as DictionaryBookPanelTab);
        if (!entry && !book) { store.set('entryTab', 'details'); store.set('bookTab', 'details'); }
        break;
      }
    }
  };

  // A tour step's field comes on screen the way a search hit does: its tab, a clear list filter, then focus
  // once the tab has rendered it.
  const showTourStep = (step: TourStep) => {
    const { worldId, isMobile } = inputs();
    const tab = step.tab as RevealTab | undefined;
    if (tab) {
      showTab(tab);
      clearFilter();
    }
    const itemId = step.item ? readTourRecord(worldId)?.items[step.item] : undefined;
    // Mobile's pushed detail covers the list's +, so an add step goes back to the list, its item added or not.
    if (tab && isMobile && step.add) select(tab, null);
    else if (tab && itemId) selectFromOutside(tab, itemId);
    if (tab === 'locations' && step.item) {
      store.set('locationTab', LOCATION_PANEL_TABS.find((t) => t.value === step.panelTab)?.value ?? 'details');
    }
    if (tab === 'entities' && step.item) {
      store.set('entityTab', ENTITY_PANEL_TABS.find((t) => t.value === step.panelTab)?.value ?? 'profile');
    }
    if (tab === 'stats' && step.item) store.set('statTab', 'details');
    if (tab === 'traits' && step.item) {
      store.set('traitTab', TRAIT_PANEL_TABS.find((t) => t.value === step.panelTab)?.value ?? 'details');
    }
    if (tab === 'dictionary' && step.item) store.set('entryTab', 'details');
    deferReveal(() => focusTourField(step.anchor));
  };

  // ── Leaving ──
  const askToLeave = (then: () => void) => {
    const { isWorldDirty, promptLeave } = inputs();
    if (isWorldDirty) promptLeave(then);
    else then();
  };
  /**
   * Runs `then` now, or after the running saves and the prompt. False when `then` did not run now. A clean
   * world waits, so the store matches disk when the editor closes; the render after the save decides.
   */
  const leaveWorld = (then: () => void) => {
    const { isWorldDirty, afterSavesRender } = inputs();
    if (isWorldDirty) {
      askToLeave(then);
      return false;
    }
    let ranNow = false;
    afterSavesRender(() => { ranNow = true; askToLeave(then); });
    return ranNow;
  };
  const requestClose = () => { leaveWorld(inputs().onClose); };

  return {
    actions: {
      showTab, select, selectFromOutside,
      openFind, closeFind, endDockedSearch, dropFindOpener,
      navigateToMatch, navigateToItem, openCodeCardItem, openPlaceholder, openWorldSource, addEntityDraft,
      goToCodeUse, goToMediaParent, showSubTab, showTourStep,
      leaveWorld, requestClose,
    },
    setInputs: (next: EditorActionInputs) => { current = next; },
    /** Drops what a navigation left pending. */
    dispose: () => {
      if (revealTimer !== null) clearTimeout(revealTimer);
      cancelEditorReveals();
      clearCodeUseReveal();
      clearCurrencyReveal();
      clearEquipmentReveal();
      clearEditorMatch();
    },
  };
}
