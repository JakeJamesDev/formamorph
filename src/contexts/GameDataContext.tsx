import { randomUUID } from "@/lib/uuid";
import { createContext, useContext, useState, useCallback, useMemo, useEffect, useLayoutEffect, useRef, type Dispatch, type ReactNode, type SetStateAction } from 'react';
import WorldStorageService from '../services/WorldStorageService';
import { canonicalEqual } from '@/lib/canonicalStringify';
import { dirtyDiff } from '@/lib/dirtyDiff';
import { mapImages } from '@/lib/mapBackground';
import { coverData } from '@/lib/mediaImages';
import { registerDevHook } from '@/lib/devRouter';
import { holdUnsavedWorld } from '@/lib/unsavedWorld';
import { supporterCopyBlock } from '@/lib/supporterCopy';
import { onWorldChangedElsewhere, type WorldChange } from '@/lib/worldChangeSignal';
import { migrateWorld, APP_VERSION } from '@/lib/version';
import { dropLocationFromEntities } from '@/lib/entityPresence';
import { dropRelationshipsTo } from '@/lib/entityRelationships';
import { dropLinksTo, removeBlueprints } from '@/lib/traitLinks';
import { mapAllGates, mapOverviewGates, type ConditionMap } from '@/lib/gates';
import { dropStatLinksTo, playStatWorld, removeStatBlueprints } from '@/lib/statLinks';
import { neededCopies, syncBlueprintCopies } from '@/lib/blueprintCopies';
import { withoutSpentFallback } from '@/lib/legacyVrm';
import { dropLocationFromConnections } from '@/lib/locationGraph';
import { removeLocationPromotingChildren } from '@/lib/locationTree';
import { newLocationPosition } from '@/lib/locationCanvas';
import { withDefaultDescriptors } from '@/lib/blankWorld';
import { removeStatGroup as removeStatGroupFrom } from '@/lib/statGroupTree';
import { removeGroupPromotingChildren } from '@/lib/groupTree';
import { followRename } from '@/lib/statDescriptors';
import { renamedPlaceholderValues, repinRenamedValues } from '@/lib/traitEffects';
import { directChipTargets } from '@/lib/placeholders';
import {
  allPlaceholders, mapListHolding, placeholderHomeFor, placeholderOwners, sameElements, sameOwners, scatterPlaceholders,
  type PlaceholderHome, type PlaceholderSlices,
} from '@/lib/placeholderHomes';
import { releasePlaceholderOwners, removePlaceholderCascade } from '@/lib/placeholderTree';
import { chipBearingTexts } from '@/lib/testBench/rules';
import { markEdited, stampLinks, type LinkStamp } from '@/lib/linkedContent';
import { planOwnedWriteBack } from '@/lib/libraryWriteBack';
import { followedLibraryId } from '@/lib/publishLinks';
import { useDictionaryStoreState, DictionaryStoreProvider } from '@/contexts/DictionaryStoreContext';
import { PlaceholderStoreProvider } from '@/contexts/PlaceholderStoreContext';
import { PlacementLettersProvider, useStablePlacementLetters } from '@/contexts/PlacementLettersContext';
import { EMPTY_LETTERS, worldPlacementLetters } from '@/lib/placementLetters';
import { worldStartPersona } from '@/lib/personaPick';
import { CodeRenameContext } from '@/lib/useCodeRename';
import { CodeCardNavigationContext } from '@/lib/codeCardNavigation';
import { parseWorldTools } from '@/lib/tools/worldTools';
import {
  parseItems, parsePlacements, parseSlots, withoutItemPlacements, withoutPlacementsAt, withoutSlotRefs,
} from '@/lib/items';
import { parseBodies, withoutBodyRows, withoutEntityBodyRefs, withoutSlotEntries } from '@/lib/bodies';
import { parseCurrencies } from '@/lib/currency/parse';
import { parseEffects, withoutEffectApplies, withoutEntityEffectApplies, withoutTraitEffectApplies } from '@/lib/effects';
import { removeEffectGroupNode } from '@/lib/effectGroupTree';
import { parseEntitySkills, parseSkills, withoutEntitySkill, withoutEntitySkillGrants, withoutSkillEffect, withoutSkillGrants } from '@/lib/skills';
import { removeSkillGroupNode } from '@/lib/skillGroupTree';
import {
  bodyWithoutMedia, entityWithoutMedia, itemWithoutMedia, locationWithoutMedia, overviewWithoutMedia, renameMediaEntry,
} from '@/lib/mediaUnlink';
import { parseWorldOptions, withOptionPlacements } from '@/lib/worldOptions';
import { lostStatIds, withoutBackingStats, withoutCurrencyItem, withoutCurrencyRefs } from '@/lib/currencyDeletes';
import { useWorldRecorder, WorldHistoryContext } from '@/contexts/worldRecorder';
import { GestureGroupContext, type GestureGroups } from '@/components/ui/gesture-group';
import type { SliceName, WorldSlices } from '@/lib/editorHistory';
import type {
  WorldMetadata,
  WorldOverview,
  MediaList,
  Stat,
  StatGroup,
  GameLocation,
  Entity,
  EntityGroup,
  ItemGroup,
  EffectGroup,
  Trait,
  TraitGroup,
  StatUpdate,
  Connection,
  Dictionary,
  Body,
  Item,
  Placement,
  Slot,
  Currency,
  Effect,
  Skill,
  SkillGroup,
  WorldOption,
  Placeholder,
  PlaceholderGroup,
  Script,
  Tool,
  World,
  SupporterCopyMarker,
} from '@/types';
import { i18n } from '@/i18n/instance';

/** What a world save answers: done, or the error that stopped it with the world it could not store. */
export type SaveResult = { ok: true } | { ok: false; error: unknown; world: World };

type WorldData = Omit<World, 'id' | 'version'>;

/** A world's Supporter Copy marker. The world loaded from the same store, so a failed read means a plain world. */
const readSupporterCopy = (worldId: string): Promise<SupporterCopyMarker | null> =>
  Promise.resolve().then(() => WorldStorageService.getSupporterCopy(worldId)).then((marker) => marker, () => null);

/** A fresh, empty "Default" book — the ≥1-book invariant's seed. */
const makeDefaultBook = (): Dictionary => ({ id: randomUUID(), name: i18n.t(($) => $.game.dictionaryStore.defaultBookName), enabled: true, entries: [] });

// The canonical world payload: the single field list every serialize/save/export path shares. Add a new
// world field to the slices and it flows to dirty-detection, save, and download at once. An empty optional
// list stays absent, so a world without it reads unchanged.
function buildWorldData(slices: WorldSlices): WorldData {
  const { scripts, tools, items, itemGroups, slots, bodies, placements, currencies, effects, effectGroups, skills, skillGroups, options, ...rest } = slices;
  return {
    ...rest,
    ...(scripts.length ? { scripts } : {}),
    ...(tools.length ? { tools } : {}),
    ...(items.length ? { items } : {}),
    ...(itemGroups.length ? { itemGroups } : {}),
    ...(slots.length ? { slots } : {}),
    ...(bodies.length ? { bodies } : {}),
    ...(placements.length ? { placements } : {}),
    ...(currencies.length ? { currencies } : {}),
    ...(effects.length ? { effects } : {}),
    ...(effectGroups.length ? { effectGroups } : {}),
    ...(skills.length ? { skills } : {}),
    ...(skillGroups.length ? { skillGroups } : {}),
    ...(options.length ? { options } : {}),
  };
}

