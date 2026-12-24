import { randomUUID } from '@/lib/uuid';
import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useGameData } from '@/contexts/GameDataContext';
import { usePlaceholderSession } from '@/contexts/PlaceholderSessionContext';
import { getDevRoute } from '@/lib/devRouter';
import { DEV_MISSING_PICK } from '@/lib/dev/devAvatars';
import { useLingeringMount } from '@/lib/useLingeringMount';
import { useMountedRef } from '@/lib/useMountedRef';
import { useResolvedAuthoredWorld } from '@/lib/useResolvedWorld';
import { inAuthoredOrder, isHidden, traitOrderIndex } from '@/lib/traitEffects';
import { ownerPins, inPlayOwners, pinBlueprintsOf, playedEntityId } from '@/lib/ownedTraitsInPlay';
import { cascadeOffInput, startingTraitState, type TraitWorld } from '@/lib/traitRuntime';
import { offStatsOf, statGateHolders } from '@/lib/inPlayGates';
import { playStatWorld } from '@/lib/statLinks';
import { startRead } from '@/lib/openings';
import { seedWorldEntityStats } from '@/lib/entityStatSeed';
import { toastError } from '@/lib/linkToast';
import CharacterCustomization from './CharacterCustomization';
import { seededCharacterData } from '@/lib/legacyVrm';
import EnterWorldWorkspace from './EnterWorldWorkspace';
import { startingLocations } from '@/lib/startingLocation';
import {
  gateTrees, gateStates, gateTreeOf, settle, shownRefs, switchTrait, type GateTraitRef, type SettleResult,
} from '@/lib/traitGates';
import { playedEntityIds, scoped, type OwnerId } from '@/lib/scope';
import { checkedAvatarLock } from '@/lib/customizationLock';
import type { TraitCascade } from '@/components/game/SetupTraitList';
import { cascadeReason, type CascadeReason } from '@/lib/cascadeReason';
import { buildInitialSelection, finalizeSelection, shouldShowDictionaryChoices } from '@/lib/dictionarySelection';
import { libraryLines } from '@/lib/librarySources';
import { followedLibraryId } from '@/lib/publishLinks';
import {
  applyPreset, castOwnedTraits, emptyEntryDraft, entryGateInput, entryOpenStartIds, entryStartId, entryTrees, firstEntryDraft, libraryCastIds, matchPreset, presetRowRef, rekeyOwnedPicks,
  withLibraryDefaults, withLocationPick, withPersonaChoice, withSettledEntry, type EntryDraft, type EntryTraitWorld, type PresetPlaces,
} from '@/lib/entryDraft';
import { presetRowTrait, presetTraitTrees } from '@/lib/presetCheck';
import { isPreset, shownOptions } from '@/lib/worldOptions';
import { bindLibraryEntity, blueprintBindWorld } from '@/lib/blueprintTravel';
import { playLibraryStats } from '@/lib/portableStats';
import { hasWorldAdditionDefaults, restoreWorldAdditionDefaults, saveWorldAdditionDefaults } from '@/lib/worldAdditionDefaults';
import {
  hasPersonaChoice, offeredStartLocations, personaStartLocation, preselectPersona, readWorldPersona,
  rememberWorldPersona, withoutPersona, worldStartPersona, type PersonaPickContext,
} from '@/lib/personaPick';
import { personaOption, withPersonaEntry } from '@/lib/persona';
import type { NewGamePicks } from '@/lib/newGamePicks';
import type { PersonaPick } from '@/lib/persona';
import { customPersonaEntity } from '@/lib/blueprints';
import type { PersonaOption } from '@/components/game/PersonaPicker';
import DictionaryStorageService from '../services/DictionaryStorageService';
import EntityStorageService from '../services/EntityStorageService';
import ModelStorageService from '../services/ModelStorageService';
import { LibraryRecordNotFoundError } from '../services/LibraryStore';
import type { WorldRecord } from '@/components/WorldDetails';
import ReadmeModal from '@/components/game/ReadmeModal';
import { readUserDefaultAvatar, setUserDefaultAvatar } from '@/lib/defaultAvatar';
import { supporterCopyBlock } from '@/lib/supporterCopy';
import { OpenWorldIdProvider } from '@/lib/useSupporterCopyBlock';
import {
  buildEnterFlow, entryAvatarInUse, entryVrmPick, navigableSteps, type EntryVrmInput, type EnterMode, type EnterStep, type NavigableStep,
} from '@/lib/enterFlow';
import type {
  Dictionary, DictionaryMetadata, Entity, EntityMetadata, OwnedTraitPicks, PersonaRef, PresetWorldOption, VrmPick, WorldOptionValueOf,
} from '@/types';

export type StartGame = (picks: NewGamePicks) => void;

/**
 * Where Character Customization shows. While `showing` is false the frame may keep it mounted to animate out.
 * `onBack` is its back step; `onLeave` ends it outright, for a frame that is left another way.
 */
export type AvatarFrame = ComponentType<{ showing: boolean; onBack: () => void; onLeave: () => void; children: ReactNode }>;

/** Shows Character Customization in place, with nothing around it. */
const InPlace: AvatarFrame = ({ showing, children }) => (showing ? children : null);

export interface EnterWorldFlowHandle {
  /** Opens the first entry step for the selected world, on its remembered and default choices. */
  start: () => void;
  /** Starts the selected world on its authored defaults, past every setup step. */
  quickStart: () => void;
}