function useProvideGameData() {
  const [worldMetadata, setWorldMetadata] = useState<WorldMetadata[]>([]);
  const [worldOverview, setWorldOverview] = useState<WorldOverview>({
    name: '',
    description: '',
    author: '',
    thumbnail: null, // Base64 encoded string of the image file
    bgm: null, // Base64 encoded string of the audio file
    systemPrompt: '',
    tags: [],
  });
  const [stats, setStats] = useState<Stat[]>([]);
  const [statGroups, setStatGroups] = useState<StatGroup[]>([]);
  const [locations, setLocations] = useState<GameLocation[]>([]);
  const [connections, setConnections] = useState<Connection[]>([]);
  const [entities, setEntities] = useState<Entity[]>([]);
  const [entityGroups, setEntityGroups] = useState<EntityGroup[]>([]);
  // Editor folders over the world's shared placeholders. Read by the Placeholders tab and the chip menus.
  const [placeholderGroups, setPlaceholderGroups] = useState<PlaceholderGroup[]>([]);
  const [traits, setTraits] = useState<Trait[]>([]);
  const [traitGroups, setTraitGroups] = useState<TraitGroup[]>([]);
  const [statUpdates, setStatUpdates] = useState<StatUpdate[]>([]);
  // Scripts no stat or trait owns, carried through load and save.
  const [worldScripts, setWorldScripts] = useState<Script[]>([]);
  // The world's own Tools, in Tools-tab order.
  const [worldTools, setWorldTools] = useState<Tool[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [itemGroups, setItemGroups] = useState<ItemGroup[]>([]);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [bodies, setBodies] = useState<Body[]>([]);
  const [placements, setPlacements] = useState<Placement[]>([]);
  const [currencies, setCurrencies] = useState<Currency[]>([]);
  const [effects, setEffects] = useState<Effect[]>([]);
  const [effectGroups, setEffectGroups] = useState<EffectGroup[]>([]);
  const [skills, setSkills] = useState<Skill[]>([]);
  const [skillGroups, setSkillGroups] = useState<SkillGroup[]>([]);
  const [worldOptions, setWorldOptions] = useState<WorldOption[]>([]);
  // The world's own shared placeholders. Entities and books carry lists of their own; `placeholders` below
  // is the combined view every reader takes.
  const [worldPlaceholders, setWorldPlaceholders] = useState<Placeholder[]>([]);
  // The world's books live in a scoped dictionary store (shared, unchanged CRUD) so the same editing
  // widgets can be reused elsewhere against an isolated store.
  const bookStore = useDictionaryStoreState([]);
  const {
    dictionaries, setDictionaries,
    addDictionary, updateDictionary: updateBookUnkeyed, removeDictionary,
    addDictionaryEntry, updateDictionaryEntry: updateEntryUnkeyed, removeDictionaryEntry,
    setOwnedLibraryIds: setOwnedBookIds,
  } = bookStore;
  // Which library items the author owns, so an edit to a copy of one stays Linked and the world save
  // writes it back. A ref, not state: read inside the edit callbacks and never rendered. Empty until the
  // editor's library lookup answers, so an unreadable library still marks every edit.
  const ownedLibraryIds = useRef(new Set<string>());
  const setOwnedLibraryIds = useCallback((ids: Iterable<string>) => {
    ownedLibraryIds.current = new Set(ids);
    setOwnedBookIds(ownedLibraryIds.current);
  }, [setOwnedBookIds]);
  const [worldId, setWorldId] = useState<string | null>(null);
  // The marker read, keyed by the world it answers for, so a switch never shows the last world's answer.
  const [markerRead, setMarkerRead] = useState<{ worldId: string; marker: SupporterCopyMarker | null } | null>(null);
  // The open world's Supporter Copy marker: undefined until read, null for a plain or unsaved world.
  const supporterCopy = !worldId ? null : markerRead?.worldId === worldId ? markerRead.marker : undefined;
  // The open world's marker read, so a save started before it lands waits on it instead of reading again.
  const markerFetch = useRef<{ worldId: string; read: Promise<SupporterCopyMarker | null> } | null>(null);
  useEffect(() => {
    if (!worldId) return;
    let live = true;
    const read = readSupporterCopy(worldId);
    markerFetch.current = { worldId, read };
    void read.then((marker) => { if (live) setMarkerRead({ worldId, marker }); });
    return () => { live = false; };
  }, [worldId]);
  // The last saved or loaded world, compared against current data to flag pending edits. It shares every
  // record no edit has replaced, so it costs only the records edited since.
  const [savedWorld, setSavedWorld] = useState<WorldData | null>(null);
  // The world on screen has a copy in world storage. A new world has a baseline but no copy until its first save.
  const [worldStored, setWorldStored] = useState(false);
  // A new object for each load of a world. Exit Without Saving returns to the same load, so it keeps this one.
  const [worldLoad, setWorldLoad] = useState<object | null>(null);
  // Counts every load and rollback: the ref as it is called, the state as React shows it.
  const loadsCalled = useRef(0);
  const [loadsShown, setLoadsShown] = useState(0);
  // The open world's id, set by its load, and the other tabs' changes to it: heard, answered, latest kind.
  const elsewhere = useRef<{ worldId: string | null; heard: number; settled: number; last: WorldChange }>(
    { worldId: null, heard: 0, settled: 0, last: 'saved' },
  );
  const [worldChangedElsewhere, setWorldChangedElsewhere] = useState<WorldChange | null>(null);
  const settleElsewhere = useCallback((upTo: number) => {
    const counts = elsewhere.current;
    counts.settled = Math.max(counts.settled, upTo);
    setWorldChangedElsewhere(counts.heard > counts.settled ? counts.last : null);
  }, []);
  // For the provider's life, so a change heard in play or on the Main Menu still holds when the editor opens.
  useEffect(() => onWorldChangedElsewhere((id, change) => {
    const counts = elsewhere.current;
    if (id !== counts.worldId) return;
    counts.heard += 1;
    counts.last = change;
    setWorldChangedElsewhere(change);
  }), []);

  const slices = useMemo<WorldSlices>(() => ({
    worldOverview, stats, statGroups, locations, connections, entities, entityGroups, traits, traitGroups, statUpdates, dictionaries,
    placeholders: worldPlaceholders, placeholderGroups, scripts: worldScripts, tools: worldTools, items, itemGroups, slots, bodies, placements, currencies,
    effects, effectGroups, skills, skillGroups, options: worldOptions,
  }), [
    worldOverview, stats, statGroups, locations, connections, entities, entityGroups, traits, traitGroups, statUpdates, dictionaries,
    worldPlaceholders, placeholderGroups, worldScripts, worldTools, items, itemGroups, slots, bodies, placements, currencies, effects, effectGroups, skills, skillGroups, worldOptions,
  ]);
  const sliceSetters = useMemo(() => ({
    worldOverview: setWorldOverview, stats: setStats, statGroups: setStatGroups, locations: setLocations, connections: setConnections,
    entities: setEntities, entityGroups: setEntityGroups, traits: setTraits, traitGroups: setTraitGroups,
    statUpdates: setStatUpdates, dictionaries: setDictionaries, placeholders: setWorldPlaceholders,
    placeholderGroups: setPlaceholderGroups, scripts: setWorldScripts, tools: setWorldTools,
    items: setItems, itemGroups: setItemGroups, slots: setSlots, bodies: setBodies, placements: setPlacements, currencies: setCurrencies,
    effects: setEffects, effectGroups: setEffectGroups, skills: setSkills, skillGroups: setSkillGroups, options: setWorldOptions,
  }), [setDictionaries]);
  const { intent: writeIntent, controls: history, disarm: disarmHistory, beginSave: beginHistorySave } = useWorldRecorder(
    slices, worldId, sliceSetters, savedWorld,
  );
  const { keyNext } = history;
  // A Currency backed by a stat the next lists no longer hold becomes name only, in the delete's own write.
  const dropBackings = useCallback((nextStats: Stat[], nextEntities: Entity[]) => {
    const { stats: held, entities: heldEntities, currencies: heldCurrencies } = latest.current;
    if (!heldCurrencies.some((currency) => currency.backing.kind === 'stat')) return;
    const gone = lostStatIds({ stats: held, entities: heldEntities }, { stats: nextStats, entities: nextEntities });
    if (gone.size) setCurrencies((prev) => withoutBackingStats(prev, gone));
  }, []);
  // A per-record write names its record first, so a typed run merges into one Step; the commit settles the field.
  const keyed = useMemo(() => {
    // The first argument is the record, or its id; the overview's updates carry none.
    const keyedTo = <A extends unknown[]>(slice: SliceName, write: (...args: A) => void) => (...args: A) => {
      const [first] = args;
      const id = typeof first === 'string' ? first
        : first && typeof first === 'object' && 'id' in first && typeof first.id === 'string' ? first.id : undefined;
      keyNext({ slice, id });
      write(...args);
    };
    const replaceIn = <T extends { id: string }>(set: Dispatch<SetStateAction<T[]>>) =>
      (next: T) => set((prev) => prev.map((record) => (record.id === next.id ? next : record)));
    // An edit to an entity that follows a source makes it a local replacement, unless the author owns the source.
    const contentEdit = (entity: Entity, edited: Entity) =>
      markEdited(edited, ownedLibraryIds.current.has(followedLibraryId(entity) ?? ''));
    return {
      keyedTo,
      updateDictionary: keyedTo('dictionaries', updateBookUnkeyed),
      // An entry is keyed by its own id, so its label names the entry rather than its book.
      updateDictionaryEntry: keyedTo('dictionaries', updateEntryUnkeyed),
      // A default descriptor follows the stat's name, so a rename never leaves "New Stat is low" behind.
      updateStat: keyedTo('stats', (next: Stat) => setStats((prev) => prev.map((stat) => {
        if (stat.id !== next.id) return stat;
        const descriptors = followRename(stat, next);
        return descriptors === next.descriptors ? next : { ...next, descriptors };
      }))),
      updateStatGroup: keyedTo('statGroups', replaceIn(setStatGroups)),
      updateLocation: keyedTo('locations', replaceIn(setLocations)),
      updateConnection: keyedTo('connections', replaceIn(setConnections)),
      // A caller that hands over a different `link` is managing the link itself (linking, unlinking, taking a
      // source update), so its record stands: only a content edit, which carries the link through, marks it.
      updateEntity: keyedTo('entities', (next: Entity) => setEntities((prev) => prev.map((entity) => (
        entity.id !== next.id ? entity : entity.link === next.link ? contentEdit(next, next) : next
      )))),
      // Read off the entity as it stands at write time, so two edits in one tick both land.
      editEntity: keyedTo('entities', (id: string, edit: (entity: Entity) => Entity) => {
        const { stats: held, entities: heldEntities } = latest.current;
        const before = heldEntities.find((entity) => entity.id === id);
        if (before?.stats?.length) dropBackings(held, heldEntities.map((entity) => (entity === before ? edit(before) : entity)));
        setEntities((prev) => prev.map((entity) => (entity.id === id ? contentEdit(entity, edit(entity)) : entity)));
      }),
      updateEntityGroup: keyedTo('entityGroups', replaceIn(setEntityGroups)),
      updateTrait: keyedTo('traits', replaceIn(setTraits)),
      updateTraitGroup: keyedTo('traitGroups', replaceIn(setTraitGroups)),
      // A folder's delete goes through the placeholder store (`setLists`), beside the drops that move folders.
      updatePlaceholderGroup: keyedTo('placeholderGroups', replaceIn(setPlaceholderGroups)),
      updateWorldScript: keyedTo('scripts', replaceIn(setWorldScripts)),
      updateItem: keyedTo('items', replaceIn(setItems)),
      updateItemGroup: keyedTo('itemGroups', replaceIn(setItemGroups)),
      updateWorldTool: keyedTo('tools', replaceIn(setWorldTools)),
      updateSlot: keyedTo('slots', replaceIn(setSlots)),
      updateCurrency: keyedTo('currencies', replaceIn(setCurrencies)),
      updateEffect: keyedTo('effects', replaceIn(setEffects)),
      updateEffectGroup: keyedTo('effectGroups', replaceIn(setEffectGroups)),
      updateSkill: keyedTo('skills', replaceIn(setSkills)),
      updateSkillGroup: keyedTo('skillGroups', replaceIn(setSkillGroups)),
      updateWorldOption: keyedTo('options', replaceIn(setWorldOptions)),
      updateWorldOverview: keyedTo('worldOverview', (updates: Partial<WorldOverview>) =>
        setWorldOverview((prev) => ({ ...prev, ...updates }))),
      addMedia: keyedTo('worldOverview', (entries: MediaList) =>
        setWorldOverview((prev) => ({ ...prev, mediaList: { ...prev.mediaList, ...entries } }))),
      // Takes no string or id first, so the step keys to the overview rather than to a record.
      renameMedia: keyedTo('worldOverview', ({ mediaId, name }: { mediaId: string; name: string }) => setWorldOverview((prev) => {
        const mediaList = renameMediaEntry(prev.mediaList, mediaId, name);
        return mediaList === prev.mediaList ? prev : { ...prev, mediaList };
      })),
    };
  }, [keyNext, updateBookUnkeyed, updateEntryUnkeyed, dropBackings]);
  const {
    keyedTo, updateDictionary, updateDictionaryEntry, updateStat, updateStatGroup, updateLocation, updateConnection, updateEntity, editEntity,
    updateEntityGroup, updateTrait, updateTraitGroup, updatePlaceholderGroup, updateWorldOverview, updateWorldScript, updateItem, updateItemGroup, updateSlot, updateCurrency, updateEffect, updateEffectGroup, updateSkill, updateSkillGroup, updateWorldOption,
    updateWorldTool, addMedia, renameMedia,
  } = keyed;
  const dictStore = useMemo(() => ({
    dictionaries, setDictionaries, addDictionary, updateDictionary, removeDictionary,
    addDictionaryEntry, updateDictionaryEntry, removeDictionaryEntry, setOwnedLibraryIds: setOwnedBookIds,
  }), [
    dictionaries, setDictionaries, addDictionary, updateDictionary, removeDictionary,
    addDictionaryEntry, updateDictionaryEntry, removeDictionaryEntry, setOwnedBookIds,
  ]);

  const addStat = useCallback((newStat: Omit<Stat, 'descriptors'>) => {
    setStats(prevStats => [...prevStats, withDefaultDescriptors(newStat)]);
  }, []);

  // A Blueprint stat takes its links with it, and a Currency it backs becomes name only.
  const removeStat = useCallback((statId: string) => {
    const { stats: held, entities: heldEntities } = latest.current;
    dropBackings(held.filter(stat => stat.id !== statId), heldEntities);
    setStats(prevStats => prevStats.filter(stat => stat.id !== statId));
    setEntities(prevEntities => dropStatLinksTo(prevEntities, new Set([statId])));
  }, [dropBackings]);

  const addStatGroup = useCallback((newGroup: StatGroup) => {
    setStatGroups(prev => [...prev, newGroup]);
  }, []);

  // A deleted group's contents move up to its parent, and its links go. Blueprints detaches its links instead.
  const removeStatGroup = useCallback((groupId: string) => {
    const { statGroups: groups, stats: held, entities } = latest.current;
    if (groups.find(g => g.id === groupId)?.system === 'blueprints') {
      const removed = removeStatBlueprints({ stats: held, statGroups: groups }, entities);
      if (!removed) return;
      dropBackings(removed.stats, removed.entities);
      setStatGroups(removed.statGroups);
      setStats(removed.stats);
      setEntities(removed.entities);
      return;
    }
    const next = removeStatGroupFrom(groups, held, groupId);
    dropBackings(next.stats, entities);
    if (next.groups !== groups) setStatGroups(next.groups);
    if (next.stats !== held) setStats(next.stats);
    setEntities(prevEntities => dropStatLinksTo(prevEntities, new Set([groupId])));
  }, [dropBackings]);

  // A new location is given a place on the canvas as it is created, wherever it was created from: the map is
  // manual-first, so one arriving without a position of its own would sit wherever the fallback left it.
  const addLocation = useCallback((newLocation: GameLocation) => {
    setLocations(prevLocations => [...prevLocations, {
      ...newLocation,
      canvasPosition: newLocation.canvasPosition
        ?? newLocationPosition(prevLocations, newLocation.parentId ?? null),
    }]);
  }, []);

  const removeLocation = useCallback((locationId: string) => {
    // Sub-locations move up to the deleted location's parent, so a delete loses one location only.
    setLocations(prevLocations => removeLocationPromotingChildren(prevLocations, locationId));
    // Membership is entity-owned, so a deleted location would otherwise stay listed on everyone who
    // belonged to it — invisible in every roster, but riding along into the exported world forever.
    setEntities(prevEntities => dropLocationFromEntities(locationId, prevEntities));
    // Same for its Connections: a record with one dead endpoint links nothing and can never be edited away,
    // since neither the list nor the canvas has an end to select it by.
    setConnections(prevConnections => dropLocationFromConnections(locationId, prevConnections));
    setPlacements(prev => withoutPlacementsAt(prev, { kind: 'location', id: locationId }));
    setWorldOptions(prev => withOptionPlacements(prev, (list) => withoutPlacementsAt(list, { kind: 'location', id: locationId })));
  }, []);

  const addConnection = useCallback((newConnection: Connection) => {
    setConnections(prevConnections => [...prevConnections, newConnection]);
  }, []);

  const removeConnection = useCallback((connectionId: string) => {
    setConnections(prevConnections => prevConnections.filter(connection => connection.id !== connectionId));
  }, []);

  const addEntity = useCallback((newEntity: Entity) => {
    setEntities(prevEntities => [...prevEntities, newEntity]);
  }, []);

  // Membership rides on the entity itself, so deleting it takes every location link with it. Relationships
  // that target it ride on other entities, so they go in the same pass.
  // Its own stats go with it, so a Currency one backs becomes name only.
  const removeEntity = useCallback((entityId: string) => {
    const { stats: held, entities: heldEntities } = latest.current;
    dropBackings(held, heldEntities.filter(entity => entity.id !== entityId));
    setEntities(prevEntities => dropRelationshipsTo(entityId, prevEntities.filter(entity => entity.id !== entityId)));
    setPlacements(prev => withoutPlacementsAt(prev, { kind: 'entity', id: entityId }));
    setWorldOptions(prev => withOptionPlacements(prev, (list) => withoutPlacementsAt(list, { kind: 'entity', id: entityId })));
  }, [dropBackings]);

  const addEntityGroup = useCallback((newGroup: EntityGroup) => {
    setEntityGroups(prev => [...prev, newGroup]);
  }, []);

  // The group's subgroups and entities take its slot in the parent, and sibling order closes up around them.
  const removeEntityGroup = useCallback((groupId: string) => {
    const { entityGroups: groups, entities: held } = latest.current;
    const next = removeGroupPromotingChildren(groups, held, groupId);
    if (next.groups !== groups) setEntityGroups(next.groups);
    if (next.leaves !== held) setEntities(next.leaves);
  }, []);

  const addTrait = useCallback((newTrait: Trait) => {
    setTraits(prevTraits => [...prevTraits, newTrait]);
  }, []);

  // A link to a gone original resolves to nothing, so its links go with it.
  const removeTrait = useCallback((traitId: string) => {
    setTraits(prevTraits => prevTraits.filter(trait => trait.id !== traitId));
    setEntities(prevEntities => dropLinksTo(prevEntities, traitId));
  }, []);

  const addTraitGroup = useCallback((newGroup: TraitGroup) => {
    setTraitGroups(prev => [...prev, newGroup]);
  }, []);

  // `map` over the Gates of every record, as one write per list it changes.
  const retargetConditions = useCallback((map: ConditionMap) => {
    setTraits(prev => mapAllGates('trait', prev, map));
    setStats(prev => mapAllGates('stat', prev, map));
    setEntities(prev => mapAllGates('entity', prev, map));
    setLocations(prev => mapAllGates('location', prev, map));
    setItems(prev => mapAllGates('item', prev, map));
    setSkills(prev => mapAllGates('skill', prev, map));
    setWorldOverview(prev => mapOverviewGates(prev, map));
  }, []);

  // The group's subgroups and traits take its slot in the parent. Blueprints detaches its linked items and moves the rest up.
  const removeTraitGroup = useCallback((groupId: string) => {
    const { traits, traitGroups, entities, stats, statGroups } = latest.current;
    if (traitGroups.find(g => g.id === groupId)?.system === 'blueprints') {
      const removed = removeBlueprints({ traits, traitGroups, stats, statGroups }, entities);
      if (!removed) return;
      setTraitGroups(removed.traitGroups);
      setTraits(removed.traits);
      setEntities(removed.entities);
      retargetConditions(removed.follow);
      return;
    }
    const next = removeGroupPromotingChildren(traitGroups, traits, groupId);
    if (next.groups !== traitGroups) setTraitGroups(next.groups);
    if (next.leaves !== traits) setTraits(next.leaves);
    setEntities(prevEntities => dropLinksTo(prevEntities, groupId));
  }, [retargetConditions]);

  // An item's placements place nothing once it is gone, and its Currency Item rows go: the last one leaves a name-only Currency.
  const removeItem = useCallback((itemId: string) => {
    setItems(prev => prev.filter(item => item.id !== itemId));
    setPlacements(prev => withoutItemPlacements(prev, itemId));
    setWorldOptions(prev => withOptionPlacements(prev, (list) => withoutItemPlacements(list, itemId)));
    setCurrencies(prev => withoutCurrencyItem(prev, itemId));
  }, []);

  const addItemGroup = useCallback((newGroup: ItemGroup) => {
    setItemGroups(prev => [...prev, newGroup]);
  }, []);

  // The group's subgroups and items take its slot in the parent, and sibling order closes up around them.
  const removeItemGroup = useCallback((groupId: string) => {
    const { itemGroups: groups, items: held } = latest.current;
    const next = removeGroupPromotingChildren(groups, held, groupId);
    if (next.groups !== groups) setItemGroups(next.groups);
    if (next.leaves !== held) setItems(next.leaves);
  }, []);

  // Delete From World: every field that links the entry drops it, then the entry goes (Q6).
  const removeMedia = useCallback((mediaId: string) => {
    const each = <T,>(drop: (record: T, id: string) => T) => (prev: T[]) => {
      const next = prev.map((record) => drop(record, mediaId));
      return next.some((record, i) => record !== prev[i]) ? next : prev;
    };
    setEntities(each(entityWithoutMedia));
    setLocations(each(locationWithoutMedia));
    setItems(each(itemWithoutMedia));
    setBodies(each(bodyWithoutMedia));
    setWorldOverview((prev) => overviewWithoutMedia(prev, mediaId));
  }, []);

  // Items priced in a removed Currency lose it and keep their Value.
  const removeCurrency = useCallback((currencyId: string) => {
    setCurrencies(prev => prev.filter(currency => currency.id !== currencyId));
    setItems(prev => withoutCurrencyRefs(prev, currencyId));
  }, []);

  // Items, traits and Skills with rows naming a removed Effect lose those rows.
  const removeEffect = useCallback((effectId: string) => {
    setSkills(prev => withoutSkillEffect(prev, effectId));
    setEffects(prev => prev.filter(effect => effect.id !== effectId));
    setItems(prev => withoutEffectApplies(prev, effectId));
    setTraits(prev => withoutTraitEffectApplies(prev, effectId));
    setEntities(prev => withoutEntityEffectApplies(prev, effectId));
  }, []);

  const addEffectGroup = useCallback((newGroup: EffectGroup) => {
    setEffectGroups(prev => [...prev, newGroup]);
  }, []);

  // Like an item group: its subgroups and Effects take its slot in the parent.
  const removeEffectGroup = useCallback((groupId: string) => {
    const { effectGroups: groups, effects: held } = latest.current;
    const next = removeEffectGroupNode(groups, held, groupId);
    if (next.groups !== groups) setEffectGroups(next.groups);
    if (next.effects !== held) setEffects(next.effects);
  }, []);

  // Entities with a removed Skill lose it from their list, and every row that grants it goes.
  const removeSkill = useCallback((skillId: string) => {
    setSkills(prev => prev.filter(skill => skill.id !== skillId));
    setEntities(prev => withoutEntitySkillGrants(withoutEntitySkill(prev, skillId), skillId));
    setTraits(prev => withoutSkillGrants(prev, skillId));
    setItems(prev => withoutSkillGrants(prev, skillId));
    setEffects(prev => withoutSkillGrants(prev, skillId));
  }, []);

  const addSkillGroup = useCallback((newGroup: SkillGroup) => {
    setSkillGroups(prev => [...prev, newGroup]);
  }, []);

  // Like an Effect group: its subgroups and Skills take its slot in the parent.
  const removeSkillGroup = useCallback((groupId: string) => {
    const { skillGroups: groups, skills: held } = latest.current;
    const next = removeSkillGroupNode(groups, held, groupId);
    if (next.groups !== groups) setSkillGroups(next.groups);
    if (next.skills !== held) setSkills(next.skills);
  }, []);

  // Items equipping into a removed slot lose the slot; Bodies lose its entries.
  const removeSlot = useCallback((slotId: string) => {
    setSlots(prev => prev.filter(slot => slot.id !== slotId));
    setItems(prev => withoutSlotRefs(prev, slotId));
    setBodies(prev => withoutSlotEntries(prev, slotId));
  }, []);

  // Entities that picked a removed Body fall back to the Default, and Body rows naming it go blank.
  const removeBody = useCallback((bodyId: string) => {
    const next = latest.current.bodies.filter(body => body.id !== bodyId);
    setBodies(next);
    setEntities(prev => withoutEntityBodyRefs(prev, bodyId));
    setTraits(prev => withoutBodyRows(prev, bodyId));
    setItems(prev => withoutBodyRows(prev, bodyId));
    setEffects(prev => withoutBodyRows(prev, bodyId));
  }, []);

  const loadWorldMetadata = useCallback(async () => {
    try {
      const metadata = await WorldStorageService.getWorldMetadata();
      setWorldMetadata(metadata);
    } catch (error) {
      console.error('Error loading world metadata:', error);
    }
  }, []);

  // Returns the migrated world so a caller that also needs the loaded data (e.g. to seed a cross-world save
  // load, or to cache it for later reuse) uses the current-shape version rather than the raw input — which
  // would otherwise bypass the migration this function just applied.
  // `stored` says the world came from world storage. Left out, the world reads as never stored. `answers`
  // false keeps the other tabs' writes unanswered: a rollback to this tab's own baseline holds none of them.
  // `rollback` says the world is this load's own baseline, not a new load.
  const loadWorldData = useCallback((
    rawWorldData: World, isDefault = false,
    { stored = false, answers = true, rollback = false }: { stored?: boolean; answers?: boolean; rollback?: boolean } = {},
  ): { world: World; isDefault: boolean } => {
    // Central sanitation net: normalize any legacy import shape to the current version (idempotent),
    // so worlds reaching the editor are always current regardless of which entry point loaded them.
    const worldData = migrateWorld(rawWorldData);
    const defaultOverview: WorldOverview = {
      name: '',
      description: '',
      author: '',
      thumbnail: null,
      bgm: null,
      systemPrompt: '',
      tags: [],
    };

    // Handle world overview with validation (migrateWorld already moved any legacy VRM into the store).
    const overview = worldData.worldOverview || defaultOverview;
    const startPersona = worldStartPersona(overview);
    const normalizedOverview: WorldOverview = withoutSpentFallback({
      name: overview.name || defaultOverview.name,
      description: overview.description || defaultOverview.description,
      author: overview.author || defaultOverview.author,
      thumbnail: overview.thumbnail || defaultOverview.thumbnail,
      bgm: overview.bgm || defaultOverview.bgm,
      systemPrompt: overview.systemPrompt || defaultOverview.systemPrompt,
      tags: Array.isArray(overview.tags) ? overview.tags : defaultOverview.tags,
      readme: overview.readme || defaultOverview.readme,
      introReadme: overview.introReadme || defaultOverview.introReadme,
      // Allowlisted like everything above — omitting it here would silently drop a world's authored
      // narration prompt on load, and the next saveWorld would write the loss back to disk.
      ...(overview.promptOverrides ? { promptOverrides: overview.promptOverrides } : {}),
      // Same allowlist rule.
      ...(Array.isArray(overview.openings) ? { openings: overview.openings } : {}),
      ...(overview.openingWeights ? { openingWeights: overview.openingWeights } : {}),
      ...(overview.defaultTime ? { defaultTime: overview.defaultTime } : {}),
      ...(overview.weather ? { weather: overview.weather } : {}),
      ...(overview.vrmStore ? { vrmStore: overview.vrmStore } : {}),
      ...(overview.legacyVrmFallback ? { legacyVrmFallback: overview.legacyVrmFallback } : {}),
      mediaList: overview.mediaList ?? {},
      ...(mapImages(overview).length && overview.mapBackground ? { mapBackground: overview.mapBackground } : {}),
      // The player's default is the absent value.
      ...(startPersona ? { startPersona } : {})
    }, Array.isArray(worldData.entities) ? worldData.entities : []);
    // Replace, never merge: a merge lets a field the normalizer doesn't set survive from the previously
    // loaded world, leaking it into this one and into the next saveWorld.
    setWorldOverview(normalizedOverview);

    // Load other data with array validation
    const nextStats = Array.isArray(worldData.stats) ? worldData.stats : [];
    const nextStatGroups = Array.isArray(worldData.statGroups) ? worldData.statGroups : [];
    const nextLocations = Array.isArray(worldData.locations) ? worldData.locations : [];
    const nextConnections = Array.isArray(worldData.connections) ? worldData.connections : [];
    const loadedEntities = Array.isArray(worldData.entities) ? worldData.entities.map(parseEntitySkills) : [];
    const nextEntityGroups = Array.isArray(worldData.entityGroups) ? worldData.entityGroups : [];
    const nextTraits = Array.isArray(worldData.traits) ? worldData.traits : [];
    const nextTraitGroups = Array.isArray(worldData.traitGroups) ? worldData.traitGroups : [];
    const nextStatUpdates = Array.isArray(worldData.statUpdates) ? worldData.statUpdates : [];
    // migrateWorld guarantees ≥1 book; default defensively in case a raw World reaches here another way.
    const nextDictionaries = Array.isArray(worldData.dictionaries) && worldData.dictionaries.length
      ? worldData.dictionaries : [makeDefaultBook()];
    const nextPlaceholders = Array.isArray(worldData.placeholders) ? worldData.placeholders : [];
    const nextPlaceholderGroups = Array.isArray(worldData.placeholderGroups) ? worldData.placeholderGroups : [];
    const nextScripts = Array.isArray(worldData.scripts) ? worldData.scripts : [];
    const nextTools = parseWorldTools(worldData.tools);
    const nextItems = parseItems(worldData.items);
    const nextItemGroups = Array.isArray(worldData.itemGroups) ? worldData.itemGroups : [];
    const nextSlots = parseSlots(worldData.slots);
    const nextBodies = parseBodies(worldData.bodies);
    const nextPlacements = parsePlacements(worldData.placements);
    const nextCurrencies = parseCurrencies(worldData.currencies);
    const nextEffects = parseEffects(worldData.effects);
    const nextEffectGroups = Array.isArray(worldData.effectGroups) ? worldData.effectGroups : [];
    const nextSkills = parseSkills(worldData.skills);
    const nextSkillGroups = Array.isArray(worldData.skillGroups) ? worldData.skillGroups : [];
    const nextOptions = parseWorldOptions(worldData.options);
    // Every owner holds the copies its traits need before the baseline is taken, so a world that arrives
    // without them opens clean.
    const nextEntities = syncBlueprintCopies({
      traits: nextTraits, traitGroups: nextTraitGroups, entities: loadedEntities, placeholders: nextPlaceholders, placeholderGroups: nextPlaceholderGroups,
    });
    // The load sets the baseline, so none of its writes is a Step; the commit that carries it re-arms.
    disarmHistory();
    const nextId = worldData.id ?? null;
    if (nextId !== elsewhere.current.worldId) {
      elsewhere.current = { worldId: nextId, heard: 0, settled: 0, last: 'saved' };
      setWorldChangedElsewhere(null);
    } else if (answers) {
      settleElsewhere(elsewhere.current.heard);
    }
    setWorldId(nextId);
    setStats(nextStats);
    setStatGroups(nextStatGroups);
    setLocations(nextLocations);
    setConnections(nextConnections);
    setEntities(nextEntities);
    setEntityGroups(nextEntityGroups);
    setTraits(nextTraits);
    setTraitGroups(nextTraitGroups);
    setStatUpdates(nextStatUpdates);
    setDictionaries(nextDictionaries);
    setWorldPlaceholders(nextPlaceholders);
    setPlaceholderGroups(nextPlaceholderGroups);
    setWorldScripts(nextScripts);
    setWorldTools(nextTools);
    setItems(nextItems);
    setItemGroups(nextItemGroups);
    setSlots(nextSlots);
    setBodies(nextBodies);
    setPlacements(nextPlacements);
    setCurrencies(nextCurrencies);
    setEffects(nextEffects);
    setEffectGroups(nextEffectGroups);
    setSkills(nextSkills);
    setSkillGroups(nextSkillGroups);
    setWorldOptions(nextOptions);

    // Baseline for dirty detection: a freshly loaded world has no pending changes.
    setSavedWorld(buildWorldData({
      worldOverview: normalizedOverview, stats: nextStats, statGroups: nextStatGroups, locations: nextLocations, connections: nextConnections,
      entities: nextEntities, entityGroups: nextEntityGroups, traits: nextTraits, traitGroups: nextTraitGroups, statUpdates: nextStatUpdates,
      dictionaries: nextDictionaries, placeholders: nextPlaceholders, placeholderGroups: nextPlaceholderGroups, scripts: nextScripts,
      tools: nextTools, items: nextItems, itemGroups: nextItemGroups, slots: nextSlots, bodies: nextBodies, placements: nextPlacements, currencies: nextCurrencies,
      effects: nextEffects, effectGroups: nextEffectGroups, skills: nextSkills, skillGroups: nextSkillGroups, options: nextOptions,
    }));
    setWorldStored(stored);
    if (!rollback) setWorldLoad({});
    loadsCalled.current += 1;
    setLoadsShown(loadsCalled.current);

    return { world: worldData, isDefault };
  }, [setWorldOverview, setStats, setStatGroups, setLocations, setEntities, setTraits, setStatUpdates, setDictionaries, disarmHistory, settleElsewhere]);

  // Copies follow the traits after every write. The slices are separate states, so the pass reads the
  // committed world rather than one setter's view of it.
  useEffect(() => {
    const next = syncBlueprintCopies({ traits, traitGroups, entities, placeholders: worldPlaceholders, placeholderGroups });
    if (next === entities) return;
    writeIntent.current.follow = true;
    setEntities(next);
  }, [traits, traitGroups, entities, worldPlaceholders, placeholderGroups, writeIntent]);
  // What each entity's copies are kept for, so the Placeholders tab can refuse a delete the sync would undo.
  const copiesInUse = useMemo(
    () => neededCopies({ traits, traitGroups, entities, placeholders: worldPlaceholders, placeholderGroups }),
    [traits, traitGroups, entities, worldPlaceholders, placeholderGroups],
  );

  // The current editor state as a canonical world payload; the one source consumers serialize/save/export from.
  const getWorldData = useCallback(() => buildWorldData(slices), [slices]);

  // Every reader takes one list: the world's shared placeholders, then each entity's own in tree order,
  // then each book's. Kept by identity while no placeholder object changed, so a keystroke in an entity's
  // description does not rebuild every chip field's vocabulary.
  const lists = useMemo(
    () => ({ placeholders: worldPlaceholders, entities, entityGroups, items, dictionaries, placeholderGroups }),
    [worldPlaceholders, entities, entityGroups, items, dictionaries, placeholderGroups],
  );
  const combined = useMemo(() => allPlaceholders(lists), [lists]);
  const combinedRef = useRef(combined);
  if (!sameElements(combinedRef.current, combined)) combinedRef.current = combined;
  const placeholders = combinedRef.current;
  // Who owns each scoped placeholder, kept by identity while no owner or name changed, for the same reason.
  const owners = useMemo(() => placeholderOwners(lists), [lists]);
  const ownersRef = useRef(owners);
  if (!sameOwners(ownersRef.current, owners)) ownersRef.current = owners;
  const placeholderOwnerIndex = ownersRef.current;

  // The committed state, which every action reads at call time so it keeps one identity.
  const committed = { stats, statGroups, entities, entityGroups, items, itemGroups, effects, effectGroups, skills, skillGroups, currencies, traits, traitGroups, locations, bodies, placeholders, worldOverview, worldId, savedWorld, worldStored, loadsShown, getWorldData };
  const latest = useRef(committed);
  useLayoutEffect(() => { latest.current = committed; });

  // The home is decided once, purely; the append itself is a functional update on that one slice, so a
  // burst of creates (an import absorbing several placeholders) never reads a stale world.
  const addPlaceholder = useCallback((newPlaceholder: Placeholder, home?: PlaceholderHome) => {
    const target = placeholderHomeFor(latest.current.getWorldData(), newPlaceholder, home);
    if (target.kind === 'world') {
      setWorldPlaceholders(prev => [...prev, newPlaceholder]);
      return;
    }
    const append = <T extends { id: string; placeholders?: Placeholder[] }>(prev: T[]) =>
      prev.map(o => (o.id === target.ownerId ? { ...o, placeholders: [...(o.placeholders ?? []), newPlaceholder] } : o));
    if (target.kind === 'entity') setEntities(append);
    else if (target.kind === 'item') setItems(append);
    else setDictionaries(append);
  }, [setDictionaries]);

  // A write to one placeholder goes to the list holding its id: every setter bails out when its list does not.
  const writeListHolding = useCallback((id: string, change: (list: Placeholder[]) => Placeholder[]) => {
    setWorldPlaceholders(prev => (prev.some(p => p.id === id) ? change(prev) : prev));
    setEntities(prev => mapListHolding(prev, id, change));
    setItems(prev => mapListHolding(prev, id, change));
    setDictionaries(prev => mapListHolding(prev, id, change));
  }, [setDictionaries]);

  // Renaming a value carries the trait pins written before value ids existed, so vocabulary cleanup is one
  // field edit rather than a hunt through every trait. A pin naming its value by id needs nothing.
  // Keyed to the placeholder wherever it lives, so a Copy's edit labels as the placeholder, not its owner.
  const updatePlaceholder = useMemo(() => keyedTo('placeholders', (updated: Placeholder) => {
    const before = latest.current.placeholders.find(p => p.id === updated.id);
    // An edit that drops a chip value releases what it pointed at — see the scoped store, whose generic
    // update path this replaces so the world's own pin sweep runs beside it.
    writeListHolding(updated.id, list => releasePlaceholderOwners(list.map(p => (p.id === updated.id ? updated : p))));
    if (!before) return;
    const renames = renamedPlaceholderValues(before.values ?? [], updated.values ?? []);
    if (renames.length) setTraits(prev => repinRenamedValues(prev, updated.id, renames));
  }), [keyedTo, writeListHolding]);

  const removePlaceholder = useCallback((id: string) => {
    writeListHolding(id, list => removePlaceholderCascade(list, id));
  }, [writeListHolding]);

  // Every list at once — a drop on the Placeholders tab that moves a record between owners. Only the
  // slices that changed are written.
  const setPlaceholderLists = useCallback((next: PlaceholderSlices) => {
    const world = latest.current.getWorldData();
    if (next.placeholders !== world.placeholders) setWorldPlaceholders(next.placeholders);
    if (next.entities !== world.entities) setEntities(next.entities);
    // The payload leaves an empty item list out, so the list compares by contents.
    setItems(prev => (sameElements(prev, next.items) ? prev : next.items));
    if (next.dictionaries !== world.dictionaries) setDictionaries(next.dictionaries);
    if (next.placeholderGroups && next.placeholderGroups !== world.placeholderGroups) setPlaceholderGroups(next.placeholderGroups);
  }, [setDictionaries]);

  const addPlaceholderGroup = useCallback((group: PlaceholderGroup) => {
    setPlaceholderGroups(prev => [...prev, group]);
  }, []);

  // A whole-list write (a drag, a promote) is scattered back to the lists that hold each id.
  const setPlaceholders = useCallback((action: SetStateAction<Placeholder[]>) => {
    const world = latest.current.getWorldData();
    const list = allPlaceholders(world);
    const next = typeof action === 'function' ? action(list) : action;
    if (next === list) return;
    setPlaceholderLists(scatterPlaceholders(world, next));
  }, [setPlaceholderLists]);

  // The world's placeholders as a scoped store, so the same editing widgets can be reused elsewhere
  // (the library editors) against an isolated store. The world's own update path replaces the generic
  // one so the editing widgets get the pin sweep too; a library item has no traits and needs none.
  // `placedIds` walks every chip-bearing field, so it is a thunk the placeholder tree calls on a drop
  // rather than a memo the whole world recomputes on every keystroke.
  const phStore = useMemo(
    () => ({
      placeholders, setPlaceholders, addPlaceholder, updatePlaceholder, removePlaceholder,
      placedIds: () => directChipTargets(chipBearingTexts(latest.current.getWorldData())),
      owners: placeholderOwnerIndex, lists, setLists: setPlaceholderLists, copiesInUse,
    }),
    [placeholders, setPlaceholders, addPlaceholder, updatePlaceholder, removePlaceholder, placeholderOwnerIndex, lists, setPlaceholderLists, copiesInUse],
  );

  // The document's placement letters, rewalked on every edit and kept by identity while nothing changed,
  // so a keystroke that adds no chip leaves every chip field's vocabulary alone.
  const placementLetters = useStablePlacementLetters(useMemo(
    () => worldPlacementLetters({ entities, entityGroups, items, locations, connections, traits, traitGroups, stats, statGroups, dictionaries, worldOverview, placeholders: worldPlaceholders }),
    [entities, entityGroups, items, locations, connections, traits, traitGroups, stats, statGroups, dictionaries, worldOverview, worldPlaceholders],
  ));

  // Per-keystroke and canonical: unedited records match by identity, and key order or emptied fields don't count.
  const isWorldDirty = useMemo(
    () => savedWorld !== null && !canonicalEqual(getWorldData(), savedWorld),
    [getWorldData, savedWorld],
  );
  // The crash screen sits above this provider and exports from here. A reader of the committed world, held
  // only while it has unsaved edits, so nothing is built per commit and nothing is copied. Never released on
  // unmount: the crash unmounts this provider, and the screen reads the reference afterward.
  useEffect(() => {
    const reader = isWorldDirty ? () => ({ id: worldId ?? '', version: APP_VERSION, ...getWorldData() }) : null;
    // An unread marker blocks with no reason shown: the screen then offers only Reload.
    const reason = supporterCopy === undefined ? null : supporterCopyBlock({ supporterCopy }, 'crashExport');
    holdUnsavedWorld(reader, supporterCopy === undefined || reason ? { reason } : null);
  }, [isWorldDirty, worldId, getWorldData, supporterCopy]);
  // DEV: names what `isWorldDirty` is reacting to.
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    return registerDevHook('dirtyDiff', () => (savedWorld ? dirtyDiff(savedWorld, getWorldData()) : []));
  }, [savedWorld, getWorldData]);

  /**
   * Drop every pending edit and restore the last saved (or freshly loaded) world.
   *
   * The editor's managers write straight through to this store as you type, so "exit without saving" has
   * nothing of its own to roll back — the only record of the pre-edit world is `savedWorld`, and reloading
   * from it is the revert. `loadWorldData` re-baselines, so `isWorldDirty` clears as a side effect.
   */
  const discardChanges = useCallback(() => {
    const { savedWorld, worldId, worldStored } = latest.current;
    // No baseline means nothing has been loaded yet; there is no state worth restoring.
    if (!savedWorld) return;
    // The baseline is current, so the migration steps for older versions don't run on it.
    loadWorldData({ ...savedWorld, id: worldId ?? '', version: APP_VERSION }, false, { stored: worldStored, answers: false, rollback: true });
  }, [loadWorldData]);

  // Persist the current world and re-baseline so isWorldDirty clears. Edited copies of owned library items
  // go to the library only after the world is stored, so a failed save changes neither. The stamps they
  // produce go into the stored world and onto the live copies, so each holds the revision it wrote. Here
  // rather than in the editor, so every world save writes back, whichever surface asked for it.
  const writeWorld = useCallback(async (markSaved: boolean): Promise<SaveResult> => {
    const { worldId, worldOverview, placeholders, locations } = latest.current;
    const data = latest.current.getWorldData();
    const placeSavedMarker = markSaved ? beginHistorySave() : () => {};
    // A write heard while this one runs may have landed after it, so only the ones heard before count as answered.
    const heardBefore = elsewhere.current.heard;
    try {
      // The marker of the world this save started with; an unread one would drop every owned write.
      const pending = markerFetch.current;
      const ownRead = !worldId ? null : pending?.worldId === worldId ? pending.read : readSupporterCopy(worldId);
      const markerAtSave = await ownRead;
      const writeBack = await planOwnedWriteBack({
        worldId: worldId ?? '',
        entities: data.entities, dictionaries: data.dictionaries, placeholders, placeholderGroups: data.placeholderGroups, locations,
        traits: data.traits, traitGroups: data.traitGroups ?? [], stats: data.stats, statGroups: data.statGroups ?? [],
        items: data.items ?? [], options: data.options ?? [],
        vrmStore: worldOverview.vrmStore,
        mediaList: worldOverview.mediaList,
        supporterCopy: markerAtSave,
      });
      const stamped = (stamps: LinkStamp[]) => (stamps.length
        ? { ...data, entities: stampLinks(data.entities, stamps), dictionaries: stampLinks(data.dictionaries, stamps) }
        : data);
      const editedAt = new Date().toISOString();
      const store = (world: typeof data) => WorldStorageService.storeWorld({
        id: worldId ?? '',
        name: worldOverview.name,
        description: worldOverview.description,
        author: worldOverview.author,
        thumbnail: coverData(worldOverview),
        // A save means the local copy was edited; flag it dirty and stamp the edit time (sourceId and
        // other sticky fields are preserved by storeWorld).
        dirty: true,
        editedAt,
        data: { version: APP_VERSION, ...world },
      });
      // Stamps are stored only after their writes land; a stamp ahead of its item pulls the old item over the copy.
      await store(data);
      const written = await writeBack();
      const world = stamped(written);
      if (written.length) await store(world);
      // The world open now is another one, so none of this save's state is its state.
      if (elsewhere.current.worldId !== worldId) return { ok: true };
      if (written.length) {
        // Stamps are not edits. The flag goes only on a write that changes a slice, so none waits for a later one.
        const live = latest.current.getWorldData();
        if (stampLinks(live.entities, written) !== live.entities || stampLinks(live.dictionaries, written) !== live.dictionaries) {
          writeIntent.current.stamp = true;
        }
        setEntities((prev) => stampLinks(prev, written));
        setDictionaries((prev) => stampLinks(prev, written));
      }
      placeSavedMarker();
      setSavedWorld(world);
      setWorldStored(true);
      // A discard before the commit rolls back to this save, not the one before it.
      latest.current = { ...latest.current, savedWorld: world, worldStored: true };
      // Only a save by hand is Keep Mine (Q35).
      if (markSaved) settleElsewhere(heardBefore);
      return { ok: true };
    } catch (error) {
      console.error('Error saving world:', error);
      return { ok: false, error, world: { id: worldId ?? '', version: APP_VERSION, ...data } };
    }
  }, [setDictionaries, writeIntent, beginHistorySave, settleElsewhere]);
  // One write at a time, in the order asked, so an older world never lands over a newer one.
  const saveQueue = useRef<Promise<unknown>>(Promise.resolve());
  /** `markSaved` false is an autosave: it leaves History's Saved marker and its Steps alone. */
  const saveWorld = useCallback((options: { markSaved?: boolean } = {}): Promise<SaveResult> => {
    const run = saveQueue.current.then(() => writeWorld(options.markSaved ?? true));
    // A save that throws still frees the queue for the next one.
    saveQueue.current = run.catch(() => undefined);
    return run;
  }, [writeWorld]);
  /**
   * Replace the open world with its stored copy, through the same load that opens it. Runs after any queued
   * save, so that save's baseline never lands over the copy. Answers the other tabs' writes heard before the read.
   */
  const reloadWorld = useCallback((): Promise<boolean> => {
    const run = saveQueue.current.then(async () => {
      const { worldId } = latest.current;
      if (!worldId) return false;
      const heardBefore = elsewhere.current.heard;
      const world = await WorldStorageService.getWorldData(worldId) as World;
      loadWorldData(world, false, { stored: true, answers: false });
      settleElsewhere(heardBefore);
      return true;
    });
    saveQueue.current = run.catch(() => undefined);
    return run;
  }, [loadWorldData, settleElsewhere]);
  /** Keep Mine: this copy stands, and the next save overwrites the other tabs' writes. */
  const keepWorldCopy = useCallback(() => settleElsewhere(elsewhere.current.heard), [settleElsewhere]);

  useEffect(() => {
    WorldStorageService.initialize();
    loadWorldMetadata();
  }, [loadWorldMetadata]);

  // One identity for the provider's life, so a component that only writes never re-renders on an edit.
  const actions = useMemo(() => ({
    /** The committed world, read at call time, for a caller that must not re-render on every edit. */
    readWorldData: () => latest.current.getWorldData(),
    /** Whether a load or rollback was called that React has not shown yet. A write made now would land on top of it. */
    isLoadPending: () => loadsCalled.current !== latest.current.loadsShown,
    /** The open world's id and its last loaded or saved state, current before the next render. */
    readSavedWorld: () => ({ worldId: latest.current.worldId, data: latest.current.savedWorld }),
    updateWorldOverview, addMedia, renameMedia, removeMedia, loadWorldMetadata,
    addStat, updateStat, removeStat,
    addStatGroup, updateStatGroup, removeStatGroup,
    addLocation, updateLocation, removeLocation,
    addConnection, updateConnection, removeConnection,
    addEntity, updateEntity, editEntity, removeEntity,
    addEntityGroup, updateEntityGroup, removeEntityGroup,
    addTrait, updateTrait, removeTrait,
    addTraitGroup, updateTraitGroup, removeTraitGroup, retargetConditions,
    addDictionary, updateDictionary, removeDictionary,
    addDictionaryEntry, updateDictionaryEntry, removeDictionaryEntry,
    addPlaceholder, updatePlaceholder, removePlaceholder,
    addPlaceholderGroup, updatePlaceholderGroup, setPlaceholderGroups,
    setStats, setStatGroups, setLocations, setConnections, setEntities, setEntityGroups, setTraits, setTraitGroups, setStatUpdates,
    setDictionaries, setWorldPlaceholders, setWorldScripts, updateWorldScript, setWorldTools, updateWorldTool,
    setItems, updateItem, removeItem, setItemGroups, addItemGroup, updateItemGroup, removeItemGroup, setSlots, updateSlot, removeSlot, setBodies, removeBody, setPlacements, setCurrencies, updateCurrency, removeCurrency,
    setEffects, updateEffect, removeEffect, setEffectGroups, addEffectGroup, updateEffectGroup, removeEffectGroup,
    setSkills, updateSkill, removeSkill, setSkillGroups, addSkillGroup, updateSkillGroup, removeSkillGroup,
    setWorldOptions, updateOption: updateWorldOption,
    loadWorldData, setWorldId, saveWorld, discardChanges, setOwnedLibraryIds, reloadWorld, keepWorldCopy,
  }), [
    updateWorldOverview, addMedia, renameMedia, removeMedia, loadWorldMetadata,
    addStat, updateStat, removeStat,
    addStatGroup, updateStatGroup, removeStatGroup,
    addLocation, updateLocation, removeLocation,
    addConnection, updateConnection, removeConnection,
    addEntity, updateEntity, editEntity, removeEntity,
    addEntityGroup, updateEntityGroup, removeEntityGroup,
    addTrait, updateTrait, removeTrait,
    addTraitGroup, updateTraitGroup, removeTraitGroup, retargetConditions,
    addDictionary, updateDictionary, removeDictionary,
    addDictionaryEntry, updateDictionaryEntry, removeDictionaryEntry,
    addPlaceholder, updatePlaceholder, removePlaceholder,
    addPlaceholderGroup, updatePlaceholderGroup, updateWorldScript, updateWorldTool, updateItem, removeItem, addItemGroup, updateItemGroup, removeItemGroup, updateSlot, removeSlot, removeBody, updateCurrency, removeCurrency, updateEffect, removeEffect, addEffectGroup, updateEffectGroup, removeEffectGroup,
    updateSkill, removeSkill, addSkillGroup, updateSkillGroup, removeSkillGroup, updateWorldOption,
    setDictionaries, loadWorldData, saveWorld, discardChanges, setOwnedLibraryIds, reloadWorld, keepWorldCopy,
  ]);

  const worldLoaded = savedWorld !== null;
  const playWorld = useMemo(() => playStatWorld({ stats, statGroups, entities }), [stats, statGroups, entities]);
  const value = useMemo(() => ({
    ...actions,
    worldMetadata,
    worldOverview,
    stats,
    statGroups,
    locations,
    connections,
    entities,
    entityGroups,
    // The world as play reads it: the player's stats without Blueprints, and each entity's stats with its
    // links read through their Blueprints. The editor reads `stats` and `entities`.
    playStats: playWorld.stats,
    playEntities: playWorld.entities,
    traits,
    traitGroups,
    statUpdates,
    dictionaries,
    worldScripts,
    worldTools,
    items,
    itemGroups,
    slots,
    bodies,
    placements,
    currencies,
    effects,
    effectGroups,
    skills,
    skillGroups,
    options: worldOptions,
    // The combined view: shared placeholders, then every entity's and book's own.
    placeholders,
    worldPlaceholders,
    placeholderGroups,
    getWorldData,
    worldId,
    // The open world's Supporter Copy marker; undefined until read.
    supporterCopy,
    // True once loadWorldData has run. A world file may have no id, so worldId can't signal this.
    worldLoaded,
    worldLoad,
    isWorldDirty,
    // True once the world on screen has a copy in world storage: loaded from there, or saved.
    isWorldStored: worldStored,
    // Another tab saved or deleted the open world, and this copy has not answered it.
    worldChangedElsewhere,
    // The scoped dictionary store, forwarded so the provider can bind the editing widgets to the world's books.
    dictStore,
    // Likewise for placeholders, so the same editing widgets bind to the world's placeholders.
    phStore,
    // Placement id → letter for every Unique chip in the world, for the surfaces that print a name as text.
    placementLetters,
    // Placeholder id → the entity, item or book that owns it, for the surfaces that read a chip as `Molly › Eyes`.
    placeholderOwners: placeholderOwnerIndex,
  }), [
    actions, worldMetadata, worldOverview, stats, statGroups, locations, connections, entities, entityGroups, playWorld, traits, traitGroups,
    statUpdates, dictionaries, worldScripts, worldTools, items, itemGroups, slots, bodies, placements, currencies, effects, effectGroups, skills, skillGroups, worldOptions, placeholders, worldPlaceholders, placeholderGroups, getWorldData, worldId, supporterCopy, worldLoaded, worldLoad,
    isWorldDirty, worldStored, worldChangedElsewhere, dictStore, phStore, placementLetters, placeholderOwnerIndex,
  ]);

  return { value, actions, history };
}