interface EnterWorldFlowProps {
  world: WorldRecord | null;
  /** The local entity and dictionary libraries, as metadata. */
  libraryEntities: EntityMetadata[];
  libraryDictionaries: DictionaryMetadata[];
  signedInId: string | undefined;
  /** The global default persona: a library entity id. */
  defaultPersona: string | undefined;
  showReadme: (worldId: string) => boolean;
  setShowReadme: (worldId: string, show: boolean) => void;
  /** Held by the host. The Avatar step waits while the Introduction is open. */
  introOpen: boolean;
  setIntroOpen: (open: boolean) => void;
  avatarOpen: boolean;
  setAvatarOpen: (open: boolean) => void;
  /** Character Customization is open for an avatar request: Finalize stores the default avatar and starts nothing. */
  avatarRequested?: boolean;
  onAvatarRequestEnd?: () => void;
  /** Where Character Customization shows. In place by default. */
  AvatarFrame?: AvatarFrame;
  onStartGame: StartGame;
  /** Whether an entry or an avatar request is under way. */
  onRunningChange?: (running: boolean) => void;
}

/**
 * Enter World, from the first setup step to the game's start. It owns the visit's draft, so a pick in
 * the setup dialog renders this flow and not the menu behind it.
 */
const EnterWorldFlow = forwardRef<EnterWorldFlowHandle, EnterWorldFlowProps>(function EnterWorldFlow({
  world: selectedWorld, libraryEntities: entities, libraryDictionaries: dictionaries, signedInId, defaultPersona,
  showReadme, setShowReadme, introOpen: showIntroReadme, setIntroOpen: setShowIntroReadme,
  avatarOpen: showCharacterCustomization, setAvatarOpen: setShowCharacterCustomization, avatarRequested = false,
  onAvatarRequestEnd, AvatarFrame = InPlace, onStartGame, onRunningChange,
}, ref) {
  const { t, i18n } = useTranslation('game');
  const isMountedRef = useMountedRef();
  const {
    traits: rawTraits, traitGroups: rawTraitGroups, stats: rawStats, statGroups: rawStatGroups, locations: rawLocations, placeholders,
    dictionaries: worldBooks, entities: worldEntities, worldPlaceholders, placeholderGroups, worldOverview, items: worldItems, placements: worldPlacements,
    slots: worldSlots, bodies: worldBodies, options: worldOptions, connections: worldConnections,
  } = useGameData();
  const { beginSession, endSession, rolls } = usePlaceholderSession();
  const setupOptions = useMemo(() => shownOptions(worldOptions), [worldOptions]);

  const [showSetupWorkspace, setShowSetupWorkspace] = useState(false);
  // The workspace stays mounted for one exit animation after it closes, so the dialog can fade out.
  const workspaceMounted = useLingeringMount(showSetupWorkspace, 250);
  // Set only when the Introduction has no setup screen behind it: the traits to start with once the
  // player closes it. A world with nothing to choose would otherwise flash the overlay and enter anyway.
  const [enterAfterIntro, setEnterAfterIntro] = useState<EntryDraft | null>(null);
  const [entryDraft, setEntryDraft] = useState<EntryDraft>(emptyEntryDraft);
  const {
    traitIds: selectedTraits, ownedTraitIds: ownedTraitPicks, persona: draftPersona,
  } = entryDraft;
  const [resolvingEntry, setResolvingEntry] = useState(false);
  // A Quick Start reading its persona, until the game starts or the read fails.
  const [quickStarting, setQuickStarting] = useState(false);
  const entryRequest = useRef<object | null>(null);
  const entryStarted = useRef(false);
  const cancelEntryResolution = () => {
    entryRequest.current = null;
    setResolvingEntry(false);
  };
  const updateDraft = <K extends keyof EntryDraft>(key: K, value: React.SetStateAction<EntryDraft[K]>) => {
    cancelEntryResolution();
    setEntryDraft(prev => ({ ...prev, [key]: typeof value === 'function' ? value(prev[key]) : value }));
  };
  const reviseDraft = (revise: (draft: EntryDraft) => EntryDraft) => {
    cancelEntryResolution();
    setEntryDraft(revise);
  };
  useEffect(() => () => { entryRequest.current = null; }, []);
  // Finalized dictionaries for normal entry; null keeps Quick Start and saves on authored defaults.
  const [selectedDictionaries, setSelectedDictionaries] = useState<Dictionary[] | null>(null);
  // Independent entity copies finalized for normal entry; null means this path did not configure entities.
  const [selectedCharacters, setSelectedCharacters] = useState<Entity[] | null>(null);
  const [selectedPersona, setSelectedPersona] = useState<PersonaPick>({ ref: { source: 'none' } });
  // The cast's owned picks as the game starts with them, keyed by the added characters' copy ids.
  const [selectedCastPicks, setSelectedCastPicks] = useState<OwnedTraitPicks>({});
  // The Avatar the step opens on: User's Default offers the picker, any other pick shows as set.
  const [selectedVrm, setSelectedVrm] = useState<VrmPick>();
  // The Avatar library's ids, so a library with none skips the Avatar step. Absent while the first read runs.
  const [libraryIds, setLibraryIds] = useState<ReadonlySet<string>>();
  // Reads the library afresh, as the player may have changed it since the menu opened.
  // A failed read leaves it absent, which counts as showing.
  const readLibraryIds = async (): Promise<ReadonlySet<string> | undefined> => {
    const models = await ModelStorageService.getModelMetadata().catch(() => undefined);
    if (!models) return undefined;
    const ids = new Set(models.map((m) => m.id));
    if (isMountedRef.current) setLibraryIds(ids);
    return ids;
  };
  useEffect(() => { void readLibraryIds(); }, []); // eslint-disable-line react-hooks/exhaustive-deps -- reads the library once on mount

  // The raw world's traits, whose names carried requirements were stored under and bind to, and its blueprints.
  const rawTraitWorld = useMemo(
    () => ({
      traits: rawTraits, traitGroups: rawTraitGroups, entities: worldEntities, stats: rawStats, statGroups: rawStatGroups,
      items: worldItems, options: worldOptions,
      ...blueprintBindWorld({ placeholders: worldPlaceholders, placeholderGroups }),
    }),
    [rawTraits, rawTraitGroups, worldEntities, rawStats, rawStatGroups, worldItems, worldOptions, worldPlaceholders, placeholderGroups],
  );
  // The library entities in the cast, loaded in full on pick so their owned traits join the tree.
  const [libraryCastData, setLibraryCastData] = useState<ReadonlyMap<string, Entity>>(() => new Map());
  const castIds = libraryCastIds(entryDraft);
  const castKey = castIds.join('|');
  useEffect(() => {
    const missing = castKey.split('|').filter((id) => id && !libraryCastData.has(id));
    if (!missing.length) return;
    let cancelled = false;
    void Promise.all(missing.map((id) => EntityStorageService.getEntityData(id).catch(() => null))).then((loaded) => {
      if (cancelled || !isMountedRef.current) return;
      setLibraryCastData((prev) => new Map([...prev, ...loaded.flatMap((e) => (e ? [[e.id, e] as const] : []))]));
    });
    return () => { cancelled = true; };
  }, [castKey, libraryCastData, isMountedRef]);
  // The persona's Avatar pick. A library persona reads its pick from the loaded record.
  const entryInput = (persona: PersonaRef, libraryPersona?: Entity, ids = libraryIds): EntryVrmInput => ({
    persona,
    libraryPersona: libraryPersona ?? (persona.source === 'library' ? libraryCastData.get(persona.entityId) : undefined),
    entities: worldEntities,
    overview: worldOverview,
    libraryIds: ids,
  });
  const entryVrm = (persona: PersonaRef, libraryPersona?: Entity, ids = libraryIds) => entryVrmPick(entryInput(persona, libraryPersona, ids));
  const showsDraftVrm = !!entryVrm(draftPersona);
  const libraryCast = useMemo(
    () => castKey.split('|').flatMap((id) => libraryCastData.get(id) ?? [])
      .map((e) => bindLibraryEntity(e, rawTraitWorld)),
    [castKey, libraryCastData, rawTraitWorld],
  );
  const deviceDefault = useMemo(readUserDefaultAvatar, []);
  const ownerAvatarInUse = (ownerId: string | null) =>
    entryAvatarInUse(ownerId, { ...entryInput(draftPersona), libraryCast, deviceDefault });
  // The authored world, which defaults and open starts read.
  const rawEntryWorld = useMemo<EntryTraitWorld>(
    () => ({
      traits: rawTraits, traitGroups: rawTraitGroups, entities: worldEntities, library: libraryCast, stats: rawStats, statGroups: rawStatGroups,
      items: worldItems, placements: worldPlacements, slots: worldSlots, bodies: worldBodies, locations: rawLocations,
      connections: worldConnections, options: worldOptions, worldOverview,
    }),
    [rawTraits, rawTraitGroups, worldEntities, libraryCast, rawStats, rawStatGroups, worldItems, worldPlacements, worldSlots, worldBodies, rawLocations, worldConnections, worldOptions, worldOverview],
  );
  // The start the screen shows selected and the game gets: a closed pick reads as Random until it opens (Q10).
  const shownStartId = useMemo(() => entryStartId(rawEntryWorld, entryDraft), [rawEntryWorld, entryDraft]);
  // A pick that closes must not take the Starting Location category with it: once kept, it stays for the visit (D8).
  const [startCategory, setStartCategory] = useState({ listed: false, kept: false });
  // The pins the *draft* selection would impose: the traits ticked so far, the starting location picked, and
  // the bands the starting stats fall in once those traits have applied — so these screens resolve the way
  // the game will open, and a pinned name changes the moment its source is picked. Pins mask the roll
  // rather than replacing it, so unticking the trait brings the rolled value back.
  const draftPins = useMemo(() => {
    const chosen = inAuthoredOrder(
      rawTraits.filter((t) => selectedTraits.includes(t.id)), traitOrderIndex(rawTraits, rawTraitGroups),
    );
    const world = { traits: rawTraits, traitGroups: rawTraitGroups, entities: worldEntities };
    // The persona's linked stat traits apply after the world picks, as the game's seed does.
    const seeded = seedWorldEntityStats({ stats: rawStats, statGroups: rawStatGroups, entities: [...worldEntities, ...libraryCast] });
    const gate = entryGateInput(rawEntryWorld, {
      traitIds: selectedTraits, ownedTraitIds: ownedTraitPicks, persona: draftPersona, optionValues: entryDraft.optionValues,
    });
    const traitWorld: TraitWorld = {
      traits: rawTraits, groups: rawTraitGroups, entities: worldEntities, persona: draftPersona,
      ...(gate.itemInstances && { items: worldItems, itemInstances: gate.itemInstances }),
      options: worldOptions, ...(entryDraft.optionValues && { optionValues: entryDraft.optionValues }),
      ...startRead(null, worldOverview),
      ...inPlayOwners(world, draftPersona, libraryCast),
    };
    const starting = startingTraitState(rawStats, chosen, traitWorld, ownedTraitPicks, seeded).state;
    // A stat whose Enabled gate fails at the start pins no band, as at the opening.
    const held = playStatWorld({ stats: rawStats, statGroups: rawStatGroups, entities: [...worldEntities, ...libraryCast] });
    const statGatesOff = offStatsOf(statGateHolders(held.stats, held.entities), gate);
    return ownerPins({
      world,
      persona: draftPersona,
      library: libraryCast,
      globalTraits: chosen,
      owned: ownedTraitPicks,
      sharedPlaceholders: worldPlaceholders,
      entityStats: starting.entityStats,
      blueprints: pinBlueprintsOf({ stats: rawStats, statGroups: rawStatGroups, placeholders: worldPlaceholders, placeholderGroups }),
      optionStats: { options: worldOptions, optionValues: entryDraft.optionValues },
      statGatesOff,
    }, {
      location: rawLocations.find((l) => l.id === shownStartId),
      stats: starting.stats,
      placeholders,
      rolls,
    });
  }, [
    selectedTraits, ownedTraitPicks, draftPersona, shownStartId, rawEntryWorld, worldItems, rawTraits, rawTraitGroups, worldEntities,
    worldPlaceholders, rawStats, rawStatGroups, rawLocations, placeholders, rolls, libraryCast, placeholderGroups, worldOptions,
    entryDraft.optionValues, worldOverview,
  ]);
  const {
    traits, traitGroups, locations, entities: resolvedWorldEntities, resolvePH, resolveTraitText, resolveEntityText,
  } = useResolvedAuthoredWorld(draftPins);

  // The starting selection's gates, and the banner naming what the last change turned off.
  const [traitCascade, setTraitCascade] = useState<TraitCascade | null>(null);
  // Every owner in the cast, in resolved text: the player, the world's entities, and the library entities.
  const entryWorld = useMemo<EntryTraitWorld>(
    () => ({ ...rawEntryWorld, traits, traitGroups, entities: resolvedWorldEntities }),
    [rawEntryWorld, traits, traitGroups, resolvedWorldEntities],
  );
  // A library entity that joins the cast starts on its own defaults.
  useEffect(() => {
    setEntryDraft((draft) => withLibraryDefaults(draft, entryWorld));
  }, [entryWorld]);
  const castTrees = useMemo(() => entryTrees(entryWorld, entryDraft.persona), [entryWorld, entryDraft.persona]);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- i18n.language is the trigger for the clauses' words, not an input
  const traitGates = useMemo(() => gateStates(entryGateInput(entryWorld, entryDraft), 'ui'), [entryWorld, entryDraft, i18n.language]);
  // A cast entity's trait carries its owner's name; a global trait, and the played persona's, read bare.
  const traitName = (ownerId: OwnerId, traitId: string) => {
    const owner = gateTreeOf(castTrees, ownerId);
    const name = owner?.traits.find((t) => t.id === traitId)?.name ?? traitId;
    return owner && ownerId !== null && ownerId !== playedEntityId(entryDraft.persona) ? `${owner.name}: ${name}` : name;
  };
  // Every scope's picks: the global picks, and each entity's by its id.
  const entrySelectedTraits = useMemo(
    () => scoped(entryDraft.traitIds, entryDraft.ownedTraitIds),
    [entryDraft.traitIds, entryDraft.ownedTraitIds],
  );
  // The checked traits the Avatar step locks sliders and colors for.
  const avatarLock = useMemo(() => checkedAvatarLock({
    trees: castTrees,
    played: playedEntityIds(entryDraft.persona, resolvedWorldEntities),
    globalIds: entryDraft.traitIds,
    ownedIds: entryDraft.ownedTraitIds,
    inOrder: (checked) => inAuthoredOrder(checked, traitOrderIndex(rawTraits, rawTraitGroups)),
  }), [castTrees, entryDraft.persona, entryDraft.traitIds, entryDraft.ownedTraitIds, resolvedWorldEntities, rawTraits, rawTraitGroups]);
  const cascadeFrom = (result: Pick<SettleResult, 'turnedOff'>, because: CascadeReason): TraitCascade | null => {
    const names = shownRefs(castTrees, result.turnedOff).map((ref) => traitName(ref.ownerId, ref.traitId));
    return names.length ? { off: names, because } : null;
  };

  // Toggle an owner's trait in the starting selection; a cascade shows in the banner.
  const handleTraitSelection = (traitId: string, ownerId: OwnerId) => {
    const result = switchTrait(entryGateInput(entryWorld, entryDraft), ownerId, traitId, cascadeOffInput(entryDraft.cascadeOffTraitIds));
    if (!result) return;
    reviseDraft((draft) => withSettledEntry(draft, result, entryWorld));
    setTraitCascade(cascadeFrom(result, { kind: 'name', name: traitName(ownerId, traitId) }));
  };

  // A persona pick can open or close "playing as" gates, so the traits settle against the new persona.
  const handlePersonaChange = (ref: PersonaRef) => {
    const next = withPersonaChoice(entryDraft, entryWorld, ref, presetPlaces);
    // A pick the last persona turned off returns once the new one opens its gate again.
    const result = settle(entryGateInput(entryWorld, next), cascadeOffInput(next.cascadeOffTraitIds));
    reviseDraft(() => withSettledEntry(next, result, entryWorld));
    const picked = ref.source === 'world' ? worldPersonaOptions.find((p) => p.id === ref.entityId)
      : ref.source === 'library' ? personaOptions.find((p) => p.id === ref.entityId) : undefined;
    setTraitCascade(cascadeFrom(result, cascadeReason(picked?.name, 'personaChange')));
  };

  // An Option pick can open or close Option gates, so the traits settle against the new value (Q43).
  const handleOptionChange = (id: string, value: WorldOptionValueOf) => {
    const next = { ...entryDraft, optionValues: { ...entryDraft.optionValues, [id]: value } };
    const result = settle(entryGateInput(entryWorld, next), cascadeOffInput(next.cascadeOffTraitIds));
    reviseDraft(() => withSettledEntry(next, result, entryWorld));
    setTraitCascade(cascadeFrom(result, cascadeReason(worldOptions.find((o) => o.id === id)?.name, 'worldOptionChange')));
  };

  // A Preset click settles the whole target at once, so click order never blocks it.
  const handlePreset = (preset: PresetWorldOption, valueId: string) => {
    const applied = applyPreset(entryDraft, entryWorld, preset, valueId, presetPlaces);
    if (!applied) return;
    reviseDraft(() => applied.draft);
    const { notice } = applied;
    // Resolved names from setup's trees, owned ones as "Owner: Trait" (Q30, Q42).
    const trees = presetTraitTrees(entryWorld, entryWorld.library);
    const presetTraitName = ({ ownerId, traitId }: GateTraitRef): string[] => {
      const found = presetRowTrait({ traitId, ...(ownerId === null ? {} : { ownerId }) }, trees);
      if (!found || isHidden(found.trait)) return [];
      const { trait, owner } = found;
      if (!owner) return [trait.name];
      const name = resolveTraitText(trait, trait.name, owner.entity);
      return [ownerId !== playedEntityId(applied.draft.persona) ? t(($) => $.game.enterWorld.ownedTrait, { owner: owner.name, trait: name }) : name];
    };
    const traitsNotApplied = notice.skipped.flatMap((row) => (row.kind === 'trait' ? presetTraitName(presetRowRef(row)) : []));
    const notSet = notice.skipped.flatMap((row) => {
      if (row.kind === 'persona') return entryWorld.entities.some((e) => e.id === row.entityId) ? [t(($) => $.game.enterWorld.persona)] : [];
      if (row.kind === 'location') return locations.some((l) => l.id === row.locationId) ? [t(($) => $.game.enterWorld.startingLocation)] : [];
      const option = row.kind === 'option' ? worldOptions.find((o) => o.id === row.optionId) : undefined;
      return option ? [resolvePH(option.name)] : [];
    });
    const on = notice.on.flatMap(presetTraitName);
    const off = notice.off.flatMap(presetTraitName);
    const picked = notice.persona;
    // A persona row picks a world persona or the Custom Persona (Q36).
    const persona = picked && (picked.source === 'none' ? personaOffer.custom?.name ?? t(($) => $.game.enterWorld.noPersona)
      : worldPersonaOptions.find((p) => p.id === picked.entityId)?.name);
    const location = notice.locationId === undefined ? undefined
      : notice.locationId === null ? t(($) => $.game.enterWorld.random) : locations.find((l) => l.id === notice.locationId)?.name;
    setTraitCascade(on.length || off.length || traitsNotApplied.length || notSet.length || persona || location
      ? { kind: 'preset', value: resolvePH(notice.value.name), on, off, persona, location, traitsNotApplied, notSet } : null);
  };

  /**
   * The library characters this world does not already hold a copy of, each with its author and source
   * lines. Offering one the world already holds would put the same character in the run twice.
   *
   * A hidden character gets no Linked row the way a hidden dictionary does. The step lists dictionaries
   * from both the world and the library, so a world dictionary has a row to mark; the world's own
   * characters are always in play and were never rows here.
   */
  const additionEntities = useMemo(() => {
    const followed = new Set(worldEntities
      .map(followedLibraryId)
      .filter((id): id is string => !!id));
    return entities
      .filter((meta) => !followed.has(meta.id))
      .map((meta) => ({ ...meta, ...libraryLines(meta, signedInId) }));
  }, [entities, signedInId, worldEntities]);

  /** The library personas this entry offers: marked entities the world holds no copy of. */
  const personaOptions = useMemo(
    () => additionEntities.filter((entity) => entity.persona === true).map((entity) => ({
      id: entity.id, name: entity.name, image: entity.image, description: entity.description,
      // A persona saved from a Supporter Copy plays only in its source world.
      blockedReason: supporterCopyBlock(entity, { addToWorld: selectedWorld?.id ?? '' }),
    })),
    [additionEntities, selectedWorld?.id],
  );
  /** The world's entities the author marked as playable. */
  /** A persona card with the name of the location it starts at. */
  const startingOption = useCallback((entity: Entity): PersonaOption => {
    const start = personaStartLocation(entity, locations);
    return { ...personaOption(resolveEntityText, worldOverview.mediaList)(entity), startsAt: locations.find((l) => l.id === start)?.name };
  }, [resolveEntityText, locations, worldOverview.mediaList]);
  const worldPersonaOptions = useMemo<PersonaOption[]>(
    () => resolvedWorldEntities.filter((entity) => entity.persona === true).map(startingOption),
    [resolvedWorldEntities, startingOption],
  );
  /** The Custom Persona entity, which replaces None. */
  const customPersonaOption = useMemo<PersonaOption | undefined>(() => {
    const marked = customPersonaEntity(resolvedWorldEntities);
    return marked && startingOption(marked);
  }, [resolvedWorldEntities, startingOption]);
  /** The entities the trait tree pages, the marked one carrying the player's entry or library persona. */
  const entryPersona = entryDraft.persona;
  const entryLibraryName = entryPersona?.source === 'library'
    ? personaOptions.find((p) => p.id === entryPersona.entityId)?.name : undefined;
  const entryTraitEntities = useMemo(
    () => withPersonaEntry(entryWorld.entities, entryDraft.persona, entryLibraryName),
    [entryWorld.entities, entryDraft.persona, entryLibraryName],
  );
  const startPersona = worldStartPersona(selectedWorld?.data.worldOverview);
  /** What the step's Persona category lists. */
  const personaOffer = useMemo(
    () => ({ world: worldPersonaOptions, library: personaOptions, custom: customPersonaOption }),
    [worldPersonaOptions, personaOptions, customPersonaOption],
  );
  // The locations the gates leave on and unlocked at the start under the picked persona and Options (Q12, Q43).
  const openStartIds = useCallback((draft: EntryDraft) => entryOpenStartIds(rawEntryWorld, draft), [rawEntryWorld]);
  const startLocations = useMemo(() => {
    const open = openStartIds(entryDraft);
    return open.size === locations.length ? locations : locations.filter((l) => open.has(l.id));
  }, [openStartIds, entryDraft, locations]);
  // Every location, for the first draft's persona pick.
  const startPlaces: PersonaPickContext = { worldEntities: resolvedWorldEntities, locations };
  const offeredStarts = offeredStartLocations(entryDraft.persona, {
    worldEntities: resolvedWorldEntities, locations: startLocations,
  });
  const startsListed = offeredStarts.length > 1;
  const pickClosed = entryDraft.locationId !== null && shownStartId === null;
  const keepStarts = startCategory.kept || (startCategory.listed && !startsListed && pickClosed);
  if (startsListed !== startCategory.listed || keepStarts !== startCategory.kept) {
    setStartCategory({ listed: startsListed, kept: keepStarts });
  }
  // What a Preset's persona and location rows read (Q35, Q36).
  const presetPlaces = useMemo<PresetPlaces>(
    () => ({ worldEntities: resolvedWorldEntities, locations, openLocationIds: openStartIds }),
    [resolvedWorldEntities, locations, openStartIds],
  );
  // Each Preset's match settles once per value, so it runs only when the draft or the world changes.
  const presetMatches = useMemo(
    () => new Map(setupOptions.flatMap((o) => (isPreset(o) ? [[o.id, matchPreset(entryDraft, entryWorld, o, presetPlaces)] as const] : []))),
    [setupOptions, entryDraft, entryWorld, presetPlaces],
  );
  const presetMatch = (preset: PresetWorldOption) => presetMatches.get(preset.id) ?? null;
  // Enter World and Quick Start start on the same persona, and at the same location for it.
  const personaPreselect = (worldId: string) => preselectPersona({
    start: startPersona,
    remembered: readWorldPersona(worldId),
    globalDefault: defaultPersona,
    available: {
      world: worldPersonaOptions.map((option) => option.id),
      library: personaOptions.filter((option) => !option.blockedReason).map((option) => option.id),
      custom: !!customPersonaOption,
    },
  });
  // Reads a library persona for page one. One deleted since the pick resolves to None.
  const loadPersonaPick = async (ref: PersonaRef): Promise<PersonaPick> => {
    if (ref.source !== 'library') return { ref };
    try {
      return { ref, libraryEntity: playLibraryStats(await EntityStorageService.getEntityData(ref.entityId), rawTraitWorld) };
    } catch (error) {
      if (error instanceof LibraryRecordNotFoundError) return { ref: { source: 'none' } };
      throw error;
    }
  };

  const hasLibraryAdditions = additionEntities.length > 0 || shouldShowDictionaryChoices(worldBooks, dictionaries)
    || (worldBooks.length > 0 && !!selectedWorld && hasWorldAdditionDefaults(selectedWorld.id));

  // Resolve one snapshot; navigation or cancellation invalidates its pending handoff.
  const enterWorld = async (draft: EntryDraft = entryDraft) => {
    if (entryRequest.current || entryStarted.current) return;
    const request = {};
    entryRequest.current = request;
    setResolvingEntry(true);
    try {
      const characterIds = withoutPersona(draft.entityIds, draft.persona);
      const loaded = await Promise.all(additionEntities.filter(m => characterIds.has(m.id))
        .map(async (metadata) => {
          try {
            return await EntityStorageService.getEntityData(metadata.id);
          } catch (error) {
            if (error instanceof LibraryRecordNotFoundError) return null;
            throw error;
          }
        }));
      // Each copy gets its own id, its owned traits and copies bound to the world, and the picks made under its library id.
      const copyIds = new Map<string, string>();
      const chars = loaded.filter((e): e is Entity => e !== null).map((e) => {
        const id = randomUUID();
        copyIds.set(e.id, id);
        return bindLibraryEntity({ ...e, id }, rawTraitWorld);
      });
      const castPicks = rekeyOwnedPicks(castOwnedTraits(draft, entryWorld), copyIds);
      const books = new Map<string, Dictionary>();
      for (const item of draft.dictionaryItems) {
        if (item.enabled && item.source === 'library') {
          try {
            books.set(item.book.id, await DictionaryStorageService.getDictionaryData(item.book.id));
          } catch (error) {
            if (!(error instanceof LibraryRecordNotFoundError)) throw error;
          }
        }
      }
      const persona = await loadPersonaPick(draft.persona);
      if (entryRequest.current !== request) return;
      const dicts = finalizeSelection(draft.dictionaryItems, books);
      // Only a pick the step showed is remembered; a hidden category leaves room for a later default.
      if (hasPersonaChoice(personaOffer)) rememberWorldPersona(selectedWorld!.id, draft.persona);
      setSelectedCharacters(chars);
      setSelectedCastPicks(castPicks);
      setSelectedDictionaries(dicts);
      setSelectedPersona(persona);
      const vrm = entryVrm(persona.ref, persona.libraryEntity, await readLibraryIds());
      if (entryRequest.current !== request) return;
      setSelectedVrm(vrm);
      if (vrm) {
        showEnterStep('avatar');
      } else {
        entryStarted.current = true;
        onStartGame({
          traits: draft.traitIds, avatar: null, locationId: entryStartId(rawEntryWorld, draft), dictionaries: dicts, characters: chars,
          persona, ownedTraits: castPicks, options: draft.optionValues,
        });
      }
    } catch (error) {
      if (entryRequest.current === request) {
        entryStarted.current = false;
        console.error('Could not finalize enter-world library additions', error);
        toastError(error, { headline: t(($) => $.game.enterWorld.prepareAdditionsFailed) });
      }
    } finally {
      if (entryRequest.current === request) cancelEntryResolution();
    }
  };

  const advanceEntry = (step: NavigableStep) => {
    const steps = navigableSteps(enterFlowSteps());
    const next = steps[steps.indexOf(step) + 1];
    if (next && next !== 'avatar') showEnterStep(next);
    else void enterWorld();
  };

  const abandonEnterFlow = () => {
    cancelEntryResolution();
    setEntryDraft(emptyEntryDraft());
    setSelectedCharacters(null);
    setSelectedDictionaries(null);
    setSelectedPersona({ ref: { source: 'none' } });
    setShowIntroReadme(false);
    setEnterAfterIntro(null);
    setShowSetupWorkspace(false);
    setShowCharacterCustomization(false);
    endSession();
  };

  // The enter-world steps actually shown for this world + library, in flow order — drives the Back button
  // and the Introduction overlay (see `lib/enterFlow`).
  const enterFlowSteps = (mode: EnterMode = 'newGame'): EnterStep[] => buildEnterFlow({
    introReadme: selectedWorld?.data.worldOverview?.introReadme,
    traitCount: gateTrees(castTrees).reduce((count, owner) => count + owner.traits.length, 0),
    shownOptionCount: setupOptions.length,
    startingLocationCount: startingLocations(locations).length,
    hasLibraryAdditions,
    hasWorldPersonas: worldPersonaOptions.length > 0,
    hasCustomPersona: !!customPersonaOption,
    showsAvatar: showsDraftVrm,
  }, mode);
  const showEnterStep = (step: NavigableStep) => {
    cancelEntryResolution();
    setShowSetupWorkspace(step === 'workspace');
    setShowCharacterCustomization(step === 'avatar');
  };
  // Back handler for a given step: goes to the previous shown step, or undefined on the first (button fades).
  const backFrom = (step: NavigableStep): (() => void) | undefined => {
    const steps = navigableSteps(enterFlowSteps());
    const idx = steps.indexOf(step);
    return idx > 0 ? () => showEnterStep(steps[idx - 1]) : undefined;
  };

  const openFirstEnterStep = (steps: NavigableStep[], draft: EntryDraft) => {
    if (steps[0] && steps[0] !== 'avatar') showEnterStep(steps[0]);
    else void enterWorld(draft);
  };

  const closeIntroReadme = () => {
    setShowIntroReadme(false);
    if (!enterAfterIntro) return;
    const draft = enterAfterIntro;
    setEnterAfterIntro(null);
    void enterWorld(draft);
  };

  const start = () => {
    const additions = restoreWorldAdditionDefaults(
      selectedWorld!.id, buildInitialSelection(worldBooks, dictionaries, signedInId), additionEntities);
    const persona = personaPreselect(selectedWorld!.id);
    // The persona wins a tie with a remembered character, and a persona with start places preselects its location.
    // Library entities join with their own defaults once loaded, so the last visit's cast starts no picks.
    const draft = firstEntryDraft({ ...rawEntryWorld, library: [] }, persona, startPlaces, additions);
    cancelEntryResolution();
    setLibraryCastData(new Map());
    entryStarted.current = false;
    setEntryDraft(draft);
    setStartCategory({ listed: false, kept: false });
    setTraitCascade(null);
    beginSession();
    const steps = enterFlowSteps();
    const rest = navigableSteps(steps);
    if (steps[0] === 'intro' && showReadme(selectedWorld!.id)) {
      setShowIntroReadme(true);
      if (rest.length === 0) {
        setEnterAfterIntro(draft);
        return;
      }
    }
    openFirstEnterStep(rest, draft);
  };

  const quickStart = () => {
    // Skip the setup steps but honor the author's default trait choices.
    const persona = personaPreselect(selectedWorld!.id);
    // A persona with start places starts at its own; any other start keeps the current location.
    const draft = firstEntryDraft(
      { ...rawEntryWorld, library: [] }, persona, startPlaces,
      { dictionaryItems: buildInitialSelection(worldBooks, dictionaries, signedInId) },
    );
    if (entryStarted.current) return;
    cancelEntryResolution();
    entryStarted.current = true;
    setQuickStarting(true);
    setEntryDraft(draft);
    loadPersonaPick(persona).then(
      async (pick) => {
        // A library persona starts on its own owned defaults.
        const cast: EntryTraitWorld = {
          ...rawEntryWorld,
          library: pick.libraryEntity
            ? [bindLibraryEntity(pick.libraryEntity, rawTraitWorld)]
            : [],
        };
        const characterData = seededCharacterData(null, !!entryVrm(pick.ref, pick.libraryEntity, await readLibraryIds()));
        if (!isMountedRef.current) return;
        const joined = withLibraryDefaults(draft, cast);
        onStartGame({
          traits: draft.traitIds, avatar: characterData, locationId: entryStartId(cast, joined), persona: pick,
          ownedTraits: castOwnedTraits(joined, cast),
        });
      },
      (error: unknown) => {
        entryStarted.current = false;
        if (isMountedRef.current) setQuickStarting(false);
        console.error('Could not read the Quick Start persona', error);
        toastError(error, { headline: t(($) => $.game.enterWorld.readPersonaFailed) });
      },
    );
  };

  useImperativeHandle(ref, () => ({ start, quickStart }));

  const running = workspaceMounted || showIntroReadme || showCharacterCustomization || avatarRequested
    || enterAfterIntro !== null || resolvingEntry || quickStarting;
  useEffect(() => { onRunningChange?.(running); }, [running, onRunningChange]);

  const abortAvatarStep = () => {
    setShowCharacterCustomization(false);
    abandonEnterFlow();
  };
  const endAvatarRequest = () => onAvatarRequestEnd?.();
  // The entry's step wins over a request, and the last one shown stays through the frame's close.
  // eslint-disable-next-line i18next/no-literal-string -- frame ids, not text
  const avatarShownFor = showCharacterCustomization && !showIntroReadme ? 'entry' : avatarRequested ? 'request' : null;
  const [avatarFor, setAvatarFor] = useState<'entry' | 'request'>('entry');
  if (avatarShownFor && avatarShownFor !== avatarFor) setAvatarFor(avatarShownFor);
  const entryAvatarBack = backFrom('avatar');
  const customization = avatarFor === 'entry' ? (
    <CharacterCustomization
      key="entry"
      vrm={import.meta.env.DEV && getDevRoute()?.avatars === 'lockedMissing' ? DEV_MISSING_PICK : selectedVrm}
      lock={avatarLock}
      onCharacterCustomized={(customizedData) => {
        if (entryStarted.current) return;
        entryStarted.current = true;
        setShowCharacterCustomization(false);
        onStartGame({
          traits: selectedTraits, avatar: customizedData, locationId: shownStartId, dictionaries: selectedDictionaries,
          characters: selectedCharacters, persona: selectedPersona, ownedTraits: selectedCastPicks, options: entryDraft.optionValues,
        });
      }}
      onBack={entryAvatarBack}
      onAbort={abortAvatarStep}
    />
  ) : (
    <CharacterCustomization
      key="request"
      onCharacterCustomized={({ chosenVrm }) => {
        if (chosenVrm?.pick.kind === 'library') setUserDefaultAvatar(chosenVrm.pick.id);
        endAvatarRequest();
      }}
      onBack={endAvatarRequest}
    />
  );

  return (
    <OpenWorldIdProvider value={selectedWorld?.id}>
      <AvatarFrame
        showing={avatarShownFor !== null}
        onBack={avatarFor === 'entry' ? entryAvatarBack ?? abortAvatarStep : endAvatarRequest}
        onLeave={avatarFor === 'entry' ? abortAvatarStep : endAvatarRequest}
      >
        {customization}
      </AvatarFrame>
      {/* The world's Introduction, over whichever setup screen is behind it. Placeholders resolve because
          `beginSession` rolls them on the Enter World click, before this opens. */}
      {selectedWorld && (
        <ReadmeModal
          title={t(($) => $.game.enterWorld.introduction)}
          readme={resolvePH(selectedWorld.data.worldOverview?.introReadme ?? '')}
          open={showIntroReadme}
          onOpenChange={(open) => { if (!open) closeIntroReadme(); }}
          show={showReadme(selectedWorld.id)}
          onShowChange={(s) => setShowReadme(selectedWorld.id, s)}
        />
      )}

      {workspaceMounted && selectedWorld && (
        <EnterWorldWorkspace
          open={showSetupWorkspace}
          worldName={selectedWorld.name}
          traits={traits}
          traitGroups={traitGroups}
          options={worldOptions}
          optionValues={entryDraft.optionValues}
          onOptionChange={handleOptionChange}
          presetMatch={presetMatch}
          onPreset={handlePreset}
          traitEntities={entryTraitEntities}
          traitLibrary={entryWorld.library}
          resolveEntityText={resolveEntityText}
          stats={rawStats}
          statGroups={rawStatGroups}
          locations={offeredStarts}
          keepLocationCategory={keepStarts}
          items={worldItems}
          allLocations={rawLocations}
          resolveText={resolvePH}
          resolveTraitText={resolveTraitText}
          selectedTraits={entrySelectedTraits}
          selectedLocationId={shownStartId}
          worldAuthor={selectedWorld?.author}
          libraryEntities={additionEntities}
          selectedEntityIds={entryDraft.entityIds}
          dictionaryItems={entryDraft.dictionaryItems}
          worldPersonas={personaOffer.world}
          personas={personaOffer.library}
          personaCustom={personaOffer.custom}
          persona={entryDraft.persona}
          onPersonaChange={handlePersonaChange}
          categoryIndex={entryDraft.traitSection}
          onCategoryChange={(index) => updateDraft('traitSection', index)}
          onTraitSelect={handleTraitSelection}
          traitGates={traitGates}
          avatarInUse={ownerAvatarInUse}
          traitCascade={traitCascade}
          onDismissTraitCascade={() => setTraitCascade(null)}
          onLocationChange={(id) => {
            // Random clicked with nothing stored is no pick: a later persona click still preselects its start.
            // While a picked persona loads, it is one, so the load does not move it.
            if (id === null && entryDraft.locationId === null && !entryDraft.startPending) return;
            reviseDraft((draft) => withLocationPick(draft, id));
          }}
          onEntityToggle={(id, selected) => updateDraft('entityIds', (current) => {
            const next = new Set(current);
            if (selected) next.add(id); else next.delete(id);
            return next;
          })}
          onDictionaryItemsChange={(items) => updateDraft('dictionaryItems', items)}
          onSaveAdditions={() => {
            try {
              saveWorldAdditionDefaults(selectedWorld.id, entryDraft);
              return true;
            } catch (error) {
              toastError(error, { headline: t(($) => $.game.enterWorld.saveAdditionsFailed) });
              return false;
            }
          }}
          onIntroduction={selectedWorld.data.worldOverview?.introReadme?.trim()
            ? () => setShowIntroReadme(true)
            : undefined}
          onCancel={abandonEnterFlow}
          onContinue={() => advanceEntry('workspace')}
          continueLabel={showsDraftVrm ? t(($) => $.game.enterWorld.continueToAvatar) : t(($) => $.game.enterWorld.startGame)}
          resolving={resolvingEntry}
        />
      )}
    </OpenWorldIdProvider>
  );
});

export default EnterWorldFlow;