type GameDataContextValue = ReturnType<typeof useProvideGameData>['value'];
/** The data context's actions: every one keeps its identity while the world changes. */
export type GameDataActions = ReturnType<typeof useProvideGameData>['actions'];

const GameDataContext = createContext<GameDataContextValue | null>(null);
const GameDataActionsContext = createContext<GameDataActions | null>(null);

/** Access the editor's world-definition store (overview, stats, locations, entities, traits, trait groups,
 *  stat updates, dictionary) plus their CRUD callbacks, load/save, and the `isWorldDirty` flag. Throws
 *  if called outside a `GameDataProvider`. */
// eslint-disable-next-line react-refresh/only-export-components -- the hook ships beside its provider
export const useGameData = () => {
  const context = useContext(GameDataContext);
  if (!context) {
    throw new Error('useGameData must be used within a GameDataProvider');
  }
  return context;
};

/** The same store, or null outside a `GameDataProvider` — for a widget the library's editors mount with
 *  no world behind it. */
// eslint-disable-next-line react-refresh/only-export-components -- the hook ships beside its provider
export const useGameDataOptional = () => useContext(GameDataContext);

/** Only the store's actions. A component that reads nothing else does not re-render when the world changes.
 *  Throws if called outside a `GameDataProvider`. */
// eslint-disable-next-line react-refresh/only-export-components -- the hook ships beside its provider
export const useGameDataActions = (): GameDataActions => {
  const actions = useContext(GameDataActionsContext);
  if (!actions) throw new Error('useGameDataActions must be used within a GameDataProvider');
  return actions;
};

/** Hides the loaded world from everything under it: optional reads get null, required reads throw, chips
 *  letter from nothing, a rename asks no offer, and a code card has no Open or Find All Uses. A library editor
 *  wraps its body in it and provides its own stores inside. */
export const NoWorld = ({ children }: { children: ReactNode }) => (
  <GameDataContext.Provider value={null}>
    <GameDataActionsContext.Provider value={null}>
      <WorldHistoryContext.Provider value={null}>
        <GestureGroupContext.Provider value={null}>
          <DictionaryStoreProvider value={null}>
            <PlaceholderStoreProvider value={null}>
              <PlacementLettersProvider letters={EMPTY_LETTERS}>
                <CodeRenameContext.Provider value={null}>
                  <CodeCardNavigationContext.Provider value={null}>{children}</CodeCardNavigationContext.Provider>
                </CodeRenameContext.Provider>
              </PlacementLettersProvider>
            </PlaceholderStoreProvider>
          </DictionaryStoreProvider>
        </GestureGroupContext.Provider>
      </WorldHistoryContext.Provider>
    </GameDataActionsContext.Provider>
  </GameDataContext.Provider>
);

/** Provides the world-editor data store (see `useGameData`); on mount it initializes storage and loads
 *  the world-metadata list. */
export const GameDataProvider = ({ children }: { children: ReactNode }) => {
  const { value, actions, history } = useProvideGameData();
  // A drag on a slider or color picker is one Step, once a world is open.
  const gestures = useMemo<GestureGroups>(
    () => ({ begin: () => history.beginGroup(), end: () => { void history.endGroup(); } }),
    [history],
  );

  return (
    <GameDataContext.Provider value={value}>
      <GameDataActionsContext.Provider value={actions}>
        <WorldHistoryContext.Provider value={history}>
          <GestureGroupContext.Provider value={value.worldLoaded ? gestures : null}>
            <DictionaryStoreProvider value={value.dictStore}>
              <PlaceholderStoreProvider value={value.phStore}>
                <PlacementLettersProvider letters={value.placementLetters}>
                  {children}
                </PlacementLettersProvider>
              </PlaceholderStoreProvider>
            </DictionaryStoreProvider>
          </GestureGroupContext.Provider>
        </WorldHistoryContext.Provider>
      </GameDataActionsContext.Provider>
    </GameDataContext.Provider>
  );
};
