import { resolveSound, type SoundValue } from '@/lib/mediaSounds';
import { randomUUID } from "@/lib/uuid";
import { idLog, openingFold, openingPersonaOf, standaloneStateOf } from '@/lib/openingState';
import {
  applyInventoryOps, applyInventoryPass, passOwners, equipRequirement, settleInventory, settleTraitsWithItems, statEffectItems, bodyPicksInPlay, type ItemUse, type InventoryOp, type ItemScriptEvent,
} from '@/lib/inventory';
import { inPlayWorldData, playedEntityIdOf, startLocationIdsOpen, startRoutinePick } from '@/lib/inPlayWorld';
import { useStatGatesOffAt, useViewedStatGatesOff } from '@/lib/useInPlayWorld';
import { gatePick } from '@/lib/inPlayGates';
import { playedEntityIds, scoped } from '@/lib/scope';
import { instancesChanged, panelOpOf, ranFacts, type InventoryPanelSettle, type PanelActionList } from '@/components/game/useInventoryPanel';
import { setRuntimeItem } from '@/lib/inventory/edit';
import { ActionListTray } from '@/components/game/ActionListTray';
import { actionItemKey, addAction, clockOffsetOf, closeList, entryLine, mergingClockFrom, listCounts, recordSent, relandEntries, reopenSent, reversalOf, toggleHidden, toldActions, undoNewest, type ActionSnapshot, type ListedAction, type ListedActionFacts, type SentActionList, type SentActionMap, type ToldAction } from '@/lib/actionList';
import { useNarrationLayout } from '@/lib/useNarrationLayout';
import { activeOwnedTraitIds, ownerPins, inPlayOwners, laterDiscovered, libraryUnder, allOwnerTrees } from '@/lib/ownedTraitsInPlay';
import { recordOwnedModifiers, withOwnedRecorded, withPlayedLibraryPersonas, worldWithRecords, type RecordOwned } from '@/lib/ownedTraitState';
import { personaKey, samePersonaRef } from '@/lib/personaPick';
import { fallbackSeededOwners, handOverPersona, openingSeededOwners } from '@/lib/personaHandOver';
import { mapReach, mapRoster } from '@/lib/mapRoster';
import { useInSceneBeforeTurn, usePresence } from '@/lib/usePresence';
import {
  IN_SCENE_TURNS, hasStrangerFace, introducedIds, labelsInPlay, metCheck, strangersInPlay, sceneAfterMove, strangerAliasesFromCast, withMet,
} from '@/lib/presence';
import { libraryBooksInPlay } from '@/lib/dictionarySelection';
import React, { useState, useEffect, useLayoutEffect, useCallback, useRef, useMemo, useSyncExternalStore, lazy, Suspense } from "react";
import { useGameData } from "../contexts/GameDataContext";
import { useSettings } from "@/contexts/SettingsContext";
import { scriptsChangeChoices } from "@/lib/scriptedChoices";
import { landsOnPage, useSurfaceNav } from "@/lib/surface/useSurfaceOpenRequest";
import { useDialogHost, useDialogHostState, useSettingsExtras, useViewRequests } from "@/contexts/DialogHostContext";
import { resolveSurface, stepTab, targetRoute, type SurfaceSteps } from "@/lib/surface/surfaceRoute";
import {
  CANT_FIT_TURN_TOAST_ID, cantFitLanding, cantFitSurface, DEV_CANT_FIT, DEV_CANT_FIT_ROUTES, type CantFitLanding, type CantFitTurn,
} from "@/lib/hostedAi/cantFitTurn";
import { targetAttribute } from "@/lib/surface/surfaceTargets";
import { EXIT_TO_MENU_PROMPT } from "@/lib/leavePrompts";
import { useGameplay } from "@/contexts/GameplayContext";
import { EMPTY_REPLY, type MemoryWrite, type SandboxMemory, type SandboxOpening, type SandboxTurn, type StatClock, type WorldWrites } from "@/lib/statCodeExecutor";
import { advancedClock, mergeWorldWrites } from "@/lib/worldWrites";
import type { EffectCodeWrite } from "@/lib/modifierSettle";
import { addScriptPins, isScriptPinOf, pruneScriptPins, withScriptPins } from "@/lib/scriptPins";
import { remadeNames, remadePins, remadeVerbs, withLaterMemory, withoutScriptMemory, withTurnMemoryBack, type PlayerChanges } from "@/lib/scriptMemory";
import { addNamedWrites, pruneNamedMemories, withNamedWrites } from "@/lib/namedMemories";
import { notesAfter, pinsAfter, textEditsAfter } from "@/lib/memoryWrites";
import { fieldsWith, memoryRow, notesWith, pinsWith, stoppedRows, textEditsWith, withLeftRows, withRowChanges, writeMemory, type MemoryFields, type RerollMemory, type RowState } from "@/lib/memoryUndo";
import { deletedMemoryIds } from "@/lib/turnTextEdits";
import { buildDiaries, readEntryCount } from "@/lib/diaryView";
import {
  actionTotals, type ActionTotals, playthroughPlaceholderSet,
  type ScriptTrigger, type StatCodeTurn, type StatCodeTurnResult,
} from "@/lib/statCodeTurn";
import {
  fireSwitchRuns, landEffectWrites, landInventoryWrites, runCommittedEvents, runPanelCommit, runTurnSettleRuns,
  sameInstances, settleBodyWrites, type BetweenTurnsPort, type ItemCommit, type SwitchRunPort,
} from "@/lib/turnPipeline/scriptLandingBetweenTurns";
import {
  applyScriptOps as applyScriptInventoryOps, assembleScriptRun, awaitSettleBase, codeStateOf, codeStateOver, executeReplayRun, heldItemsOf, landScriptRun, replayQuietly,
  castAtStart, runScriptRun, withReplayView, worldHolding,
  type HeldItems, type LandedScriptRun, type QuietReplayInput, type QuietReplayRun, type ReplayRunInput, type ReplayView, type ScriptLandingMode, type ScriptLandingPort, type InventoryReads, type PlaythroughRead, type PreTurnCodeState, type QuietReplay, type RunReads, type AuthoredData, type ScriptAssembly, type TurnCodeState,
} from "@/lib/turnPipeline/scriptLanding";
import { openOutputRun, type OutputRun } from "@/lib/outputRun";
import {
  entityStatOwners, personaEntities, personaStatOwners, statOwnerEntities,
  statRequestOwners, withEntityRegen,
} from "@/lib/entityStats";
import type { RunTiming } from "@/lib/statCodeTiming";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { ClearSearchButton } from "@/components/ui/search-field";
import { Checkbox } from "@/components/ui/checkbox";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Pager } from "@/components/ui/pagination";
import { ArrowLeft, Database, ScrollText, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, ChevronsDownUp, ChevronsUpDown, Search, Eye, EyeOff, DoorOpen, NotebookText, Gamepad2, HeartPulse } from "lucide-react";
import { Tabs } from "@/components/ui/tabs";
import { MobilePanelStage } from "@/components/game/MobilePanelStage";
import { createSwipeProgress } from "@/lib/swipeProgress";
import { CollapsingTabsList } from "@/components/ui/collapsing-tabs-list";
import { Dialog, DialogContent, DialogTitle, dialogTitleRow } from "@/components/ui/dialog";
import { AI_CONTEXT_DIALOG_SIZE } from "@/components/aiContext/aiContextDialogSize";
import { clamp, cn } from "@/lib/utils";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tip } from "@/components/ui/tooltip";
import { Meta } from "@/components/ui/typography";
import { toast } from "react-toastify";
import { toastError } from "@/lib/linkToast";
import { offerNewerContentUpdate } from "@/lib/needsVersion";
import { LoadFailureBoundary } from "@/components/LoadFailureBoundary";
import { cancelOpenPrompts, isNotice, scriptPrompts, stoppableHost, type ScriptPromptHost } from "@/lib/scriptPrompts";
import { isScriptPromptSample, SCRIPT_PROMPT_SAMPLES } from "@/lib/devScriptPromptSamples";
import { addTell, latestTurnId, NO_SHOWS, pruneTells, REROLLED_TIMINGS, setTurnTells, tellHost, turnTells, withoutTimings, type ScriptImageTell } from "@/lib/scriptTells";
import { newestTurnNarration, pruneByNarration, turnMentionReading, turnNarration } from "@/lib/coref/mentionReadings";
import { applyCardCorrection } from "@/lib/coref/mentionCorrections";
import { learnSpeakerNames } from "@/lib/coref/learnedSpeakerNames";
import { contributeTurn } from "@/lib/coref/correctionContribution";
import { useCorrectionContribution } from "@/lib/coref/useContributeAsk";
import { useContributeAccess } from "@/lib/coref/useContributeAccess";
import { knownNameFor, memoryNarrationFor, readingNamesFor } from "@/lib/coref/mentionMemory";
import { speakerColors } from "@/lib/coref/speakerPalette";
import { MentionCardsProvider, cardColors, mentionCardRows, pickListBase, turnPickList, type CardCorrection } from "@/components/game/MentionCards";
import { entityExclusions, worldNameExclusions } from "@/lib/characterCandidates";
import { visibleImages } from "@/lib/imageVisibility";
import type { PlayerViewEntity } from "@/lib/formaquestion/playerView";
import { characterMentions, useCharacterMentionsState } from "@/lib/coref/characterMentionsApp";
import { useTurnMentionReadings } from "@/lib/coref/useTurnMentionReadings";
import { createStreamingQuoteReader, type LiveQuotes, type ReadQuotes } from "@/lib/coref/streamingQuotes";
import { MentionReadingDevDialog } from "@/components/dev/MentionReadingDevDialog";
import { useScriptPromptListener } from "@/lib/useScriptPromptListener";
import type { TTSModalHandle, TTSProgress } from "../components/game/TTSModal";
// Loaded on first TTS open: the Kokoro client and its phoneme step stay out of the startup chunk.
const TTSModal = lazy(() => import("../components/game/TTSModal"));
import ReadmeModal from "../components/game/ReadmeModal";
import { useReadmeVisibility } from "@/lib/useReadmeVisibility";
import { applyResolvedStart, drawPoolEntry, drawUnseenOpening, openingOwner, openingPool, type DrawnOpening } from "@/lib/openings";
import { drawNewGameOpening } from "@/lib/newGameOpening";
import { drawnOpeningKey, resolveDrawnOpening, sameOpeningKey, sandboxOpeningOf } from "@/lib/drawnOpening";
import { usePlayOpening } from "@/lib/usePlayOpening";
import { customPersonaEntity } from "@/lib/blueprints";
import { bodyPickEntities, wearableSlots } from "@/lib/bodies";
import { avatarLookTraits, playedLook } from "@/lib/avatarLook";
import { playStatWorld } from "@/lib/statLinks";
import { traitSourcesOn } from "@/lib/bodySources";
import { statsInTreeOrder } from "@/lib/statGroupTree";
import { playedNames, worldEntitiesOf, type PersonaPick } from "@/lib/persona";
import { resolveWorldPrompt, appliedWorldPrompt, worldPromptChipValues, useWorldPromptOptOut } from "@/lib/worldPrompt";
import { statTextFor } from "@/lib/statTextPrompts";
import { useWorldPromptPresets, resolveEffectivePreset } from "@/lib/worldPromptPreset";
import { groupPromptPreset, loadTabOrganization } from "@/lib/libraryOrganization";
import { EntityModal } from "../components/modals/EntityModal";
import { StrangerModal } from "../components/modals/StrangerModal";
import { LocationModal } from "../components/modals/LocationModal";
import { openFeedback } from "@/lib/feedbackOpener";
import { COMMUNITY_ENABLED } from "@/lib/featureFlags";
import AuthService from "@/services/AuthService";
import { registerDevHook, useDevRoute } from "../lib/devRouter";
import { DEV_ATTACH_SAMPLE } from "../lib/devRoutes";
import { loadDevFixture, speakerQuotesPassage } from "../lib/devFixtures";
import { putSaveRecord } from "../components/modals/dbUtils";
import WorldStorageService from "../services/WorldStorageService";
import { MenuModal } from "../components/modals/MenuModal";
import WorldEditor, { type EditorExit } from "./WorldEditor";
import type { CharacterData, ChatMessage, ChatRole, ImageAttachment, AIRequestType, AITurnResult, GameLocation, Dictionary, DictionaryEntry, Entity, EntityHides, EntityStatValues, GameState, SaveRecord, World, PlayerStat, Trait, PersonaRef, OwnedTraitPicks, OwnedTraitStates, InventoryOwner, InventoryPassOp, ItemInstance, RuntimeItem, BodyPick, ValuedWorldOption, WorldOptionValueOf, WorldOptionValues, WeatherKind } from "@/types";
import { UnsavedChangesDialog } from "../components/UnsavedChangesDialog";
import { estimateHistoryChars, estimateTokens } from "../lib/memoryUtils";
import { narrationOf, storyText, stripReasoningLive, extractReasoning, extractReasoningLive } from "../lib/aiResponse";
import { setLiveReasoning, getLiveReasoning } from "../lib/reasoningStreamStore";
import { activeCharacterGuidance } from "../components/game/GamePrompts";
import {
  buildStagedPlan,
  matchCastToEntities,
  classifyCast,
  sanitizePlanForReveal,
  buildSceneList,
  type DirectorCastMember,
  type ParsedDirector,
} from "../lib/stagedPlanning";
import { selectDiary } from "../lib/semanticDiary";
import { splitLimit } from "../lib/entrySplit";
import { findEntityByCharacterName, materializeDiscoveredEntity, discoveredAsEntities, cleanDiscoveredDescription, pruneDiscoveredToHistory, pickedAtStart, INITIAL_SOURCE_TURN_ID } from "../lib/runtimeCharacters";
import { positionedCast, presentEntityIds, presentInState, type Standings } from "../lib/entityPresence";
import { castCourses, withoutRoutinePlace } from "../lib/entityKind";
import { placeAll, positionWorld, scriptPlaces, type PositionWorld } from "../lib/positionPlay";
import { EMPTY_BOOK } from "../lib/positionEngine";
import { openingPlacesOf, placementOf } from "../lib/openingPlacement";
import { selectRegenFallback, buildRegenContext, collectAppearances } from "../lib/discoveredRegen";
import { outputReserve } from "../lib/outputLength";
import { outputCaps, type AiEndpointTarget, type AiSettingsSnapshot } from "../lib/aiRequest/aiRequestSpec";
import { DEFAULT_REASONING_THROTTLE_MS, isCantFit } from "../lib/aiRequest/aiStream";
import { useAiSettingsSnapshot } from "../lib/aiRequest/useAiSettingsSnapshot";
import { surfaceRejectedEndpointOverride } from "../lib/aiRequest/rejectedOverrideNotice";
import { transportRequest, type TransportContext, type TransportRequest, type TransportSink } from "../lib/aiRequest/requestTransport";
import { hostedSession } from "../lib/hostedAi/hostedSession";
import { showCantFitNotice, showHostedNotices } from "../components/modals/hostedNotices";
import { toastAiRequestFailure } from "../lib/aiRequest/aiRequestFailureToast";
import { schemaAccepted, toolsSupported } from "../lib/reasoningEffort";
import { completeSentenceCount, completeSentencePrefix, narrationStream, type NarrationListener } from "../lib/aiRequest/narrationStream";
import { narrationRevealListener } from "../lib/narrationRevealListener";
import { getRevealReleased } from "../lib/revealTimingStore";
import { fanOut } from "../lib/aiRequest/fanOut";
import { rewriteSentences } from "../lib/aiRequest/narrationRewrite";
import { pageOneLocationId, pageOneNarration, parseTurnContent, pruneTurnMap, survivingTurnIds, recentParticipants, collectCharacterDiary, parsedTurnById, turnDiaries, turnMemory } from "../lib/turnDigest";
import { farDestinationNames, walkableDestinationEntries } from "../lib/locationContext";
import { chipValues, entityStatsField, playerEffectLines } from "../lib/chipValues/chipValues";
import { inventoryOwnersIn, sceneRosterValues, useLiveChipScene, type SceneWrites } from "../lib/chipValues/liveScene";
import { buildToolSnapshot, type ToolScriptSource, type ToolMemorySource } from "../lib/tools/toolSnapshot";
import { toolCallStatus } from "../lib/tools/toolCallStatus";
import { recallOnOffer, snapshotToolExecutor, toolsOfferedTo } from "../lib/tools/toolOffer";
import { openWorldToolTurn, replayedToolEffects, type WorldToolTurn } from "../lib/tools/worldToolTurn";
import { onCallRunner } from "../lib/tools/onCallRunner";
import { useHelpWorldSource } from "../lib/formaquestion/helpWorld";
import { buildPlayerView, buildPlayerViewEntities } from "../lib/formaquestion/playerView";
import { shallowEqualRow, useKeepEqualList, useKeepEqualMap } from "@/lib/keepEqualMap";
import type { GameWorldInput } from "../lib/formaquestion/gameWorld";
import { storySoFar } from "../lib/formaquestion/storySoFar";
import {
  playerViewMemory, playerViewScene, playerViewScript, playerViewWorld, type PlayerViewReach,
} from "../lib/formaquestion/playerViewWorld";
import type { ChipSceneTime, SceneMention } from "../lib/chipValues/chipScene";
import { useResolvedWorld } from "@/lib/useResolvedWorld";
import { useLiveGateInput } from "@/lib/useViewedGateInput";
import type { GateInput } from "@/lib/traitGates";
import { useLocationBackdrop, useMapBackdrop } from "@/lib/useLocationBackdrop";
import { useSeedAvatarOnSaveLoad } from "@/lib/useLibraryAvatars";
import { usePersonaNotice } from "@/lib/usePersonaNotice";
import { startingLocationIn } from "../lib/startingLocation";
import { variableForToken, tokenVariant } from "../lib/promptVariables";
import { renderPromptTemplate } from "../lib/promptTemplate";
import { layerValues, omitValues, type TokenValues } from "../lib/promptValues";
import { useBaselineTestHook } from "../lib/baselineTestHook";
import { recordParityTurn } from "../lib/turnPipeline/parityRecorder";
import {
  statPassOmits,
  statRequestReady,
  choicesPass,
  statUpdatesPass,
  diaryPass,
  discoverEntityPass,
  milestoneSelectPass,
  sceneTagsPass,
  summaryPass,
  scriptActionFor,
  OPENING_STAND_IN,
} from "../lib/turnPipeline/turnPasses";
import {
  createBackgroundPassQueue, diaryPassInput, digestTarget,
  type BackgroundPassKind, type BackgroundPassQueue, type DiaryTarget, type DigestTarget,
} from "../lib/backgroundPassQueue/backgroundPassQueue";
import { describeItemRequest, withItemDescription } from "@/lib/inventory/describe";
import { NO_ITEM_REDOS, withUndoneEdit } from "@/lib/inventory/edit";
import { BackgroundPassStatus } from "../components/game/BackgroundPassStatus";
import { RequestStatusRow } from "../components/game/RequestStatusRow";
import { TOOL_GLYPH, WAITING_FOR_ANSWER_STATUS, requestLabel, requestStatus } from "../components/game/statusGlyphs/glyphMap";
import { buildNarrationPrompt, type DictionaryDebug } from "../lib/turnPipeline/narrationPrompt";
import { buildPlannerBand, plannerBandFit, type PlannerBandInput } from "../lib/turnPipeline/plannerBand";
import { budgetFit } from "@/lib/hostedAi/hostedFit";
import { readNarration, presentSceneEntities, splitParticipants } from "../lib/turnPipeline/narrationReading";
import { aiChoicesOf, choicesPatch, startedTurn, turnReply } from "../lib/turnPipeline/storedTurn";
import { scriptBookDifference, snapshotBook, withScriptBook } from "../lib/turnPipeline/scriptBook";
import { codeHoursOf, landClockEdit, landTurn, statRerollInput, type ScriptBook, type TurnLandingPort } from "../lib/turnPipeline/turnLanding";
import { askedOver, turnScripts, type LiveOutputSource, type ReplayedOutputSource, type TurnScripts } from "../lib/turnPipeline/scriptLandingTurn";
import { planTurn, planHasPass } from "../lib/turnPipeline/planTurn";
import { runTurn, type TurnAdvance, type TurnRequestAdapter } from "../lib/turnPipeline/turnRunner";
import { createPendingRequests } from "../lib/turnPipeline/pendingRequests";
import { effectLog, settleModifiers } from "@/lib/modifierSettle";
import { regenUnitOf } from "@/lib/regenUnits";
import { ModifierCalloutsProvider, useModifierCalloutHost } from "@/components/game/modifierCallouts";
import { GLOBAL_STATS_HOLDER, withoutTraitCopies } from "@/lib/traitCopies";
import {
  computeTurnCommit, entityMovesOf, withCodeLines, type TurnCommit, type TurnCommitContext,
} from "../lib/turnPipeline/computeTurnCommit";
import type { TurnEffectStep } from "../lib/turnPipeline/turnEffects";
import {
  entityMoveRequests, hasEntityOffer, joinEntityMoves, moveWithPlayer,
  NO_ENTITY_MOVES, NO_ENTITY_OFFER, runtimePositions,
  type EntityMoveOffer, type FollowerState,
} from "../lib/entityFollowing";
import { positionsIn } from "../lib/entityPlaces";
import { hiddenNameCheck, hidesAfterUndo, namedHidden, withShown, withStateHides } from "../lib/entityHides";
import { classifyTurnError, type TurnErrorKind } from "../lib/turnPipeline/turnErrors";
import { emptyTurnMaterial, type TurnMaterial, type TurnPassSubject, type TurnPlan, type TurnPlanInput, type TurnPrompts, type TurnSettings, type TurnWeatherInput } from "../lib/turnPipeline/turnPlan";
import { parseTurns, buildVerbatimHistory, buildBandedHistory, extractKeywords, historyReserve, type BandCounts, type TakeScene } from "../lib/turnBanding";
import { anatomyRegions, toAnatomyBlocks, type AnatomyRun } from "../lib/requestAnatomy";
import {
  markFindHits, markFraction, parseFindTerms, planFindHits, type FindMarked,
} from "@/lib/findMarks";
import { buildStamper, clampClockEdit, daypartAt, hoursByPosition, sameStoryMinute, storyMinute } from "../lib/gameClock";
import { agedMilestoneCandidates, resolveMilestoneDrop } from "../lib/milestoneMemory";
import { applyMemoryOverrides, activeNotes, type MemoryNote } from "../lib/memoryOverrides";
import { buildMemoryLedger, closedTurns, scriptMemories } from "../lib/memoryView";
import { buildRelevanceScores, EMBED_BOUND_MS, vectorKey } from "../lib/memoryRelevance";
import { entryVectorKey, entryEmbedText } from "../lib/semanticDictionary";
import { selectSemanticRehydrations } from "../lib/semanticRehydration";
import { freeUnsentScenes, planHistoryRecall, type HistoryPicks } from "../lib/historyRecall";
import { embedTexts, isEmbeddingModelReady, loadEmbeddingModel, useEmbeddingModelReady, useHoldLoadedModel } from "../lib/embeddingWorkerClient";
import { embedForRewrite, fillVectors } from "../lib/embeddingIndex";
import { useRecallModel } from "../lib/tools/useRecallModel";
import { embeddingModelNeeds, needsEmbeddingModel } from "../lib/embeddingModelNeeds";
import { findEntityNames, matchNames, sameCharacterName } from "../lib/entityMatch";
import { keepSameRows, parseChoices, parseStreamingChoices } from "../lib/choices";
import { setGameplayText } from "../lib/gameplayTextStore";
import { useSentenceReveal } from "../lib/useSentenceReveal";
import { useSmoothedReveal } from "../lib/useSmoothedReveal";
import { revealActive } from "../lib/narrationRevealConfig";
import { CHOICES_TEST_ACTION, CHOICES_TEST_CHOICES, CHOICES_TEST_NARRATION, REVEAL_TEST_NARRATION, REVEAL_TEST_PROFILES, TURN_TEST_ACTION, TURN_TEST_CHOICES, TURN_TEST_NARRATION, type RevealArrivalEvent } from "../lib/revealTestScripts";
import { scriptedFetch } from "../lib/scriptedFetch";
import { turnChromeEnterMs } from "../lib/turnChrome";
import { MARKDOWN_SAMPLE } from "../lib/markdownSample";
import { parseSlashCommand } from "../lib/slashCommands";
import { appliedStatDeltas, applyRegen, sumDeltas } from "../lib/statChanges";
import { currenciesSettle } from "../lib/currency";
import type { TurnStory } from "../lib/currency/storyPrice";
import type { OwnerId } from "../lib/scope";

import { createStatRequest, keyedScene, readStatResponse, replayedStatResponse, type StatRequestSnapshot } from "../lib/statRequest";
import { resolveDictionaryEntryNames, resolveEntityTexts, resolveStatGroupTexts, resolveStatNames } from "../lib/resolveWorldNames";
import { loreEntries, withLoreToggles } from "../lib/loreToggles";
import { AiContextRequestCard, type AiContextCardSection, type AiContextTextSlot } from "@/components/aiContext/AiContextRequestCard";
import { AiContextExportButton } from "@/components/aiContext/AiContextExportButton";
import { playBlock } from "@/lib/supporterCopy";
import type { AiRequestRecord } from "@/lib/aiContext/requestRecord";
import { composeSceneTags, pickSceneCast, stripPlaces, splitTags, type SceneCharacter } from "../lib/sceneTags";
import { loadDanbooruTags } from "../lib/danbooruTags";
import { addSceneImage, removeSceneImage, pruneSceneImages, setSceneTags as patchSceneTags, sceneDrawTags } from "../lib/sceneImages";
import { addToPending, setTurnAttachments, latestTurnAttachments, pageTurnId, pruneAttachments, turnPage } from "../lib/actionAttachments";
import { useImageAttachments } from "../lib/useImageAttachments";
import { useMountedRef } from "../lib/useMountedRef";
import { generateImage, buildImageRequest, takesCharacterPrompts } from "../lib/imageGen";
import { toastImageFailure } from "../lib/imageGen/failureToast";
import { buildImagePrompt } from "../lib/imagePrompt";
import { downloadBlob } from "../lib/downloadBlob";
import { rollbackState, regenerateState, canRegenerate, lastTurnAction, markRegeneratedTurn, markPrunedTurns, snapshotPageIndex, placeSnapshot, sliceHistoryToPage, pageAssistantIndex } from "../lib/turnHistory";
import { useDeferredSnapshot } from "../lib/useDeferredSnapshot";
import {
  inAuthoredOrder, refreshChosenTraits, activeStatEnabled, enabledStats, statsOffFor,
} from "../lib/traitEffects";
import { usePlaceholderSession } from "../contexts/PlaceholderSessionContext";
import {
  activeTraits as traitsInForce, entityStatTraitsInForce, heldGlobalTraits, startingTraitLog,
  statTraitsInForce, switchPersonaStats, switchPlayerTrait, traitForceScope, traitGateInput, traitNameIn,
  type CausedSwitch, type GatedTraitResult, type TraitRuntimeState, type TraitWorld,
} from "../lib/traitRuntime";
import { mediaOverrideReader, personaEntityId, soundWithOverride } from "../lib/mediaOverrides";
import { playedSideOf, starvationLoss, type PlayedSideStats } from "../lib/starvation";
import { useSettleOnSaveLoad } from "../lib/useSettleOnSaveLoad";
import { useTurnSettle } from "../lib/useTurnSettle";
import { useLandedWrites } from "../lib/useLandedWrites";
import type { TraitCascade } from "../components/game/SetupTraitList";
import { cascadeReason, type CascadeReason } from "@/lib/cascadeReason";
import { savedTraits } from "../lib/statCodeTraits";
import { statLiveUnder, type TurnStatGates } from "../lib/statGates";
import { liveSnapshotOf, type LiveSnapshot } from "../lib/globalSaveFields";
import { NO_WORLD_OPTION_VALUES, midGameOptions, optionValue, optionValueOfRef, optionValueRef, withOptionWrites } from "../lib/worldOptions";
import { parseKeywords, locateMatches, type EntryActivation, type MatchHit, type MatchRule } from "../lib/dictionaryUtils";
import { highlightSegments, HIGHLIGHT_PALETTE, type HighlightRule, type HighlightSegment } from "../lib/highlightUtils";
import { useIsMobile } from "../lib/useIsMobile";
import {
  LeftPanel,
  MiddlePanel,
  RightPanel,
  type CommandChoices,
} from "../components/game/GamePanels";
import type { MemoriesRequest } from "../components/game/MemoryPanel";
import { EdgeToggle, EdgeToggleSpacer, GAME_VIEW_CONTAINER, GAME_VIEW_PROPS, NarrationColumn, PanelDrawer, PanelRail, RailAction, SideColumn, useHeaderWidthVar, useSideMotion, type PanelPlacement, type PanelSide } from "@/components/game/PanelRail";
import { statusSignatures, useChangeDots } from "@/components/game/changeDots";
import { GAME_LEFT_PANEL_TABS, GAME_RIGHT_PANEL_TABS, LEFT_PANEL_TABS } from "@/components/game/panelTabs";
import { useGameLeftCollapsed, useGameRightCollapsed, useGameStoryWidth } from "@/lib/gamePanelPrefs";
import { usePrefersReducedMotion } from "@/lib/usePrefersReducedMotion";
import { LocationBackdrop } from "../components/game/LocationBackdrop";
import { WeatherBackground } from "../components/game/WeatherBackground";
import { WeatherForeground } from "../components/game/WeatherForeground";
import { DevWeatherBar, loadDevBackdrops } from "../components/dev/DevWeatherBar";
import { weatherView } from "@/lib/weatherView";
import { isLayeredPicture } from "@/lib/layeredImages";
import { afterNightfall, hasWeather, isDaylight, landedWeatherChange, offeredWeatherKinds, savedWeather, weatherChanges, type WeatherChange } from "@/lib/weather";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { MusicVolumeControl } from "../components/game/MusicVolumeControl";
import { DemoAIBadge, DemoAIEntryLine, DemoAINotice, type DemoAINoticeHandle } from "../components/game/DemoAINotice";
import { useDemoAIEntryLine } from "../components/game/demoAISeen";
import { ENGINE_CARD_COPY, StoryCard } from "../components/road/StoryCard";
import { openRoadScene } from "../components/road/roadSceneStore";
import { useCardTurnCounts, useStoryCards } from "../components/road/useDemoAIOffer";
import { MentionsStoryCard } from "../components/road/MentionsStoryCard";
import { LikePrompt } from "../components/game/LikePrompt";
import { useLikePrompt } from "../components/game/useLikePrompt";
import { useNarrationRescan } from "../components/game/useNarrationRescan";
import { nextEntryDialog } from "@/lib/entryDialogOrder";
import { useLoopingAudio } from "@/hooks/useLoopingAudio";
import { formatList, formatNumber } from '@/i18n/formatLocale';
import { i18n } from '@/i18n/instance';
import { Trans, useTranslation } from 'react-i18next';
import { fixedEnglish } from '@/lib/fixedEnglish';

interface GameViewerProps {
  initialTraits?: string[];
  /** Entity id → the owned traits picked at the entry step. */
  initialOwnedTraits?: OwnedTraitPicks;
  /** Option id → the value picked at the entry step. A missing id starts on its default. */
  initialOptionValues?: WorldOptionValues;
  initialCharacterData: CharacterData | null;
  initialLocationId?: string | null;
  /** Per-playthrough dictionary set chosen at the entry step; null when the step was skipped (falls back
   *  to the world's authored books). */
  initialDictionaries?: Dictionary[] | null;
  /** Library characters chosen at the entry step to place in the starting location this playthrough (runtime
   *  only — seeded as `discoveredEntities`, never written to the authored world). */
  initialCharacters?: Entity[] | null;
  /** The persona chosen at the entry step. Absent means None. */
  initialPersona?: PersonaPick | null;
  /** Cold-load: a save id to restore on mount (main-menu Load Game) instead of starting a fresh game. The
   *  world it belongs to is loaded into GameData before this mounts. */
  initialSaveId?: string | null;
  onExitToMenu: () => void;
}

// One turn of the AI-context viewer: the action and every request captured for it (lib/aiContext/requestRecord).
// A narration request carries its dictionary activation, so the viewer marks real matches, and only real
// matches, even on historical turns whose live state has moved on.
interface DebugTurn {
  action: string;
  requests: AiRequestRecord[];
  turnId?: string; // ties this turn to its assistant message, so the viewer can show its memory digest
  regenerated?: boolean; // this turn was superseded by a regenerate of the same action
  pruned?: boolean; // this turn was discarded by a rollback to an earlier page
  aborted?: boolean; // this turn was stopped before any narration landed (its user message was dropped)
}

/** A turn waiting for restored or seeded state to commit before it is sent. */
interface PendingTurn {
  action: string;
  /** An Opening Narration's resolved text; the turn plays it as page one. */
  writtenNarration?: string;
  /** A regenerate's images, read before the rewind lets the prune drop them. */
  resentAttachments?: ImageAttachment[];
  /** The turn replaces the latest one. */
  regenerate?: boolean;
  /** A Chat regenerate's sent list, which the resent turn records again (Q55). */
  resentList?: SentActionList<ActionSnapshot>;
  /** A deferred send's images. */
  attachments?: ImageAttachment[];
  /** The Hides from before the action's names ended some, which a turn that never lands puts back. */
  hidesBefore?: Readonly<EntityHides>;
}

/** What one playthrough remembers about its openings. Session state only, so a save never carries it. */
interface OpeningSession {
  /** The row drawn last, its text unresolved. */
  drawn: DrawnOpening | null;
  /** Shown-list keys, newest last, so a page-one regenerate draws an opening not yet seen. */
  shown: string[];
  /** The Opening Action the legacy "START GAME" sentinel stands for when the draw was a narration. */
  cue: DrawnOpening | null;
  /** Where a new game started. Null on a loaded save, which reads it off the stored page one. */
  startLocationId: string | null;
}
const newOpeningSession = (): OpeningSession => ({
  drawn: null, shown: [], cue: null, startLocationId: null,
});

/** `history` with `patch` laid over its latest assistant turn; unchanged when the tail is no assistant turn. */
const withLatestTurnPatched = (history: readonly ChatMessage[], patch: Partial<AITurnResult>): ChatMessage[] => {
  const updated = [...history];
  const i = updated.length - 1;
  const cur = i >= 0 && updated[i].role === "assistant" ? parseTurnContent(updated[i].content) : null;
  if (cur) updated[i] = { role: "assistant", content: JSON.stringify({ ...cur, ...patch }) };
  return updated;
};

/** `turn` as a run reads it now: no choices while the player has them off (Q24). */
const underChoicesSetting = (turn: SandboxTurn, choicesOn: boolean): SandboxTurn => (choicesOn ? turn : { ...turn, choices: [], choicesOff: true });

/** What a re-roll's replay runs read in place of the turn refs (Q26). Each value is also written to its ref,
 *  which the runs outside the replay read. */
interface ReplayFrame {
  location?: GameLocation | null;
  scene?: string[];
  book?: ScriptBook;
  turn?: SandboxTurn;
  memories?: SandboxMemory[];
  met?: readonly string[];
  effectTime?: number;
  /** The turn's start weather; no ref holds it, so later runs read the landed one (Q14). */
  weather?: WeatherKind;
  /** The discovered characters' ids at the turn's start. */
  discoveredIds?: readonly string[];
}

/** What a Regenerate Choices rerun of the After the AI batch answers: not started, no change, or the scripts' list. */
type ChoicesRerun = { ran: false } | { ran: true; changed: false } | { ran: true; changed: true; choices: readonly string[] };

/** What an Inventory pass applies over. */
type InventoryPassFrom = HeldItems & { runtimeItems: readonly RuntimeItem[] };

/** The World Option values a re-roll's scripts and gates read: those the turn was sent with. Undefined reads live, for a
 *  turn saved before the script memory record: its Options stay as they are (Q17, Q44). */
const turnOptionValues = (prev: AITurnResult, preTurnState: GameState): WorldOptionValues | undefined =>
  (prev.scriptMemory ? preTurnState.worldOptionValues ?? NO_WORLD_OPTION_VALUES : undefined);

/** Whether two lists hold the same Item Instances. A commit stores an instance of the list, so identity can't say. */

/** A running turn's view of the history. Each absent field reads live state. */
interface HistoryTurnView {
  /** Story hours the recap's stamps and now-line read. */
  nowHours?: number;
  /** The context values the now-line renders from. */
  values?: TokenValues;
  /** The first trim's picks, on a re-render. */
  picks?: HistoryPicks;
  /** The lore the turn's code left in play. */
  dictionary?: DictionaryEntry[];
  /** The most tokens the history may hold, when a fit rebuilds it for the Formamorph AI window. */
  budgetCap?: number;
}

/** A stat-code run set up but not yet executed: its turn, and the step that lays the result onto live state. */
interface PreparedStatCode {
  turn: StatCodeTurn;
  assembly: ScriptAssembly;
  /** `totals` are those of the action this run is a pass of; absent = the run is its own action. */
  finish: (result: StatCodeTurnResult, totals?: ActionTotals) => LandedScriptRun;
  /** What the run left, with nothing landed: `finish`'s `written`. */
  writtenBy: (result: StatCodeTurnResult) => TurnCodeState | null;
  /** Runs the turn and lands it; null when the run failed or a replay's `signal` or the play's stop fired while it ran. */
  runAndLand: (signal?: AbortSignal) => Promise<LandedScriptRun | null>;
  /** Executes the turn with a replay's run inputs, landing nothing. */
  executeReplay: (input: ReplayRunInput) => Promise<StatCodeTurnResult>;
  /** Runs the turn in the quiet replay; null when it failed. */
  quiet: (input: QuietReplayInput) => Promise<QuietReplayRun | null>;
}

/** What a run reads in place of the live values, and how it lands. */
type StatCodeReads = RunReads & {
  /** Present ⇒ the run is a replay, reading these values in place of the turn refs (Q26). */
  replayView?: ReplayView;
};

/** How the Turn Landing's script runs read. A stat re-roll's runs land nothing once `signal` aborts. */
interface TurnScriptReads {
  signal?: AbortSignal;
  /** The After the AI batch's `latestOptions` over a base. */
  latestOptions?: (base: TurnCodeState | null) => WorldOptionValues | undefined;
  /** The script runs' read source. Absent ⇒ `live`. */
  source?: RunReads["source"];
  /** A stat re-roll's After the AI batch: its replay fields, read as it starts. */
  replayView?: () => ReplayView;
}

/** The traits in force on one slice of saved trait state, and the stats live under the stat gates. The live
 *  pair is derived in two steps because `statEnabled` is read on its own; a paged-back turn and a turn's own
 *  before-box pass both want the pair in one go. */
const activeUnderTraits = (
  stats: PlayerStat[],
  acquired: readonly Trait[],
  disabledTraitIds: readonly string[],
  traitOrder: Parameters<typeof inAuthoredOrder>[1],
  /** The global stats whose Enabled gate fails. */
  off: ReadonlySet<string>,
): Required<Pick<SceneWrites, 'activeStats' | 'activeTraits'>> => ({
  activeTraits: inAuthoredOrder(traitsInForce(acquired, disabledTraitIds), traitOrder),
  activeStats: enabledStats(stats, activeStatEnabled(stats, off)),
});

// The lore chip, whose blocks play fills per turn instead of from the scene.
// eslint-disable-next-line no-restricted-syntax -- a prompt token id, not text
const DICTIONARY_VARIABLE = variableForToken('<DICTIONARY>')!;

// A stable empty array for turns with no scene image, so the panel's prop identity doesn't churn.
const EMPTY_IMAGES: string[] = [];

// The mobile game view's three panels, left to right.
const MOBILE_PANEL_TABS = [
  { value: "character", icon: NotebookText, get label() { return i18n.t(($) => $.play.gameView.mobileTabs.story); } },
  { value: "game", icon: Gamepad2, get label() { return i18n.t(($) => $.play.gameView.mobileTabs.game); } },
  { value: "status", icon: HeartPulse, get label() { return i18n.t(($) => $.play.gameView.mobileTabs.status); } },
] as const;
type MobilePanel = (typeof MOBILE_PANEL_TABS)[number]["value"];

// Past the 300 ms quote recolor fade, so dropping a turn's early quotes changes nothing on screen.
const RECOLOR_SETTLE_MS = 400;
const NO_CARD_ROWS: ReadonlyMap<string, PlayerViewEntity> = new Map();
const NO_PICK_IDS: ReadonlySet<string> = new Set();

// What each named turn failure tells the player. `connection` and `emptyNarration` speak for themselves at
// the call site, so they get their own text there rather than a case here.
const turnErrorMessage = (kind: TurnErrorKind): string => {
  switch (kind) {
    case "notFound": return i18n.t(($) => $.play.gameView.turnError.notFound);
    case "badRequest": return i18n.t(($) => $.play.gameView.turnError.badRequest);
    case "parse": return i18n.t(($) => $.play.gameView.turnError.parse);
    case "connection":
    case "emptyNarration":
    case "unknown":
      return i18n.t(($) => $.play.gameView.turnError.other);
  }
};

// Cap on older turns rehydrated to full text per turn — rehydration is a targeted aid, not bulk restore.
const DIGEST_MAX_REHYDRATIONS = 3;

const NO_OWNED_TRAITS: OwnedTraitPicks = {};
const NO_PASSES: ReadonlySet<BackgroundPassKind> = new Set();

/** A transport request plus the view's own status-label switch. */
interface ViewRequest extends TransportRequest {
  /** Skips the status label; a concurrent batch sets one label itself. */
  quiet?: boolean;
  /** Answers the request in place of the network, for a scripted turn. */
  fetchImpl?: typeof fetch;
  /** The player turn a pipeline pass belongs to; a call with none and no `attachTurnId` is a Formamorph AI turn of its own. */
  turnKey?: string;
}

/** A scripted turn's stand-in replies: its narration and choices streams. */
interface TurnScript {
  narration: typeof fetch;
  choices: typeof fetch;
}

/** The passes a scripted turn runs; every other one would ask a real endpoint. */
// eslint-disable-next-line no-restricted-syntax -- pass ids, not text
const SCRIPTED_PASSES = new Set(['narration', 'choices']);

const isQuestionOpen = () => scriptPrompts.pending().some(({ request }) => !isNotice(request));
// A replayed On Call run's host: asks go to the line; tells, shows and toasts stay as the turn recorded them (Q33).
const replayedCallPrompts = tellHost(scriptPrompts, 'call', () => {}, () => {});

/** What the player wrote by hand in `state`, which a restored snapshot keeps from the live game. */
const handWrittenOf = ({ characterData, playerNotes, gameplayText }: GameState) => ({ characterData, playerNotes, gameplayText });

/** Calls `render` only while mounted, so a closed dialog's body costs the parent's render nothing. */
function RenderMounted({ render }: { render: () => React.ReactNode }) {
  return <>{render()}</>;
}

const GameViewer = ({
  initialTraits = [],
  initialOwnedTraits = NO_OWNED_TRAITS,
  initialOptionValues = NO_WORLD_OPTION_VALUES,
  initialCharacterData,
  initialLocationId = null,
  initialDictionaries = null,
  initialCharacters = null,
  initialPersona = null,
  initialSaveId = null,
  onExitToMenu,
}: GameViewerProps) => {
  // AbortController reference for canceling AI requests
  const abortControllerRef = useRef<AbortController | null>(null);
  // The live turn whose landing runs. A Stop leaves it running and the game busy until it ends.
  const landingControllerRef = useRef<AbortController | null>(null);
  // Aborts when a loaded save replaces the play. A run captures `playSignal()` at its start and lands nothing after that.
  const playControllerRef = useRef<AbortController | null>(null);
  const playSignal = useCallback(() => (playControllerRef.current ??= new AbortController()).signal, []);
  const { t } = useTranslation(['play', 'shared', 'game']);
  // Names are read through `useResolvedWorld()` below — that is what keeps one name from resolving
  // differently per use site. The two `authored*` collections are the exception, and only for *seeding
  // state*: a resolved name stored in state stops being resolvable, so it would freeze the pins that
  // happened to be active when the game started.
  const {
    playStats: authoredStats,
    statGroups: authoredStatGroups,
    traits: authoredTraits,
    locations: authoredLocations,
    connections: authoredConnections,
    dictionaries,
    placeholders: worldPlaceholders,
    placeholderOwners,
    worldScripts,
    stats: worldStats,
    traitGroups: worldTraitGroups,
    worldTools,
    items: worldItems,
    slots: worldSlots,
    bodies: worldBodies,
    placements: worldPlacements,
    currencies: worldCurrencies,
    effects: worldEffects,
    options: worldOptions,
    worldOverview,
    worldId,
    supporterCopy,
    worldLoaded,
    isWorldDirty,
    worldChangedElsewhere,
    loadWorldData,
    getWorldData,
    playEntities: authoredEntities,
  } = useGameData();

  // World README popup — shown once on entry (new game or save load) when the world has README text and
  // its per-world "show readme" flag is on. The flag is shared with the main-menu "Show Readme" toggle.
  const { showReadme, setShowReadme } = useReadmeVisibility();
  const readmeText = worldOverview?.readme?.trim() ?? "";
  const [showReadmeModal, setShowReadmeModal] = useState(false);
  const [readmePending, setReadmePending] = useState(() => !!readmeText && showReadme(worldId));

  // A world may supply its own narration system prompt; the player can decline it per world from the
  // main-menu details popup. Resolved below, after the preset's own prompt is destructured.
  const { applyWorldPrompt } = useWorldPromptOptOut();

  // The whole settings bag is kept as well as the destructured fields: buildImageRequest reads the image
  // preset off it, so the scene path and the editor's dialog cannot drift apart on request shape.
  const settings = useSettings();

  // A world may also be pinned to a prompt preset. Held for as long as this view is mounted — covering a
  // new game and a loaded save alike — so every prompt resolves against it without touching the player's
  // global selection. Re-pinning from Settings writes back through `setWorldPreset`.
  const { worldPreset, setWorldPreset } = useWorldPromptPresets();
  const { beginSessionPreset, endSessionPreset, promptAttachments } = settings;
  // A library folder can carry a preset for every world inside it. The world's own pin still wins, and a
  // level naming a deleted preset drops silently to the next — the arrangement is read straight from
  // device-local storage, since it is a library preference the game never writes back to.
  const groupPreset = useMemo(
    () => (worldId ? groupPromptPreset(loadTabOrganization('worlds'), worldId) : undefined),
    [worldId],
  );
  useEffect(() => {
    const effective = resolveEffectivePreset(worldPreset(worldId), groupPreset, {
      presets: settings.promptPresets,
    });
    beginSessionPreset(effective.presetId, (id) => setWorldPreset(worldId, id));
    return () => endSessionPreset();
    // Re-runs only when the world or its folder's preset changes; `worldPreset`/`setWorldPreset` and the
    // preset list are recreated every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs per world and folder preset only
  }, [worldId, groupPreset, beginSessionPreset, endSessionPreset]);
  const {
    bgmEnabled,
    musicVolume,
    language,
    paragraphLimit,
    markdownOutput,
    // Applied at every seam that sends narration history.
    stripLinksAndImages: stripMedia,
    streamNarrationAudio,
    // Per-prompt endpoint routing: every AI call resolves its own target, so a prompt pinned to another
    // preset sends there. An unpinned prompt resolves to the active endpoint.
    resolveEndpointForKind,
    disableEndpointOverride,
    systemPrompt: presetSystemPrompt,
    choicesPrompt,
    statUpdatesPrompt,
    locationChangePromptText,
    choicesEnabled,
    statUpdatesEnabled,
    revealSpec,
    revealMinDuration,
    revealMinStagger,
    locationChangeEnabled,
    locationAutoApply,
    entityMovement,
    narrationVerbatimTurns,
    thinkingVerbatimTurns,
    thinkingMode,
    noteReasoningReply,
    noteSchemaRejected,
    thinkingPrompt,
    memoryDigests,
    limitMemories,
    memoryLimit: storedMemoryLimit,
    memoryPriority,
    semanticLore,
    sceneRecall,
    limitDiaryEntries,
    diaryEntryLimit,
    diaryPriority,
    timeContext,
    aiClock,
    fixedTurnHours,
    nowLinePrompt,
    timePassedPrompt,
    openingTimePrompt,
    openingTimeUserPrompt,
    weatherPrompt,
    weatherUserPrompt,
    timePassedUserPrompt,
    concurrentTurnRequests,
    toolsEnabled,
    autosaveEnabled,
    autosaveSlots,
    limitActiveCharacters,
    activeCharacterLimit,
    summaryPrompt,
    characterDiaries,
    describeCharacters,
    diaryPrompt,
    directorPrompt,
    directorUserPrompt,
    characterPrompt,
    storyboardPrompt,
    narrationUserPrompt,
    oocDirectivePrompt,
    actionListPrompt,
    effectsPrompt,
    recapUserPrompt,
    rehydrateUserPrompt,
    choicesUserPrompt,
    statUpdatesUserPrompt,
    locationChangeUserPrompt,
    moveCheckPrompt,
    moveCheckUserPrompt,
    narratedMovePrompt,
    narratedMoveUserPrompt,
    entityLocationPrompt,
    entityLocationUserPrompt,
    summaryUserPrompt,
    milestoneSelectPrompt,
    milestoneSelectUserPrompt,
    // Scene images: the tag pass's prompts and the toggles. buildImageRequest reads the rest of the
    // provider config off `settings`; provider and model pick the scene line's form.
    sceneTagsPrompt,
    sceneTagsUserPrompt,
    discoverEntityPrompt,
    discoverEntityUserPrompt,
    inventoryPrompt,
    inventoryUserPrompt,
    sceneImageAuto,
    imageTagPrompt,
    imageCleanTags,
    imageProvider,
    imageModel,
    imageGenDisabled,
    imageLandscapeWidth,
    imageLandscapeHeight,
    showSilentRequests,
    activeSectionStyle,
    statTextPrompts,
    locationBackground,
    weatherBackground,
    weatherForeground,
    backgroundOverlay,
    allTools,
    enabledTools,
  } = settings;

  // The prompts this world actually runs on. Every reference below is a resolved value, so the opening
  // scene, the turn pipeline, and the standalone re-rolls all agree; passes the world can't override keep
  // reading their preset fields directly. One opt-out declines all three at once.
  const declinedWorldPrompts = !applyWorldPrompt(worldId);
  const systemPrompt = resolveWorldPrompt(worldOverview, 'narration', presetSystemPrompt, declinedWorldPrompts);
  const resolvedChoicesPrompt = resolveWorldPrompt(worldOverview, 'choices', choicesPrompt, declinedWorldPrompts);
  const resolvedStatUpdatesPrompt =
    resolveWorldPrompt(worldOverview, 'statUpdates', statUpdatesPrompt, declinedWorldPrompts);
  const worldStatPromptApplies = appliedWorldPrompt(worldOverview, 'statUpdates', declinedWorldPrompts) !== null;

  const {
    setCharacterData,
    setVisibleEntities,
    setCurrentLocation,
    setGlobalStats,
    globalStats: rawGlobalStats,
    globalTraits,
    setGlobalTraits,
    disabledTraitIds,
    setDisabledTraitIds,
    appliedTraitValues,
    setAppliedTraitValues,
    cascadeOffTraitIds,
    setCascadeOffTraitIds,
    ownedTraits,
    setOwnedTraits,
    entityStats,
    setEntityStats,
    entityStatBaseline,
    setEntityStatBaseline,
    resetEntityStats,
    entityPositions,
    setEntityPositions,
    uniqueStates,
    setUniqueStates,
    genericStates,
    entityHides,
    setGenericStates,
    setEntityHides,
    currentBook,
    applyFollowerState,
    placeCast,
    currentFollowers,
    metEntities,
    setMetEntities,
    seededOwnerIds,
    setSeededOwnerIds,
    playedLibraryPersonaIds,
    setPlayedLibraryPersonaIds,
    strangerAliases,
    setStrangerAliases,
    setSelectedEntityId,
    codePins,
    setCodePins,
    loreToggles,
    setLoreToggles,
    mediaOverrides,
    setMediaOverrides,
    worldOptionValues,
    setWorldOptionValues,
    itemInstances,
    setItemInstances,
    itemEffects,
    setItemEffects,
    modifiers: modifierCopies,
    setModifiers: setModifierCopies,
    bodies,
    setBodies,
    runtimeItems,
    setRuntimeItems,
    statDeltas,
    addLogEntry,
    addSystemLogEntry,
    setContextMemoryIds,
    setRehydratedMemoryIds,
    logEntries,
    gameTime,
    setGameTime,
    startHour,
    setStartHour,
    weather,
    setWeather,
    playerStartLocationId,
    setPlayerStartLocationId,
    openingPlacement,
    setOpeningPlacement,
    calendar,
    logsEndRef,
    choices,
    setChoices,
    isGameStarted,
    setIsGameStarted,
    playerInput,
    setPlayerInput,
    isWaitingForAI,
    setIsWaitingForAI,
    isRevealingNarration,
    setIsRevealingNarration,
    setNarrationSettled,
    fullMessageHistory,
    setFullMessageHistory,
    setDisplayedMessages,
    currentPage,
    setUserPage,
    totalPages,
    isViewingPast,
    viewTraits,
    viewDisabledTraitIds,
    viewOwnedTraits,
    viewEntityStats,
    viewBodies,
    viewLocationId,
    gameStates,
    visibleEntities,
    setGameStates,
    setPlayerLookStats,
    setViewEntityStatEnabled,
    setViewEntityLookTraits,
    playerNotes,
    setPlayerNotes,
    saveGame,
    autosaveGame,
    loadGame,
    saveLoads,
    personaPending,
    saveCurrentGameState,
    loadGameState,
    discoveredEntities,
    setDiscoveredEntities,
    suppressedCharacterNames,
    setRuntimeDictionaries,
    runtimeDictionaries,
    libraryDictionaries,
    playthroughDictionaries,
    memoryPins,
    setMemoryPins,
    setEntityVisualPreference,
    setEntityImageIndex,
    setLocationImageIndex,
    personaRef,
    setPersonaRef,
    milestoneSelection,
    setMilestoneSelection,
    turnTextEdits,
    setTurnTextEdits,
    memoryNotes,
    setMemoryNotes,
    contextMemoryIds,
    rehydratedMemoryIds,
    sceneImages,
    setSceneImages,
    actionAttachments,
    setActionAttachments,
    pendingAttachments,
    setPendingAttachments,
    actionList,
    setActionList,
    itemRedos,
    setItemRedos,
    revertManualStatEditPage,
    commitManualStatEdit,
    commitManualEntityStatEdit,
    sentActions,
    setSentActions,
    scriptTells,
    setScriptTells,
    mentionReadings,
    setMentionReadings,
    mentionCorrections,
    setMentionCorrections,
    correctedReadings,
    openingAction: openingTurnAction,
    setOpeningAction: setOpeningTurnAction,
    drawnOpening,
    setDrawnOpening,
    itemInstances: heldItemInstances,
    setActiveTab: setRightTab,
    carriedSupporterCopy,
    viewWeather,
    viewGameTime,
  } = useGameplay();
  // Read by the location and landing sites between renders, so a move and a weather write in one batch agree.
  const weatherRef = useRef(weather);
  weatherRef.current = weather;
  // The story clock a between-turn weather set reads for the nightfall rule.
  const storyClockRef = useRef({ gameTime, calendar });
  storyClockRef.current = { gameTime, calendar };
  const weatherOn = hasWeather(worldOverview.weather);
  // The drawn Opening or the world authored the start weather, so page one needs no Weather Pass. Not saved:
  // only the opening turn reads it.
  // The ref serves a turn sent in the same handler; the state renders the Weather chip.
  const startWeatherSetRef = useRef(false);
  const [startWeatherSet, setStartWeatherSetState] = useState(false);
  const setStartWeatherSet = useCallback((authored: boolean) => {
    startWeatherSetRef.current = authored;
    setStartWeatherSetState(authored);
  }, []);
  // The latest Weather Change, numbered so the same change twice still reads as new. A null change is a
  // load, New Game or redraw: it stops a playing foreground effect and starts none.
  const [weatherChange, setWeatherChange] = useState<{ change: WeatherChange | null; seq: number } | null>(null);
  const weatherSeqRef = useRef(0);
  /** Reports a Weather Change when what the player experiences differs. */
  const reportWeather = useCallback((change: WeatherChange | null) => {
    if (!change) return;
    weatherSeqRef.current += 1;
    setWeatherChange({ change, seq: weatherSeqRef.current });
  }, [worldOverview]);
  const clearWeatherChange = useCallback(() => {
    weatherSeqRef.current += 1;
    setWeatherChange({ change: null, seq: weatherSeqRef.current });
  }, []);
  // DEV: `__fmDev.weatherChange()` reads the latest Weather Change.
  const weatherChangeRef = useRef(weatherChange);
  weatherChangeRef.current = weatherChange;
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    return registerDevHook('weatherChange', () => weatherChangeRef.current);
  }, []);
  // DEV: `__fmDev.fireWeather('storm')` sets the World Weather as a script set would, firing its foreground.
  const fireWeatherRef = useRef<(kind: WeatherKind) => void>(() => {});
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    return registerDevHook('fireWeather', (kind: WeatherKind) => fireWeatherRef.current(kind));
  }, []);
  const {
    show: showStatDeltas, add: addStatDeltas, hold: holdStatDeltas, settle: settleStatDeltas,
    drain: drainStatDeltas, drop: dropStatDeltas,
  } = statDeltas;

  // --- Placeholder resolution, before anything reads a name ---------------------------------------------
  // One hook, shared with the gameplay panels, so the two cannot resolve a name differently. Below this line
  // an entity/location/stat/trait/dictionary name is a plain string with no chips left in it. The `raw*`
  // values above stay untouched for roll priming, which has to see the chips it is rolling for.
  const {
    entities, locations, connections, stats, traits, traitGroups, dictionary, globalStats, viewStats,
    currentLocation, traitOrder, pins, pinsFor: resolvedPinsFor, resolvePH, resolveFor, resolveWith, resolveOpening, resolveTraitText,
    resolveTraitFor, resolveEntityText, resolveEntityFor, entitiesFor, playerNames, persona, traitEntities, traitLibrary, codeEntities,
    presentEntitiesUnder, worldPersonas, customPersona: resolvedCustomPersona, pinBlueprints, inPlay,
  } = useResolvedWorld();
  // The refs are set further down; a callout reads them only after a commit.
  const { announce: announceCallouts, lookup: calloutLookup } = useModifierCalloutHost(resolvePH, (holderId, statId) =>
    regenUnitOf((holderId === GLOBAL_STATS_HOLDER ? globalStatsRef.current : entityStatsRef.current[holderId])?.find((stat) => stat.id === statId) ?? {}));
  const liveGate = useLiveGateInput();
  usePersonaNotice();
  // The authored slice inventory operations read, with every entity whose Body pick play reads.
  const inventoryWorld = useMemo(() => ({
    items: worldItems, slots: worldSlots, bodies: worldBodies, entities: bodyPickEntities(entities, worldPersonas, resolvedCustomPersona),
  }), [worldItems, worldSlots, worldBodies, entities, worldPersonas, resolvedCustomPersona]);
  // Whether an After the AI script can change the choices, so a turn holds them until that batch lands (Q7, Q8).
  // The entities are every one whose scripts run: the played one and the picked library ones included.
  const worldScriptsChangeChoices = useMemo(() => scriptsChangeChoices({
    scripts: worldScripts, stats: worldStats, statGroups: authoredStatGroups, traits: authoredTraits, traitGroups: worldTraitGroups,
    entities: [...codeEntities.world, ...codeEntities.library], placeholders: worldPlaceholders,
  }), [worldScripts, worldStats, authoredStatGroups, authoredTraits, worldTraitGroups, codeEntities, worldPlaceholders]);
  // The world as the Scripts tab reads it, whose row order a turn's scripts run in. The library entities have no row.
  const scriptTabWorld = useMemo(() => ({
    scripts: worldScripts, stats: worldStats, statGroups: authoredStatGroups, traits: authoredTraits, traitGroups: worldTraitGroups,
    entities: codeEntities.world, placeholders: worldPlaceholders,
  }), [worldScripts, worldStats, authoredStatGroups, authoredTraits, worldTraitGroups, codeEntities, worldPlaceholders]);
  // The session's rolls for the init effect's pins, and its Placeholder Set with the library's lists.
  const {
    rolls: sessionRolls, placeholders, setPersona: setSessionPersona, setLibraryAdditions: setSessionLibraryAdditions,
  } = usePlaceholderSession();

  // --- Active traits and what they switch on ------------------------------------------------------------
  // A chosen trait the player has switched off contributes nothing: no AI text, no stat toggle, no pin. Its
  // stat *changes* were reversed at the moment it was switched off (see toggleTrait), so they aren't
  // recomputed here. Authored order decides precedence when two active traits target the same thing.
  // The save froze each chosen trait as the world stood on turn 1; the world owns its authoring, so read it
  // back before anything derives from it.
  const chosenTraits = useMemo(() => refreshChosenTraits(globalTraits, traits), [globalTraits, traits]);
  /** What the owner resolver reads: the authored world. */
  const ownerWorld = useMemo(
    () => ({ traits: authoredTraits, traitGroups, entities: traitEntities }),
    [authoredTraits, traitGroups, traitEntities],
  );
  // The per-turn settle reads this at the render that holds the turn's advanced clock.
  const daypart = daypartAt(gameTime, calendar);
  // Every turn commit's gates read the Drawn Opening from the save record (Q11).
  const playOpening = usePlayOpening();
  /** A stat re-roll's Options, the ones its turn was sent with, and the `over` its render holds in their place. Runs that
   *  close over that render read them, as the live turn's close over the send; a later render reads its own (Q44). */
  const turnOptionsRef = useRef<{ over: WorldOptionValues; sent: WorldOptionValues } | null>(null);
  const optionsRead = useCallback(
    () => (turnOptionsRef.current?.over === worldOptionValues ? turnOptionsRef.current.sent : worldOptionValues),
    [worldOptionValues],
  );
  const pinsFor = useCallback<typeof resolvedPinsFor>(
    (codePins, over = {}) => resolvedPinsFor(codePins, { ...over, optionValues: over.optionValues ?? optionsRead() }),
    [resolvedPinsFor, optionsRead],
  );
  /** The authored world every owner's trait gates read: the traits, the groups, who the player is, each
   *  present owner's tree under that persona, and the story clock's daypart. */
  const gatedWorld = useCallback(
    (ref: PersonaRef | undefined = personaRef): TraitWorld => ({
      traits: authoredTraits, groups: traitGroups, persona: ref ?? { source: 'none' }, daypart, weather, opening: playOpening,
      items: worldItems, itemInstances: heldItemInstances, options: worldOptions, optionValues: optionsRead(),
      statGatesOff: inPlay.offStats,
      // A persona change reads this before its render, so its entities and library are the ones under `ref`.
      entities: ref === personaRef ? worldEntitiesOf(entities, persona) : presentEntitiesUnder(ref),
      ...inPlayOwners(ownerWorld, ref, libraryUnder(traitLibrary, personaRef, ref), ownedTraits),
    }),
    [authoredTraits, traitGroups, daypart, weather, playOpening, worldItems, heldItemInstances, worldOptions, optionsRead, inPlay.offStats, entities, persona, personaRef, ownerWorld, traitLibrary, presentEntitiesUnder, ownedTraits],
  );
  const everyOwnerTree = useMemo(() => allOwnerTrees(ownerWorld, traitLibrary), [ownerWorld, traitLibrary]);
  /** Owned trait state as play commits it. */
  const recordOwned = useCallback<RecordOwned>((owned) => recordOwnedModifiers(owned, everyOwnerTree), [everyOwnerTree]);
  /** The gameplay slice the trait runtime reads and rewrites. */
  const traitState = useMemo<TraitRuntimeState>(
    () => ({
      stats: globalStats, traits: chosenTraits, disabledTraitIds, appliedValues: appliedTraitValues, cascadeOffTraitIds, ownedTraits,
      entityStats,
    }),
    [globalStats, chosenTraits, disabledTraitIds, appliedTraitValues, cascadeOffTraitIds, ownedTraits, entityStats],
  );
  // The equip check, the panel and the prompts read each owner's Body in force, Body Modifiers included (Q13, Q54).
  const bodyPicks = useMemo(
    () => bodyPicksInPlay(bodies, traitState, gatedWorld(), { items: worldItems, effects: worldEffects }),
    [bodies, traitState, gatedWorld, worldItems, worldEffects],
  );
  const inventoryWorldInForce = useMemo(
    () => ({ ...inventoryWorld, modifierPicks: bodyPicks, basePicks: bodies.base }),
    [inventoryWorld, bodyPicks, bodies.base],
  );
  const sceneEquipment = useMemo(() => ({ world: inventoryWorldInForce, persona: personaRef }), [inventoryWorldInForce, personaRef]);
  // A Custom Persona pick lies dormant under a world persona, so only the held picks are active.
  const activeTraits = useMemo(() => {
    const off = new Set(disabledTraitIds);
    return inAuthoredOrder(heldGlobalTraits(chosenTraits, gatedWorld()).filter((t) => !off.has(t.id)), traitOrder);
  }, [chosenTraits, disabledTraitIds, traitOrder, gatedWorld]);
  // The traits whose stat effects are in force: the active world traits, then every entity's global
  // rows. Bounds, stat toggles and stat code all read this set; the AI text reads `activeTraits`.
  const statTraits = useMemo(
    () => statTraitsInForce({ traits: chosenTraits, disabledTraitIds, ownedTraits, entityStats }, gatedWorld()),
    [chosenTraits, disabledTraitIds, ownedTraits, entityStats, gatedWorld],
  );
  /** The stat traits in force on a saved slice, under the current persona. */
  const inForceOn = useCallback(
    (
      held: Pick<TraitRuntimeState, 'ownedTraits'> & { acquired: readonly Trait[]; disabledTraitIds: readonly string[] }, entityStats?: EntityStatValues,
      optionValues?: WorldOptionValues,
    ) => statTraitsInForce(
      { traits: held.acquired, disabledTraitIds: held.disabledTraitIds, ownedTraits: held.ownedTraits, entityStats },
      worldHolding(gatedWorld(), undefined, optionValues),
    ),
    [gatedWorld],
  );

  // Runtime characters (Slice 2): director-invented characters promoted to persisted entities this
  // playthrough behave like authored ones — union them into the AI-pipeline roster, each carrying the
  // location it was invented at, so the location-scoped context rosters it like anyone else.
  // Discovered entities are minted at runtime from AI prose, so their names never carry chips.
  const discoveredInPlay = useMemo(() => inPlay.discoveredOn(discoveredEntities), [inPlay, discoveredEntities]);
  const allEntities = useMemo(
    () => [...entities, ...discoveredAsEntities(discoveredInPlay)],
    [entities, discoveredInPlay],
  );
  const quoteColors = useMemo(
    () => speakerColors(
      [...authoredEntities, ...discoveredAsEntities(discoveredEntities)],
      persona?.entity,
    ),
    [authoredEntities, discoveredEntities, persona],
  );
  // Where the cast stands now, runtime characters included.
  const liveStandings = useMemo<Standings>(
    () => ({ positions: { ...runtimePositions(discoveredEntities), ...entityPositions }, generics: genericStates, hides: entityHides }),
    [discoveredEntities, entityPositions, genericStates, entityHides],
  );
  // The names a script's diary lines land under, by entity id.
  const diaryNames = useMemo(
    () => Object.fromEntries([...traitLibrary, ...allEntities].map((entity) => [entity.id, entity.name])),
    [traitLibrary, allEntities],
  );
  // The Map's live roster: every entity where it stands, named or unknown by what the player has heard.
  const presence = usePresence();
  const { byId: presenceById } = presence;
  const inSceneBeforeTurn = useInSceneBeforeTurn();
  const mapReachSet = useMemo(
    () => mapReach(currentLocation?.id, locations, connections),
    [currentLocation?.id, locations, connections],
  );
  const mapEntities = useMemo(() => mapRoster(presenceById.values(), mapReachSet), [presenceById, mapReachSet]);
  // Everything a capitalized word in the narration might be OTHER than a new character. Feeds the
  // narration name extractor so a place, a stat, a trait, a lore term, a wildcard value or the player
  // never gets promoted to a person. Location names include the whole world, not just here — the
  // narration routinely names somewhere the player isn't.
  // Split by kind: only real people carry the surname rule, because the last word of a location or
  // trait would block candidates for nothing (measured on real worlds: `office`, `demi-human`,
  // `studio`, `skill`). Location names cover the whole world, not just here — the narration routinely
  // names somewhere the player isn't.
  const characterExclusions = useMemo(
    () => worldNameExclusions({ entities: allEntities, playerNames, locations, stats, traits, dictionary, placeholders, playerNotes }),
    [allEntities, playerNames, locations, stats, traits, dictionary, placeholders, playerNotes],
  );

  const rescanExclusions = useMemo(
    () => ({ ...characterExclusions, suppressed: suppressedCharacterNames }),
    [characterExclusions, suppressedCharacterNames],
  );
  const rescanScene = useNarrationRescan({ entities: allEntities, exclusions: rescanExclusions });
  // Cluster pools read the world's own names only, so a pool keeps its name after a discovery or a deletion;
  // the discover pass blocks discovered and suppressed names itself (Q73).
  const clusterExclusions = useMemo(
    () => ({
      ...characterExclusions,
      characters: [...entityExclusions(entities).characters, ...playerNames.map((n) => (n ?? '').trim()).filter(Boolean)],
    }),
    [characterExclusions, entities, playerNames],
  );

  /** Who belongs at `loc` — authored cast plus any discovered/visiting character anchored there. */
  const presentIdsAt = useCallback(
    (loc: GameLocation | null | undefined): string[] => presentEntityIds(allEntities, liveStandings, loc?.id),
    [allEntities, liveStandings],
  );
  /** Meets each entity at `loc` that `narration` names. Followers count as here before their move renders. */
  const meetNamed = useCallback((narration: string, loc: GameLocation | null | undefined) => {
    const ids = introducedIds(narration, allEntities, [...presentIdsAt(loc), ...currentFollowers()]);
    if (ids.length) setMetEntities((met) => withMet(met, ids));
  }, [presentIdsAt, allEntities, currentFollowers, setMetEntities]);
  const metEntitiesRef = useRef(metEntities);
  metEntitiesRef.current = metEntities;
  // A turn's own cast writes ahead of the render, so its Inventory pass reads this turn's story aliases.
  const strangerAliasesRef = useRef(strangerAliases);
  strangerAliasesRef.current = strangerAliases;
  /** The met test for a met-in-play list, with the start rule for the played persona. */
  const metCheckFor = useCallback(
    (met: readonly string[]) => metCheck(met, persona?.entity ?? null, locations, new Set(discoveredInPlay.map((d) => d.entity.id))),
    [persona, locations, discoveredInPlay],
  );
  /** Who a choices re-roll's scripts read as met, at the turn's start. Null outside one: the live list. */
  const turnMetRef = useRef<readonly string[] | null>(null);
  /** The ids of everyone the player has met now: the met-in-play list plus the start rule. */
  const metIdsOf = useCallback((met: readonly string[]): string[] => {
    const isMet = metCheckFor(met);
    return allEntities.filter(isMet).map((entity) => entity.id);
  }, [allEntities, metCheckFor]);
  const metIdsNow = useCallback((): string[] => metIdsOf(turnMetRef.current ?? metEntitiesRef.current), [metIdsOf]);
  // What each turn's Mention Reading adds: participants for In Scene and the diary passes, characters its
  // clusters qualify for the discover pass (Q73), and the bracketed narration the digest and diary passes read
  // (Q53). Undefined with the feature off.
  const readingNames = useMemo(
    () => readingNamesFor(settings.characterMentions, correctedReadings, allEntities, clusterExclusions),
    [settings.characterMentions, correctedReadings, allEntities, clusterExclusions],
  );
  const memoryNarration = useMemo(() => {
    const isMet = metCheckFor(metEntities);
    const { labels } = strangersInPlay(allEntities, isMet, strangerAliases);
    return memoryNarrationFor(settings.characterMentions, correctedReadings, knownNameFor(allEntities, isMet, labels));
  }, [settings.characterMentions, correctedReadings, allEntities, metCheckFor, metEntities, strangerAliases]);
  // An edit to the latest page can name someone too.
  const rescanNarration = useCallback((page: number, narration: string): string[] => {
    const participants = rescanScene(page, narration);
    if (page === totalPages) meetNamed(narration, currentLocation);
    return participants;
  }, [rescanScene, totalPages, meetNamed, currentLocation]);

  // Two narration reveal styles, chosen by the Fade-in Narration setting: `fadeReveal` releases whole
  // sentences paced to Streamdown's per-word fade; `smoothReveal` is the classic character crawl that
  // trails the stream at its arrival rate. Only the selected one is fed per turn.
  const fadeReveal = useSentenceReveal(setGameplayText, revealMinStagger, revealMinDuration);
  const smoothReveal = useSmoothedReveal(setGameplayText);
  // Which reveal drives narration: any effect enabled ⇒ the paced fade path; none ⇒ the smooth crawl.
  const fadeRevealActive = revealActive(revealSpec);
  // A past page shows: release narration as it arrives, so the return shows it all and paces what follows.
  const setFadeRevealSkipping = fadeReveal.setSkipping;
  useEffect(() => {
    setFadeRevealSkipping(isViewingPast && isRevealingNarration);
  }, [isViewingPast, isRevealingNarration, setFadeRevealSkipping]);

  // Quote colors stream in with the paced reveal (Q72): each quote is read early and the pacer holds for it.
  const [quoteReader] = useState(createStreamingQuoteReader);
  // The live turn's early quotes; the committed turn keeps them until its full-turn reading lands.
  const [liveQuotes, setLiveQuotes] = useState<LiveQuotes | null>(null);
  // How this turn reads a quote early, or null when it does not; set below, once the model state is known.
  const quoteReadRef = useRef<ReadQuotes | null>(null);
  const setQuoteGate = fadeReveal.setGate;
  const beginQuoteReading = useCallback((read: ReadQuotes | null = quoteReadRef.current) => {
    quoteReader.begin(read);
    setQuoteGate(read ? quoteReader.gate : null);
    setLiveQuotes(read ? quoteReader.live() : null);
  }, [quoteReader, setQuoteGate]);
  const quoteReadingListener: NarrationListener = (event) => {
    if (event.type === "opened" || event.type === "retract") beginQuoteReading();
    else if (event.type === "display") quoteReader.update(event.text, false);
    else if (event.type === "finished") quoteReader.update(event.text, true);
    else if (event.type === "canceled") quoteReader.cancel();
  };
  useEffect(() => () => quoteReader.cancel(), [quoteReader]);

  // Slash-command preview (e.g. `/markdown test`): drives the narration reveal with local text, off the AI path.
  const [commandPreview, setCommandPreview] = useState(false);
  // The `/choices test` choices; null for a narration-only preview.
  const [commandChoices, setCommandChoices] = useState<CommandChoices | null>(null);
  const commandTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Bumped per run, so a stopped run's pending drain can't commit into the next one.
  const commandRun = useRef(0);
  const [commandRunId, setCommandRunId] = useState(0);

  const stopCommandPreview = useCallback(() => {
    commandRun.current++;
    if (commandTimer.current !== null) {
      clearTimeout(commandTimer.current);
      commandTimer.current = null;
    }
    quoteReader.cancel();
    setLiveQuotes(null);
    setCommandPreview(false);
    setCommandChoices(null);
  }, [quoteReader]);

  // Replays `text` at `schedule`'s wall-clock times through `onArrive`, then calls `onEnd`.
  const replaySchedule = useCallback((
    text: string, schedule: RevealArrivalEvent[], onArrive: (slice: string) => void, onEnd: () => void,
  ) => {
    const run = commandRun.current;
    const startedAt = performance.now();
    let i = 0;
    const step = () => {
      if (run !== commandRun.current) return;
      // Fire every arrival event that's due, then reschedule for the next.
      while (i < schedule.length && performance.now() - startedAt >= schedule[i].atMs) {
        onArrive(text.slice(0, schedule[i].chars));
        i++;
      }
      if (i >= schedule.length) {
        commandTimer.current = null;
        onEnd();
        return;
      }
      commandTimer.current = setTimeout(step, Math.max(0, schedule[i].atMs - (performance.now() - startedAt)));
    };
    step();
  }, []);

  const pushPreviewNarration = useCallback((slice: string) => {
    // The reader sees each arrival before the pacer, so a new quote is gated before it can show.
    quoteReader.update(slice, false);
    // Whole sentences only, so the fade never shows a late trim of the unfinished tail.
    if (fadeRevealActive) fadeReveal.push(completeSentencePrefix(slice), completeSentenceCount(slice));
    else smoothReveal.push(slice);
  }, [fadeReveal, smoothReveal, fadeRevealActive, quoteReader]);

  const finishPreviewNarration = useCallback((text: string) => {
    quoteReader.update(text, true);
    if (fadeRevealActive) fadeReveal.finish(text);
    else smoothReveal.finish(text);
  }, [fadeReveal, smoothReveal, fadeRevealActive, quoteReader]);

  // `read` reads a preview's quotes early; without it the preview reads none.
  const startCommandPreview = useCallback((choices: CommandChoices | null, read: ReadQuotes | null = null) => {
    stopCommandPreview();
    setCommandRunId(commandRun.current);
    setCommandPreview(true);
    setCommandChoices(choices);
    beginQuoteReading(fadeRevealActive ? read : null);
    fadeReveal.reset();
    smoothReveal.reset();
  }, [stopCommandPreview, fadeReveal, smoothReveal, beginQuoteReading, fadeRevealActive]);

  // Replay a fixed narration through the REAL reveal path (pacer → renderer) at a scripted arrival
  // timing, so the reveal can be eyeballed/recorded reproducibly without the AI. The profile (see
  // revealTestScripts) picks the arrival pattern — default `burst` reproduces the LM Studio signature.
  // The pacer measures arrival timing itself (via Date.now on each push), so replaying the schedule at
  // real wall-clock times reproduces production pacing exactly, with no estimator to mirror here.
  const runMarkdownTest = useCallback((profileName?: string, variant?: string, runArg?: string) => {
    // No profile (and the explicit `render`) previews the markdown sample at a steady pace — the reading
    // this command's name implies. Naming an arrival-timing profile instead replays the prose narration to
    // test the reveal pacer.
    const isRender = profileName === undefined || profileName === 'render';
    const profile = isRender ? REVEAL_TEST_PROFILES.steady : REVEAL_TEST_PROFILES[profileName];
    if (!profile) {
      toast.info(i18n.t(($) => $.play.gameView.slashCommand.unknownProfileOrRender, { profiles: formatList(Object.keys(REVEAL_TEST_PROFILES), 'unit') }));
      return;
    }
    if (import.meta.env.DEV && variant === 'quotes') {
      // Dev only: the speakerQuotes fixture's passage, with its speakers read back after a fake run time.
      const passage = speakerQuotesPassage();
      const runMs = Number(runArg ?? 1250);
      const read: ReadQuotes = (slice) => new Promise((resolve) => {
        setTimeout(() => resolve(passage.quotes.filter((q) => q.end <= slice.length)), runMs);
      });
      startCommandPreview(null, read);
      replaySchedule(passage.text, profile.schedule(passage.text.length), pushPreviewNarration, () => finishPreviewNarration(passage.text));
      return;
    }
    const text = isRender ? MARKDOWN_SAMPLE : REVEAL_TEST_NARRATION;
    startCommandPreview(null);
    replaySchedule(text, profile.schedule(text.length), pushPreviewNarration, () => finishPreviewNarration(text));
  }, [startCommandPreview, replaySchedule, pushPreviewNarration, finishPreviewNarration]);

  // A scripted turn: one paragraph, then a choices reply streamed through the live turn's rules. Live
  // updates wait out a still-fading narration, and the full list commits once the reveal drains.
  // eslint-disable-next-line no-restricted-syntax -- a profile id, not text
  const runChoicesTest = useCallback((profileName = 'steady') => {
    const profile = REVEAL_TEST_PROFILES[profileName];
    if (!profile) {
      toast.info(i18n.t(($) => $.play.gameView.slashCommand.unknownProfile, { profiles: formatList(Object.keys(REVEAL_TEST_PROFILES), 'unit') }));
      return;
    }
    startCommandPreview({ list: [], settled: false });
    const run = commandRun.current;
    const narration = CHOICES_TEST_NARRATION;
    const streamChoices = () => replaySchedule(
      CHOICES_TEST_CHOICES,
      REVEAL_TEST_PROFILES.steady.schedule(CHOICES_TEST_CHOICES.length),
      (slice) => {
        const list = parseStreamingChoices(slice);
        if (list.length > 0 && !(fadeRevealActive && !fadeReveal.isDrained())) {
          setCommandChoices((prev) => (prev && !prev.settled && keepSameRows(prev.list, list) === prev.list ? prev : { list, settled: false }));
        }
      },
      () => {
        void (fadeRevealActive ? fadeReveal.drained() : Promise.resolve()).then(() => {
          if (run === commandRun.current) setCommandChoices({ list: parseChoices(CHOICES_TEST_CHOICES), settled: true });
        });
      },
    );
    replaySchedule(narration, profile.schedule(narration.length), pushPreviewNarration, () => {
      finishPreviewNarration(narration);
      streamChoices();
    });
  }, [startCommandPreview, replaySchedule, pushPreviewNarration, finishPreviewNarration, fadeReveal, fadeRevealActive]);

  // Set once the turn function exists, below.
  const runTurnTestRef = useRef<(profileName?: string) => void>(() => {});

  // Dispatch a parsed slash command; returns true if it was handled (caller then skips the AI).
  const runSlashCommand = useCallback((input: string): boolean => {
    const parsed = parseSlashCommand(input);
    if (!parsed) return false;
    if (parsed.command === "markdown" && parsed.args[0] === "test") {
      // No arg renders the markdown sample; a profile name replays the prose reveal test instead.
      // /markdown test [render|burst|steady|slow|fast|erratic]; in dev, `<profile> quotes [run ms]` streams quote colors.
      runMarkdownTest(parsed.args[1], parsed.args[2], parsed.args[3]);
      return true;
    }
    if (parsed.command === "choices" && parsed.args[0] === "test") {
      // /choices test [burst|steady|slow|fast|erratic] — the profile paces the narration.
      runChoicesTest(parsed.args[1]);
      return true;
    }
    if (parsed.command === "turn" && parsed.args[0] === "test") {
      // /turn test [burst|steady|slow|fast|erratic] — a real turn on canned replies; the profile paces the narration.
      runTurnTestRef.current(parsed.args[1]);
      return true;
    }
    toast.info(i18n.t(($) => $.play.gameView.slashCommand.unknownCommand, { command: parsed.command }));
    return true;
  }, [runMarkdownTest, runChoicesTest]);

  // Clear any running command preview when this view unmounts.
  useEffect(() => () => {
    if (commandTimer.current !== null) clearInterval(commandTimer.current);
  }, []);

  useEffect(() => {
    setCharacterData(initialCharacterData);
  }, [initialCharacterData, setCharacterData]);

  const [isTTSModalOpen, setIsTTSModalOpen] = useState(false);
  // Latches on the first open and stays set: the loaded model lives in the modal's state.
  const [ttsRequested, setTtsRequested] = useState(false);
  useEffect(() => {
    if (isTTSModalOpen) setTtsRequested(true);
  }, [isTTSModalOpen]);
  // Unlatches too, so the next open mounts a fresh boundary and tries again.
  const onTtsLoadFailure = useCallback((error: unknown) => {
    toastError(error, { headline: i18n.t(($) => $.play.gameView.ttsOpenFailed) });
    setIsTTSModalOpen(false);
    setTtsRequested(false);
  }, []);
  const [ttsLoaded, setTtsLoaded] = useState(false);
  const [ttsGenerating, setTtsGenerating] = useState(false);
  const [ttsProgress, setTtsProgress] = useState<TTSProgress | null>(null);
  const ttsModalRef = useRef<TTSModalHandle>(null);
  // This turn's scene-list inputs, read by the narration's scene-list listener (which lives at component
  // scope, not inside the turn function): the planner cast (null in Off/Inline) and the prior-narration
  // reveal corpus, and the ids hidden at the turn's place. Set just before the narration request each turn.
  const sceneListCtxRef = useRef<{ cast: DirectorCastMember[] | null; prior: string; hidden?: readonly string[] }>({ cast: null, prior: "" });
  const userTurnAddedRef = useRef(false); // whether this turn's user message has been appended to history yet
  const currentTurnIdRef = useRef(""); // stable id for the in-progress turn, stamped into its assistant JSON
  // The turn a `player.tell` belongs to while a sent turn runs; between turns a tell joins the latest one (Q53).
  const tellTurnRef = useRef<string | null>(null);
  // The sent turn's id while it runs, so its Before images show before its narration lands (Q11).
  const [liveTurnId, setLiveTurnId] = useState<string | undefined>(undefined);
  // The running reply's During AI Output images: on screen as it reveals, saved only when the reply lands (Q4).
  const [liveShows, setLiveShows] = useState<readonly ScriptImageTell[]>(NO_SHOWS);
  // The sent turn's live list, sent lists, box contents and Hides from before its send, which come back if the turn never lands.
  const unlandedListRef = useRef<{
    turnId: string; list: ListedAction<ActionSnapshot>[]; sent: SentActionMap<ActionSnapshot>;
    box: { text: string; images: ImageAttachment[] } | null;
    hides?: Readonly<EntityHides>;
  } | null>(null);
  // The sent turn whose landing clears Redo. Apart from `unlandedListRef`, which a load that then fails also empties.
  const redoTurnRef = useRef<string | null>(null);
  // The running stat re-roll, which a run it starts captures at that start: once its signal aborts, the run lands nothing.
  const rerollRef = useRef<{ signal: AbortSignal; abandon: () => void; restore: () => void; changes?: PlayerChanges; memory: RerollMemory } | null>(null);
  // The running choices re-roll. It moves no state a script run depends on, so unlike `rerollRef` its Stop drops no run.
  const choicesRerollRef = useRef<{ abandon: () => void; restore: () => void } | null>(null);
  // The prompt host of one run: its tells keep the run's timing (Q54), a toast shows at once, asks go to the line.
  const playPrompts = useCallback((timing: RunTiming | 'call'): ScriptPromptHost => stoppableHost(playSignal(), stoppableHost(rerollRef.current?.signal, tellHost(scriptPrompts, timing, (tell) => {
    const turnId = tellTurnRef.current ?? latestTurnId(fullMessageHistoryRef.current);
    if (turnId) setScriptTells((prev) => addTell(prev, turnId, tell));
  }, (text) => { toast.info(text); }))), [setScriptTells, playSignal]);
  // This turn's dictionary activation, computed at narration-assembly time and consumed by the narration
  // request's AI-context capture (reset per turn so a turn without one never reuses a stale report).
  const pendingDictionaryDebugRef = useRef<DictionaryDebug | null>(null);
  // This turn's captured reasoning (native `reasoning` stream field + inline <think>) + think duration (ms),
  // set by the narration request's stream and read into the committed turn JSON. Also drives the live block.
  const turnReasoningRef = useRef<{ text: string; ms: number }>({ text: "", ms: 0 });
  const embedDrainingRef = useRef(false); // an embedding batch is in flight (serializes the drainer)
  const [embedDrains, setEmbedDrains] = useState(0); // clean drains so far; each one re-runs the drainer
  // Digest vectors by vectorKey, hydrated from the embedding cache and topped up by the drainer.
  // Session-local derived data — never persisted with the save.
  const embedVectorsRef = useRef<Map<string, Float32Array>>(new Map());
  const embedModelKickedRef = useRef(false); // one background model (re)load attempt per session
  const embeddingModelReady = useEmbeddingModelReady(); // re-runs the drainer when a load ends
  // The last turn's relevance scores + action vector, reused by the context meter so its counts mirror
  // what actually rode (a null-scored meter run would count the newest memories instead of the ranked ones
  // and show no recalled scenes).
  const lastRelevanceScoresRef = useRef<Map<string, number> | null>(null);
  const lastActionVecRef = useRef<Float32Array | null>(null);
  // Scene-recall cooldown (T1): each rehydrated turn's last-fired turn number, plus the turn the
  // live selection ran at so the context meter evaluates the same cooldown window instead of
  // hiding the scene that actually rode. Session-local, like the vectors above.
  const rehydrateLastFiredRef = useRef<Map<string, number>>(new Map());
  const lastRecallTurnRef = useRef<number | null>(null);

  // Generate TTS for `text` (or the current game text) with the busy flag set, so both the
  // manual refresh button and auto-narration show the same spinner + chunk progress.
  const generateTTS = async (text?: string): Promise<boolean> => {
    setTtsGenerating(true);
    setTtsProgress({ done: 0, total: 1 });
    try {
      return (await ttsModalRef.current?.regenerate(text, setTtsProgress)) ?? false;
    } finally {
      setTtsGenerating(false);
      setTtsProgress(null);
    }
  };

  // Refresh button: regenerate for `text` (default: the current text); if no model is loaded, open the modal.
  const handleRegenerateTTS = async (text?: string) => {
    const ok = await generateTTS(text);
    if (!ok) setIsTTSModalOpen(true);
  };
  const [selectedEntity, setSelectedEntity] = useState<string | null>(null);
  const [isEntityModalOpen, setIsEntityModalOpen] = useState(false);
  const [selectedStranger, setSelectedStranger] = useState<{ entityId: string; label: string } | null>(null);
  const [ambientSound, setAmbientSound] = useState<SoundValue>(null);
  // Settings, the AI setup gate and the LLM setup guide live in the dialog host.
  const { openSettings, requestGate, openLlmGuide } = useDialogHost();
  const { settingsOpen: isSettingsOpen, gateOpen: aiGateOpen, ai: { reachable: aiReachable } } = useDialogHostState();
  // Filing needs an account, so the in-game entry point is only offered to someone signed in.
  const canReportBug = COMMUNITY_ENABLED && Boolean(AuthService.token);
  const [showExitConfirm, setShowExitConfirm] = useState(false);

  // --- AI setup gate -------------------------------------------------------------------------------
  // Warn on entering a world whose configured AI doesn't answer, rather than blocking the launch from the
  // menu — the player can still read, explore, and fix Settings; only the turn itself would fail. Raised at
  // most once per visit so dismissing it sticks.
  const [aiGateShown, setAiGateShown] = useState(false);

  // --- Entry dialogs ---------------------------------------------------------------------------------
  // nextEntryDialog picks one at a time; a lower one waits until the one above it closes.
  const demoAINoticeRef = useRef<DemoAINoticeHandle>(null);
  const openDemoAIDialog = useCallback(() => demoAINoticeRef.current?.open(), []);
  const settingsRequestPending = settings.settingsRequest !== null;
  const aiGateDue = aiReachable === null ? null : aiReachable === false && !aiGateShown;
  const demoAIEntryLine = useDemoAIEntryLine(aiGateDue);
  const nextEntry = nextEntryDialog({ aiGateDue, readmePending });
  useEffect(() => {
    if (nextEntry === 'aiGate') {
      setAiGateShown(true);
      requestGate('play');
    } else if (nextEntry === 'readme') {
      // A request to open Settings holds the readme too, from the request on.
      if (aiGateOpen || isSettingsOpen || settingsRequestPending) return;
      setReadmePending(false);
      setShowReadmeModal(true);
    }
  }, [nextEntry, aiGateOpen, isSettingsOpen, settingsRequestPending, requestGate]);

  const cardTurns = useCardTurnCounts();
  const turnSettled = totalPages > 0 && !isWaitingForAI && !isRevealingNarration && !isViewingPast;
  const { demo: storyCard, engine: engineCard, mentions: mentionsCard } = useStoryCards({ turns: cardTurns, settled: turnSettled });

  // DEV dev-router: open an in-game modal when the hash asks for it (Menu routes via MenuModal's own
  // devOpenLoad prop below). Tree-shaken in prod.
  const devRoute = useDevRoute();
  const chatLayout = useNarrationLayout() === "chat";
  // A send tells the narrator the shown entries from Pages with thinking off (Q10, Q31).
  const tellsActionList = !chatLayout && thinkingMode === "off";
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    switch (devRoute?.modal) {
      case 'export': setIsExportModalOpen(true); break;
      case 'location': setIsLocationModalOpen(true); break;
      case 'aiContext': setIsDebugOpen(true); break;
      case 'mentionReading': setDevMentionReadingOpen(true); break;
      case 'tts': setIsTTSModalOpen(true); break;
      case 'demoAI': demoAINoticeRef.current?.open(); break;
    }
  }, [devRoute?.modal]);
  // Entity modal is a per-entity detail view (needs a selected entity), so open the first one — and wait
  // for `entities` to load (a fixture boot populates them asynchronously). Tree-shaken in prod.
  useEffect(() => {
    if (!import.meta.env.DEV || devRoute?.modal !== 'entity' || entities.length === 0) return;
    setSelectedEntity(entities[0].name);
    setIsEntityModalOpen(true);
  }, [devRoute?.modal, entities]);
  // The stranger popup opens for the first entity with a stranger face, else the first entity.
  useEffect(() => {
    if (!import.meta.env.DEV || devRoute?.modal !== 'stranger' || entities.length === 0) return;
    const stranger = entities.find(hasStrangerFace) ?? entities[0];
    setSelectedStranger({ entityId: stranger.id, label: stranger.strangerName?.trim() || stranger.name });
  }, [devRoute?.modal, entities]);
  // DEV dev-router: boot mid-game from a canned fixture. DevFixtureLoader has loaded the world (so
  // `locations` are present); seed the save into IndexedDB and run the real loadGame to override the
  // fresh-game init. Tree-shaken in prod.
  const devFixtureLoadedRef = useRef(false);
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const name = devRoute?.fixture;
    if (!name || devFixtureLoadedRef.current || locations.length === 0) return;
    devFixtureLoadedRef.current = true;
    void (async () => {
      const fx = await loadDevFixture(name);
      if (!fx?.save) return;
      // Seed the fixture as an id-keyed record and load it by that id.
      const id = randomUUID();
      await putSaveRecord({ ...(fx.save as unknown as Record<string, unknown>), id, name: fx.saveName } as unknown as SaveRecord);
      await loadGame(id, authoredLocations, authoredStats, authoredEntities, worldOverview.vrmStore, worldItems, undefined, authoredConnections, inPlay.isEntityOn, worldEffects ?? []);
    })();
  }, [devRoute?.fixture, authoredLocations, authoredStats, authoredEntities, loadGame, worldOverview.vrmStore, worldItems, worldEffects, authoredConnections, inPlay]);
  const imageAttachments = useImageAttachments();
  const mounted = useMountedRef();
  // DEV: the weather bar's backdrop art, cycled past the location's own; null shows the location's.
  const [devBackdrop, setDevBackdrop] = useState<{ name: string; data: string } | null>(null);
  const nextDevBackdrop = useCallback(() => {
    void loadDevBackdrops().then((all) => {
      if (!mounted.current) return;
      setDevBackdrop((cur) => {
        const at = cur ? all.findIndex((b) => b.name === cur.name) : -1;
        return at + 1 < all.length ? all[at + 1] : null;
      });
    });
  }, [mounted]);
  // DEV dev-router: `attach=sample` stages attached images once the game has a committed turn, through the
  // real attach path. Tree-shaken in prod.
  const devAttachLoadedRef = useRef(false);
  useEffect(() => {
    if (!import.meta.env.DEV || devRoute?.attach !== DEV_ATTACH_SAMPLE || devAttachLoadedRef.current) return;
    const lastTurn = fullMessageHistory.findLast((m) => m.role === "assistant");
    const turnId = lastTurn && parseTurnContent(lastTurn.content)?.turnId;
    if (!turnId) return;
    devAttachLoadedRef.current = true;
    void (async () => {
      const files = await Promise.all(["1", "2", "3", "4"].map(async (n) =>
        new File([await (await fetch(`/thumbnails/${n}.jpg`)).blob()], `sample-${n}.jpg`, { type: "image/jpeg" })));
      const { pending } = await addToPending([], files);
      if (!mounted.current) return;
      setPendingAttachments(pending.slice(0, 2));
      setActionAttachments((prev) => setTurnAttachments(prev, turnId, pending.slice(2)));
    })();
  }, [devRoute?.attach, fullMessageHistory, mounted, setPendingAttachments, setActionAttachments]);
  // Images, tells, sent lists and script pins belong to turns in the history. Between turns, drop the ones whose turn failed, rolled back or
  // was regenerated. The controller marks a running turn at once: a regenerate starts inside an effect, and
  // its user message can commit before `isWaitingForAI` does.
  useEffect(() => {
    if (isWaitingForAI || abortControllerRef.current) return;
    // A turn that left no message in history gives its list back, unsent, and the older lists their snapshots.
    const unlanded = unlandedListRef.current;
    unlandedListRef.current = null;
    if (unlanded && !survivingTurnIds(fullMessageHistory).has(unlanded.turnId)) {
      setActionList(unlanded.list);
      setSentActions(unlanded.sent);
      if (unlanded.hides) setEntityHides(unlanded.hides);
      // Anything typed or attached during the wait wins over the unsent turn's own.
      const box = unlanded.box;
      if (box) {
        setPlayerInput((now) => now || box.text);
        if (box.images.length) setPendingAttachments((now) => (now.length ? now : box.images));
      }
    }
    const sentTurn = redoTurnRef.current;
    redoTurnRef.current = null;
    if (sentTurn && survivingTurnIds(fullMessageHistory).has(sentTurn)) setItemRedos(NO_ITEM_REDOS);
    setActionAttachments((prev) => pruneAttachments(prev, fullMessageHistory));
    setScriptTells((prev) => pruneTells(prev, fullMessageHistory));
    setMentionReadings((prev) => pruneByNarration(prev, fullMessageHistory));
    setMentionCorrections((prev) => pruneByNarration(prev, fullMessageHistory));
    setSentActions((prev) => pruneTurnMap(prev, fullMessageHistory));
    setMemoryNotes((prev) => pruneNamedMemories(pruneScriptPins(prev, fullMessageHistory), fullMessageHistory));
  }, [isWaitingForAI, fullMessageHistory, setEntityHides, setActionAttachments, setScriptTells, setMentionReadings, setMentionCorrections, setSentActions, setMemoryNotes, setActionList, setItemRedos, setPlayerInput, setPendingAttachments]);
  const characterMentionsState = useCharacterMentionsState();
  const personaId = persona?.entity.id;
  const mentionPlayer = useMemo(() => (personaId ? { id: personaId, names: playerNames } : undefined), [personaId, playerNames]);
  const learnedNames = useMemo(
    () => learnSpeakerNames(fullMessageHistory, mentionReadings, mentionCorrections, allEntities, mentionPlayer ? { player: mentionPlayer } : {}),
    [fullMessageHistory, mentionReadings, mentionCorrections, allEntities, mentionPlayer],
  );
  quoteReadRef.current = fadeRevealActive && settings.characterMentions && characterMentionsState.status === 'ready'
    ? (passage, signal) => characterMentions().readPassage(passage, allEntities, { ...(mentionPlayer && { player: mentionPlayer }), learnedNames }, signal)
      .then((result) => result?.reading.quotes ?? null)
    : null;
  // The early quotes go once the newest turn's full-turn reading has shown and any recolor fade has played.
  useEffect(() => {
    if (!liveQuotes || isWaitingForAI) return;
    const newest = newestTurnNarration(fullMessageHistory);
    if (newest?.narration !== liveQuotes.text || !turnMentionReading(mentionReadings, newest.turnId, newest.narration)) return;
    const timer = setTimeout(() => setLiveQuotes(null), RECOLOR_SETTLE_MS);
    return () => clearTimeout(timer);
  }, [liveQuotes, isWaitingForAI, fullMessageHistory, mentionReadings]);
  useTurnMentionReadings({
    controller: characterMentions(),
    ready: characterMentionsState.status === 'ready',
    history: fullMessageHistory,
    busy: isWaitingForAI,
    readings: mentionReadings,
    setReadings: setMentionReadings,
    cast: allEntities,
    player: mentionPlayer,
    learnedNames,
  });
  const [isEditingWorld, setIsEditingWorld] = useState(false);
  const [uiHidden, setUiHidden] = useState(false); // hide all panels/buttons to reveal the background image
  const [leftCollapsed, setLeftCollapsed] = useGameLeftCollapsed();
  const [rightCollapsed, setRightCollapsed] = useGameRightCollapsed();
  const [storyWidth, setStoryWidth] = useGameStoryWidth();
  const reducedMotion = usePrefersReducedMotion();
  const headerWidthRef = useHeaderWidthVar();
  const leftMotion = useSideMotion(leftCollapsed, reducedMotion);
  const rightMotion = useSideMotion(rightCollapsed, reducedMotion);
  // The side whose drawer is open; its tab is the left panel's tab below, or the right panel's active tab.
  const [drawerSide, setDrawerSide] = useState<PanelSide | null>(null);
  const [leftTab, setLeftTab] = useState<string | undefined>(undefined);
  /** Opens a collapsed side's drawer on one of its tabs, closing the other side's. */
  const openDrawer = useCallback((side: PanelSide, tab: string) => {
    if (side === 'left') setLeftTab(tab);
    else setRightTab(tab);
    setDrawerSide(side);
  }, [setRightTab]);
  const closeDrawer = useCallback(() => setDrawerSide(null), []);
  const [showEditorExitPrompt, setShowEditorExitPrompt] = useState(false);
  const [lastPromptChars, setLastPromptChars] = useState(0);
  const [suggestedLocation, setSuggestedLocation] = useState<GameLocation | null>(null);
  // The entities whose "come along" waits on the offered move: Go brings them, Dismiss drops them.
  const entityOfferRef = useRef<EntityMoveOffer>(NO_ENTITY_OFFER);
  // Go taken while the offering turn still commits: `pending` from the offer until the commit, `to` once Go lands.
  const earlyGoRef = useRef<{ pending: boolean; to?: GameLocation }>({ pending: false });
  /** Where tracked entities and runtime characters stand, and their engine state. */
  const liveFollowerState = (): FollowerState => currentBook();
  // The story minute the clock reads now.
  const storyNow = storyMinute(gameTime, calendar);
  // Every course the engine positions, on its gated Routine; stranded entities run too, minus off places (Q2, Q52).
  const routines = useMemo(() => {
    const off = authoredLocations.filter((l) => !inPlay.isLocationOn(l.id)).map((l) => l.id);
    const cast = positionedCast(codeEntities.world, personaRef);
    return castCourses(off.length ? cast.map((e) => off.reduce(withoutRoutinePlace, e)) : cast, discoveredInPlay, inPlay.routinePick);
  }, [authoredLocations, inPlay, codeEntities, personaRef, discoveredInPlay]);
  // The disabled entities, whose follows end at the next commit (Q9).
  const { offEntityIds } = inPlay;
  /** The position engine's view of the world at `now`, with the player at `playerAt`. */
  const positionWorldAt = useCallback((now: number, playerAt: string | undefined): PositionWorld => ({
    ...positionWorld(routines, now, playerAt, locations, connections, undefined, playerStartLocationId),
    ...(offEntityIds.size ? { off: offEntityIds } : {}),
  }), [routines, locations, connections, playerStartLocationId, offEntityIds]);
  // AI progress feedback: which request is running, its streamed output estimate (null = indeterminate), and
  // whether the player may already type their next action (choices done, background requests still finishing).
  const [aiRequestType, setAiRequestType] = useState<AIRequestType | null>(null);
  const [choicesReady, setChoicesReady] = useState(false);
  const [isDebugOpen, setIsDebugOpen] = useState(false);
  const [devMentionReadingOpen, setDevMentionReadingOpen] = useState(false);
  // One entry per game turn, each holding the AI requests captured that turn (newest last).
  const [debugTurns, setDebugTurns] = useState<DebugTurn[]>([]);
  const [debugPage, setDebugPage] = useState(1); // 1-based page = index into visibleDebugTurns
  const [disabledHighlights, setDisabledHighlights] = useState<Record<string, boolean>>({});
  // AI-context highlight mode: dictionary entries vs the per-turn rehydration ("hydration") signal.
  // TODO(rehydration): the Hydrations mode visualizes the rehydration selection, which is currently
  // disabled in turnBanding.ts. The toggle + highlighter are left intact but dormant; remove or restore
  // together when rehydration is redesigned.
  const [debugHighlightMode, setDebugHighlightMode] = useState<"dictionary" | "hydrations">("dictionary");
  const [disabledHydrations, setDisabledHydrations] = useState<Record<string, boolean>>({});
  const [debugSearch, setDebugSearch] = useState("");
  const debugFindTerms = useMemo(() => parseFindTerms(debugSearch), [debugSearch]);
  // Which hit the find bar is on, counted in the current turn's document order. The ref shadows it so a
  // second step taken before React re-renders still moves on from the first, rather than repeating it.
  const [debugHitIndex, setDebugHitIndex] = useState(0);
  const debugHitRef = useRef(0);
  // Requests a search folded shut for having no hits, that the reader opened anyway. Separate from
  // `collapsedDebug` so the fold never touches the arrangement they made for themselves.
  const [debugUnfolded, setDebugUnfolded] = useState<Record<string, boolean>>({});
  // The overview ruler: one tick per hit currently on screen, as a fraction of the scrollable height.
  const [debugTicks, setDebugTicks] = useState<{ index: number; fraction: number }[]>([]);
  const debugViewportRef = useRef<HTMLDivElement>(null);
  const debugSearchInputRef = useRef<HTMLInputElement>(null);
  const [collapsedDebug, setCollapsedDebug] = useState<Record<string | number, boolean>>({});
  // When on (default), the viewer hides turns that aren't part of the live context — regenerated,
  // rolled-back (pruned), and aborted ones — leaving only the pages the AI currently sees.
  const [debugCurrentContextOnly, setDebugCurrentContextOnly] = useState(true);
  const visibleDebugTurns = useMemo(
    () => debugCurrentContextOnly
      ? debugTurns.filter((t) => !t.regenerated && !t.pruned && !t.aborted)
      : debugTurns,
    [debugTurns, debugCurrentContextOnly],
  );
  // Jump to the newest visible turn whenever the set changes (a turn is captured, or the filter toggles).
  useEffect(() => {
    if (visibleDebugTurns.length > 0) setDebugPage(visibleDebugTurns.length);
  }, [visibleDebugTurns.length]);
  // A new query, or a new turn, starts at the first hit again and drops the folds opened by hand.
  useEffect(() => {
    debugHitRef.current = 0;
    setDebugHitIndex(0);
    setDebugUnfolded({});
  }, [debugSearch, debugPage]);
  /**
   * Redraw the overview ruler from what is on screen: one tick per mounted hit, at its share of the
   * scrollable height. Hits inside a collapsed section aren't mounted, so they simply get no tick — the
   * counter still counts them, since it reads the turn's text rather than the viewport.
   */
  const syncDebugTicks = useCallback(() => {
    const viewport = debugViewportRef.current;
    const marks = viewport ? [...viewport.querySelectorAll<HTMLElement>("[data-find-hit]")] : [];
    const top = viewport?.getBoundingClientRect().top ?? 0;
    const next = viewport
      ? marks.map((el) => ({
          index: Number(el.dataset.findHit),
          fraction: markFraction(
            el.getBoundingClientRect().top - top + viewport.scrollTop,
            viewport.scrollHeight,
          ),
        }))
      : [];
    setDebugTicks((prev) =>
      prev.length === next.length && prev.every((t, i) => t.index === next[i].index && t.fraction === next[i].fraction)
        ? prev
        : next,
    );
  }, []);
  // Scroll the hit being read to the middle of the view. Instant, never smooth: a jump between mentions
  // is navigation, and animating it is motion the reader never asked for.
  useLayoutEffect(() => {
    if (!isDebugOpen) return;
    const target = debugViewportRef.current?.querySelector<HTMLElement>(`[data-find-hit="${debugHitIndex}"]`);
    target?.scrollIntoView({ block: "center", behavior: "instant" });
  }, [isDebugOpen, debugHitIndex, debugSearch, debugPage]);
  // The ruler follows the document: a new hit set, a section opened or closed, or content that resized.
  useLayoutEffect(() => {
    syncDebugTicks();
  }, [syncDebugTicks, isDebugOpen, debugHitIndex, debugSearch, debugPage, collapsedDebug, debugUnfolded, debugHighlightMode]);
  useEffect(() => {
    const viewport = isDebugOpen && debugFindTerms.length > 0 ? debugViewportRef.current : null;
    if (!viewport) return;
    const resize = new ResizeObserver(() => syncDebugTicks());
    if (viewport.firstElementChild) resize.observe(viewport.firstElementChild);
    // A section opens and closes by mounting and unmounting its content, and Radix does that in a pass of
    // its own — after this render's effects have already measured. Watching the tree catches it; the
    // resize observer above catches everything that changes height without changing the tree.
    const mutations = new MutationObserver(() => syncDebugTicks());
    mutations.observe(viewport, { childList: true, subtree: true });
    return () => { resize.disconnect(); mutations.disconnect(); };
  }, [isDebugOpen, debugFindTerms, syncDebugTicks]);
  const isMobile = useIsMobile();
  const [mobilePanel, setMobilePanel] = useState<MobilePanel>("game");
  // Memories, waiting for the Memory tab to open it.
  const [memoriesRequest, setMemoriesRequest] = useState<MemoriesRequest | null>(null);
  const clearMemoriesRequest = useCallback(() => setMemoriesRequest(null), []);
  /** Opens Memories from anywhere in the game, on a character's diary when `diary` names one. */
  const openMemories = useCallback((target: { diary?: string } = {}) => {
    setMemoriesRequest({ key: randomUUID(), ...target });
    if (isMobile) setMobilePanel('character');
    // eslint-disable-next-line i18next/no-literal-string -- a panel tab id, not text
    else if (leftCollapsed) openDrawer('left', 'memory');
  }, [isMobile, leftCollapsed, openDrawer]);
  // Read only while a character popup is open, so a turn does not rebuild every diary.
  const popupDiaries = useMemo(
    () => (isEntityModalOpen ? buildDiaries(fullMessageHistory, turnTextEdits) : []),
    [isEntityModalOpen, fullMessageHistory, turnTextEdits],
  );
  // DEV dev-router: `modal=memoryManager`, with `diary=<name>` for a diary. Tree-shaken in prod.
  useEffect(() => {
    if (!import.meta.env.DEV || devRoute?.modal !== 'memoryManager') return;
    openMemories({ diary: devRoute.diary });
    // The route asks once per hash, not on each layout change.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per route hash
  }, [devRoute?.modal, devRoute?.diary]);
  // The mobile panel strip's place while it moves; the tab pill follows it.
  const [mobileSwipe] = useState(createSwipeProgress);
  const [isLocationModalOpen, setIsLocationModalOpen] = useState(false);

  const messagesPerPage = 2; // One AI message + one user message

  // Shared rewind sweep: cut the flat history at `page` and prune everything keyed by turn id to the
  // surviving turns — the (player-edited) discovered cast drops only characters whose introducing turn
  // was discarded (named again by a fresh roll, they are discovered anew), and scene images go with
  // their turns. Suppressed names stay whole; a deletion has no turn anchor to prune by.
  const rewindHistoryToPage = (page: number) => {
    const rewound = sliceHistoryToPage(fullMessageHistory, page, messagesPerPage);
    setFullMessageHistory(rewound);
    setDiscoveredEntities((prev) => pruneDiscoveredToHistory(prev, rewound));
    setSceneImages((prev) => pruneSceneImages(prev, rewound));
    setItemRedos(NO_ITEM_REDOS);
    // The live thought belongs to a discarded turn; the now-latest turn shows its own saved one.
    setLiveReasoning({ text: "", ms: 0, active: false });
  };

  /** Roll back to `page` (a Chat bubble's own turn), or to the viewed page. */
  const handleRollback = (page = currentPage) => {
    if (page >= totalPages) return;
    const targetState = rollbackState(gameStates, page);
    if (!targetState) return;
    // Restore the target turn's mechanical state, but keep the live narration + notes: the snapshot's frozen
    // history/notes predate any edit the player made after the turn, so re-injecting them would revert those
    // edits. Narration is rewound by slicing the live flat history to the rolled-back page instead.
    const success = loadGameState(targetState, locations, { keepLiveHistory: true });
    if (!success) return;
    // The list's snapshots postdate the turn rolled back to.
    setActionList([]);
    // A render still in flight targets a turn this rollback discards — stop it, or its finished image
    // would land back under the dead turn id (and ride into any opted-in save, invisible and unprunable).
    cancelSceneImage();
    rewindHistoryToPage(page);
    setUserPage(null); // the rolled-back turn is now the latest — resume following it
    // Seed the live notes scratchpad from the rolled-back turn's own notes (per-turn notes live on the
    // message, and keepLiveHistory skips the snapshot's notes) so a later regenerate/action uses them.
    // A turn that froze no notes (empty at finalize, or a stopped turn) falls back to the snapshot's
    // scratchpad — same resolution the paged view uses (viewNotes).
    setPlayerNotes(parseTurnContent(fullMessageHistory[pageAssistantIndex(page, messagesPerPage)]?.content ?? '')?.notes ?? targetState.playerNotes ?? '');
    addSystemLogEntry(i18n.t(($) => $.play.gameView.log.rewoundToTurn, { turn: page }));
    // Mark the AI-context entries for the turns this rollback discarded (those after the page we
    // rolled back to). States after the current page are kept, allowing future "redo" functionality.
    setDebugTurns((prev) => markPrunedTurns(prev, page));
  };

  // Export the whole playthrough's narration as a plain-text or Markdown file (user picks the format
  // via the export dialog). Same sanitized text either way — format only sets the extension + MIME.
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);

  // --- Surface requests ------------------------------------------------------------------------------
  const surfaceNav = useSurfaceNav();
  // What follows the in-game editor's unsaved prompt: the rest of the request, or its refusal.
  const editorLeave = useRef<{ then: () => void; cancel: () => void } | null>(null);
  // The open editor's save and discard, which run through its autosave.
  const editorExit = useRef<EditorExit | null>(null);
  // Taken as the prompt opens: an autosave wrote the world during this visit.
  const [editorPromptAutoSaved, setEditorPromptAutoSaved] = useState(false);
  // A request to leave for the main menu, waiting on the leave prompt: what runs once the game left, or on a refusal.
  const [leaveForMenu, setLeaveForMenu] = useState<{ then: () => void; cancel: () => void } | null>(null);
  // Set by the leave prompt's Confirm, so the close that follows it is not read as a refusal.
  const leavingForMenu = useRef(false);
  /** Closes the in-game editor, after its unsaved prompt when it holds edits, then runs `then`. */
  const askEditorLeave = (then: () => void, cancel: () => void) => {
    if (!isEditingWorld) { then(); return; }
    if (!isWorldDirty) { setIsEditingWorld(false); then(); return; }
    editorLeave.current = { then, cancel };
    setEditorPromptAutoSaved(editorExit.current?.autoSaved ?? false);
    setShowEditorExitPrompt(true);
  };
  const askEditorLeaveRef = useRef(askEditorLeave);
  askEditorLeaveRef.current = askEditorLeave;
  // A clean world waits for a running save, so the store matches disk when the editor closes. The save can
  // leave the world dirty, so the render after it decides.
  const leaveEditorThen = (then: () => void, cancel: () => void) => {
    const exit = editorExit.current;
    if (isEditingWorld && !isWorldDirty && exit) exit.afterSavesRender(() => askEditorLeaveRef.current(then, cancel));
    else askEditorLeave(then, cancel);
  };
  /** Takes what waits on the editor prompt, so its answer runs it once. */
  const takeEditorLeave = () => {
    const pending = editorLeave.current;
    editorLeave.current = null;
    return pending;
  };
  // The two-tab dialog replaces the prompt, and refuses what waited on it: after its answer, the question is stale.
  useEffect(() => {
    if (!worldChangedElsewhere || !showEditorExitPrompt) return;
    setShowEditorExitPrompt(false);
    const pending = editorLeave.current;
    editorLeave.current = null;
    pending?.cancel();
  }, [worldChangedElsewhere, showEditorExitPrompt]);
  /** Lands a side panel tab: a collapsed side opens its drawer, a docked right side selects the tab. */
  const landSideTab = (tab: string | undefined) => {
    if (!tab) return;
    if ((GAME_LEFT_PANEL_TABS as readonly string[]).includes(tab)) {
      if (leftCollapsed) openDrawer('left', tab);
    } else if ((GAME_RIGHT_PANEL_TABS as readonly string[]).includes(tab)) {
      if (rightCollapsed) openDrawer('right', tab);
      else setRightTab(tab);
    }
  };
  const openSurfaceHere = (steps: SurfaceSteps) => {
    surfaceNav.land(steps);
    switch (steps.dialog) {
      case null:
        if (isMobile && stepTab(steps, 'gameViewer')) setMobilePanel('character');
        // Every game screen target sits in the story panel.
        else if (isMobile && targetRoute(steps)) setMobilePanel('game');
        else if (!isMobile) landSideTab(stepTab(steps, 'gameViewer'));
        break;
      case 'worldEditor': setIsEditingWorld(true); break;
      case 'export': setIsExportModalOpen(true); break;
      case 'location': setIsLocationModalOpen(true); break;
      case 'aiContext': setIsDebugOpen(true); break;
      case 'demoAI': demoAINoticeRef.current?.open(); break;
    }
  };
  // The lens location the can't-fit toast's World Editor request carries. It clears once that landing does.
  const [cantFitBenchLocation, setCantFitBenchLocation] = useState<string | null>(null);
  useEffect(() => { if (!surfaceNav.key) setCantFitBenchLocation(null); }, [surfaceNav.key]);
  /** A game pass's can't-fit form, read as the pass sends: the opening turn, or a turn at the player's location. */
  const cantFitTurnNow = (): CantFitTurn => cantFitTurnFor(cantFitLanding(fullMessageHistory.length, currentLocation, authoredLocations));
  const cantFitTurnFor = (landing: CantFitLanding): CantFitTurn => ({
    subject: landing.subject,
    openEditor: () => {
      const steps = resolveSurface(cantFitSurface(landing));
      if (!steps || !mounted.current) return;
      setCantFitBenchLocation(landing.locationId);
      openSurfaceHere(steps);
    },
  });
  // The toast's World Editor button belongs to this game.
  useEffect(() => () => { toast.dismiss(CANT_FIT_TURN_TOAST_ID); }, []);
  // DEV dev-router: the can't-fit turn forms (devRoutes.ts), once the world has a place to name.
  const devCantFit = import.meta.env.DEV && devRoute?.modal ? DEV_CANT_FIT_ROUTES[devRoute.modal] : undefined;
  const devCantFitShown = useRef(false);
  useEffect(() => {
    if (!devCantFit || devCantFitShown.current || !currentLocation) return;
    devCantFitShown.current = true;
    const landing = cantFitLanding(devCantFit.opening ? 0 : 1, currentLocation, authoredLocations);
    showCantFitNotice({ ...DEV_CANT_FIT, largerTier: devCantFit.largerTier }, cantFitTurnFor(landing));
  });
  useViewRequests('gameViewer', {
    // Settings and the World Editor open over the editor; a surface the page lands closes it.
    open: (steps) => {
      if (landsOnPage(steps)) leaveEditorThen(() => openSurfaceHere(steps), () => {});
      else openSurfaceHere(steps);
    },
    // Leaving asks first, so a refusal leaves an open editor and its edits as they are.
    leave: (then, cancel) => setLeaveForMenu({ then, cancel }),
  });
  const exportStory = (format: 'txt' | 'md') => {
    const story = storyText(fullMessageHistory);
    const type = format === 'md' ? 'text/markdown' : 'text/plain';
    const slug = (worldOverview?.name || "world").replace(/[^a-z0-9]+/gi, "-").toLowerCase();
    downloadBlob(new Blob([story], { type }), `story-${slug}.${format}`);
    setIsExportModalOpen(false);
  };

  // Regenerate the current turn: restore the snapshot from *before* it (which also rewinds the
  // message history past it), then re-send the same player action for a fresh response. The re-send is
  // deferred via `pendingTurnNonce` below — sendGameAction reads game state from its render's closure,
  // so it must run after loadGameState has committed, not synchronously alongside it.
  const pendingTurnRef = useRef<PendingTurn | null>(null);
  // The real (editable) opening text last submitted, kept so regenerating the opening can re-fill the box
  // with it — history stores only the "START GAME" proxy (parity), which would otherwise lose the edit.
  const openingActionRef = useRef<string>("");
  // A new game draws at seed; a loaded save draws on first need.
  const openingSessionRef = useRef<OpeningSession>(newOpeningSession());
  /** The ids this new game's first fold minted, which the second settle replays. Null on a loaded save. */
  const openingIdsRef = useRef<ReturnType<typeof idLog> | null>(null);
  // The Custom Persona entity carrying the player's entry, so a Self row it owns names the player.
  const customPersona = customPersonaEntity(traitEntities);
  /** The rows this playthrough draws from. The picked entities come off the initial-turn seed, so a loaded
   *  save rebuilds the same pool. */
  const sessionPool = () => {
    const startingLocationId = openingSessionRef.current.startLocationId ?? pageOneLocationId(fullMessageHistory);
    return openingPool({
      overview: worldOverview,
      entities,
      locations,
      startingLocationId,
      placesOf: openingPlacesOf(openingPlacement, entities, { locations, connections }, startingLocationId, startRoutinePick(
        { entities: authoredEntities, locations: authoredLocations, connections: authoredConnections, traits: authoredTraits, traitGroups: worldTraitGroups, stats: worldStats, statGroups: authoredStatGroups, options: worldOptions, worldOverview },
        personaRef?.source === "world" || personaRef?.source === "library" ? personaRef.entityId : null, worldOptionValues,
        scoped(activeTraits.map((t) => t.id), activeOwnedTraitIds(ownedTraits)),
        codeEntities.library,
      )),
      picked: pickedAtStart(discoveredInPlay),
      persona,
      customPersona,
    });
  };
  // An Opening Narration is page one, never a directive to the narrator, so a session that drew one reads
  // an action row here.
  const openingCue = (): DrawnOpening => {
    const session = openingSessionRef.current;
    if (session.drawn?.opening.kind === "action") return session.drawn;
    return (session.cue ??= drawPoolEntry(sessionPool().filter((row) => row.opening.kind === "action"), Math.random));
  };
  /** A drawn row's text, with its owning entity as the Entity Name. */
  const resolveDrawn = (drawn: DrawnOpening): string => resolveOpening(drawn.opening.text, {
    owner: openingOwner(drawn.ownerId, [...entities, ...pickedAtStart(discoveredInPlay)], persona, customPersona),
  });
  // The Drawn Opening as scripts read it, built from the render that runs them: its text filled in as `resolveDrawn` fills it.
  const scriptOpeningRef = useRef<() => SandboxOpening | null>(() => null);
  scriptOpeningRef.current = () => sandboxOpeningOf(
    resolveDrawnOpening(drawnOpening, {
      overview: worldOverview, locations,
      entities: [...entities, ...pickedAtStart(discoveredInPlay), ...(persona ? [persona.entity] : []), ...(customPersona ? [customPersona] : [])],
    }),
    (text, owner) => resolveOpening(text, { owner }),
  );
  /** The `turn.action` a re-rolled turn reads: history's "START GAME" proxy stands for the opening cue. */
  const rerolledAction = (action: string): string => {
    if (action !== OPENING_STAND_IN) return action.trim();
    if (openingTurnAction !== null) return openingTurnAction;
    return openingSessionRef.current.drawn?.opening.kind === "narration" ? "" : resolveDrawn(openingCue()).trim();
  };
  // Snapshot of the pre-game state (before the opening turn), so page 1 can also be regenerated —
  // gameStates only holds post-turn snapshots, so the first turn has no predecessor there. Captured in
  // sendGameAction on the first turn.
  const initialStateRef = useRef<ReturnType<typeof saveCurrentGameState> | null>(null);
  // Whether the opening turn still runs the At Game Start scripts: this view seeded a new game and no save has
  // loaded since. A regenerated page one on a loaded save rebuilds its baseline from state that already holds
  // the start writes, so it must not run them again.
  const newPlaythroughRef = useRef(false);
  useEffect(() => {
    if (saveLoads > 0) newPlaythroughRef.current = false;
    // A loaded save replaces the turn under a running re-roll, so nothing of it lands or goes back.
    rerollRef.current?.abandon();
    choicesRerollRef.current?.abandon();
  }, [saveLoads]);
  // A completed turn dispatches several state updates together (finalized message, applied stat changes,
  // advanced time). Saving the snapshot synchronously alongside them captures a stale, half-applied state
  // — and inside the async turn flow the closure's length is stale too, which misaligns gameStates. So we
  // defer the snapshot to the next commit (after the batch lands) and index it by its own history length.
  // Bumped when a turn's snapshot commits (forward turn or regenerate — undo restores state without committing
  // a new snapshot, so it never bumps this). Drives the autosave effect below.
  const [turnCommitNonce, setTurnCommitNonce] = useState(0);
  const { arm: armTurnSnapshot } = useDeferredSnapshot(
    fullMessageHistory,
    saveCurrentGameState,
    (snapshot) => {
      const pageIndex = snapshotPageIndex(snapshot.fullMessageHistory?.length ?? 0, messagesPerPage);
      setGameStates((prev) => placeSnapshot(prev, pageIndex, snapshot));
      setTurnCommitNonce((n) => n + 1);
    },
  );

  // Autosave after each completed turn's snapshot lands (the effect runs post-commit, so it captures this
  // turn). First fire is the opening scene; loaded games fire on their next completed turn. Silent on success,
  // toasts once on failure (see autosaveGame). Gated on the setting.
  useEffect(() => {
    if (turnCommitNonce === 0 || !autosaveEnabled) return;
    void autosaveGame(worldOverview.name, worldId ? String(worldId) : undefined, totalPages, autosaveSlots);
    // Only re-fire on a new committed turn — reading the latest setting/world at fire time is intentional.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- fires per committed turn only
  }, [turnCommitNonce]);

  // Ask once, after enough turns, whether this downloaded world is worth a like. On the same committed
  // turn as the autosave above, so a save restored past the threshold is asked on its next turn.
  const likeAsk = useLikePrompt(worldId ? String(worldId) : null, turnCommitNonce, fullMessageHistory);
  const [pendingTurnNonce, setPendingTurnNonce] = useState(0);

  /** The list the turn on `page` was sent with. */
  const sentListOf = (page: number) => {
    const turnId = pageTurnId(fullMessageHistory, page);
    return turnId ? sentActions[turnId] : undefined;
  };
  /** The state a re-roll of the turn on `page` starts from: the state at send, its listed actions applied (Q53). */
  const preTurnStateOf = (page: number) =>
    sentListOf(page)?.after?.state ?? regenerateState(gameStates, initialStateRef.current, page);

  /**
   * Regenerate a turn sent with a list (Q14, Q51): back to the state at send, the list live again and the action
   * and its images back in the box, waiting for Send. False when the record cannot reopen.
   */
  const reopenRegenerate = (page: number, action: string): boolean => {
    const turnId = pageTurnId(fullMessageHistory, page);
    const reopened = reopenSent(sentListOf(page));
    if (!turnId || !reopened || !restoreSendState(reopened.restore)) return false;
    setActionList(reopened.list);
    setSentActions(({ [turnId]: _reopened, ...rest }) => rest);
    setPendingAttachments(latestTurnAttachments(actionAttachments, fullMessageHistory));
    rewindForReroll(page);
    setPlayerInput(action);
    return true;
  };

  /** Restores a turn's state at send, persona included, keeping the live narration and notes. */
  const restoreSendState = ({ state, persona: ref }: ActionSnapshot): boolean => {
    if (!loadGameState(state, locations, { keepLiveHistory: true })) return false;
    const samePersona = ref && personaRef ? samePersonaRef(ref, personaRef) : !ref && !personaRef;
    if (!samePersona) setPersonaRef(ref ?? undefined);
    return true;
  };

  /** Drops the turn on `page` for a re-roll; the restored state is the caller's. */
  const rewindForReroll = (page: number) => {
    // Stop a render aimed at the turn being re-rolled: left running, it would finish into a dead turn id
    // AND overlap the re-roll's language-model request on the one GPU.
    cancelSceneImage();
    rewindHistoryToPage(page - 1);
    // Mark the current turn's AI-context entry as superseded; the next send appends a fresh one.
    setDebugTurns((prev) => markRegeneratedTurn(prev));
  };

  /** Settles the starting traits again under the drawn row's Weather, Time and key, once the draw is known. It mints
   *  the same ids as the first fold and draws nothing else, so only a weather, time or Opening Condition changes the
   *  result. A loaded save has no new-game log and keeps its own traits. */
  const settleStartUnder = (drawn: DrawnOpening) => {
    const ids = openingIdsRef.current;
    if (!ids) return;
    const { traitState, itemEffects, bodies: openedBodies, entityStats: openedStats, state } = openingFold(
      getWorldData(), { traits: initialTraits, owned: initialOwnedTraits, options: initialOptionValues },
      { ...(initialPersona ?? { ref: { source: 'none' } }), characters: initialCharacters ?? [] }, ids.replay(), drawn.opening, drawnOpeningKey(drawn),
    );
    commitTraitState(traitState);
    setItemInstances(state.itemInstances ?? []);
    setItemEffects(itemEffects.ledger);
    setModifierCopies(itemEffects.modifiers);
    setBodies(openedBodies);
    resetEntityStats(openedStats);
  };

  /** Regenerate the turn on `page`, which Chat passes as the latest page. */
  const handleRegenerate = (page = currentPage) => {
    if (!canRegenerate(page, totalPages)) return;
    const action = lastTurnAction(fullMessageHistory);
    if (page >= 2 && action !== null && !chatLayout && reopenRegenerate(page, action)) return;
    // Chat has no tray, so its re-roll keeps the listed actions and re-sends at once (Q55).
    const chatRecord = page >= 2 && chatLayout ? sentListOf(page) : undefined;
    const chatSent = chatRecord?.after ? chatRecord : undefined;
    // Regenerating the opening turn (page 1) restores the pre-game state, not a gameStates entry. On a
    // loaded save that snapshot was never captured (initialStateRef is only set during a live first turn),
    // so reconstruct a pre-opening baseline from the current state with its history emptied — re-sending
    // START GAME from there re-captures initialStateRef and regenerates the opening.
    // A list that cannot reopen is dropped with its actions, so nothing applied goes untold.
    const previousState =
      regenerateState(gameStates, initialStateRef.current, page) ??
      (page === 1 ? { ...saveCurrentGameState(), fullMessageHistory: [] } : null);
    if (!previousState || action === null) return;
    // Page one draws again, before anything is restored: a pool of one Opening Narration has nothing else
    // to show, so the page stays as it is. The draw is recorded only once the restore has succeeded.
    const session = openingSessionRef.current;
    const redraw = page === 1 ? drawUnseenOpening(sessionPool(), session.shown, Math.random) : null;
    const redrawText = redraw ? resolveDrawn(redraw) : "";
    if (redraw?.opening.kind === "narration" && redrawText === pageOneNarration(fullMessageHistory)) return;
    // Restore the prior turn's mechanical state but keep the live narration + notes (see handleRollback),
    // rewinding the flat history to just before the turn being re-rolled. The re-send appends a fresh turn.
    if (!(chatSent?.after ? restoreSendState(chatSent.after) : loadGameState(previousState, locations, { keepLiveHistory: true }))) return;
    setActionList([]);
    rewindForReroll(page);
    // The notes scratchpad is left alone: regen only targets the latest page, where the live scratchpad is
    // always at least as fresh as the message's frozen notes (a stopped turn freezes none at all —
    // re-seeding from the message here wiped the player's notes).
    // Regenerating the opening (page 1) returns to the not-started state. An Opening Narration then starts
    // the game again on its own; an Opening Action fills the box for the player to edit and submit.
    if (redraw) {
      const priorOpening = session.drawn;
      openingSessionRef.current = {
        ...session, drawn: { opening: redraw.opening, ownerId: redraw.ownerId }, shown: redraw.shown,
      };
      const redrawnKey = drawnOpeningKey(redraw);
      setDrawnOpening((prior) => (sameOpeningKey(prior, redrawnKey) ? prior : redrawnKey));
      setIsGameStarted(false);
      // The new row's time and weather, or none: the restore above may hold what the pass read for the old page one.
      applyResolvedStart(redraw.opening, worldOverview, { setStartHour, setWeather, setStartWeatherSet });
      clearWeatherChange();
      settleStartUnder(redraw);
      if (redraw.opening.kind === "narration") {
        pendingTurnRef.current = { action: OPENING_STAND_IN, writtenNarration: redrawText };
        setPendingTurnNonce((n) => n + 1);
        return;
      }
      // History holds the "START GAME" proxy, so the player's own edit of this same opening comes back from
      // the ref. A save from before the proxy kept the real text in history, and its first redraw keeps it.
      const sameRow = priorOpening?.opening === redraw.opening;
      setPlayerInput(
        priorOpening === null && action !== OPENING_STAND_IN ? action : (sameRow && openingActionRef.current) || redrawText,
      );
      return;
    }
    pendingTurnRef.current = {
      action, resentAttachments: latestTurnAttachments(actionAttachments, fullMessageHistory), regenerate: true,
      resentList: chatSent,
    };
    setPendingTurnNonce((n) => n + 1);
  };

  // Read the committed latest turn + its originating action, or null when a partial regenerate can't run
  // (busy, not on the latest page, or the turn can't be parsed).
  const partialRegenTarget = (page = currentPage) => {
    // A running scene render blocks these too: it holds the graphics card, and unlike rollback /
    // regenerate these keep the turn, so its picture is still the correct one and must not be canceled.
    if (isWaitingForAI || sceneImageJob !== null || !canRegenerate(page, totalPages)) return null;
    const last = fullMessageHistory[fullMessageHistory.length - 1];
    if (!last || last.role !== "assistant") return null;
    const prev = parseTurnContent(last.content);
    const action = lastTurnAction(fullMessageHistory);
    if (!prev || action === null) return null;
    return { prev, action };
  };

  // Replace one slice of the latest assistant turn's JSON, preserving every other field.
  const patchLatestTurn = (patch: Partial<AITurnResult>) => {
    setFullMessageHistory((history) => withLatestTurnPatched(history, patch));
  };

  // Shared busy/abort wrapper for a partial regenerate (one aux request against the existing narration).
  const runPartialRegen = async (run: (controller: AbortController) => Promise<void>) => {
    const controller = new AbortController();
    abortControllerRef.current = controller;
    setIsWaitingForAI(true);
    try {
      await run(controller);
    } catch (error) {
      addSystemLogEntry((error as Error).message);
    } finally {
      // A run the player stopped ends late, and a newer turn can hold these by then.
      if (abortControllerRef.current === null || abortControllerRef.current === controller) {
        // A stats re-roll holds its turn's reading; whatever ended the run, the next run reads between turns.
        clearRerollReads();
        setIsWaitingForAI(false);
        setAiRequestType(null);
        abortControllerRef.current = null;
      }
    }
  };

  /** Clears what a re-roll's scripts read. A stopped one clears at the press, ahead of a turn sent before its run unwinds. */
  const clearRerollReads = () => {
    effectTimeRef.current = null;
    turnOptionsRef.current = null;
    turnReadRef.current = null;
    clearScriptView();
    turnMemoriesRef.current = null;
  };

  /** The scripts read the live place, cast and scene again. */
  /** Clears what the running turn's scripts read. */
  const clearTurnReads = () => {
    effectTimeRef.current = null;
    clearScriptView();
    turnClockRef.current = null;
    turnMemoriesRef.current = null;
    turnReadRef.current = null;
  };
  const clearScriptView = () => {
    scriptLocationRef.current = null;
    scriptBookRef.current = null;
    scriptSceneRef.current = null;
    turnMetRef.current = null;
  };

  /** Sets `patch` on a replay's frame, and on the refs the runs outside the replay read. Met ids stay the caller's. */
  const setReplayFrame = (frame: ReplayFrame, patch: Omit<ReplayFrame, 'met' | 'weather'>) => {
    Object.assign(frame, patch);
    if ('location' in patch) scriptLocationRef.current = patch.location ?? null;
    if ('scene' in patch) scriptSceneRef.current = patch.scene ?? null;
    if ('book' in patch) scriptBookRef.current = patch.book ?? null;
    if ('turn' in patch) turnReadRef.current = patch.turn ?? null;
    if ('memories' in patch) turnMemoriesRef.current = patch.memories ?? null;
    if ('effectTime' in patch) effectTimeRef.current = patch.effectTime ?? null;
  };
  /** The read fields `frame` sets, less those `landingWrites` names: the Turn Landing writes them to the refs. Text
   *  resolves at the run's base. */
  const replayViewOf = (frame: ReplayFrame, landingWrites: { book?: boolean; effectTime?: boolean } = {}): ReplayView => ({
    textAtBase: true,
    ...(frame.location !== undefined && { location: frame.location ?? currentLocation }),
    ...(frame.weather && { weather: frame.weather }),
    ...(frame.scene && { inSceneIds: frame.scene }),
    ...(frame.book && !landingWrites.book && {
      places: scriptPlaces(frame.book.book, positionWorldAt(frame.book.now, undefined)), generics: frame.book.book.generics,
    }),
    ...(frame.turn && { turn: underChoicesSetting(frame.turn, choicesEnabledRef.current) }),
    ...(frame.memories && { memories: frame.memories }),
    ...(frame.met && { metIds: metIdsOf(frame.met) }),
    ...(frame.effectTime !== undefined && !landingWrites.effectTime && { effectNow: frame.effectTime }),
    ...(frame.discoveredIds && { discovered: castAtStart(laterDiscovered(discoveredInPlay), frame.discoveredIds) }),
  });

  /** The cast the latest turn's After the AI batch and item scripts read (Q13), and that cast as the stored turn keeps
   *  it once a re-roll's snapshot of the live game, with any Go since, replaces the page's. */
  const turnCast = (prev: AITurnResult, page: number) => {
    const liveBook = snapshotBook(saveCurrentGameState(), prev.turnId);
    const landed = gameStates[page - 1];
    const book = withScriptBook(landed ? snapshotBook(landed, prev.turnId) : liveBook, prev.scriptBook);
    return { book, bookDifference: scriptBookDifference(book, liveBook) };
  };

  /** Where the latest turn's scripts stood and the cast they read (Q13): at its start, and from its Inventory pass on. */
  const turnScriptView = (prev: AITurnResult, action: string, page: number, preTurnState: GameState) => {
    const startId = prev.startLocationId ?? prev.locationId ?? currentLocation?.id;
    // The turn's start is the clock at send, whatever moved the live clock since.
    const sentAt = preTurnState.gameTime;
    const startNow = storyMinute(sentAt, calendar);
    const held = snapshotBook(preTurnState);
    // The action's names end Hides before the turn's scripts run, so a re-roll shows them too (D9).
    const labels = strangerLabelsOf(allEntities, preTurnState.metEntities ?? [], preTurnState.strangerAliases ?? {});
    const preTurnBook = startId
      ? { ...held, hides: withShown(held.hides, namedHidden(rerolledAction(action), held.hides, startId, allEntities, labels)) } : held;
    const placeOf = (id: string | undefined) => locations.find((loc) => loc.id === id) ?? null;
    return {
      sentAt,
      startLocation: placeOf(startId),
      // A Go since the page before moved the player and whoever followed.
      startBook: preTurnState.locationId === startId ? preTurnBook : placeAll(preTurnBook, positionWorldAt(startNow, startId)),
      startNow,
      location: placeOf(prev.scriptLocationId ?? prev.locationId),
      ...turnCast(prev, page),
    };
  };

  /**
   * A turn replayed up to its After the AI batch, for the stats re-roll and the choices rerun: the start scripts on
   * a fresh game's first page, the before box, then the turn's On Call writes. `land` applies each run to the game.
   * `quiet` replays the turn's During AI Output writes too, which `land` leaves to the Turn Landing.
   * `quiet` answers every `player` call silent (Q20) and writes nothing to the game, its runs chaining from `quietItems`. The batch
   * then reads the turn's own page and `afterChoices`. `signal` stops the replay (null then). Each run reads `frame`, which
   * the replay moves on as the live turn moved its refs.
   */
  const replayToAfter = async (
    landing: "land" | "quiet",
    { prev, action, page, preTurnState, preTurn, view, afterChoices, signal, quietItems, frame }: {
      prev: AITurnResult; action: string; page: number; preTurnState: GameState; preTurn: LiveSnapshot; view: ReturnType<typeof turnScriptView>;
      afterChoices: readonly string[]; signal?: AbortSignal; quietItems?: HeldItems; frame: ReplayFrame;
    },
  ): Promise<{
    base: TurnCodeState; afterTriggers: ReturnType<typeof replayedToolEffects>["afterTriggers"];
    /** What the During AI Output writes land over. */
    outputBase: TurnCodeState;
    /** The Stat Enabled gates the turn's results landed under (Q36). */
    gates: TurnStatGates; items?: HeldItems;
    /** The World Option values the replay left. */
    optionValues: WorldOptionValues;
    /** The World Option values its During AI Output writes land under. */
    outputOptions: WorldOptionValues;
    /** An On Call or During AI Output run left code state, which the live batch started from in place of the live state. */
    overCode: boolean;
    /** What the runs before the AI wrote to the world; absent in a `quiet` replay. */
    world?: WorldWrites;
  } | null> => {
    let items = quietItems;
    // How far a quiet replay's runs advanced the clock.
    let quietMinutes = 0;
    // Every run reads the Options the turn was sent with, as the live runs did; the gates count the runs' writes too (Q44).
    const sentOptions = preTurnState.worldOptionValues ?? NO_WORLD_OPTION_VALUES;
    let optionValues = sentOptions;
    let overCode = false;
    // The live output runs read the sent values and the On Call writes.
    let outputOptions = sentOptions;
    // eslint-disable-next-line i18next/no-literal-string -- a weather id, not text
    const startWeather = preTurnState.weather ?? "clear";
    const offAt = (over: LiveSnapshot | TurnCodeState, instances: readonly ItemInstance[]) => statGatesOffAt({
      traits: over.globalTraits ?? [], disabledTraitIds: over.disabledTraitIds ?? [], ownedTraits: over.ownedTraits ?? {},
      stats: over.globalStats ?? preTurn.globalStats, entityStats: over.entityStats ?? {},
      daypart: daypartAt(preTurnState.gameTime, preTurnState.startHour != null ? { startHour: preTurnState.startHour } : undefined),
      weather: startWeather, itemInstances: instances, optionValues,
    });
    // The runs up to the After batch read the weather the turn started with, as its gates do (Q14).
    frame.weather = startWeather;
    const sent = offAt(preTurn, preTurnState.itemInstances ?? []);
    const sentGates: TurnStatGates = { player: sent.global, sent };
    /** The gates over what the replay's runs left. */
    const gatesOver = (over: TurnCodeState): TurnStatGates => ({ player: offAt(over, (items ?? liveItemsRef.current).instances).global, sent });
    /** What the last landed run settled, which its `written` leaves out. */
    let settled: TurnCodeState | undefined;
    /** What a prepared run over `over` leaves in the quiet replay; null when it changed nothing or failed. Its item
     *  and Body writes settle over the replay's items, so the next stage reads them. */
    const quietly = async (
      prepared: PreparedStatCode | null, over: TurnCodeState, input: Omit<QuietReplayInput, 'over' | 'held'> = {},
      onWrites?: (writes: StatCodeTurnResult["optionWrites"]) => void,
    ): Promise<TurnCodeState | null> => {
      const ran = prepared && await prepared.quiet({
        ...input, over,
        ...(items && {
          held: { items, runtimeItems: liveRuntimeItemsRef.current, now: frame.effectTime ?? gameTime, settleWorld: (held: HeldItems) => settleWorldOf(worldHolding(gatedWorld(), held, sentOptions)) },
        }),
      });
      if (!ran) return null;
      optionValues = withOptionWrites(optionValues, ran.result.optionWrites);
      onWrites?.(ran.result.optionWrites);
      quietMinutes += ran.result.worldWrites?.minutes ?? 0;
      items = ran.items;
      return ran.left;
    };
    const { startLocation } = view;
    const pinsAt = startLocation?.id;
    const rerolledId = latestTurnId(fullMessageHistoryRef.current);
    setReplayFrame(frame, {
      location: startLocation,
      book: { book: view.startBook, now: view.startNow },
      // Every run of the live turn read who was in scene as the turn was sent.
      scene: inSceneBeforeTurn(pinsAt, view.startBook),
      turn: { action: rerolledAction(action), number: closedTurns(fullMessageHistoryRef.current), ...(rerolledId && { id: rerolledId }), ...EMPTY_REPLY },
      // Every run before the discoveries step read the cast the turn started with (Q15).
      discoveredIds: (preTurnState.discoveredEntities ?? []).map((d) => d.entity.id),
    });
    const clock = { deltaHours: 0, elapsedHours: view.sentAt, calendar };
    const stats = preTurn.globalStats ?? [];
    const opening = page === 1 && newPlaythroughRef.current;
    const prepareSent = (over: TurnCodeState, sentStats: PlayerStat[], timing: RunTiming) => prepareStatCode(
      sentStats, sentStats, [], clock, over, timing,
      { source: 'preTurn', replayView: replayViewOf(frame), items, pinsAt, gates: sentGates, optionValues: sentOptions },
    );
    let written: TurnCodeState | null;
    let world: WorldWrites | undefined;
    if (landing === "land") {
      const ran = await runBeforeAI(stats, clock, preTurn, opening, {
        source: 'preTurn', replayView: replayViewOf(frame), signal, pinsAt, gates: sentGates, optionValues: sentOptions,
      });
      if (signal?.aborted) return null;
      ({ written, world, settled } = ran);
      optionValues = withOptionWrites(optionValues, ran.optionWrites);
    } else {
      const started = opening ? await quietly(prepareSent(preTurn, stats, "start"), preTurn) : null;
      if (signal?.aborted) return null;
      const boxStats = started?.globalStats ?? stats;
      written = await quietly(prepareSent(started ?? preTurn, boxStats, "before"), started ?? preTurn) ?? started;
      // A turn sent after the Stop can hold the turn read by now.
      if (signal?.aborted) return null;
    }
    // Past the before box, the batch reads the turn's own page and the choices it is given.
    // A Stop clears the ref; the replay then stops at its next signal check.
    if (frame.turn && turnReadRef.current) setReplayFrame(frame, { turn: { ...frame.turn, ...turnReply(prev), choices: [...afterChoices] } });
    const { onCallWrites, afterTriggers } = replayedToolEffects(worldTools, prev.toolCalls ?? []);
    const wroteBefore = written;
    /** The live state that a landed run starts from when no run before it wrote one. */
    const liveState = (): TurnCodeState | null => (landing === "quiet" ? null
      : { ...codeStateOf(liveTraitStateRef.current, liveCodeStateRef.current), globalStats: rawGlobalStatsRef.current });
    // A settle reads the live state, so a landed run waits until it holds what the reset and the runs so far queued.
    const awaitLive = () => (landing === "quiet" ? Promise.resolve() : awaitLandedWrites());
    // Each call lands on its own, as it did live, so a later call's saved value lands over an earlier call's Effect.
    let onCalled: TurnCodeState | null = null;
    for (const write of onCallWrites) {
      await awaitLive();
      if (signal?.aborted) return null;
      const over: TurnCodeState = onCalled ?? wroteBefore ?? liveState() ?? preTurn;
      const replay = { replayed: [write], triggersOnly: true };
      const call = prepareTurnStartCode(over, 'before', {
        source: 'preTurn', replayView: replayViewOf(frame), items, pinsAt, gates: gatesOver(settled ?? over), optionValues: outputOptions,
      });
      if (landing === "quiet") {
        onCalled = await quietly(call, over, replay, (writes) => {
          outputOptions = withOptionWrites(outputOptions, writes);
        }) ?? onCalled;
        continue;
      }
      const ran = call && await call.executeReplay({ prompts: replayedCallPrompts, ...replay });
      if (signal?.aborted) return null;
      if (!call || !ran) continue;
      const called = call.finish(ran);
      settled = called.settled ?? (called.written ? undefined : settled);
      onCalled = called.written ?? onCalled;
      optionValues = withOptionWrites(optionValues, ran.optionWrites);
      outputOptions = withOptionWrites(outputOptions, ran.optionWrites);
    }
    overCode = onCalled !== null;
    await awaitLive();
    if (signal?.aborted) return null;
    // The output run opened over what the runs wrote, ahead of their settles.
    const outputBase: TurnCodeState = onCalled ?? wroteBefore ?? preTurn;
    // The turn's results started from what the calls wrote, else from the live state, Effects included.
    const base: TurnCodeState = onCalled ?? liveState() ?? outputBase;
    setReplayFrame(frame, { location: view.location });
    // The gates the turn landed under leave its During AI Output writes out (Q36).
    const gates = gatesOver(settled ?? outputBase);
    const { outputWrites } = prev;
    if (landing === "quiet" && outputWrites?.length) {
      // Their Effects start at the turn's first end, as they did live; the stat re-roll's land inside the landing.
      setReplayFrame(frame, { effectTime: view.sentAt + codeHoursOf(prev) });
      const outputs = prepareTurnStartCode(
        outputBase, 'output', { source: 'preTurn', replayView: replayViewOf(frame), items, gates, optionValues: outputOptions },
        clock.elapsedHours + quietMinutes / 60,
      );
      const left = await quietly(outputs, outputBase, { outputWrites });
      overCode ||= left !== null;
      if (signal?.aborted) return null;
      return { base: left ?? outputBase, outputBase, afterTriggers, gates, optionValues, outputOptions, overCode, ...(items ? { items } : {}) };
    }
    return { base, outputBase, afterTriggers, gates, optionValues, outputOptions, overCode, ...(items ? { items } : {}), ...(world ? { world } : {}) };
  };

  /** The played side's stats over `global` and `owned`, each played entity's names resolved by `resolveName`. */
  const playedSideFor = (
    global: readonly PlayerStat[], owned: EntityStatValues, resolveName: (entity: Entity, text: string) => string,
  ): PlayedSideStats => playedSideOf(global, owned, playedEntities.map((e) => e.id), (id, stats) => {
    const entity = playedEntities.find((e) => e.id === id);
    return entity ? resolveStatNames(stats, (text) => resolveName(entity, text)) : stats;
  });

  /** The played side's pre-turn stats a re-roll's starvation check reads, with names resolved under the pre-turn pins at `locationId`. */
  const thresholdStatsOf = (preTurn: LiveSnapshot, locationId: string | undefined, optionValues: WorldOptionValues | undefined): PlayedSideStats => {
    const prePins = pinsFor(preTurn.codePins ?? {}, {
      optionValues,
      traits: preTurn.globalTraits, disabledTraitIds: preTurn.disabledTraitIds ?? [], ownedTraits: preTurn.ownedTraits ?? {},
      stats: preTurn.globalStats, entityStats: preTurn.entityStats ?? {}, locationId,
    });
    return playedSideFor(
      resolveStatNames(preTurn.globalStats, (text) => resolveFor(prePins.world, text)), preTurn.entityStats ?? {},
      (entity, text) => resolveEntityFor(prePins, entity, text),
    );
  };

  /**
   * The After the AI batch rerun over a new draw, on the turn's replay state (Q19): the pre-turn state, the before
   * box, the turn's On Call writes, its Inventory pass and its saved asks, replayed with nothing written to the game. Answers `ran: false` when
   * the rerun cannot start, else whether the scripts changed the choices.
   */
  const rerunChoiceScripts = async (
    prev: AITurnResult, action: string, drawn: readonly string[], page: number, signal: AbortSignal,
  ): Promise<ChoicesRerun> => {
    const preTurnState = preTurnStateOf(page);
    if (!preTurnState?.globalStats) return { ran: false };
    const preTurn = liveSnapshotOf(preTurnState);
    // The batch is charged what the live one was, before its own clock writes.
    const codeHours = codeHoursOf(prev);
    const preTurnItems = heldItemsOf({ instances: preTurnState.itemInstances ?? [], ledger: preTurnState.itemEffects ?? {}, modifiers: withoutTraitCopies(preTurnState.modifiers), bodies: preTurnState.bodies ?? {} });
    const frame: ReplayFrame = {};
    const view = turnScriptView(prev, action, page, preTurnState);
    // Effects read the turn's start through the replay, then its first end, as in the live turn.
    setReplayFrame(frame, { effectTime: view.sentAt });
    // A turn saved before the record reads the live memory.
    const start = turnMemoryStart(prev);
    if (start) {
      turnMetRef.current = start.met;
      frame.met = start.met;
      setReplayFrame(frame, { memories: start.memories });
    }
    const replay = await replayToAfter("quiet", {
      prev, action, page, preTurnState, preTurn, view, afterChoices: drawn, quietItems: preTurnItems, signal, frame,
    });
    if (!replay) return { ran: false };
    const codeEnd = view.sentAt + codeHours;
    setReplayFrame(frame, {
      effectTime: codeEnd, book: { book: view.book, now: view.startLocation ? storyMinute(codeEnd, calendar) : view.startNow },
    });
    const { afterTriggers, gates } = replay;
    const optionValues = turnOptionValues(prev, preTurnState);
    const replayed = replay.items ?? preTurnItems;
    const pass = inventoryPassOver(
      prev.inventoryOps ?? [], locations.find((loc) => loc.id === prev.inventoryLocationId) ?? null, prev.inventoryOwners ?? [], replay.base,
      { ...replayed, runtimeItems: preTurnState.runtimeItems ?? [] }, worldHolding(worldWithRecords(gatedWorld(), replay.base.ownedTraits), replayed, optionValues), [], gates,
    )?.moved;
    const base = pass?.state ?? replay.base;
    const items = pass ? heldItemsOf(pass.settled) : replayed;
    const baseStats = base.globalStats ?? [];
    const response = replayedStatResponse(prev, resolveStatNames(baseStats, resolvePH));
    const { applied, asks, entityTurn } = askedOver(response, baseStats, base.entityStats ?? {}, gates);
    const prepared = prepareStatCode(
      baseStats, applied.stats, asks, { deltaHours: codeHours, elapsedHours: codeEnd, calendar }, base, "after",
      {
        source: 'preTurn', replayView: replayViewOf(frame), entityTurn, thresholdStats: thresholdStatsOf(preTurn, view.startLocation?.id, optionValues),
        gates, items, optionValues, triggers: afterTriggers, ...(optionValues && !replay.overCode && !pass && { latestOptions: replay.optionValues }),
      },
    );
    const ran = prepared && await prepared.quiet({ over: base, choicesOnly: true });
    if (!ran) return { ran: false };
    return ran.result.choices ? { ran: true, changed: true, choices: ran.result.choices } : { ran: true, changed: false };
  };

  /** The latest turn's memory without what its scripts wrote, and what the player changed of it. `memories` and `met` are
   *  what its scripts read at its start. Null for a turn saved before the record, which keeps its memory (Q17). */
  const turnMemoryStart = (prev: AITurnResult) => {
    const turnId = latestTurnId(fullMessageHistoryRef.current);
    const start = turnId === undefined ? null : withoutScriptMemory(heldMemory(), turnId, prev);
    if (turnId === undefined || !start) return null;
    // A pin the player changed stays, and the turn's start had none.
    const read = { ...start.fields, notes: start.fields.notes.filter((note) => !isScriptPinOf(note.id, turnId)) };
    const scriptMet = new Set(prev.scriptMemory?.meets);
    return {
      ...start, met: metEntities.filter((id) => !scriptMet.has(id)),
      memories: scriptMemoriesOf(fullMessageHistory.slice(0, -messagesPerPage), read),
    };
  };

  // Re-roll only the choices for the latest turn, keeping its narration and stats. A world whose scripts change
  // choices reruns them over the new draw, which stays off screen until the rerun lands (Q10, Q29).
  const handleRegenerateChoices = () => {
    const target = partialRegenTarget();
    if (!target || !choicesEnabled) return;
    const { prev, action } = target;
    const scripted = worldScriptsChangeChoices && choicesEnabledRef.current;
    const page = currentPage;
    const { bookDifference } = turnCast(prev, page);
    // The new list streams in from empty; replacing the old one row by row would show it at once.
    setChoices([]);
    if (scripted) {
      choicesHeldRef.current = true;
      heldChoicesRef.current = null;
    }
    void runPartialRegen(async (controller) => {
      const { signal } = controller;
      const end = () => {
        choicesRerollRef.current = null;
        if (!scripted) return;
        choicesHeldRef.current = false;
        heldChoicesRef.current = null;
      };
      const reroll = {
        abandon: () => {
          controller.abort();
          end();
        },
        restore: () => {
          reroll.abandon();
          setChoices(prev.choices ?? []);
          clearRerollReads();
        },
      };
      choicesRerollRef.current = reroll;
      const presentNames = new Set([
        ...(prev.entities ?? []),
        ...recentParticipants(fullMessageHistory, IN_SCENE_TURNS - 1),
      ]);
      const sceneEntities = allEntities.filter((e) => presentNames.has(e.name));
      let shown: Pick<AITurnResult, "choices" | "aiChoices"> | null = null;
      try {
        const response = await requestChoices(
          contextValues(),
          sceneEntityOverride(currentLocation, sceneEntities, { action, narration: prev.narration ?? "" }),
          action,
          prev.narration ?? "",
          signal,
        );
        if (signal.aborted || !response) return;
        const drawn = parseChoices(response);
        const rerun: ChoicesRerun = scripted ? await rerunChoiceScripts(prev, action, drawn, page, signal) : { ran: true, changed: false };
        if (signal.aborted || !rerun.ran) return;
        // The new draw is the AI's own list now.
        shown = choicesPatch(drawn, rerun.changed ? rerun.choices : undefined);
      } finally {
        // A Stop restored at the press, and can have a newer turn after it by now.
        if (choicesRerollRef.current === reroll) {
          if (shown) {
            end();
            setChoices(shown.choices);
          } else reroll.restore();
        }
      }
      if (!shown) return;
      patchLatestTurn({ ...shown, scriptBook: bookDifference });
      armTurnSnapshot(withoutLiveClock);
    });
  };

  // Re-roll only the stat changes for the latest turn. Deltas are applied onto the pre-turn baseline
  // (not the current, already-changed stats), so repeated re-rolls don't stack.
  const handleRegenerateStats = (page = currentPage) => {
    const target = partialRegenTarget(page);
    if (!target || !statUpdatesEnabled || requestStatCount === 0) return;
    const preTurnState = preTurnStateOf(page);
    if (!preTurnState?.globalStats) return;
    const preTurn = liveSnapshotOf(preTurnState);
    const { prev, action } = target;
    void runPartialRegen(async (controller) => {
      const { signal } = controller;
      const turnId = latestTurnId(fullMessageHistoryRef.current);
      // What the turn's scripts wrote to memory goes, and the replay makes it again.
      const remade = turnMemoryStart(prev);
      const turn = captureTurn(turnId, prev, remade?.fields.notes);
      const memoryThen = heldMemory();
      const undone = (remade?.rows ?? []).map(({ id, row }) => ({ id, before: memoryRow(memoryThen, id), after: row }));
      const memory: RerollMemory = { then: memoryThen, left: withLeftRows({}, undone, memoryThen) };
      const reroll = {
        signal, memory,
        ...(remade && { changes: remade.changes }),
        abandon: () => {
          controller.abort();
          rerollRef.current = null;
        },
        restore: () => {
          reroll.abandon();
          restoreTurn(turn, reroll.memory);
        },
      };
      rerollRef.current = reroll;
      let landed = false;
      try {
        const frame: ReplayFrame = {};
        // The turn's code writes go back to the pre-turn Code Pins and traits, so stat code re-makes them once.
        // Entity stats too: no ask resets them, so without this the replayed regen and code would stack.
        // The turn's item changes go back too; the replay below makes them again, its script writes included.
        const preTurnItems = heldItemsOf({
          instances: preTurnState.itemInstances ?? [], ledger: preTurnState.itemEffects ?? {}, modifiers: withoutTraitCopies(preTurnState.modifiers), bodies: preTurnState.bodies ?? {},
        });
        const preTurnRuntimeItems = preTurnState.runtimeItems ?? [];
        layCodeState(preTurn);
        // The player's stats too, since the replay's settles commit the live state.
        setGlobalStats(preTurn.globalStats);
        resetEntityStats(preTurn.entityStats ?? {});
        layItems(preTurnItems, preTurnRuntimeItems);
        setItemRedos(NO_ITEM_REDOS);
        // The replay's writes land over the Options the turn was sent with, so a toggle ends where the turn's did.
        const optionValues = turnOptionValues(prev, preTurnState);
        if (optionValues) {
          turnOptionsRef.current = { over: worldOptionValues, sent: optionValues };
          setWorldOptionValues(optionValues);
        }
        // The replay re-fills the bar deltas from empty.
        holdStatDeltas(null, {});
        // A re-roll replays the whole turn, so the before box runs again first, on the clock as it read at
        // turn start. Its writes are the baseline the asks then land on, and the request reads them.
        beforeBoxDeltasRef.current = {};
        // The replay tells again, so its timings' tells give way to the new ones (Q54).
        if (turnId) setScriptTells((now) => withoutTimings(now, turnId, REROLLED_TIMINGS));
        if (remade) {
          setMemoryNotes(remade.fields.notes);
          layMemoryRows(remade.rows);
          holdMemory(remade.fields);
          setMetEntities(remade.met);
          // The replayed scripts read the memories and the met characters of the turn's start, ahead of the render.
          metEntitiesRef.current = remade.met;
          frame.met = remade.met;
          setReplayFrame(frame, { memories: remade.memories });
        }
        // Page one of a fresh game restores the pre-start state, so the start scripts run again first.
        // A stat re-roll keeps the turn's location and cast, so only the memory of the replay's world writes lands.
        // The replay reads the turn's own page and the AI's own choices (Q18), and replays the turn's Tool
        // effects (Q39): its On Call writes land as saved, with no script run (Q41), its After calls fire again.
        // The before box's Effect applications start at the turn's start, as they did live; the rest at its end (R31).
        const view = turnScriptView(prev, action, page, preTurnState);
        setReplayFrame(frame, { effectTime: view.sentAt });
        const replay = await replayToAfter("land", {
          prev, action, page, preTurnState, preTurn, view, afterChoices: aiChoicesOf(prev), signal, frame,
        });
        if (!replay) return;
        const { afterTriggers, gates } = replay;
        // The state the output writes left, once they landed.
        let outputLeft: TurnCodeState | null = null;
        // What their settle left, when the writes themselves moved no stat or trait.
        let outputSettled: TurnCodeState | null = null;
        const port = turnLandingPort(() => afterTriggers, preTurnRuntimeItems, signal);
        const scripts = turnScriptsOf({
          signal, source: 'preTurn', replayView: () => replayViewOf(frame, { book: true, effectTime: true }),
          // An output run or an Inventory pass that moved anything leaves another base.
          ...(optionValues && !replay.overCode && { latestOptions: (base) => (base === replay.base ? replay.optionValues : undefined) }),
        }, {
          replayed: {
            awaitLandedWrites,
            assembleOutput: () => {
              return prepareTurnStartCode(replay.outputBase, 'output', {
                source: 'preTurn', replayView: replayViewOf(frame, { effectTime: true }), gates, optionValues: replay.outputOptions,
              }, advancedClock(view.sentAt, replay.world) ?? view.sentAt)?.assembly ?? null;
            },
            prompts: replayedCallPrompts,
            // The memory part is on the turn's record, and a re-roll keeps the scene.
            landed: (finished, base) => {
              outputLeft = finished.written ?? base;
              outputSettled = finished.written ? null : finished.settled ?? null;
            },
          },
        });
        landed = await landTurn(statRerollInput(prev, {
          signal, sentAt: view.sentAt, calendar, thresholdStats: thresholdStatsOf(preTurn, view.startLocation?.id, optionValues), startLocationId: view.startLocation?.id,
          // The turn's Inventory pass replays as saved, at the place and presence it landed at (Q53, Q62).
          location: locations.find((loc) => loc.id === prev.inventoryLocationId) ?? null,
          saved: {
            base: replay.base, owners: prev.inventoryOwners ?? [], gates, book: view.book, bookDifference: view.bookDifference,
            ...(remade && { playerChanges: remade.changes }),
          },
          diaryNames, replayedWorld: replay.world,
        }), {
          ...port,
          // The pass commits its base whole, so it starts from the settle too, as the live pass reads the live state.
          landInventoryPass: (ops, location, owners, base, totals, told, turnGates, story) =>
            port.landInventoryPass(ops, location, owners, (base === outputLeft && outputSettled) || base, totals, told, turnGates, story),
          requestStats: async (base) => {
            // The request reads the state ahead of the output writes and the runs' settles, as the turn's own did (Q42).
            const asked = replay.outputBase;
            // It reads the clock the live request did: the turn's start plus the runs' advances.
            const codeView = turnCodeView(asked, advancedClock(view.sentAt, replay.world) ?? view.sentAt, optionValues && replay.optionValues);
            const askPins = optionValues && pinsFor(codePins, { optionValues: replay.optionValues }).world;
            const resolve = askPins ? (text: string) => resolveFor(askPins, text) : resolvePH;
            const askedStats = resolveStatNames(asked.globalStats ?? [], resolve);
            const askedOwners = base === outputLeft || base === replay.base ? asked.entityStats : base?.entityStats;
            const snapshot = statRequestFor(
              enabledStats(askedStats, activeStatEnabled(askedStats, gates.player)),
              presentEntitiesOf(splitParticipants(prev.entities ?? [], liveScene(null, codeView).entities, []).diary),
              askedOwners ?? {}, gates.sent, resolve,
            );
            // A turn with nothing to ask about replays its regen and code over no asks, as the live turn did.
            return statRequestReady(snapshot)
              ? readStatResponse(await requestStats(
                contextValues(null, codeView, snapshot), snapshot, action, prev.narration ?? "", signal,
              ), snapshot)
              : { requestId: snapshot.id, updates: [], diagnostics: [] };
          },
          writeStoredTurn: patchLatestTurn,
          setClock: setGameTime,
          // The page keeps the turn's location, weather and cast; the live entries land them again after it.
          armSnapshot: () => armTurnSnapshot(withoutListWorld),
          // The turn's earlier writes went above, so the replay's join what the player kept.
          landScriptPins: (id, pins) => {
            const anchor = fullMessageHistoryRef.current.length;
            memoryNotesRef.current = addScriptPins(memoryNotesRef.current, id, pins, anchor);
            setMemoryNotes((now) => addScriptPins(now, id, pins, anchor));
          },
          landNamedWrites: (id, writes) => setMemoryNotes((now) =>
            addNamedWrites(now, deletedIdsRef.current, id, writes, fullMessageHistoryRef.current.length)),
        }, scripts) !== null;
        if (landed) {
          // The turn stands, so a Stop from here leaves it, and the live entries land again between turns.
          if (rerollRef.current === reroll) rerollRef.current = null;
          clearRerollReads();
          await relandLiveList(playSignal());
        }
      } finally {
        // A Stop restored at the press, and can have a newer turn after it by now.
        if (!landed && rerollRef.current === reroll) reroll.restore();
        if (rerollRef.current === reroll) rerollRef.current = null;
      }
    });
  };

  /** Lays a state's player traits, pins, lore and media onto the live game. Player and entity stats are the caller's. */
  const layCodeState = (state: PreTurnCodeState) => {
    setCodePins(state.codePins ?? {});
    setLoreToggles(state.loreToggles ?? {});
    setMediaOverrides(state.mediaOverrides ?? {});
    setGlobalTraits(state.globalTraits ?? []);
    setDisabledTraitIds(state.disabledTraitIds ?? []);
    setAppliedTraitValues(state.appliedTraitValues ?? {});
    setCascadeOffTraitIds(state.cascadeOffTraitIds ?? {});
    setOwnedTraits(state.ownedTraits ?? {});
  };
  const layItems = (items: HeldItems, runtime: readonly RuntimeItem[]) => {
    liveItemsRef.current = items;
    setItemInstances(items.instances);
    setItemEffects(items.effects);
    setModifierCopies(items.modifierCopies);
    setBodies(items.bodies);
    liveRuntimeItemsRef.current = runtime;
    setRuntimeItems(runtime);
  };

  /** Everything a stat re-roll can move on the latest turn, as it stands now. */
  const captureTurn = (turnId: string | undefined, stored: AITurnResult, resetNotes?: MemoryNote[]) => ({
    stats: rawGlobalStats,
    code: { codePins, loreToggles, mediaOverrides, globalTraits, disabledTraitIds, appliedTraitValues, cascadeOffTraitIds, ownedTraits },
    ownerStats: entityStats,
    ownerBaseline: entityStatBaseline,
    optionValues: worldOptionValues,
    items: liveItemsRef.current,
    runtime: runtimeItems,
    redos: itemRedos,
    tells: turnTells(scriptTells, turnId),
    bars: statDeltas.capture(),
    boxBars: beforeBoxDeltasRef.current,
    shownChoices: choices,
    cascade: traitCascade,
    heldWrites: heldWritesRef.current,
    met: metEntities,
    notes: resetNotes && { then: memoryNotes, reset: resetNotes },
    clock: gameTime,
    turnId,
    // Only what the re-roll writes, so a background pass that added to the turn meanwhile keeps its part.
    stored: {
      stat_changes: stored.stat_changes, statAsks: stored.statAsks, choices: stored.choices, aiChoices: stored.aiChoices,
      codeMemory: stored.codeMemory, codeDiaries: stored.codeDiaries, scriptMemory: stored.scriptMemory, scriptBook: stored.scriptBook,
    },
  });
  const restoreTurn = (turn: ReturnType<typeof captureTurn>, memory: RerollMemory) => {
    const {
      stats: globalStatsThen, code, ownerStats, ownerBaseline, optionValues, items, runtime, redos, tells, bars, boxBars, shownChoices, cascade,
      heldWrites, met, notes, clock, turnId, stored, ...missed
    } = turn;
    // A field the capture gains must be put back below.
    missed satisfies Record<string, never>;
    setGameTime(clock);
    setGlobalStats(globalStatsThen);
    layCodeState(code);
    setEntityStats(ownerStats);
    setEntityStatBaseline(ownerBaseline);
    setWorldOptionValues(optionValues);
    layItems(items, runtime);
    setItemRedos(redos);
    if (turnId) setScriptTells((now) => setTurnTells(now, turnId, tells));
    statDeltas.restore(bars);
    beforeBoxDeltasRef.current = boxBars;
    setChoices(shownChoices);
    setTraitCascade(cascade);
    heldWritesRef.current = heldWrites;
    heldChangesRef.current = undefined;
    setMetEntities(met);
    // The rows first, so a note the re-roll rewrote reads as its reset left it.
    layMemoryRows(stoppedRows(heldMemory(), memory.then, memory.left));
    if (notes && turnId) setMemoryNotes((now) => withTurnMemoryBack(now, notes.then, notes.reset, turnId));
    patchLatestTurn(stored);
    clearRerollReads();
  };

  const addMessageToHistory = useCallback((role: ChatRole, content: string) => {
    setFullMessageHistory((prev) => [...prev, { role, content }]);
  }, [setFullMessageHistory]);

  // Assemble the history sent to the model. Banding (memoryDigests) keeps a recent
  // verbatim floor, folds older turns into a "story so far" digest band, and rehydrates a few older turns
  // the action lexically touches; otherwise the legacy verbatim-newest-first trim. Keywords come from the
  // player's `action` only — seeding from full narration over-matches and rehydrates everything. The
  // meter passes no action, so it shows the steady-state band cost with no rehydration.
  const lastBandCountsRef = useRef<BandCounts | null>(null);
  // Last live turn's band membership, fed back as ranking hysteresis. Only the live narration call
  // updates it, so the planner and the context meter rank against the same incumbents the real turn
  // did instead of chasing their own intermediate bands.
  const lastBandIdsRef = useRef<Set<string>>(new Set());

  // The milestone turn ids removed from every stage's history: the selector's verdict (only over turns
  // it actually saw; unseen turns always survive) with the player's pins applied on top. Recomputed
  // cheaply — the AI call itself lives in the Background Pass Queue below. Only AGED candidates filter
  // context; a fresh turn's verdict is display-only until it leaves the narration verbatim floor.
  // The player's memory changes, applied at the single point every memory consumer reads through:
  // rewrites replace the digest text, deleted turns lose their summary (so they leave the band, the
  // selector's input and semantic retrieval while their narration still rides the floor), and hand-written
  // notes ride the recap at their anchor. Nothing here mutates the stored history — clearing a change
  // restores the AI's original.
  const memoryOverrides = useMemo(
    () => ({ textEdits: turnTextEdits, notes: memoryNotes }),
    [turnTextEdits, memoryNotes],
  );
  const effectiveNotes = useMemo(() => activeNotes(memoryOverrides), [memoryOverrides]);
  const deletedIds = useMemo(() => deletedMemoryIds(turnTextEdits), [turnTextEdits]);
  const deletedIdsRef = useRef(deletedIds);
  deletedIdsRef.current = deletedIds;
  // The notes of this render, with any script pins added since.
  const memoryNotesRef = useRef(memoryNotes);
  memoryNotesRef.current = memoryNotes;
  const turnTextEditsRef = useRef(turnTextEdits);
  turnTextEditsRef.current = turnTextEdits;
  const memoryPinsRef = useRef(memoryPins);
  memoryPinsRef.current = memoryPins;
  /** The memory fields a script's verbs land on, ahead of the render that commits them. */
  const heldMemory = useCallback(
    (): MemoryFields => ({ pins: memoryPinsRef.current, textEdits: turnTextEditsRef.current, notes: memoryNotesRef.current }), [],
  );
  const holdMemory = useCallback(({ pins, textEdits, notes }: MemoryFields) => {
    memoryPinsRef.current = pins;
    turnTextEditsRef.current = textEdits;
    memoryNotesRef.current = notes;
    deletedIdsRef.current = deletedMemoryIds(textEdits);
  }, []);
  const parseEffectiveTurns = useCallback(
    (history: ChatMessage[]) => applyMemoryOverrides(parseTurns(history), memoryOverrides),
    [memoryOverrides],
  );

  const getMilestoneDrop = useCallback((turns: ReturnType<typeof parseTurns>) => {
    const candidates = agedMilestoneCandidates(turns, narrationVerbatimTurns);
    if (candidates.length === 0) return null;
    const selection = milestoneSelection
      ? {
          seen: new Set(milestoneSelection.seen),
          selected: milestoneSelection.selected === null ? null : new Set(milestoneSelection.selected),
        }
      : null;
    return resolveMilestoneDrop(candidates, selection, memoryPins);
  }, [milestoneSelection, memoryPins, narrationVerbatimTurns]);

  // `liveRecall` marks the real turn's call: it evaluates the cooldown at the current turn and
  // records what fired. The meter leaves it false and replays the live call's window.
  // contextValues is declared further down (it depends on callbacks defined below), so the history
  // builder reaches it through a ref rather than the closure — same dodge as sendAiRequestRef.
  const contextValuesRef = useRef<(loc?: GameLocation | null) => TokenValues>(() => ({}));

  // Narration's resolved target backs every budget the story history is trimmed against — the window and the
  // reserved output belong to whichever endpoint narration actually sends to, not the globally-selected one.
  // The planner resolves its own below, since routing may point the two at very differently-sized models.
  const narrationEndpoint = useMemo(() => resolveEndpointForKind('narration'), [resolveEndpointForKind]);
  const contextWindow = narrationEndpoint.contextWindow;

  // The per-call settings snapshot the AI Request Spec layer reads. Every engine-shaped decision
  // (sampler resolution, the reasoning budget/effort split, the `/no_think` switch, penalty spellings)
  // lives behind that seam; this component only states the values.
  const aiSnapshot = useAiSettingsSnapshot();
  const snapshotFor = (target: AiEndpointTarget): AiSettingsSnapshot => ({ ...aiSnapshot, resolveTarget: () => target });
  // The reserve holds the answer plus the prompt's own budget; the length guidance reads the answer alone.
  const narrationCaps = outputCaps(snapshotFor(narrationEndpoint), { requestType: 'narration' });
  const narrationAnswerCap = narrationCaps.answerCap;
  const { maxTokens: reserveTokens, margin: historyMargin } = historyReserve(narrationEndpoint.hosted === true, outputReserve(narrationCaps.reserve));

  // Which memories Narration and Planning send. Null is as many as fit.
  const memoryLimit = limitMemories ? storedMemoryLimit : null;

  const getTrimmedMessageHistory = useCallback((
    promptTokens = 0, action = "", relevanceScores: Map<string, number> | null = null, actionVec: Float32Array | null = null, liveRecall = false,
    turnView: HistoryTurnView = {},
  ): { messages: ChatMessage[]; runs: AnatomyRun[][]; tokens: number; picks?: HistoryPicks } => {
    const turns = parseEffectiveTurns(fullMessageHistory);
    if (memoryDigests) {
      const keywords = extractKeywords(action, turnView.dictionary ?? dictionary);
      // Entities the action references (case-insensitive — actions are lowercase) drive participation rehydration.
      const actionEntities = findEntityNames(action, allEntities, { requireCapital: false });
      const rehydrateCap = Math.round(Math.max(0, contextWindow - promptTokens - reserveTokens) * 0.25);
      // Scene Recall: offer the old scenes this action returns to (threshold + near-duplicate guard in
      // lib/semanticRehydration). Floor/band split here is the budget-free approximation of
      // buildBandedHistory's; it re-validates band membership before spending tokens.
      const select = sceneRecall && actionVec ? (blocked: ReadonlySet<string>, take: TakeScene) => {
        const floorCount = Math.min(narrationVerbatimTurns, turns.length);
        const floorTurns = turns.slice(turns.length - floorCount);
        const drop = getMilestoneDrop(turns);
        const band = turns.slice(0, turns.length - floorCount).filter(
          (t) => t.summary?.trim() && !(drop && t.turnId && drop.has(t.turnId)),
        );
        selectSemanticRehydrations(band, floorTurns, actionVec, embedVectorsRef.current, blocked, take);
      } : null;
      const book = { lastRecallTurn: lastRecallTurnRef.current, lastFired: rehydrateLastFiredRef.current };
      // A re-render keeps the picks its turn's first trim made, so the recall records once.
      const recall = planHistoryRecall({
        picks: turnView.picks, live: liveRecall, turnCount: turns.length, book, sticky: lastBandIdsRef.current, select,
      });
      // The recap's "where things stand" closer: mid-scene anchor (location + recent participants) plus
      // the player's standing notes. Probed on real failure turns (now-line-probe.mjs): removed the
      // scene-reset / roleplay-identity-inversion class entirely; without it the recap reads as backstory.
      // In-world time (experimental): each remembered moment is stamped with when it happened — the recap
      // otherwise reads as an undated chronicle (docs-internal/designs/time-system/design.md).
      const stamp = timeContext ? buildStamper({ nowHours: turnView.nowHours ?? gameTime, hoursAt: hoursByPosition(turns), calendar }) : undefined;
      // Assembled from the same context values every other prompt uses: each chip carries its own wording
      // in its affixes and disappears with its value, so any combination still reads as a sentence.
      const nowLine = currentLocation ? renderPromptTemplate(nowLinePrompt, turnView.values ?? contextValuesRef.current()) : undefined;
      const { messages, runs, tokens, counts, bandTurnIds, rehydratedTurnIds } = buildBandedHistory({
        turns,
        contextWindow,
        promptTokens,
        maxTokens: reserveTokens,
        verbatimFloor: narrationVerbatimTurns,
        keywords,
        actionEntities,
        rehydrateCap,
        maxRehydrations: DIGEST_MAX_REHYDRATIONS,
        milestoneDrop: getMilestoneDrop(turns),
        recapPrompt: recapUserPrompt,
        nowLine,
        relevanceScores,
        memoryLimit,
        memoryPriority,
        stickyIds: recall.stickyIds,
        semanticRehydrate: recall.scenes,
        rehydratePrompt: rehydrateUserPrompt,
        notes: effectiveNotes,
        stamp,
        stripMedia,
        margin: historyMargin,
        budgetCap: turnView.budgetCap,
      });
      const picks = recall.settle(rehydratedTurnIds);
      lastRecallTurnRef.current = book.lastRecallTurn;
      // A fit's trial builds may never be sent, so they leave the meter and the Memory panel alone.
      if (turnView.budgetCap !== undefined) return { messages, runs, tokens, picks };
      lastBandCountsRef.current = counts;
      // `liveRecall` is the real turn's call — the AI-context preview builds the same band with it off, so
      // gating here keeps the Memory panel reporting what was actually sent rather than what a preview drew.
      // A turn's re-render is what was sent, so the panel follows it too.
      if (liveRecall || turnView.picks) {
        lastBandIdsRef.current = new Set(bandTurnIds);
        setContextMemoryIds(bandTurnIds);
        setRehydratedMemoryIds(rehydratedTurnIds);
      }
      return { messages, runs, tokens, picks };
    }
    lastBandCountsRef.current = null;
    // Digests off: no band to anchor into, so the player's own memories lead as a standing block.
    return buildVerbatimHistory(turns, contextWindow, promptTokens, reserveTokens, effectiveNotes, recapUserPrompt, stripMedia, {
      margin: historyMargin, budgetCap: turnView.budgetCap,
    });
  }, [stripMedia, fullMessageHistory, contextWindow, reserveTokens, historyMargin, memoryDigests, memoryLimit, memoryPriority, sceneRecall, dictionary, allEntities, narrationVerbatimTurns, getMilestoneDrop, recapUserPrompt, rehydrateUserPrompt, currentLocation, parseEffectiveTurns, effectiveNotes, timeContext, gameTime, calendar, nowLinePrompt, setContextMemoryIds, setRehydratedMemoryIds]);

  const modelNeeds = embeddingModelNeeds({
    memoryDigests, limitMemories, memoryLimit: storedMemoryLimit, memoryPriority, sceneRecall, semanticLore, thinkingMode, characterDiaries, limitDiaryEntries, diaryEntryLimit, diaryPriority,
  });
  const needsModel = needsEmbeddingModel(modelNeeds);
  // The recall Tool searches the memories, so with Memory Summaries off it has none to index. It uses a model on the
  // device and never downloads one, so it stays out of `modelNeeds`.
  const recallSearches = useMemo(
    () => memoryDigests && recallOnOffer(allTools, enabledTools, toolsEnabled, worldTools, (kind) => toolsSupported(resolveEndpointForKind(kind).reasoning)),
    [memoryDigests, allTools, enabledTools, toolsEnabled, worldTools, resolveEndpointForKind],
  );
  useRecallModel(recallSearches);
  useHoldLoadedModel('game', needsModel);
  const indexesMemories = modelNeeds.memoryPriority || modelNeeds.sceneRecall || recallSearches;
  const indexesDiaries = modelNeeds.diaryPriority || (recallSearches && characterDiaries);
  const indexesLore = modelNeeds.lore;

  /** A search text's embedding; null when the model is not loaded, the text is empty or the worker stalls. */
  const embedQuery = useCallback(async (text: string): Promise<Float32Array | null> => {
    if (!isEmbeddingModelReady() || !text.trim()) return null;
    try {
      const vecs = await embedTexts([text], 'query', EMBED_BOUND_MS);
      return vecs.length > 0 ? vecs[0] : null;
    } catch {
      return null;
    }
  }, []);

  // The action's embedding, shared by every semantic consumer this turn (band relevance + lore
  // activation) so the action is embedded once. Null when no semantic feature is on, the model is
  // cold, the action is empty, or the worker stalls (the 2s race bounds a wedged worker, not normal
  // inference (~ms)) — consumers then fail open. Query is the BARE action: appending location or
  // participants measurably poisons ranking — location terms dominate the similarity, so every
  // digest mentioning the current place outscores the memory the action is actually about
  // (semantic-band-probe trim stage: the letter target ranks 10/28 with the location clause, 2/28
  // without; all four planted targets survive action-only).
  const embedActionVec = useCallback(
    async (action: string): Promise<Float32Array | null> => (needsModel ? embedQuery(action) : null),
    [needsModel, embedQuery],
  );

  // Memory Priority: score every digest against the current action, so the band can keep the most relevant
  // ones beside the newest. Null on ANY miss (all newest, no action vector, a digest not yet embedded) —
  // banding then takes the newest; a degraded score set must never silently change which memories ride.
  const ranksMemories = modelNeeds.memoryPriority;
  const computeRelevanceScores = useCallback((actionVec: Float32Array | null): Map<string, number> | null => {
    if (!actionVec || !ranksMemories) return null;
    return buildRelevanceScores(parseEffectiveTurns(fullMessageHistory), actionVec, embedVectorsRef.current);
  }, [ranksMemories, fullMessageHistory, parseEffectiveTurns]);

  // Drive body morphs from the viewed stats (live on the latest page, the paged turn's when viewing the
  // past): each stat's bound sliders track its value (min→max → 0→1 influence), so the avatar re-morphs to
  // match whatever turn is on screen.
  // The live stat-enabled map, read by the turn callbacks below. A ref because they are memoized against
  // their own inputs and must not re-create every time a trait switches something on or off.
  const statEnabledRef = useRef<Record<string, boolean>>({});

  // A stat is live while its Enabled gate holds. An off stat keeps its value in `globalStats`; everything that
  // reads or moves stats leaves it out, so it resumes where it left off when its gate holds again.
  const statEnabled = useMemo(() => activeStatEnabled(globalStats, statsOffFor(inPlay.offStats, null)), [globalStats, inPlay.offStats]);
  const activeStats = useMemo(() => enabledStats(globalStats, statEnabled), [globalStats, statEnabled]);
  statEnabledRef.current = statEnabled;
  const statsOffRef = useRef(inPlay.offStats);
  statsOffRef.current = inPlay.offStats;
  const statGatesOffAt = useStatGatesOffAt();
  // The right rail's dots: changes to what the player's tabs show, made while that tab is out of sight.
  const statusSigns = useMemo(() => {
    const played = personaRef ? playedEntityIds(personaRef, traitEntities) : [];
    return statusSignatures({
      stats: globalStats, statEnabled, traits: globalTraits, disabledTraitIds,
      playedTraits: played.map((id) => ownedTraits[id]), instances: itemInstances,
    });
  }, [globalStats, statEnabled, globalTraits, disabledTraitIds, personaRef, traitEntities, ownedTraits, itemInstances]);
  // The tab the open right panel or drawer shows, as the panel reports it.
  const [shownRightTab, setShownRightTab] = useState<string | null>(null);
  const { dots: rightDots, rebase: rebaseRightDots } = useChangeDots(statusSigns, {
    watching: !isMobile && rightCollapsed,
    shownTab: shownRightTab,
  });

  /** Each entity's stat traits in force under `owned`, the owned trait state they read, in `world`, with `owned`'s rows. */
  const entityInForceUnder = useCallback(
    (owned: OwnedTraitStates, world: TraitWorld = gatedWorld()) => {
      const recorded = worldWithRecords(world, owned);
      return (ownerId: string) => entityStatTraitsInForce(owned, recorded, ownerId);
    },
    [gatedWorld],
  );
  /** Each entity's stats whose Enabled gate fails in `world`. */
  const entityStatsOffIn = useCallback(
    (world: TraitWorld = gatedWorld()) => (ownerId: string) => statsOffFor(world.statGatesOff, ownerId),
    [gatedWorld],
  );
  /** A loading save's entity stat traits in force, which its orphan drop re-derives bounds under. */
  const savedOwnerTraits = useCallback(
    (state: GameState, persona?: PersonaRef) => entityInForceUnder(state.ownedTraits ?? {}, gatedWorld(persona)),
    [entityInForceUnder, gatedWorld],
  );
  const statEntities = useMemo(() => statOwnerEntities(codeEntities), [codeEntities]);
  /** The library in play under `world`'s persona, which a persona change's run reads before its render. */
  const libraryIn = useCallback(
    (world: TraitWorld) => libraryUnder(codeEntities.library, personaRef, world.persona),
    [codeEntities, personaRef],
  );
  /** The entity owners whose regen and code run over `values`: everyone in the playthrough, present or not.
   *  `world` is the one they hold under, the live one by default. */
  const entityOwnersOf = useCallback(
    (values: EntityStatValues, world: TraitWorld = gatedWorld()) => {
      const library = libraryIn(world);
      const entities = library === codeEntities.library ? statEntities : statOwnerEntities({ world: codeEntities.world, library });
      return entityStatOwners(values, entities, world.persona, entityStatsOffIn(world));
    },
    [statEntities, gatedWorld, libraryIn, codeEntities, entityStatsOffIn],
  );
  // The latest committed entity stats, which the turn callbacks read as they read `rawGlobalStatsRef`.
  const entityStatsRef = useRef(entityStats);
  entityStatsRef.current = entityStats;
  // The entities whose stats are the player's: the played one, and the Custom Persona entity whose traits are.
  const playedEntities = useMemo(
    () => personaEntities(persona?.entity, traitEntities, personaRef), [persona, traitEntities, personaRef],
  );
  // The live stats a stat request could hold: the player's, the played entities', and every entity's that can be present.
  const requestStatCount = useMemo(
    () => activeStats.length
      + [
        ...personaStatOwners(playedEntities, entityStats, (owned) => owned, entityStatsOffIn(), (groups) => groups),
        ...statRequestOwners(statEntities, entityStats, personaRef, (owned) => owned, entityStatsOffIn(), (groups) => groups),
      ].reduce((n, owner) => n + owner.stats.length, 0),
    [activeStats, playedEntities, statEntities, entityStats, personaRef, entityStatsOffIn],
  );

  // The turn on screen's stat gates: a past page reads its own.
  const viewedStatsOff = useViewedStatGatesOff(inPlay.offStats);
  // The same derivation for a paged-back turn, so history shows the stats that were live on that turn.
  const viewChosenTraits = useMemo(() => refreshChosenTraits(viewTraits, traits), [viewTraits, traits]);
  const viewActiveStats = useMemo(
    () => activeUnderTraits(viewStats, viewChosenTraits, viewDisabledTraitIds, traitOrder, statsOffFor(viewedStatsOff, null)).activeStats,
    [viewStats, viewChosenTraits, viewDisabledTraitIds, traitOrder, viewedStatsOff],
  );
  // Each Avatar's active traits on the turn on screen, in the switch-on order that turn kept.
  const viewLookTraits = useMemo(() => {
    const scope = traitForceScope({
      traits: viewChosenTraits, disabledTraitIds: viewDisabledTraitIds, ownedTraits: viewOwnedTraits, entityStats: viewEntityStats,
    }, worldWithRecords(gatedWorld(), viewOwnedTraits));
    return avatarLookTraits({ ...scope, global: inAuthoredOrder(scope.global, traitOrder) }, traitSourcesOn(viewBodies.sourcesOn ?? []));
  }, [viewChosenTraits, viewDisabledTraitIds, viewOwnedTraits, viewEntityStats, viewBodies, traitOrder, gatedWorld]);

  // Tree order, which orders color blends.
  const authoredLookStats = useMemo(() => statsInTreeOrder(authoredStatGroups, stats), [authoredStatGroups, stats]);
  // The played entities' own stats, which join the player's on the played Avatar.
  const playedLookOwners = useMemo(() => playedEntities.map((entity) => {
    const held = viewEntityStats[entity.id] ?? [];
    return {
      id: entity.id, held,
      authored: statsInTreeOrder(entity.statGroups ?? [], entity.stats ?? []),
      enabled: activeStatEnabled(held, statsOffFor(viewedStatsOff, entity.id)),
    };
  }), [playedEntities, viewEntityStats, viewedStatsOff]);
  useEffect(() => {
    // Authored stats anchor the slider scale, so a max the AI raised grows the slider rather than shrinking it.
    // The traits in force already chose the global stats, so each one is on whatever its authored flag says.
    const enabled = Object.fromEntries(viewActiveStats.map((s) => [s.id, true]));
    const look = playedLook({ stats: viewActiveStats, authored: authoredLookStats, enabled }, playedLookOwners);
    setPlayerLookStats({ ...look, traits: viewLookTraits.player });
  }, [viewActiveStats, authoredLookStats, playedLookOwners, viewLookTraits, setPlayerLookStats]);

  useEffect(() => { setViewEntityLookTraits(viewLookTraits.owners); }, [viewLookTraits, setViewEntityLookTraits]);

  useEffect(() => {
    setViewEntityStatEnabled(Object.fromEntries(Object.entries(viewEntityStats)
      .map(([id, held]) => [id, activeStatEnabled(held, statsOffFor(viewedStatsOff, id))])));
  }, [viewEntityStats, viewedStatsOff, setViewEntityStatEnabled]);

  // Ambient audio follows the viewed location (the paged turn's when browsing history, the live one
  // otherwise). Centralizing it here also fixes the load/rollback gap where `loadGameState` set the
  // location without its ambient sound (only `changeLocation` did).
  useEffect(() => {
    const loc = locations.find((l) => l.id === viewLocationId);
    setAmbientSound(loc?.ambientSound ?? null);
  }, [viewLocationId, locations]);

  // Regen + starvation for `hours`, WITHOUT advancing game time. Split out from handleTimePassed so a stat
  // re-roll can re-apply the same tick (a re-roll must not lose the turn's regen, but must not re-advance
  // time either). `thresholdStats` is the played side's pre-turn stats the starvation check reads, so a re-roll thresholds
  // on the same pre-turn Hunger the original turn did rather than the re-rolled value. `gates` are the turn's (Q36).
  const applyRegenTick = useCallback(
    (hours: number, thresholdStats: PlayedSideStats, gates: TurnStatGates) => {
      // New turn's changes are landing — make sure any pending text fade-out flag is cleared so this
      // turn's delta text shows normally (covers a response that beat the submit-time fade timer).
      settleStatDeltas();

      // Track regen changes
      const regenChanges: Record<string, number> = {};

      // The same tick runStatCode folds into the pipeline it hands stat code, so both read one regen.
      setGlobalStats((prevStats) => {
        const tick = applyRegen(prevStats, hours, activeStatEnabled(prevStats, gates.player));
        const stats = [...tick.stats];
        const { applied } = tick;
        for (const stat of stats) {
          if (applied[stat.id] !== undefined) regenChanges[stat.name.toLowerCase()] = applied[stat.id];
        }
        return stats;
      });
      setEntityStats((prev) => withEntityRegen(prev, entityOwnersOf(prev, { ...gatedWorld(), statGatesOff: gates.sent }), hours));

      // Add the regen to the chips and bands. Read when the update applies, after the stats updater filled it.
      addStatDeltas(null, regenChanges);

      // This turn's AI changes and the regen above are both still queued, so the penalty subtracts via an
      // updater, which lands on the regenerated Health rather than overwriting it. The threshold reads the
      // pre-turn Hunger (thresholdStats), which the caller passes explicitly.
      const starving = starvationLoss(thresholdStats, statLiveUnder(gates), hours);
      if (starving) {
        const { owner, statId, loss } = starving;
        const lose = (stats: PlayerStat[]) => stats.map((stat) => stat.id === statId ? { ...stat, value: clamp(stat.value - loss, stat.min, stat.max) } : stat);
        if (owner === null) {
          setGlobalStats(lose);
          addStatDeltas(null, { health: -loss });
        } else {
          // An entity row's delta counts from the turn's baseline, so it needs no delta write.
          setEntityStats((prev) => prev[owner] ? { ...prev, [owner]: lose(prev[owner]) } : prev);
        }
        // The loss scales by the turn's measured hours, so it's usually fractional — the log reads to a
        // tenth rather than printing the raw float. The stat still takes the exact amount.
        addLogEntry(i18n.t(($) => $.play.gameView.log.starving, { amount: Math.round(loss * 10) / 10 }));
      }
    },
    [addLogEntry, setGlobalStats, setEntityStats, entityOwnersOf, gatedWorld, addStatDeltas, settleStatDeltas],
  );

  const handleTimePassed = useCallback(
    (hours: number, thresholdStats: PlayedSideStats, gates: TurnStatGates) => {
      setGameTime((prevTime) => prevTime + hours);
      applyRegenTick(hours, thresholdStats, gates);
    },
    [applyRegenTick, setGameTime],
  );

  // The world as this turn's passes read it, over what its code wrote and React has not rendered yet, at the
  // time its clock advances reached. Null when code moved nothing, which leaves every pass on the memoized reads.
  // The stranger labels of an authored cast plus the discovered characters, against the live met list.
  const strangerLabelsOf = useCallback((cast: Entity[], met = metEntities, aliases = strangerAliases) => labelsInPlay(
    [...cast, ...discoveredAsEntities(discoveredInPlay)], met, persona?.entity ?? null, locations,
    new Set(discoveredInPlay.map((d) => d.entity.id)), aliases,
  ), [discoveredInPlay, metEntities, persona, locations, strangerAliases]);

  const turnCodeView = useCallback((over: TurnCodeState | null, elapsed?: number, optionValues?: WorldOptionValues): SceneWrites | null => {
    if (!over) return elapsed === undefined ? null : { elapsed };
    const overPins = pinsFor(over.codePins ?? {}, {
      optionValues,
      traits: over.globalTraits, disabledTraitIds: over.disabledTraitIds, ownedTraits: over.ownedTraits, stats: over.globalStats,
      entityStats: over.entityStats,
    });
    const resolve = (text: string) => resolveFor(overPins.world, text);
    const held = savedTraits(over, traits);
    const boxCast = entitiesFor(overPins);
    return {
      ...activeUnderTraits(
        resolveStatNames(over.globalStats, resolve), held.acquired, held.disabledTraitIds, traitOrder, statsOffFor(inPlay.offStats, null),
      ),
      ownedTraits: over.ownedTraits ?? {},
      entityStats: over.entityStats,
      resolve,
      resolveTrait: (trait, text, owner) => resolveTraitFor(overPins, trait, text, owner),
      resolveEntity: (entity, text) => resolveEntityFor(overPins, entity, text),
      entities: boxCast,
      strangerLabels: strangerLabelsOf(boxCast),
      ...(elapsed === undefined ? {} : { elapsed }),
    };
  }, [pinsFor, resolveFor, resolveTraitFor, resolveEntityFor, entitiesFor, strangerLabelsOf, traits, traitOrder, inPlay.offStats]);

  // The lore a running turn's prompts read under its code's lore writes; the live entries when they changed none.
  const turnLore = useCallback((over: TurnCodeState | null, view: SceneWrites | null): DictionaryEntry[] => {
    if (!over?.loreToggles || over.loreToggles === liveCodeStateRef.current.loreToggles) return dictionary;
    return resolveDictionaryEntryNames(loreEntries(playthroughDictionaries, over.loreToggles), view?.resolve ?? resolvePH);
  }, [dictionary, playthroughDictionaries, resolvePH]);

  // The README is authored text shown to the player, so its chips resolve like any other.
  const readmeResolved = useMemo(() => resolvePH(readmeText), [resolvePH, readmeText]);

  // True while the story's opening hour is still unmeasured and about to be asked for — i.e. the clock is on
  // and the opening turn hasn't committed. A game that started with the clock off keeps `startHour` null
  // forever, but `isGameStarted` is true by then, so it is never treated as pending.
  const openingHourPending = aiClock && startHour === null && !isGameStarted;

  // The story clock as the Time chip reads it. Off ⇒ none, so an affixed placement (the now-line's) simply
  // vanishes and the setting needs no special case anywhere else. Also withheld until the opening hour is
  // known: on the opening turn the clock would read the untested 08:00 default, and the opening-time pass is
  // about to ask the model what time it is from that very narration. Telling it first would make the answer
  // a restatement of the guess.
  const chipTime = useMemo<ChipSceneTime | null>(
    () => (timeContext && !openingHourPending ? { elapsed: gameTime, calendar } : null),
    [timeContext, openingHourPending, gameTime, calendar],
  );
  // The World Weather as the Weather chip reads it: none in a Clear-only world, and none on page one while the
  // Weather Pass is about to read it, so its answer is no restatement.
  const chipWeather = weatherOn && (isGameStarted || startWeatherSet) ? weather : null;
  // Kept while the names hold, so a streamed sentence leaves the live scene and its readers alone.
  const participants = useKeepEqualList(useMemo(
    () => recentParticipants(fullMessageHistory, IN_SCENE_TURNS),
    [fullMessageHistory],
  ));
  // The world's shared placeholders: the combined list minus the ones an entity or a book owns.
  const sharedPlaceholders = useMemo(
    () => worldPlaceholders.filter((p) => !placeholderOwners.has(p.id)),
    [worldPlaceholders, placeholderOwners],
  );
  // The author's groups place the global stats, so a save made before a regrouping follows it.
  const globalStatPlacement = useMemo(
    () => ({ groups: authoredStatGroups, authored: authoredStats }),
    [authoredStatGroups, authoredStats],
  );
  // Each present owner's tree, so a cast entity's links reach the AI like its owned traits.
  const sceneTrees = useMemo(() => {
    const { global, owners } = gatedWorld();
    return { global, owners };
  }, [gatedWorld]);
  // Every roster lists an unmet stranger under its true name with its label beside it. This reads the live
  // met list; the turn start reads its own, as the turn begins.
  const strangerLabels = useMemo(() => strangerLabelsOf(entities), [strangerLabelsOf, entities]);
  // What the Entities chip's Movement tags read: every Unique entity's routine and follow state, now.
  const sceneMovement = useMemo(
    () => ({ routines, uniques: uniqueStates, now: storyNow }),
    [routines, uniqueStates, storyNow],
  );
  // The playthrough as a Chip Scene: the live adapter. A turn's location and a before box in flight each
  // yield their own scene.
  const liveScene = useLiveChipScene({
    overview: worldOverview.systemPrompt || "",
    stats: activeStats,
    statPlacement: globalStatPlacement,
    traits: activeTraits,
    traitGroups,
    ownedTraits,
    global: sceneTrees.global,
    owners: sceneTrees.owners,
    entityStats,
    statGatesOff: inPlay.offStats,
    playedEntities,
    resolve: resolvePH,
    resolveTrait: resolveTraitText,
    resolveEntity: resolveEntityText,
    persona,
    location: currentLocation,
    locations,
    connections,
    canEnter: inPlay.canEnter,
    entities,
    allEntities,
    standings: liveStandings,
    participants,
    notes: playerNotes,
    time: chipTime,
    weather: chipWeather,
    placeholders: sharedPlaceholders,
    items: worldItems,
    itemInstances,
    runtimeItems,
    effects: worldEffects,
    modifierLedger: modifierCopies,
    gameTime,
    currencies: worldCurrencies,
    placements: worldPlacements,
    strangerLabels,
    equipment: sceneEquipment,
    movement: sceneMovement,
  });

  const contextValues = useCallback((
    locationOverride?: GameLocation | null,
    /** The world under a before box's writes; absent, every value reads live state. */
    box?: SceneWrites | null,
    /** The stat pass's request: every owned stat then reads under its request key. Narration passes none. */
    statRequest?: StatRequestSnapshot,
    /** The turn's action and last narration, which the narration's roster scans for names. */
    mention?: SceneMention,
  ): TokenValues => {
    const live = liveScene(locationOverride, box);
    const base = mention ? { ...live, mention } : live;
    const scene = statRequest ? keyedScene(base, statRequest) : base;
    // Lore activates per turn inside the narration prompt builder, so the scene-level lore blocks are
    // dropped here. The lore chip is the one in-game token the Preview tab reads from the pool's samples.
    const values = omitValues(chipValues(scene), (key) => variableForToken(key) === DICTIONARY_VARIABLE);
    // The placeholder chips this world's own custom prompts place, keyed by token. A preset places none.
    return layerValues(values, worldPromptChipValues(worldOverview, declinedWorldPrompts, scene.resolve));
  }, [liveScene, worldOverview, declinedWorldPrompts]);
  contextValuesRef.current = contextValues;

  // Scene-roster override for the entity chips: choices and re-roll prompts see who is in the scene, and whom `mention` names.
  const sceneEntityOverride = useCallback(
    (sceneLoc: GameLocation | null, sceneEntities: Entity[], mention: SceneMention, box?: SceneWrites | null): TokenValues =>
      sceneRosterValues(liveScene(sceneLoc, box), sceneLoc, sceneEntities, mention),
    [liveScene],
  );

  // Live variable values for the Settings prompt-editor Preview tab (full-description variant, like the
  // game-text request). Only meaningful in-game, which is the only place this modal receives them.
  // What this playthrough can actually answer for. The lore blocks and the per-turn value tokens
  // (action / narration / speaking character) are assembled fresh per request, so there is nothing live to
  // show between turns — those fall through to the shared pool's samples rather than to a second set of
  // placeholder strings kept here, so the two copies can't disagree.
  const promptPreviewValues = useMemo<TokenValues>(() => contextValues(), [contextValues]);
  // Recall searches the committed history as the narration prompt's memory reads it; digests off, no memory.
  // Its meaning match reads the drainer's vectors, and needs no setting.
  const toolMemorySource = useCallback(
    (): ToolMemorySource | null => (memoryDigests ? {
      history: fullMessageHistory, overrides: memoryOverrides, verbatimFloor: narrationVerbatimTurns, stripMedia,
      meaning: { embed: embedQuery, vectors: embedVectorsRef.current, diaries: characterDiaries },
    } : null),
    [memoryDigests, fullMessageHistory, memoryOverrides, narrationVerbatimTurns, stripMedia, embedQuery, characterDiaries],
  );
  // What a user Tool's script reads (Q24): the turn's start as code has left it, as an On Call World Tool reads it.
  // Set beside `prepareTurnStartCode`, once per render.
  const toolScriptSourceRef = useRef<((base: TurnCodeState | null) => ToolScriptSource) | null>(null);
  // The turn in progress as `turn` reads it; between turns, null and the last closed turn reads instead.
  const turnReadRef = useRef<SandboxTurn | null>(null);
  const choicesEnabledRef = useRef(choicesEnabled);
  choicesEnabledRef.current = choicesEnabled;
  /** The `turn` a run between turns reads: no action, and the last finished turn. While a turn runs, its page
   *  and choices read empty until its reply lands (Q22). */
  const betweenTurnsRead = useCallback((): SandboxTurn => {
    const history = fullMessageHistoryRef.current;
    const running = turnReadRef.current;
    const reply = running
      ? { narration: running.narration, choices: running.choices }
      : turnReply(parseTurnContent(history.findLast((message) => message.role === "assistant")?.content ?? ""));
    return underChoicesSetting({ action: "", number: closedTurns(history), ...reply }, choicesEnabledRef.current);
  }, []);
  /** The turn in progress as a run reads it, else the between-turns read. */
  const currentTurnRead = useCallback(
    (): SandboxTurn => (turnReadRef.current ? underChoicesSetting(turnReadRef.current, choicesEnabledRef.current) : betweenTurnsRead()),
    [betweenTurnsRead],
  );
  // A call outside the turn's requests reads between turns, even while a turn runs.
  const betweenTurnsScript = useCallback((): ToolScriptSource | undefined => {
    const source = toolScriptSourceRef.current?.(null);
    return source?.state ? { ...source, state: { ...source.state, turn: betweenTurnsRead() } } : source;
  }, [betweenTurnsRead]);
  // Settings → Tools runs Try It on the playthrough, read as a Tool call in play reads it.
  const toolWorld = useCallback(
    () => buildToolSnapshot(liveScene(), withLoreToggles(playthroughDictionaries, loreToggles), toolMemorySource(), betweenTurnsScript()),
    [liveScene, playthroughDictionaries, loreToggles, toolMemorySource, betweenTurnsScript],
  );
  useSettingsExtras({ previewValues: promptPreviewValues, toolWorld });
  // The authored world minus what the gates turn off, for every in-play reader of `getWorldData`.
  const getInPlayWorldData = useCallback(() => inPlayWorldData(getWorldData(), inPlay), [getWorldData, inPlay]);
  /** The Player View of the current snapshot, with its chain of the turns up to it. */
  const playerViewReach = useCallback((gate?: GateInput): PlayerViewReach => {
    const current = saveCurrentGameState();
    const chain = [...gameStates.slice(0, closedTurns(fullMessageHistory)), current];
    const view = buildPlayerView({
      world: getInPlayWorldData(), chain, history: fullMessageHistory, persona: persona?.entity ?? null, resolve: resolvePH, isEntityOn: inPlay.isEntityOn,
      ...(gate && { gate }), media: worldOverview.mediaList, statsOff: inPlay.offStats,
    });
    return { view, current, statsOff: inPlay.offStats };
  }, [saveCurrentGameState, gameStates, fullMessageHistory, getInPlayWorldData, persona, resolvePH, inPlay, worldOverview.mediaList]);
  // A Formaquestion Tool and the code test read the Player View while the game shows (Q20).
  const helpToolWorld = useCallback((fired?: readonly DictionaryEntry[]) => {
    const reach = playerViewReach();
    const memory = toolMemorySource();
    const script = betweenTurnsScript();
    return buildToolSnapshot(
      playerViewScene(liveScene(), reach), withLoreToggles(playthroughDictionaries, loreToggles),
      memory && playerViewMemory(memory), script && playerViewScript(script, reach, new Set(fired?.map((entry) => entry.id))),
    );
  }, [playerViewReach, toolMemorySource, betweenTurnsScript, liveScene, playthroughDictionaries, loreToggles]);
  const helpAuthoredWorld = useCallback(() => playerViewWorld(getInPlayWorldData(), playerViewReach()), [getInPlayWorldData, playerViewReach]);
  // The game lean reads the Player View, the story so far as the narration builds it, and the narration's lore (Q9, Q15).
  const helpGameWorld = useCallback((): GameWorldInput => {
    const turns = parseEffectiveTurns(fullMessageHistory);
    const storyWithin = (budget?: number) => storySoFar({ turns, memoryDigests, verbatimFloor: narrationVerbatimTurns, milestoneDrop: getMilestoneDrop(turns), stripMedia, budget });
    return {
      view: playerViewReach().view,
      story: storyWithin(),
      storyWithin,
      lore: dictionary,
      loreVectors: semanticLore ? embedVectorsRef.current : null,
      resolve: resolvePH,
    };
  }, [parseEffectiveTurns, fullMessageHistory, playerViewReach, memoryDigests, narrationVerbatimTurns, getMilestoneDrop, stripMedia, dictionary, semanticLore, resolvePH]);
  useHelpWorldSource(helpToolWorld, helpAuthoredWorld, { lean: 'game', game: helpGameWorld, supporterCopy: () => supporterCopy, carriedSupporterCopy: () => carriedSupporterCopy });
  // Each request's round between its Tool calls and the next round's first token, as the called Tool names.
  const [toolLookups, setToolLookups] = useState<readonly (readonly string[])[]>([]);

  /** The prompt texts this turn's passes render from — the active preset's fields, as authored. */
  const turnPrompts = (): TurnPrompts => ({
    locationChange: locationChangePromptText || "",
    locationChangeUser: locationChangeUserPrompt,
    moveCheck: moveCheckPrompt,
    moveCheckUser: moveCheckUserPrompt,
    narratedMove: narratedMovePrompt,
    narratedMoveUser: narratedMoveUserPrompt,
    entityLocation: entityLocationPrompt,
    entityLocationUser: entityLocationUserPrompt,
    thinking: thinkingPrompt,
    director: directorPrompt,
    directorUser: directorUserPrompt,
    character: characterPrompt,
    storyboard: storyboardPrompt,
    narrationUser: narrationUserPrompt,
    oocDirective: oocDirectivePrompt,
    actionList: actionListPrompt,
    effects: effectsPrompt,
    // This session's opening, resolved: an old save's history holds the sentinel rather than the text.
    openingCue: resolveDrawn(openingCue()),
    choices: resolvedChoicesPrompt,
    choicesUser: choicesUserPrompt,
    statUpdates: resolvedStatUpdatesPrompt,
    statUpdatesUser: statUpdatesUserPrompt,
    statText: statTextFor(statTextPrompts, { worldPrompt: worldStatPromptApplies }),
    summary: summaryPrompt,
    summaryUser: summaryUserPrompt,
    milestoneSelect: milestoneSelectPrompt,
    milestoneSelectUser: milestoneSelectUserPrompt,
    timePassed: timePassedPrompt,
    timePassedUser: timePassedUserPrompt,
    openingTime: openingTimePrompt,
    openingTimeUser: openingTimeUserPrompt,
    weather: weatherPrompt,
    weatherUser: weatherUserPrompt,
    diary: diaryPrompt,
    discoverEntity: discoverEntityPrompt,
    discoverEntityUser: discoverEntityUserPrompt,
    sceneTags: sceneTagsPrompt,
    sceneTagsUser: sceneTagsUserPrompt,
    inventory: inventoryPrompt,
    inventoryUser: inventoryUserPrompt,
  });

  /** The plan input a pass dispatched outside a turn builds its request from — the scene-tag pass, which
   *  the scene-image flow drives on a turn already stored, the background passes, the regenerates, and the
   *  choices and stats re-rolls. */
  const standalonePassInput = (): TurnPlanInput => ({
    action: "",
    isGameStarted: true,
    destinationCount: 0,
    locationCount: locations.length,
    hasCurrentLocation: !!currentLocation,
    settings: turnSettings(),
    prompts: turnPrompts(),
  });

  /** The character-note request for one character, attached to the turn that introduced them. The
   *  Background Pass Queue sends a first note; the rewrite adds what the story has shown of them since. */
  const buildDiscoverRequest = (args: {
    name: string;
    turnId: string | undefined;
    firstPassage: string;
    laterMaterial?: string[];
  }) => ({
    ...discoverEntityPass.buildRequest(standalonePassInput(), {
      ...emptyTurnMaterial({ action: "", effectiveAction: "", turnId: args.turnId ?? "", baseCtx: {}, destinations: [] }),
      ctx: contextValues(),
      narration: args.firstPassage,
      subject: { name: args.name, laterMaterial: args.laterMaterial },
    }),
    attachTurnId: args.turnId,
  });
  const buildDiscoverRequestRef = useRef(buildDiscoverRequest);
  buildDiscoverRequestRef.current = buildDiscoverRequest;

  /** The milestone selector's request over the kept and fresh digests, and the reply parser numbered to
   *  match, attached to the latest turn. */
  const buildMilestoneSelect = (kept: string[], fresh: string[], turnId: string | undefined) => {
    const material = {
      ...emptyTurnMaterial({ action: "", effectiveAction: "", turnId: turnId ?? "", baseCtx: contextValues(), destinations: [] }),
      milestone: { kept, fresh },
    };
    return {
      request: { ...milestoneSelectPass.buildRequest(standalonePassInput(), material), attachTurnId: turnId },
      parse: (reply: string) => milestoneSelectPass.parseResponse(reply, material),
    };
  };
  const buildMilestoneSelectRef = useRef(buildMilestoneSelect);
  buildMilestoneSelectRef.current = buildMilestoneSelect;

  /** The digest request for one stored turn, attached to that turn. */
  const buildDigestRequest = (target: DigestTarget) => summaryPass.buildRequest(standalonePassInput(), {
    ...emptyTurnMaterial({
      action: target.action, effectiveAction: target.action, turnId: target.turnId, baseCtx: contextValues(), destinations: [],
    }),
    narration: target.narration,
  });
  const buildDigestRequestRef = useRef(buildDigestRequest);
  buildDigestRequestRef.current = buildDigestRequest;

  /** The diary request for one participant of a stored turn. It sends the entity's text as it stands,
   *  resolved with its owner; a name no entity backs carries none. */
  const buildDiaryRequest = (target: DiaryTarget) => {
    const found = findEntityByCharacterName(target.name, allEntities);
    return diaryPass.buildRequest(standalonePassInput(), {
      ...emptyTurnMaterial({ action: "", effectiveAction: "", turnId: target.turnId, baseCtx: contextValues(), destinations: [] }),
      narration: target.narration,
      subject: { name: target.name, entity: found && resolveEntityTexts([found], resolveEntityText)[0] },
    });
  };
  const buildDiaryRequestRef = useRef(buildDiaryRequest);
  buildDiaryRequestRef.current = buildDiaryRequest;

  /** What the Weather Pass reads this turn, or nothing while the world's weather cannot change. Daylight is read at
   *  the turn's start; on page one with the hour still unread, Bright Sun stays offered and the nightfall rule
   *  corrects it. */
  const turnWeather = (): TurnWeatherInput | undefined => {
    const worldWeather = worldOverview.weather;
    if (!weatherChanges(worldWeather)) return undefined;
    const daylight = openingHourPending || isDaylight(gameTime, calendar);
    return { current: weather, offered: offeredWeatherKinds(worldWeather, daylight), startWeatherSet: startWeatherSetRef.current };
  };

  /** The settings-derived booleans this turn's shape depends on. */
  const turnSettings = (): TurnSettings => ({
    thinkingMode,
    concurrentTurnRequests,
    choicesEnabled,
    statUpdatesEnabled,
    statCount: requestStatCount,
    locationChangeEnabled,
    locationAutoApply,
    entityMovement,
    aiClock,
    memoryDigests,
    characterDiaries,
    describeCharacters,
    inventoryDue: worldItems.length > 0 || itemInstances.length > 0 || currenciesSettle(worldCurrencies),
    inventoryTextPass: !schemaAccepted(resolveEndpointForKind("inventory").reasoning),
    inventorySlots: wearableSlots(inventoryWorld).map((slot) => slot.name),
    entityLocationTextPass: !schemaAccepted(resolveEndpointForKind("entityLocation").reasoning),
    clockTextPass: !schemaAccepted(resolveEndpointForKind("timePassed").reasoning),
    weatherTextPass: !schemaAccepted(resolveEndpointForKind("weather").reasoning),
    imageAttachments,
    promptAttachments,
    language,
    stripLinksAndImages: stripMedia,
  });

  /**
   * What one failure tells the player. Recovery guidance is the toast's own text. `spokeForItself` is the
   * failed request when sendAiRequest already surfaced its own toast — it does that for foreground
   * requests only, so a silent pass that can't reach the server still needs the generic one.
   */
  const reportTurnFailure = (kind: TurnErrorKind, error: unknown, spokeForItself: boolean, isOpeningTurn: boolean) => {
    // An empty narration is its own exit: nothing was thrown, so the opening turn's started flag was
    // never set and is left alone. Silence here would be indistinguishable from a dead submit button.
    if (kind === "emptyNarration") {
      discardUnpairedUserTurn();
      addSystemLogEntry(i18n.t(($) => $.play.gameView.log.emptyNarration));
      toast.error(i18n.t(($) => $.play.gameView.turnError.emptyResponse), {
        position: "top-right",
        autoClose: 5000,
      });
      return;
    }
    // Drop this turn's dangling user message, unless narration had already streamed a partial assistant
    // reply — the guard inside leaves a valid [user, assistant] pair intact.
    discardUnpairedUserTurn();
    // Reset game started state if the opening turn fails
    if (isOpeningTurn) setIsGameStarted(false);
    // A foreground request's connection failure already surfaced its own guide toast — don't stack a
    // second on top of it.
    if (kind === "connection" && spokeForItself) {
      addSystemLogEntry(i18n.t(($) => $.play.gameView.log.unreachable));
      return;
    }
    const errorMessage = turnErrorMessage(kind);
    // One failure carries one View Details link: a foreground request's own toast already has it.
    if (spokeForItself) {
      toast.error(errorMessage, {
        position: "top-right",
        autoClose: 3000,
        hideProgressBar: false,
        closeOnClick: true,
        pauseOnHover: true,
        draggable: true,
      });
    } else {
      toastError(error, { headline: errorMessage });
    }
    addSystemLogEntry(errorMessage);
  };

  // A script's verdicts, edits and removals land on the fields the Memory Manager writes, so a rewind keeps them (Q18).
  // The latest turn records the rows they change, for its stat re-roll (Q35).
  const landMemoryWrites = useCallback((verbs: readonly MemoryWrite[] | undefined) => {
    if (!verbs?.length) return;
    const { fields, changes } = writeMemory(heldMemory(), verbs);
    holdMemory(fields);
    setMemoryPins((prev) => pinsAfter(prev, verbs));
    setTurnTextEdits((prev) => textEditsAfter(prev, verbs));
    setMemoryNotes((prev) => notesAfter(prev, verbs));
    if (!changes.length) return;
    const reroll = rerollRef.current;
    if (reroll) reroll.memory.left = withLeftRows(reroll.memory.left, changes, reroll.memory.then);
    setFullMessageHistory((prev) => {
      const at = prev.findLastIndex((message) => message.role === "assistant");
      const turn = at < 0 ? null : parseTurnContent(prev[at].content);
      if (!turn?.scriptMemory) return prev;
      const next = [...prev];
      const landed: AITurnResult = { ...turn, scriptMemory: { ...turn.scriptMemory, edits: withRowChanges(turn.scriptMemory.edits, changes) } };
      next[at] = { role: "assistant", content: JSON.stringify(landed) };
      return next;
    });
  }, [heldMemory, holdMemory, setMemoryPins, setTurnTextEdits, setMemoryNotes, setFullMessageHistory]);
  const layMemoryRows = useCallback((rows: readonly RowState[]) => {
    if (!rows.length) return;
    holdMemory(fieldsWith(heldMemory(), rows));
    setMemoryPins((prev) => pinsWith(prev, rows));
    setTurnTextEdits((prev) => textEditsWith(prev, rows));
    setMemoryNotes((prev) => notesWith(prev, rows));
  }, [heldMemory, holdMemory, setMemoryPins, setTurnTextEdits, setMemoryNotes]);

  /** The Script Landing for the Turn Landing to call, over this render's reads. */
  const turnScriptsOf = (
    { signal, latestOptions, source, replayView }: TurnScriptReads,
    /** The live turn's held output run, or a stat re-roll's replay of the saved one. */
    output: { live: LiveOutputSource } | { replayed: ReplayedOutputSource },
  ): TurnScripts<TurnCodeState> => turnScripts({
    port: {
      ...scriptLandingPort,
      readStats: () => rawGlobalStatsRef.current,
      readEntityStats: () => entityStatsRef.current,
      statDiagnostics: (requestId, diagnostics) => setDebugTurns((turns) => turns.map((turn) => ({ ...turn, requests: turn.requests.map((request) =>
        request.statRequestId === requestId ? { ...request, statDiagnostics: [...diagnostics] } : request,
      ) }))),
      // The chips show the changes for 10 s; the bands take them over the per-turn reset, so AI changes and regen
      // combine into one turn delta.
      showStatDeltas: (changes) => showStatDeltas(null, changes),
    },
    betweenTurns: betweenTurnsPort,
    // The starvation check reads the same stats as the regen tick's, so the run's stat snapshot holds the penalty.
    assemblerOver: (base) => {
      const reads = { source, replayView: replayView?.(), latestOptions: latestOptions?.(base) };
      return ({ before, afterAsks, asks, clock, timing, entityTurn, thresholdStats, gates, triggers }) => prepareStatCode(
        before, afterAsks, asks, clock, base ?? undefined, timing, { ...reads, entityTurn, thresholdStats, gates, triggers },
      )?.assembly ?? null;
    },
    signal,
    resolvePH,
    ...('live' in output ? { mode: 'live', live: output.live } : { mode: 'replay', replayed: output.replayed }),
  });

  /** The live turn's During AI Output run, whose writes land once, ahead of the After batch. */
  const liveOutputSource: LiveOutputSource = {
    takeOutputRun: () => {
      const held = outputRunRef.current;
      outputRunRef.current = null;
      // The reply landed, so its images join the turn's saved list.
      const shows = held?.run.shows() ?? [];
      const turnId = currentTurnIdRef.current;
      if (shows.length) setScriptTells((prev) => shows.reduce((map, show) => addTell(map, turnId, show), prev));
      setLiveShows(NO_SHOWS);
      return held && { landing: () => held.run.landing(), assembly: held.prepared.assembly };
    },
    readOnCallState: () => onCallStateRef.current,
    assembleOutput: (base) => prepareTurnStartCode(base, 'output')?.assembly ?? null,
    holdBeforeBoxUndo: () => { if (!beforeBoxUndoRef.current) beforeBoxUndoRef.current = turnPreBoxRef.current; },
  };

  /** The effects port: this render's domain operations, for the Turn Landing to call in its order. */
  const turnLandingPort = (
    afterTriggers: () => readonly ScriptTrigger[], runtimeItemsBefore: typeof runtimeItems,
    /** A stat re-roll's, whose settle stops once it aborts. */
    signal?: AbortSignal,
    play = playSignal(),
  ): TurnLandingPort<TurnCodeState> => ({
    setEffectTime: (at) => { effectTimeRef.current = at; },
    readEffects: () => ({
      authored: worldEffects ?? [], items: worldItems, ledger: liveItemsRef.current.modifierCopies,
      entityStats: liveTraitStateRef.current.entityStats ?? {}, traitsOf: entityInForceUnder(liveTraitStateRef.current.ownedTraits ?? {}),
    }),
    readEffectCopies: () => liveItemsRef.current.modifierCopies,
    choicesHeldForScripts: () => choicesScriptedRef.current,
    readTurnSeq: () => turnSeqRef.current,
    showChoices: setChoices,
    patchTurnRead: (patch) => { if (turnReadRef.current) turnReadRef.current = { ...turnReadRef.current, ...patch }; },
    // Null reads downstream as the shipped DEFAULT_START_HOUR.
    seedOpeningHour: (hour) => setStartHour(hour),
    readAfterTriggers: afterTriggers,
    positionWorldAt,
    inventoryOwnersAt,
    setScriptBook: (book) => { scriptBookRef.current = book; },
    startActionTotals,
    landInventoryPass: (ops, location, owners, base, totals, told, gates, story) =>
      landInventoryPass(ops, location, owners, base, { ...liveItemsRef.current, runtimeItems: runtimeItemsBefore }, totals, told, gates, story),
    resetBarDeltas: () => holdStatDeltas(null, beforeBoxDeltasRef.current),
    // The player's stats read the latest render, and entity stats the one the turn was sent from (Q36).
    readStatGates: () => ({ player: statsOffFor(statsOffRef.current, null), sent: inPlay.offStats }),
    passTime: handleTimePassed,
    tickRegen: applyRegenTick,
    choicesEnabled: () => choicesEnabledRef.current,
    moveClock: (hours) => setGameTime((prev) => prev + hours),
    releaseHeldChoices: (shown, ready) => {
      choicesHeldRef.current = false;
      heldChoicesRef.current = null;
      setChoices(shown);
      if (ready) setChoicesReady(true);
    },
    clearMoveOffer: () => setSuggestedLocation(null),
    setEffectCopies: (copies) => {
      liveItemsRef.current = { ...liveItemsRef.current, modifierCopies: copies };
      setModifierCopies(copies);
    },
    moveByCode: (target) => {
      // The landing reports this move's Weather Change with the turn's weather.
      changeLocation(target, { reportWeather: false });
      addLogEntry(i18n.t(($) => $.play.gameView.log.movedTo, { location: target.name }));
    },
    takeEarlyGo: () => {
      const to = earlyGoRef.current.to;
      earlyGoRef.current = { pending: false };
      return to;
    },
    readWeather: () => weatherRef.current,
    landWeather: (change, landed) => {
      reportWeather(change);
      weatherRef.current = landed;
      setWeather(landed);
    },
    readMet: () => metEntitiesRef.current,
    landMeets: (ids) => setMetEntities((met) => withMet(met, ids)),
    offerEntityMoves: (offer) => { entityOfferRef.current = offer; },
    placeFollowers: applyFollowerState,
    writeStoredTurn: (storedTurn) => setFullMessageHistory((prev) => {
      const updatedHistory = [...prev];
      if (updatedHistory.length > 0 && updatedHistory[updatedHistory.length - 1].role === "assistant") {
        updatedHistory[updatedHistory.length - 1] = { role: "assistant", content: JSON.stringify(storedTurn) };
      }
      return updatedHistory;
    }),
    landScriptPins: (turnId, pins) => {
      const anchor = fullMessageHistoryRef.current.length;
      memoryNotesRef.current = withScriptPins(memoryNotesRef.current, turnId, pins, anchor);
      setMemoryNotes((prev) => withScriptPins(prev, turnId, pins, anchor));
    },
    landNamedWrites: (turnId, writes) => {
      const anchor = fullMessageHistoryRef.current.length;
      setMemoryNotes((prev) => withNamedWrites(prev, deletedIdsRef.current, turnId, writes, anchor));
    },
    landMemoryWrites,
    // Guarded against a double-add (variant-aware name match) by a visitor added moments ago.
    landDiscoveries: (discoveries) => setDiscoveredEntities((prev) => {
      const additions = discoveries.filter((d) => !prev.some((p) => sameCharacterName(p.entity.name, d.entity.name)));
      return additions.length ? [...prev, ...additions] : prev;
    }),
    landEffectExpiry,
    awaitLandedWrites,
    settle: (gateStats, totals) => settleTurn(gateStats, totals, signal ?? play),
    armSnapshot: armTurnSnapshot,
    clearBeforeBoxUndo: () => {
      beforeBoxUndoRef.current = null;
      turnStartItemsRef.current = null;
    },
    hasLeft: () => !mounted.current || play.aborted,
  });

  /**
   * Apply one Turn Commit: the move offer and the reveal hold, then the Turn Landing, then the turn count and
   * the scene image. The turn's own locals ride in `turn`.
   */
  const applyTurnCommit = async (
    commit: TurnCommit,
    turn: {
      signal: AbortSignal; location: GameLocation | null; participants: string[]; destinations: GameLocation[];
      /** Page one came from an Opening Narration, so no reveal ran and there is none to wait out. */
      written: boolean;
      /** The turn adds to the story, rather than replacing the latest turn or playing a canned test. */
      isNewTurn: boolean;
      /** What the commit was computed from, which the later code writes lay over. */
      context: TurnCommitContext;
      /** Where tracked entities stood and who followed when the turn began, where the player stood, and what
       *  the turn already applied when its move committed. */
      entityMove: { start: FollowerState; from: string | undefined; applied: FollowerState };
      /** The narration outside its dialogue, which pulls the characters it names into the final place. */
      prose: string;
      /** The shown Listed Actions the turn was sent with, which the Inventory pass must not repeat (Q7). */
      told: readonly ToldAction[];
      /** The action as the Inventory pass was sent it. */
      action: string;
      /** What the turn's On Call runs wrote. */
      onCallWorld?: WorldWrites;
    },
  ) => {
    const { signal } = turn;
    // The move offer lands before the reveal is held below — it is the one result that has always
    // appeared while the narration was still fading. Scoped to the places a move can reach: the router's
    // reply named one of these or nothing.
    // A During AI Output move already beats the offer, so it never shows.
    const toolCalls = worldToolTurnRef.current;
    worldToolTurnRef.current = null;
    const outputMoved = outputRunRef.current?.run.result()?.worldWrites?.location !== undefined;
    if (commit.suggestedLocation && !outputMoved) {
      const target = turn.destinations.find((loc) => loc.name === commit.suggestedLocation);
      if (target) {
        earlyGoRef.current = { pending: true };
        setSuggestedLocation(target);
      }
    }

    // The turn's results wait for its end to land: the narration settled and its action row open, so the
    // choices and stat changes never appear over a still-fading narration.
    await landNarration(turn.written);
    // Stop pressed while the reveal was still draining — bail before committing choices/stats/snapshot.
    // abortGeneration already kept the narration.
    if (signal.aborted) return;
    landingControllerRef.current = abortControllerRef.current;
    const landed = await landTurn({
      mode: 'live', commit, signal, location: turn.location, thresholdStats: playedSideFor(globalStats, entityStats, resolveEntityText), context: turn.context, entityMove: turn.entityMove,
      prose: turn.prose, told: turn.told, action: turn.action, onCallWorld: turn.onCallWorld, entities, allEntities, locations,
    }, turnLandingPort(() => toolCalls?.armed("after") ?? [], runtimeItems), turnScriptsOf({}, { live: liveOutputSource }));
    if (landingControllerRef.current?.signal === signal) landingControllerRef.current = null;
    if (!landed) return;
    const { final, location } = landed;
    cardTurns.countTurn({
      narrationIsDemoAI: settings.narrationIsDemoAI,
      narrationIsBuiltInEngine: settings.narrationIsBuiltInEngine,
      isOpeningTurn: commit.isOpeningTurn,
      isNewTurn: turn.isNewTurn,
    });

    // Only set game as started after a successful opening turn
    if (commit.isOpeningTurn) {
      setIsGameStarted(true);
    }

    // Scene image (auto): drawn last, once every language-model request for this turn has finished, and
    // awaited inside the turn on purpose — the input stays blocked until the picture is done, because a
    // diffusion pass running against the model on one graphics card spills both to system memory.
    if (sceneImageAuto && !imageGenDisabled) {
      // Own controller, chained to the turn's signal: the panel's Stop aborts through
      // `sceneImageAbortRef` while the main turn Stop still reaches the render via the chain.
      const imageController = new AbortController();
      const onAbort = () => imageController.abort();
      if (signal.aborted) onAbort(); else signal.addEventListener('abort', onAbort, { once: true });
      sceneImageAbortRef.current = imageController;
      try {
        await runSceneImageRef.current({
          turnId: currentTurnIdRef.current,
          narration: final.turn.narration,
          participants: turn.participants,
          locationId: location?.id,
          playerInFrame: final.turn.playerInFrame,
          signal: imageController.signal,
        });
      } finally {
        signal.removeEventListener('abort', onAbort);
      }
    }
  };

  /**
   * Run one turn: plan it, execute the plan through the Turn Pipeline, and apply what it produced. The
   * pipeline owns the turn's control flow — which passes run, in what order, and how failures are named;
   * everything here is React state either feeding it (the `advance` derivations below) or receiving it
   * (the Turn Commit at the end).
   */
  const sendGameAction = async (
    action: string,
    { writtenNarration, attachments, resentAttachments, resentList, regenerate = false, script, hidesBefore }: {
      writtenNarration?: string;
      /** The re-sent turn's list, recorded in place of the live one. */
      resentList?: SentActionList<ActionSnapshot>;
      /** This turn replaces the latest one. */
      regenerate?: boolean;
      attachments?: ImageAttachment[];
      /** The re-sent turn's images. They are kept even when the turn may not send them. */
      resentAttachments?: ImageAttachment[];
      /** Plays the turn on canned narration and choices streams, with no other pass. */
      script?: TurnScript;
      /** Set on the send that follows the action's own names ending Hides. */
      hidesBefore?: Readonly<EntityHides>;
    } = {},
  ) => {
    // A named entity is shown first, and the turn is sent once that renders, so everything it builds reads them here.
    const named = currentLocation && !script
      ? namedHidden(action, entityHides, currentLocation.id, allEntities, strangerLabelsOf(allEntities)) : [];
    if (named.length) {
      setEntityHides(withShown(entityHides, named));
      pendingTurnRef.current = { action, writtenNarration, attachments, resentAttachments, resentList, regenerate, hidesBefore: entityHides };
      setPendingTurnNonce((n) => n + 1);
      return;
    }
    setUserPage(null); // taking an action resumes following, so the player sees their new turn land
    stopCommandPreview(); // a real turn supersedes any command preview
    // A state kept for a restore holds the Hides from before the action's names ended some.
    const stateAtSend = () => (hidesBefore ? withStateHides(saveCurrentGameState(), hidesBefore) : saveCurrentGameState());
    // On the opening turn, snapshot the pre-game state so page 1 can be regenerated later.
    if (fullMessageHistory.length === 0) initialStateRef.current = stateAtSend();
    // The state after the list's newest entry, which a regenerate of this turn restores (Q52).
    const sentState: ActionSnapshot | undefined =
      resentList?.after ?? (actionList.length ? { state: stateAtSend(), persona: personaRef ?? null } : undefined);
    const sentEntries = resentList?.entries ?? actionList;

    // Places a move can reach from here. Nowhere to go means nothing to route: the router's reply is matched
    // against this exact list, so with it empty the call cannot produce a move however the model answers.
    const reach = walkableDestinationEntries(currentLocation, locations, connections, (id) => inPlay.canEnter(currentLocation?.id, id));
    const destinations = reach.map((entry) => entry.location);
    // A Chat send tells nothing (Q31) and a scripted turn plays canned narration. The narration pass rides the
    // entries in the thinking-off lane only (Q10).
    const told = script || chatLayout ? [] : toldActions(actionList);
    const planInput = {
      action,
      isGameStarted,
      destinationCount: destinations.length,
      locationCount: locations.length,
      hasCurrentLocation: !!currentLocation,
      startHourSet: startHour !== null,
      weather: turnWeather(),
      writtenNarration,
      attachments: resentAttachments ?? attachments,
      toldActions: told,
      calendar,
      // eslint-disable-next-line i18next/no-literal-string -- a setting value, not text
      settings: script ? { ...turnSettings(), thinkingMode: "off" as const, choicesEnabled: true } : turnSettings(),
      prompts: turnPrompts(),
    };
    const scripted = (planned: TurnPlan): TurnPlan =>
      script ? { ...planned, passes: planned.passes.filter((pass) => SCRIPTED_PASSES.has(pass.id)) } : planned;
    let plan = scripted(planTurn(planInput));
    // Only narration sees the real opening text; every other consumer (stats, planner, choices, dictionary
    // triggers, stored history) sees the terse "START GAME" proxy — the full cue is a narrator directive
    // that derails those prompts. The player's own text lives on in openingActionRef.
    const { isOpeningTurn, effectiveAction } = plan;
    if (isOpeningTurn) {
      // A written page one was never the player's text, so there is no edit to bring back.
      openingActionRef.current = plan.writtenNarration === null ? action : "";
    }

    // One AbortController for the whole turn, so Stop aborts every sub-request — not just the active one.
    const controller = new AbortController();
    abortControllerRef.current = controller;
    const { signal } = controller;
    const play = playSignal();
    setIsWaitingForAI(true);
    // Not revealing yet — the narration stream flips this on. Until then the reveal view shows the
    // committed narration, never the stale last-turn text (which would otherwise animate all at once
    // during setup, most visibly on regenerate). The live reasoning is cleared for the same reason: the
    // last turn's thought would otherwise sit on this pending turn until its narration stream opens. The
    // committed turn keeps its own instance in its saved message.
    setIsRevealingNarration(false);
    turnReasoningRef.current = { text: "", ms: 0 };
    setLiveReasoning({ text: "", ms: 0, active: false });
    // A new turn end to land: its action row stays closed and its choices wait until then.
    turnSeqRef.current++;
    landingRef.current = null;
    choicesHeldRef.current = true;
    heldChoicesRef.current = null;
    choicesScriptedRef.current = worldScriptsChangeChoices && planHasPass(plan, "choices");
    setNarrationSettled(false);

    // What the turn's own derivations carry between passes. The pipeline's material holds everything the
    // requests render from; these are the view-side reads that outlive a single pass.
    let turnLocation = currentLocation;
    // What the runs before the AI and the On Call runs wrote to the location, the clock and the cast.
    let turnWorldWrites: WorldWrites | undefined;
    // The On Call runs' share of those, which a stat re-roll does not run again.
    let onCallWorld: WorldWrites | undefined;
    let actionVec: Float32Array | null = null;
    let priorNarration = "";
    // Who the player has met as the turn starts: the plan's backstop hides each unmet stranger's name.
    const isMetAtStart = metCheckFor(metEntities);
    const strangers = strangersInPlay(allEntities, isMetAtStart, strangerAliases);
    // Staged/precall candidates the narration confirms afterward: ad-hoc = planner-invented (no entity
    // record, strict match); director = defined entities the planner cast (loose match, since it already
    // vouched they're present — "the tank" can confirm a "Battle Tank").
    let directorCandidates: string[] = [];
    let adHocCandidates: string[] = [];
    // The turn's planner cast, which the live scene list is sourced from — so a merely-mentioned character
    // never appears. Null when no planner ran (Off/Inline), where the list falls back to the narration parse.
    let sceneCast: DirectorCastMember[] | null = null;
    // The same cast with the player flagged: the staged plan's grounding block lists everyone, not just NPCs.
    let flaggedCast: DirectorCastMember[] = [];
    // The planner's call on whether the player is in the picture; undefined until a planner has cast the turn.
    let playerInFrame: boolean | undefined;
    let turnParticipants: string[] = [];
    // Where tracked entities stood and who followed when the turn began; every join this turn starts here.
    // Placed for now, so a character met since the last commit has its engine state before it is asked or pulled.
    const moveStart = placeAll(liveFollowerState(), positionWorldAt(storyNow, currentLocation?.id));
    const moveFrom = currentLocation?.id;
    // Whom the player hid when the narration was requested: they take no part in the turn, wherever it ends.
    let hiddenAtNarration: string[] = [];
    let entityIntents = NO_ENTITY_MOVES;
    // The join the narration is written over: followers already beside the player. Null when it moves nobody.
    let turnJoin: FollowerState | null = null;
    // The narration and its prose outside dialogue, once read; the commit pulls from the prose.
    let turnNarration = "";
    let turnProse = "";
    let placeSettled = false;
    const movingCast = positionedCast(allEntities, personaRef);
    /** The engine's view of the turn: the routines at the turn's start, at `now`. */
    const turnWorld = (now = storyNow) => positionWorldAt(now, moveFrom);
    // The runtime characters the scene list names, the only ones asked unless they already follow.
    const runtimeInScene = new Set(discoveredInPlay
      .filter((d) => participants.some((name) => sameCharacterName(name, d.entity.name)))
      .map((d) => d.entity.id));
    /** Each entity the turn asks whether it moves, with the replies it is offered. */
    const moveSubjects = (): TurnPassSubject[] => entityMoveRequests(
      movingCast, entities, moveStart, moveFrom, turnWorld(), locations, connections, { runtime: discoveredInPlay, inScene: runtimeInScene },
    );

    const reportFailure = (error: unknown) =>
      reportTurnFailure(classifyTurnError(error), error, false, isOpeningTurn);

    try {
      // Drain last turn's stat-bar colors and fade any lingering delta text now (they clear during the AI
      // wait), so this turn's changes animate onto clean bars.
      drainStatDeltas();
      // This turn's entity deltas count from here, before the before box moves anything.
      setEntityStatBaseline(entityStatsRef.current);
      // Clear the box now (the action is captured in `action`), so anything the player types
      // after choices unlock the box isn't wiped when the turn finishes.
      setPlayerInput("");
      setChoices([]);
      setChoicesReady(false);
      setSuggestedLocation(null);
      entityOfferRef.current = NO_ENTITY_OFFER;
      earlyGoRef.current = { pending: false };
      // Stamp a stable id for this turn, written into its assistant JSON (powers the digest apply-guard).
      currentTurnIdRef.current = randomUUID();
      // The attachments leave the action box with the text, and the turn keeps the ones it may carry.
      // A regenerate keeps its turn's attachments and leaves the box alone.
      const turnId = currentTurnIdRef.current;
      tellTurnRef.current = turnId;
      // In one render with the new id, so no earlier reply's images ever show on this turn.
      setLiveTurnId(turnId);
      setLiveShows(NO_SHOWS);
      const carried = resentAttachments ?? plan.attachments;
      setActionAttachments((prev) => setTurnAttachments(prev, turnId, carried));
      if (!resentAttachments) setPendingAttachments([]);
      const liveAtSend = resentList ? reopenSent(resentList)?.list ?? [] : actionList;
      // A written page one was never the player's text, and a scripted turn's action is canned.
      const box = plan.writtenNarration === null && !script ? { text: action, images: resentAttachments ?? attachments ?? [] } : null;
      unlandedListRef.current = { turnId, list: liveAtSend, sent: sentActions, box, hides: hidesBefore };
      redoTurnRef.current = turnId;
      setActionList((list) => closeList(list).live);
      setSentActions((map) => recordSent(map, turnId, sentEntries, tellsActionList && !script, sentState));
      // This turn hasn't entered history yet; an abort before the user message is added (the up-front
      // location request) must not be mistaken for "narration came through" (see abortGeneration).
      userTurnAddedRef.current = false;
      // Start a new turn in the AI-context history (cap to the last 50 turns).
      pendingDictionaryDebugRef.current = null;
      setDebugTurns((prev) => [...prev, { action: effectiveAction, requests: [], turnId: currentTurnIdRef.current }].slice(-50));
      // Open this turn in the Turn Pipeline parity recording (inert unless the harness armed it).
      recordParityTurn(effectiveAction, currentTurnIdRef.current);

      // The before-the-AI box, on the turn's starting state: no asks and no regen yet, and the clock still
      // reading turn start. Its writes reach live state at once and ride into every prompt below through
      // `codeView`, which React has not re-rendered for.
      beforeBoxDeltasRef.current = {};
      const preBox: TurnCodeState = {
        globalStats: rawGlobalStatsRef.current, codePins, loreToggles, mediaOverrides, globalTraits, disabledTraitIds, appliedTraitValues, cascadeOffTraitIds,
        ownedTraits, entityStats: entityStatsRef.current,
      };
      turnStartItemsRef.current = { ...liveItemsRef.current, instances: [...liveItemsRef.current.instances] };
      // The At Game Start scripts shape the opening: once per new playthrough, ahead of the before box.
      clearScriptView();
      scriptLocationRef.current = turnLocation;
      turnMemoriesRef.current = scriptMemoriesRef.current;
      turnReadRef.current = { action: scriptActionFor(planInput), number: closedTurns(fullMessageHistory) + 1, id: turnId, ...EMPTY_REPLY };
      if (isOpeningTurn) setOpeningTurnAction(turnReadRef.current.action);
      // Held while the runs land, so a Stop between them puts back what landed.
      beforeBoxUndoRef.current = preBox;
      const { written: beforeBox, world: beforeWorld, settled: beforeSettled } = await runBeforeAI(
        rawGlobalStatsRef.current, { deltaHours: 0, elapsedHours: gameTime, calendar }, undefined, isOpeningTurn && newPlaythroughRef.current, { signal },
      );
      // A loaded save took the turn's place, or the player stopped it.
      if (play.aborted || signal.aborted) return;
      turnWorldWrites = beforeWorld;
      // A move before the AI lands before routing, so the narration is written where code put the turn.
      const beforeTarget = beforeWorld?.location === undefined ? undefined : locations.find((loc) => loc.id === beforeWorld.location);
      if (beforeTarget) {
        turnLocation = beforeTarget;
        scriptLocationRef.current = beforeTarget;
      }
      // Any code move beats the router and the suggest pass, so neither request is sent.
      if (beforeWorld?.location !== undefined) plan = scripted(planTurn({ ...planInput, destinationCount: 0, locationCount: 0 }));
      beforeBoxUndoRef.current = beforeBox || beforeSettled ? preBox : null;
      turnPreBoxRef.current = preBox;
      turnBeforeBoxRef.current = beforeBox;
      outputRunRef.current = null;
      onCallStateRef.current = null;
      const beforeClock = advancedClock(gameTime, beforeWorld);
      turnClockRef.current = beforeClock ?? null;
      let codeView = turnCodeView(beforeBox, beforeClock);
      let lore = turnLore(beforeBox, codeView);
      /** The world the turn's prompts read: the code view, with the followers at the player's side. */
      const sceneBox = (): SceneWrites | null => {
        if (!turnJoin) return codeView;
        return { ...(codeView ?? {}), positions: turnJoin.positions, uniques: turnJoin.uniques, generics: turnJoin.generics, hides: turnJoin.hides };
      };
      // An On Call write since the narration's context values were built, which later prompts must read (Q52).
      let narrationBuilt = false;
      let ctxStale = false;
      // The same, for the staged planning passes still to come (Q55).
      let planCtxStale = false;
      let relevanceScores: Map<string, number> | null = null;
      let historyPicks: HistoryPicks | undefined;

      /**
       * The narration's context values, system prompt and trimmed history, under the turn's code view and
       * clock. `picks` re-renders with the memories the first trim chose. `refit` rebuilds the same history
       * within a smaller budget.
       */
      const renderNarration = (picks?: HistoryPicks) => {
        // The shared context base (incl. all three Stats-chip variants), scoped to this turn's location;
        // every system-prompt render below spreads it and adds its own tokens.
        const lastAssistant = fullMessageHistory.findLast((m) => m.role === "assistant");
        const lastNarration = lastAssistant ? narrationOf(lastAssistant.content) ?? "" : "";
        const ctx = contextValues(turnLocation, sceneBox(), undefined, { action: effectiveAction, narration: lastNarration });
        const { prompt, runs, dictionaryDebug } = buildNarrationPrompt({
          template: systemPrompt,
          ctx,
          action: effectiveAction,
          history: fullMessageHistory,
          dictionary: lore,
          actionVec,
          semanticLore,
          embedVectors: embedVectorsRef.current,
          language,
          paragraphLimit,
          maxTokens: narrationAnswerCap,
          markdownOutput,
          sectionStyle: activeSectionStyle,
          resolvePH: codeView?.resolve ?? resolvePH,
        });
        pendingDictionaryDebugRef.current = dictionaryDebug;
        // Get trimmed history before adding new action (history fills the window left by the prompt).
        // Pass the action so banding can rehydrate older turns it references.
        const promptTokens = estimateTokens(prompt.length);
        // A turn its code left alone keeps the live now-line, byte for byte.
        const turnView: HistoryTurnView = { nowHours: codeView?.elapsed, values: codeView ? ctx : undefined, ...(lore !== dictionary && { dictionary: lore }) };
        const history = getTrimmedMessageHistory(promptTokens, effectiveAction, relevanceScores, actionVec, !picks, { ...turnView, picks });
        const recallBook = { lastFired: rehydrateLastFiredRef.current };
        freeUnsentScenes(recallBook, picks, history.picks);
        // Track the assembled system-prompt size for the memory-usage breakdown
        setLastPromptChars(prompt.length);
        const fit = budgetFit(
          (budgetCap) => getTrimmedMessageHistory(promptTokens, effectiveAction, relevanceScores, actionVec, false, { ...turnView, picks: picks ?? historyPicks, budgetCap }),
          (built) => built.tokens,
          history,
        );
        const refit: TurnMaterial['refitHistory'] = (over) => {
          const smaller = fit(over);
          freeUnsentScenes(recallBook, history.picks, smaller?.picks);
          return smaller && { trimmedHistory: smaller.messages, historyRuns: smaller.runs };
        };
        return { ctx, prompt, runs, history, refit, playerEffects: playerEffectLines(liveScene(turnLocation, sceneBox())) };
      };

      /**
       * Everything the narration rides on, assembled once the up-front router has settled where the turn
       * takes place: the context values, the dictionary scan, the system prompt, and the trimmed history
       * this turn's user message is appended to.
       */
      const assembleNarration = async (): Promise<Partial<TurnMaterial>> => {
        // One action embedding for every semantic consumer this turn (lore activation, band relevance,
        // diary retrieval). Null = no semantic lore or band relevance this turn, and diaries send their newest entries.
        actionVec = await embedActionVec(effectiveAction);
        // Relevance scores are computed once here and shared with the planner rebuild below so both stages
        // trim identically. The context meter re-trims with the same scores + action vector so its counts
        // mirror this turn.
        relevanceScores = computeRelevanceScores(actionVec);
        lastRelevanceScoresRef.current = relevanceScores;
        lastActionVecRef.current = actionVec;
        const { ctx, prompt, runs, history, refit, playerEffects } = renderNarration();
        const { messages: trimmedHistory, runs: historyRuns } = history;
        historyPicks = history.picks;
        narrationBuilt = true;

        // Add user message to history after getting trimmed history. Stores the proxy on the opening turn so
        // later turns' context is byte-identical to the old flow (the real opening text lives in openingActionRef).
        addMessageToHistory("user", effectiveAction);
        userTurnAddedRef.current = true;

        // All past narration the player has read — the corpus for "has this name been revealed yet?" (drives
        // both the plan sanitizer and each scene-list row's reveal state).
        priorNarration = fullMessageHistory
          .filter((m) => m.role === "assistant")
          .map((m) => narrationOf(m.content) ?? "")
          .join("\n");

        // Banded turns ride as condensed pairs, so the last assistant message is the real last narration.
        const lastStory = [...trimmedHistory].reverse().find((m) => m.role === "assistant")?.content || "";
        const plannerTurns = thinkingMode === "precall" && memoryDigests ? parseEffectiveTurns(fullMessageHistory) : null;
        const plannerEndpoint = resolveEndpointForKind('thinking');
        const plannerInput: PlannerBandInput | null = plannerTurns && {
          turns: plannerTurns,
          template: thinkingPrompt,
          ctx,
          contextWindow: plannerEndpoint.contextWindow,
          verbatimFloor: thinkingVerbatimTurns,
          milestoneDrop: getMilestoneDrop(plannerTurns),
          recapPrompt: recapUserPrompt,
          relevanceScores,
          memoryLimit,
          memoryPriority,
          memoryFloor: narrationVerbatimTurns,
          stickyIds: lastBandIdsRef.current,
          notes: effectiveNotes,
          fallbackLastStory: lastStory,
          stripMedia,
          hosted: plannerEndpoint.hosted === true,
        };
        const band = plannerInput && buildPlannerBand(plannerInput);
        const refitPlanner = plannerInput && band ? plannerBandFit(plannerInput, band) : undefined;

        return {
          ctx,
          narrationSystemPrompt: prompt,
          narrationSystemPromptRuns: runs,
          playerEffects,
          trimmedHistory,
          historyRuns,
          refitHistory: refit,
          lastStory: band?.lastStory ?? lastStory,
          plannerRecap: band?.recap ?? "",
          refitPlanner,
          activeCharacterGuidance: activeCharacterGuidance(limitActiveCharacters, activeCharacterLimit),
        };
      };

      /** One character's own diary, as their motivation pass is fed it. */
      const diaryFor = (name: string): string[] => {
        if (!characterDiaries) return [];
        const { newest, relevant } = limitDiaryEntries
          ? splitLimit('diaryEntries', diaryEntryLimit, diaryPriority)
          : { newest: Infinity, relevant: 0 };
        return selectDiary(collectCharacterDiary(fullMessageHistory, name, -1, turnTextEditsRef.current), {
          newest,
          relevant: { queryVec: actionVec, vectorsByKey: embedVectorsRef.current, count: relevant },
        });
      };

      /** Fold one planner answer's cast into the turn's candidate sets and live scene cast. */
      const classifyPlannerCast = (cast: DirectorCastMember[]) => {
        const classified = classifyCast(cast, allEntities, playerNames);
        flaggedCast = classified.flaggedCast;
        playerInFrame = classified.flaggedCast.some((c) => c.isPlayer);
        directorCandidates = classified.directorCandidates;
        adHocCandidates = classified.adHocCandidates;
        sceneCast = classified.npcCast;
        return classified;
      };

      /** What the narration confirms: who took part and who is on screen. Where the player ends the turn
       *  settles once any narrated move has answered. */
      const applyNarrationReading = (narration: string): Partial<TurnMaterial> => {
        const reading = readNarration({
          narration,
          priorNarration,
          entities: allEntities,
          directorCandidates,
          adHocCandidates,
          exclusions: { ...characterExclusions, suppressed: suppressedCharacterNames },
          sceneCast,
          hiddenEntityIds: hiddenAtNarration,
        });
        turnParticipants = reading.participants;
        turnNarration = narration;
        turnProse = reading.prose;
        // Apply the authoritative scene list now (narration is done). Independent of turnParticipants, which
        // still feeds stored participation and choices.
        setVisibleEntities(reading.visibleEntities);
        const plannedCast = sceneCast;
        if (plannedCast) {
          strangerAliasesRef.current = strangerAliasesFromCast(strangerAliasesRef.current, plannedCast, allEntities, isMetAtStart);
          setStrangerAliases((prev) => strangerAliasesFromCast(prev, plannedCast, allEntities, isMetAtStart));
        }
        return planHasPass(plan, "narratedMove") ? {} : settlePlace();
      };

      /** Commit where the player ends the turn, once: the move, who came along, who the player met there,
       *  and who the choices may act for. */
      const settlePlace = (): Partial<TurnMaterial> => {
        if (placeSettled) return {};
        placeSettled = true;
        // The narration succeeded, so an aborted or empty turn leaves the location unchanged.
        if (turnJoin) {
          applyFollowerState(turnJoin);
        }
        if (turnLocation && turnLocation.id !== currentLocation?.id) {
          changeLocation(turnLocation);
          addLogEntry(i18n.t(($) => $.play.gameView.log.movedTo, { location: turnLocation.name }));
        }
        meetNamed(turnNarration, turnLocation ?? currentLocation);
        const sceneEntities = presentSceneEntities(
          allEntities,
          turnParticipants,
          recentParticipants(fullMessageHistory, IN_SCENE_TURNS - 1),
        );
        return {
          sceneEntityTokens: sceneEntityOverride(turnLocation, sceneEntities, { action: effectiveAction, narration: turnNarration }, sceneBox()),
        };
      };

      /** The destination a location request's answer names, if any. */
      const destinationNamed = (parsed: unknown) =>
        typeof parsed === "string" ? destinations.find((loc) => loc.name === parsed) : undefined;

      /** Where a router or narrated move takes the turn. Scripts and Tool calls read it from here on. */
      const moveTurnTo = (target: GameLocation) => {
        turnLocation = target;
        scriptLocationRef.current = target;
        executeTool = turnToolExecutor();
      };

      /**
       * The turn's derivation step: where this view's knowledge (the world, the history, the context
       * values) enters the pipeline's material. Never where a request enters — the adapter below is the
       * only seam for those.
       */
      // One Tool Snapshot for the turn, built at its first Tool call and read by every later one. A move by
      // the router starts it over, so the narration reads the scene it is written for.
      // The turn's own World Tool calls (R6). An On Call run reads the turn as code left it so far and lands at
      // once, so later prompts read it through `codeView` (Q38, Q40); a turn that never commits puts it back.
      const onCall = onCallRunner(() => {
        const prepared = prepareTurnStartCode(onCallStateRef.current ?? turnBeforeBoxRef.current);
        if (!prepared) throw new Error("The Tool's script could not start");
        return {
          // Its tells keep the On Call timing, so a re-roll, which lays its writes on with no run, keeps them (Q33).
          turn: { ...prepared.turn, prompts: playPrompts('call') },
          land: async (result) => {
            await awaitSettleBase(scriptLandingPort, result);
            if (play.aborted || signal.aborted) return;
            const { written, world, settled } = prepared.finish(result);
            outputRunRef.current?.run.onCallLanded(result);
            // Scene writes join the before box's (Q44): a move sets where later prompts and Tool calls stand.
            turnWorldWrites = mergeWorldWrites(turnWorldWrites, world);
            onCallWorld = mergeWorldWrites(onCallWorld, world);
            const target = world?.location === undefined ? undefined : locations.find((loc) => loc.id === world.location);
            if (target) {
              turnLocation = target;
              scriptLocationRef.current = target;
            }
            // An advance moves the time later prompts, Tool calls and scripts read (Q45); any write, what a user Tool reads.
            if (target || world?.minutes !== undefined || written) executeTool = turnToolExecutor();
            if ((written || settled) && !beforeBoxUndoRef.current) beforeBoxUndoRef.current = turnPreBoxRef.current;
            if (written) onCallStateRef.current = written;
            if (written || world) {
              const clock = advancedClock(gameTime, turnWorldWrites);
              turnClockRef.current = clock ?? null;
              codeView = turnCodeView(onCallStateRef.current ?? turnBeforeBoxRef.current, clock);
              lore = turnLore(onCallStateRef.current ?? turnBeforeBoxRef.current, codeView);
              if (narrationBuilt) ctxStale = planCtxStale = true;
            }
            await awaitSettleBase(scriptLandingPort, result);
          },
        };
      });
      const worldToolTurn = openWorldToolTurn(worldTools, onCall);
      worldToolTurnRef.current = worldToolTurn;
      const turnToolExecutor = () => worldToolTurn.executor(
        snapshotToolExecutor(() => {
          const base = onCallStateRef.current ?? turnBeforeBoxRef.current;
          return buildToolSnapshot(
            liveScene(turnLocation, sceneBox()), withLoreToggles(playthroughDictionaries, base?.loreToggles ?? liveCodeStateRef.current.loreToggles),
            toolMemorySource(), toolScriptSourceRef.current?.(base),
          );
        }),
      );
      let executeTool = turnToolExecutor();

      /** The context values for the staged passes after a planning answer: fresh only when an On Call write landed. */
      const takeStagedCtx = (): Partial<TurnMaterial> => {
        if (!planCtxStale) return {};
        planCtxStale = false;
        return { ctx: contextValues(turnLocation, sceneBox()) };
      };

      const advance: TurnAdvance = async (event, material) => {
        if (event.at === "written") {
          // Page one as the author wrote it, stored the way a streamed narration's first write stores it,
          // so the page renders it through the normal path and Stop keeps it like any narration.
          setFullMessageHistory((prev) => [...prev, {
            role: "assistant",
            content: JSON.stringify(startedTurn(event.narration, currentTurnIdRef.current)),
          }]);
          // No reveal runs here, so page one sets the live text that Text to Speech and saves read.
          setGameplayText(event.narration);
          const patch = applyNarrationReading(event.narration);
          if (ttsLoaded) await generateTTS(event.narration);
          return patch;
        }
        if (event.at === "stage") {
          // Assembled once the up-front router has settled the location, and before the planner reads it.
          if (event.stage === "preNarration" && planHasPass(plan, "entityLocationAuto")) {
            return { subjects: { ...material.subjects, entityLocationAuto: moveSubjects() } };
          }
          if (event.stage === "planning") {
            // The router has settled the move, so the followers and "come along" can stand beside the player.
            if (moveFrom) {
              const joined = joinEntityMoves(moveStart, { from: moveFrom, to: turnLocation?.id }, entityIntents, turnWorld());
              turnJoin = joined === moveStart ? null : joined;
              scriptBookRef.current = turnJoin && { book: turnJoin, now: storyNow };
            }
            return assembleNarration();
          }
          if (event.stage === "narration") {
            // The Hides as the prompt reads them. A move before this request has ended the Hides at the place left.
            hiddenAtNarration = Object.entries(sceneBox()?.hides ?? moveStart.hides)
              .flatMap(([id, place]) => (place === turnLocation?.id ? [id] : []));
            // Hand the streaming narration (inside sendAiRequest) this turn's scene-list inputs so it can
            // keep the Entities tab live per sentence.
            sceneListCtxRef.current = { cast: sceneCast, prior: priorNarration, hidden: hiddenAtNarration };
            if (!ctxStale) return;
            ctxStale = false;
            // A Planning On Call write landed after the prompt was built, so the narration reads it (Q44, Q52).
            const { ctx, prompt, runs, history, refit, playerEffects } = renderNarration(historyPicks);
            return {
              ctx,
              narrationSystemPrompt: prompt,
              narrationSystemPromptRuns: runs,
              playerEffects,
              trimmedHistory: history.messages,
              historyRuns: history.runs,
              refitHistory: refit,
            };
          }
          if (event.stage === "narratedMove") {
            // A Tool call's move this turn is its one move too.
            return turnLocation && turnLocation.id !== moveFrom ? { moved: true } : undefined;
          }
          if (event.stage === "postNarration") {
            // A narrated move that never ran, or failed, still leaves the place to settle.
            const place = settlePlace();
            // With no choices pass there is nothing to wait on, so the input unblocks right away.
            if (!planHasPass(plan, "choices")) setChoicesReady(true);
            // The scene's cast, whose text resolved with each owner: the diary pass sends it as is.
            const fanOut = splitParticipants(turnParticipants, liveScene(null, codeView).entities, suppressedCharacterNames);
            // The stat request follows the same confirmed participants: those who took part bring their stats.
            const statRequest = statRequestFor(
              enabledStats(globalStatsRef.current, statEnabledRef.current), presentEntitiesOf(fanOut.diary), entityStatsRef.current,
            );
            // A call during the narration never rebuilds its text; the passes after it read the change (Q44).
            const ctx = ctxStale ? { ctx: contextValues(turnLocation, sceneBox()) } : {};
            ctxStale = false;
            return {
              ...place,
              ...ctx,
              subjects: {
                ...material.subjects, ...fanOut,
                ...(planHasPass(plan, "entityLocationSuggest") && { entityLocationSuggest: moveSubjects() }),
              },
              statRequest,
              statCtx: contextValues(turnLocation, sceneBox(), statRequest),
              statItemNames: statItemNames(turnLocation),
            };
          }
          return;
        }

        const [first] = event.outcomes;
        switch (first.id) {
          case "locationAuto": {
            const target = destinationNamed(first.parsed);
            if (target && currentLocation && target.id !== currentLocation.id) moveTurnTo(target);
            return;
          }
          case "narratedMove": {
            const target = destinationNamed(first.parsed);
            if (target && moveFrom && target.id !== moveFrom) {
              moveTurnTo(target);
              const joined = joinEntityMoves(moveStart, { from: moveFrom, to: target.id }, entityIntents, turnWorld());
              turnJoin = joined === moveStart ? null : joined;
              scriptBookRef.current = turnJoin && { book: turnJoin, now: storyNow };
              // The passes after the narration read the place the story took the player.
              ctxStale = true;
            }
            return settlePlace();
          }
          case "entityLocationAuto":
            entityIntents = entityMovesOf(event.outcomes);
            return;
          case "thinking": {
            if (!first.raw) return;
            classifyPlannerCast((first.parsed as ParsedDirector).cast);
            // Keep a name the player has not yet heard out of the plan the narrator reads (code backstop for
            // the prompt's alias rule). A stranger is revealed once met; anyone else once past narration names them.
            return {
              turnPlan: sanitizePlanForReveal(
                first.raw,
                (name) => strangers.reveal(name)?.met ?? matchNames(priorNarration, [name]).length > 0,
                { labelFor: (name) => strangers.reveal(name)?.label, otherNames: [...allEntities.map((e) => e.name), ...playerNames] },
              ),
            };
          }
          case "director": {
            const { scene, cast } = first.parsed as ParsedDirector;
            const { npcCast } = classifyPlannerCast(cast);
            // With nobody in the cast there is nothing to reconcile: the storyboard skips itself, and the
            // plan is the director's staging alone.
            if (npcCast.length === 0) {
              return { ...takeStagedCtx(), directorScene: scene, npcCastSize: 0, turnPlan: buildStagedPlan({ scene, stances: flaggedCast, beats: "" }) };
            }
            // The scene's cast, whose text resolved with each owner: the character pass sends it as is.
            const castScene = liveScene(turnLocation, sceneBox());
            const { chosen, overflow } = matchCastToEntities(
              npcCast,
              castScene.entities.filter((e) => castScene.presentIds.includes(e.id)),
              limitActiveCharacters ? activeCharacterLimit : Infinity,
            );
            return {
              ...takeStagedCtx(),
              directorScene: scene,
              npcCastSize: npcCast.length,
              overflow,
              subjects: {
                ...material.subjects,
                character: chosen.map((member) => ({
                  name: member.name,
                  stance: member.stance,
                  entity: member.entity,
                  stats: entityStatsField(castScene, member.entity),
                  diary: diaryFor(member.name),
                })),
              },
            };
          }
          case "character":
            // Intents keep cast order, which the storyboard message relies on.
            return {
              ...takeStagedCtx(),
              intents: event.outcomes.flatMap((outcome) =>
                outcome.subject && outcome.raw ? [{ name: outcome.subject.name, text: outcome.raw }] : [],
              ),
            };
          case "storyboard":
            // Ground the narration in the director's scene + cast stances alongside the storyboard beats.
            return { turnPlan: buildStagedPlan({ scene: material.directorScene, stances: flaggedCast, beats: first.raw }) };
          case "narration": {
            const patch = applyNarrationReading(first.raw);
            // Auto-narrate the new game text if a TTS model is loaded. When streaming is off, hold the
            // post-narration passes until the audio has finished generating (avoids GPU contention). When
            // streaming is on, narration was already synthesized sentence-by-sentence during the request.
            if (ttsLoaded && !streamNarrationAudio) await generateTTS(first.raw);
            return patch;
          }
          default:
            return;
        }
      };

      // The status label names the first request still running, so a batch shows what it really waits on.
      const pendingRequests = createPendingRequests((type) => { if (mounted.current && !signal.aborted) setAiRequestType(type); });

      /** The pipeline's request seam, filled by the Request Transport. */
      // Each call reads the executor at call time, so a later call in the same request sees an earlier one's move.
      const request: TurnRequestAdapter = (spec, context) => pendingRequests.track(spec.type, () => sendAiRequest({
        ...spec, signal: context.signal, executeTool: (tool, args) => executeTool(tool, args), turnKey: turnId,
        fetchImpl: spec.type === "narration" ? script?.narration : spec.type === "choices" ? script?.choices : undefined,
      }));

      const result = await runTurn({
        plan,
        material: emptyTurnMaterial({
          action,
          effectiveAction,
          turnId: currentTurnIdRef.current,
          // The location the turn began in: what the up-front router routes from, and what the digest and
          // diary passes record against.
          baseCtx: contextValues(null, codeView),
          destinations: destinations.map((loc) => loc.name),
          farDestinations: farDestinationNames(reach),
          here: currentLocation?.name,
        }),
        request,
        signal,
        advance,
        // Choices are the interactive part: unblock the input the moment they show rather than when the rest
        // of their batch settles. They show once the turn end lands, so Continue joins after them. Held
        // choices unblock it at the commit instead.
        onPassSettled: (id, outcome) => {
          if (id !== "choices" || !outcome.ok || signal.aborted || choicesScriptedRef.current) return;
          void landNarration(plan.writtenNarration !== null).then(() => { if (!signal.aborted) setChoicesReady(true); });
        },
      });

      // The user stopping is an expected, silent exit (the `finally` resets waiting state).
      if (result.status === "aborted") return;
      if (result.status === "failed") {
        // A written page one is already the story, whatever failed after it: keep the turn as Stop keeps a
        // narration that came through, so the next submit is a normal turn and not a second opening.
        const pageOneStands = plan.writtenNarration !== null && result.run.material.narration !== "";
        reportTurnFailure(result.kind, result.error, result.request ? !result.request.silent : false, isOpeningTurn && !pageOneStands);
        if (pageOneStands) {
          setIsGameStarted(true);
          setChoicesReady(true);
          beforeBoxUndoRef.current = null;
          turnStartItemsRef.current = null;
          armTurnSnapshot();
        }
        return;
      }

      const commitContext: TurnCommitContext = {
        participants: turnParticipants,
        locationId: turnLocation?.id,
        currentLocationName: currentLocation?.name,
        discoveryLocationId: turnLocation?.id ?? currentLocation?.id,
        knownDiscoveredNames: discoveredEntities.map((d) => d.entity.name),
        // Freeze this turn's player notes and reasoning (both additive save-shape fields).
        notes: playerNotes,
        reasoning: turnReasoningRef.current,
        playerInFrame,
        gameTime,
        clockOffset: clockOffsetOf(sentEntries),
        fixedTurnHours,
        calendar,
        codeWrites: turnWorldWrites,
        heldNames: [...entities.map((entity) => entity.name), ...suppressedCharacterNames],
        diaryNames,
        hiddenEntityIds: hiddenAtNarration,
        toolCalls: worldToolTurn.calls(),
      };
      const commit = computeTurnCommit({ result, plan, context: commitContext });
      if (!commit) return;
      await applyTurnCommit(commit, {
        signal,
        location: turnLocation,
        participants: turnParticipants,
        destinations,
        written: plan.writtenNarration !== null,
        isNewTurn: !regenerate && !script,
        context: commitContext,
        entityMove: { start: moveStart, from: moveFrom, applied: turnJoin ?? moveStart },
        prose: turnProse,
        told,
        action: effectiveAction,
        onCallWorld,
      });
      // The allowance notice comes after the commit, never while the stream runs.
      showHostedNotices(settings.switchBackFromHostedAi);
    } catch (error) {
      // The pipeline's own failures come back as a typed result above; what lands here is a derivation
      // throwing — context assembly, the read-aloud pass, or applying the commit.
      if (!play.aborted) reportFailure(error);
    } finally {
      if (landingControllerRef.current === controller) landingControllerRef.current = null;
      // A turn the player stopped or loaded over ends late, and a newer turn can hold these by then.
      if (abortControllerRef.current === null || abortControllerRef.current === controller) {
        clearTurnReads();
        setIsWaitingForAI(false);
        setIsRevealingNarration(false);
        // A turn that ended without landing (stopped, failed) still opens its row and lets choices through.
        setNarrationSettled(true);
        releaseChoices();
        setAiRequestType(null);
      }
      // Release the turn's controller (unless a newer turn already replaced it).
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
        tellTurnRef.current = null;
        setLiveTurnId(undefined);
        setLiveShows(NO_SHOWS);
      }
    }
  };

  useEffect(() => {
    const startIndex = (currentPage - 1) * messagesPerPage;
    const endIndex = startIndex + messagesPerPage;
    setDisplayedMessages(fullMessageHistory.slice(startIndex, endIndex));
  }, [fullMessageHistory, currentPage, setDisplayedMessages]);

  // Fires the re-send half of a regenerate, once the restored pre-turn state has committed. A new game
  // that drew an Opening Narration starts through here too, once its seeded state has committed.
  useEffect(() => {
    if (pendingTurnNonce === 0) return;
    const pending = pendingTurnRef.current;
    pendingTurnRef.current = null;
    if (pending === null) return;
    const { action, ...options } = pending;
    sendGameAction(action, options);
    // sendGameAction is deliberately not a dependency — we want this render's (post-restore) closure.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- needs this render's closure
  }, [pendingTurnNonce]);

  const handlePageChange = (page: number) => {
    // Paging to the latest page resumes following (null); paging back pins that page.
    setUserPage(page >= totalPages ? null : page);
  };

  // Latest committed stats, so off-render derivations (below) don't rely on a stale closure.
  const globalStatsRef = useRef(globalStats);
  globalStatsRef.current = globalStats;
  const rawGlobalStatsRef = useRef(rawGlobalStats);
  rawGlobalStatsRef.current = rawGlobalStats;
  // What this turn's before box moved, kept because the commit clears the bar deltas before the AI's own
  // land. Without it a value the box showed on the bar loses its color halfway through the turn.
  const beforeBoxDeltasRef = useRef<Record<string, number>>({});
  // The pin and trait state a run reads, by ref. A turn's after box runs out of the closure its render
  // minted, which is older than the before box's writes — the same reason the stats ride in on a ref.
  const liveCodeStateRef = useRef({
    codePins, loreToggles, mediaOverrides, pins, chosenTraits, disabledTraitIds, appliedTraitValues, cascadeOffTraitIds, ownedTraits, statTraits,
  });
  liveCodeStateRef.current = {
    codePins, loreToggles, mediaOverrides, pins, chosenTraits, disabledTraitIds, appliedTraitValues, cascadeOffTraitIds, ownedTraits, statTraits,
  };
  // The trait state play stands at, which a switch run lands onto. A commit writes it at once, so a landing
  // before the next render builds on that commit.
  const liveTraitStateRef = useRef(traitState);
  liveTraitStateRef.current = traitState;
  // The Item Instances, item effects and Body state play stands at, which a run reads and an item landing builds on.
  // A landing writes them at once, so the next landing before a render builds on it.
  const liveItemsRef = useRef(heldItemsOf({ instances: itemInstances, ledger: itemEffects, modifiers: modifierCopies, bodies }));
  liveItemsRef.current = heldItemsOf({ instances: itemInstances, ledger: itemEffects, modifiers: modifierCopies, bodies });
  const liveRuntimeItemsRef = useRef(runtimeItems);
  liveRuntimeItemsRef.current = runtimeItems;
  const awaitLandedWrites = useLandedWrites();
  // The world the latest render gates traits under, its Options included, which the Each Turn scripts read.
  const gatedWorldRef = useRef(gatedWorld);
  gatedWorldRef.current = gatedWorld;
  // The story time an Effect application starts at: the turn's end once its narration is in, else the clock (R31).
  const effectTimeRef = useRef<number | null>(null);
  /** The copies the Effect step's expiry ended, ended on the live ledger and stats, each reversing what it moved. */
  const landEffectExpiry = (expiry: TurnEffectStep['expiry'], now: number) => {
    if (!expiry?.ended.length) return;
    const ledger = liveItemsRef.current.modifierCopies;
    const end = expiry.ended.map((copy) => copy.copyId);
    const traitsOf = entityInForceUnder(liveTraitStateRef.current.ownedTraits ?? {});
    const run = (entityStats: EntityStatValues) => settleModifiers({ ledger, entityStats, now, end }, { effects: worldEffects, items: worldItems }, traitsOf);
    const landed = run(liveTraitStateRef.current.entityStats ?? {});
    liveItemsRef.current = { ...liveItemsRef.current, modifierCopies: landed.ledger };
    setModifierCopies(landed.ledger);
    // The stats run again in the updater, over the regen and code writes still queued.
    setEntityStats((prev) => run(prev).entityStats);
    for (const line of effectLog(landed, resolvePH)) addLogEntry(line);
  };
  /** What a run's inventory step reads at each write: the latest render's. Set further down. */
  const inventoryReadsRef = useRef<InventoryReads | null>(null);
  // The latest render's between-turns port, whose commits are defined further down: the land helpers and a commit's item events go through it.
  const betweenTurnsPortRef = useRef<BetweenTurnsPort | null>(null);
  // The totals of one between-turn action. Its root makes them and hands them to every pass it starts; nothing keeps them.
  const startActionTotals = useCallback(() => actionTotals(addLogEntry), [addLogEntry]);
  // The Item Instances and item effects a turn started with, which a discarded turn puts back. Null between turns.
  const turnStartItemsRef = useRef<(HeldItems & { instances: ItemInstance[] }) | null>(null);
  // Bumped when a turn is discarded, so item runs it started land nothing.
  const itemRunGenerationRef = useRef(0);
  const commitTraitState = useCallback(
    (committed: TraitRuntimeState) => {
      const next = withOwnedRecorded(committed, recordOwned);
      liveTraitStateRef.current = next;
      // Runtime-only: the authored world (GameData.stats) is never mutated by play.
      setGlobalStats(next.stats);
      setGlobalTraits(next.traits);
      setDisabledTraitIds(next.disabledTraitIds);
      setAppliedTraitValues(next.appliedValues);
      setCascadeOffTraitIds(next.cascadeOffTraitIds ?? {});
      setOwnedTraits(next.ownedTraits ?? {});
      setEntityStats(next.entityStats ?? {});
    },
    [recordOwned, setGlobalStats, setGlobalTraits, setDisabledTraitIds, setAppliedTraitValues, setCascadeOffTraitIds, setOwnedTraits, setEntityStats],
  );
  // Stats, Code Pins and traits as they stood before this turn's before box, so a turn that never commits
  // puts back exactly what the box moved. The last snapshot holds the same seven fields — nothing else
  // touches them between it and the box — and undoing the box alone spares a trait the player switched
  // by hand while the AI was thinking. Null between turns and once a turn commits.
  const beforeBoxUndoRef = useRef<TurnCodeState | null>(null);
  // This turn's state before and after its before box, which the During AI Output run reads and undoes against.
  const turnPreBoxRef = useRef<TurnCodeState | null>(null);
  const turnBeforeBoxRef = useRef<TurnCodeState | null>(null);
  // The turn's During AI Output run, and the run's turn, held until the commit lands its writes.
  const outputRunRef = useRef<{ run: OutputRun; prepared: PreparedStatCode } | null>(null);
  // The running turn's World Tool calls, whose After triggers its commit fires; a new turn replaces them.
  const worldToolTurnRef = useRef<WorldToolTurn | null>(null);
  // The state this turn's On Call runs left, which the output run and the After batch land over.
  const onCallStateRef = useRef<TurnCodeState | null>(null);
  // Where a running turn stands for its scripts' `location`, ahead of the render that commits a move. Null
  // between turns, where the live location stands.
  const scriptLocationRef = useRef<GameLocation | null>(null);
  // Where the running turn's scripts read the cast, ahead of the write that commits it: the followers once the
  // move settles (Q220), then the moves and pulls for the After batch (Q218), each with the story minute it was placed
  // at. Null outside a turn: the live book, now.
  const scriptBookRef = useRef<ScriptBook | null>(null);
  // Who a replayed turn's scripts read as in scene. Null outside a replay: the live scene.
  const scriptSceneRef = useRef<string[] | null>(null);
  /** The places a script reads now. */
  const scriptPlacesNow = useCallback(() => {
    const turnBook = scriptBookRef.current;
    return scriptPlaces(turnBook?.book ?? currentBook(), positionWorldAt(turnBook?.now ?? storyNow, undefined));
  }, [currentBook, positionWorldAt, storyNow]);
  // The Memory panel's rows as a script's `memories` reads them, from the ledger the panel builds.
  const scriptMemoriesOf = useCallback((history: ChatMessage[], { pins, textEdits, notes }: MemoryFields) => scriptMemories(buildMemoryLedger({
    history, overrides: { textEdits, notes }, pins, selection: milestoneSelection,
    verbatimFloor: narrationVerbatimTurns, context: { bandIds: contextMemoryIds, rehydratedIds: rehydratedMemoryIds },
  }), history, calendar), [
    milestoneSelection, narrationVerbatimTurns, contextMemoryIds, rehydratedMemoryIds, calendar,
  ]);
  const scriptMemoryList = useMemo(
    () => scriptMemoriesOf(fullMessageHistory, { pins: memoryPins, textEdits: turnTextEdits, notes: memoryNotes }),
    [scriptMemoriesOf, fullMessageHistory, memoryPins, turnTextEdits, memoryNotes],
  );
  const scriptMemoriesRef = useRef(scriptMemoryList);
  scriptMemoriesRef.current = scriptMemoryList;
  // The list every run of a turn reads, taken once as the turn starts (Q40). Null between turns, where the live list stands.
  const turnMemoriesRef = useRef<SandboxMemory[] | null>(null);
  // The story hours a running turn's clock advances reached, which its later runs read (Q45). Null when the
  // turn has not advanced the clock, and between turns.
  const turnClockRef = useRef<number | null>(null);

  // The world's list and books; the run joins the library entities' and library books' pools itself.
  const statCodePlaceholders = useMemo(() => playthroughPlaceholderSet({
    placeholders: worldPlaceholders, owners: placeholderOwners, dictionaries, libraryDictionaries, runtimeDictionaries, rolls: sessionRolls,
  }), [worldPlaceholders, placeholderOwners, dictionaries, libraryDictionaries, runtimeDictionaries, sessionRolls]);

  // What a script run's landing commits through, this render's.
  const scriptLandingPort = useMemo<ScriptLandingPort>(() => {
    const helpers = () => betweenTurnsPortRef.current;
    return {
      readTraitState: () => liveTraitStateRef.current,
      startTotals: startActionTotals,
      log: addLogEntry,
      callouts: announceCallouts,
      landInventory: (...args) => { const at = helpers(); if (at) landInventoryWrites(at, ...args); },
      landEffects: (...args) => { const at = helpers(); if (at) landEffectWrites(at, ...args); },
      settleBodies: (...args) => { const at = helpers(); if (at) settleBodyWrites(at, ...args); },
      loreToggles: setLoreToggles,
      mediaOverrides: setMediaOverrides,
      optionValues: setWorldOptionValues,
      entityStats: setEntityStats,
      codePins: setCodePins,
      traits: (next) => {
        setGlobalTraits(next.acquired);
        setDisabledTraitIds(next.disabledTraitIds);
        setAppliedTraitValues(next.appliedValues);
        setCascadeOffTraitIds(next.cascadeOffTraitIds);
        setOwnedTraits(recordOwned(next.ownedTraits));
      },
      stats: setGlobalStats,
      barDeltas: (changes) => addStatDeltas(null, changes),
      beforeBoxShare: (update) => { beforeBoxDeltasRef.current = update(beforeBoxDeltasRef.current); },
      awaitLandedWrites,
      mounted: () => mounted.current,
      playSignal,
    };
  }, [startActionTotals, addLogEntry, announceCallouts, setLoreToggles, setMediaOverrides, setWorldOptionValues, setEntityStats, setCodePins,
    setGlobalTraits, setDisabledTraitIds, setAppliedTraitValues, setCascadeOffTraitIds, setOwnedTraits, recordOwned, setGlobalStats, addStatDeltas, awaitLandedWrites, mounted, playSignal]);

  // Set up one timing's scripts over this turn, regen included: the run's turn, and `finish`, which folds the
  // result into live state and the delta feedback. A re-roll passes the pre-turn state, so code reads
  // placeholders and traits as the turn it replaces did. `finish` hands back what the run left, for the before
  // box's caller (its passes run before React re-renders with these writes), and the run's stat snapshot, for
  // the per-turn settle. Null when the set-up failed. During AI Output executes apart from its landing, so it
  // uses the two halves itself.
  const prepareStatCode = useCallback(
    (
      before: PlayerStat[], afterAsks: PlayerStat[], asks: StatCodeTurn["asks"], clock: StatClock,
      preTurn?: PreTurnCodeState,
      // eslint-disable-next-line no-restricted-syntax -- a timing id, not text
      timing: RunTiming = 'after',
      { source, entityTurn, thresholdStats, gates, traitWorld, triggers, items, optionValues, latestOptions = optionValues, pinsAt, replayView }: StatCodeReads & {
        /** World Tool calls that run ahead of the timing's scripts. */
        triggers?: readonly ScriptTrigger[];
        /** The entities' values after this turn's AI asks, and the asks, by owner. */
        entityTurn?: { values: EntityStatValues; asks: Record<string, StatCodeTurn["asks"]> };
        /** The played side's pre-turn stats the regen tick's starvation check reads. Absent ⇒ no penalty lands beside the run. */
        thresholdStats?: PlayedSideStats;
        /** The world the run's traits hold under, when its render has not committed yet. Absent ⇒ the live one. */
        traitWorld?: TraitWorld;
        /** A stat re-roll's. Aborted while the run executes, the run lands nothing. */
        signal?: AbortSignal;
      } = {},
    ): PreparedStatCode | null => {
      try {
        // Every value the run reads, taken now: a ref as it stands, a render value as this render holds it.
        const read: PlaythroughRead = withReplayView({
          source: source ?? 'live', ...(preTurn && { base: preTurn }), ...(traitWorld && { worldOverride: traitWorld }),
          items, gates, optionValues, latestOptions, pinsAt,
          statEnabled: statEnabledRef.current, entityStats: entityStatsRef.current, code: liveCodeStateRef.current,
          liveItems: liveItemsRef.current, traitState: liveTraitStateRef.current,
          location: scriptLocationRef.current ?? currentLocation, weather: weatherRef.current,
          inSceneIds: scriptSceneRef.current ?? presence.inScene.map(({ entity }) => entity.id), metIds: metIdsNow(),
          memories: turnMemoriesRef.current ?? scriptMemoriesRef.current, notes: liveScene().notes, turn: currentTurnRead(),
          opening: scriptOpeningRef.current(), places: scriptPlacesNow(),
          generics: (scriptBookRef.current?.book ?? currentBook()).generics, effectNow: effectTimeRef.current ?? gameTime,
          discovered: laterDiscovered(discoveredInPlay), worldOptionValues, persona: personaRef,
          optionsNow: optionsRead, gatedWorld, pinsFor, inForceOn, entityInForceUnder, entityOwnersOf, libraryIn,
          resolvePH, resolveFor, resolveEntityText, resolveEntityFor, resolveTraitText, prompts: playPrompts,
          inventoryAt: () => inventoryReadsRef.current,
        }, replayView);
        const mode: ScriptLandingMode = replayView ? 'replay' : 'live';
        const authoredData: AuthoredData = {
          traits, stats: authoredStats, statEntities, entities: codeEntities, scripts: worldScripts, scriptTab: scriptTabWorld,
          placeholders: statCodePlaceholders, locations, connections, mediaList: worldOverview?.mediaList, music: worldOverview?.bgm,
          weather: worldOverview.weather, items: worldItems, slots: worldSlots, effects: worldEffects,
          currencies: worldCurrencies, placements: worldPlacements, inventoryWorld,
        };
        const assembly = assembleScriptRun(authoredData, read, { before, afterAsks, asks, clock, timing, triggers, entityTurn, thresholdStats });
        const { turn, writtenBy } = assembly;
        /** Lays the run's result onto live state and hands back what it left. */
        const finish = (result: StatCodeTurnResult, totals: ActionTotals = startActionTotals()) => landScriptRun(scriptLandingPort, assembly, result, { mode, totals });
        return {
          turn, assembly, finish, writtenBy,
          runAndLand: (signal) => runScriptRun(scriptLandingPort, assembly, { mode, signal }),
          executeReplay: (input) => executeReplayRun(assembly, input),
          quiet: (input) => replayQuietly(scriptLandingPort, assembly, input),
        };
      } catch (error) {
        console.error("Error processing stat code:", error);
        return null;
      }
    },
    [entityOwnersOf, entityInForceUnder, worldOverview?.mediaList, worldOverview?.bgm, currentBook, resolvePH, resolveFor, statCodePlaceholders, pinsFor, traits, authoredStats, worldScripts, scriptTabWorld, resolveTraitText, gatedWorld, codeEntities, statEntities, inForceOn, optionsRead, worldOptionValues, liveScene, presence, libraryIn, locations, currentLocation, discoveredEntities,
      scriptPlacesNow, resolveEntityText, resolveEntityFor, playPrompts, commitTraitState,
      worldItems, worldSlots, inventoryWorld, personaRef, startActionTotals, worldEffects, gameTime, scriptLandingPort],
  );

  // Runs one timing's scripts over this turn and lays the result: a turn with no stat response runs it directly.
  // Null when the run failed.
  const runStatCode = useCallback<(...args: Parameters<typeof prepareStatCode>) => Promise<ReturnType<PreparedStatCode["finish"]> | null>>(
    async (before, afterAsks, asks, clock, preTurn, timing, reads) => {
      const prepared = prepareStatCode(before, afterAsks, asks, clock, preTurn, timing, reads);
      return prepared ? prepared.runAndLand(reads?.signal) : null;
    },
    [prepareStatCode],
  );

  // A run outside a turn lands its memory and diary lines on the latest turn, and its pins anchored after it (Q6).
  // After a re-roll, what the player `changed` of the turn's script memory is left alone.
  const landOnLatestTurn = useCallback((writes: WorldWrites | undefined, changed?: PlayerChanges) => {
    // A verdict needs no turn: a Custom line can stand before the first one.
    landMemoryWrites(writes?.memoryWrites);
    const history = fullMessageHistoryRef.current;
    const turnId = latestTurnId(history);
    if (!writes || !turnId) return;
    if (writes.weather !== undefined) {
      // The nightfall rule reads the clock where the set lands; the latest turn's snapshot keeps the result.
      const { gameTime: now, calendar: clockCalendar } = storyClockRef.current;
      const landedWeather = afterNightfall(writes.weather, isDaylight(now, clockCalendar));
      reportWeather(landedWeatherChange({
        before: weatherRef.current, after: landedWeather, from: currentLocationRef.current, to: currentLocationRef.current,
        isOpeningTurn: false, nightfall: landedWeather !== writes.weather,
      }));
      weatherRef.current = landedWeather;
      setWeather(landedWeather);
      setGameStates((prev) => {
        const at = prev.length - 1;
        return at < 0 ? prev : placeSnapshot(prev, at, { ...prev[at], weather: savedWeather(landedWeather) });
      });
    }
    const notes = memoryNotesRef.current;
    const remade = changed && remadePins(writes.pins ?? [], changed, true);
    const pins = remade?.map(({ text }) => text) ?? writes.pins ?? [];
    memoryNotesRef.current = addScriptPins(notes, turnId, pins, history.length);
    setFullMessageHistory((prev) => {
      const at = prev.findLastIndex((message) => message.role === "assistant");
      const turn = at < 0 ? null : parseTurnContent(prev[at].content);
      const landed = turn?.turnId === turnId ? withCodeLines(withLaterMemory(turn, writes, notes, turnId, remade), writes, diaryNames) : turn;
      if (!turn || landed === turn) return prev;
      const next = [...prev];
      next[at] = { role: "assistant", content: JSON.stringify(landed) };
      return next;
    });
    if (pins.length) setMemoryNotes((prev) => addScriptPins(prev, turnId, pins, history.length));
    const namedWrites = changed ? remadeNames(writes.namedWrites ?? [], changed) : writes.namedWrites;
    if (namedWrites?.length) setMemoryNotes((prev) => addNamedWrites(prev, deletedIdsRef.current, turnId, namedWrites, history.length));
  }, [setFullMessageHistory, setMemoryNotes, setGameStates, setWeather, diaryNames, landMemoryWrites, reportWeather]);
  // The writes of runs that ended while a turn ran: the turn's stream and commit rewrite its message.
  const heldWritesRef = useRef<WorldWrites | undefined>(undefined);
  // What the player changed under the re-roll that held writes came from.
  const heldChangesRef = useRef<PlayerChanges | undefined>(undefined);
  /** `reroll` is the stat re-roll the run started in, if one ran. */
  const landBetweenTurns = useCallback((ran: WorldWrites | undefined, reroll: { changes?: PlayerChanges } | null) => {
    const writes = reroll ? remadeVerbs(ran, reroll.changes) : ran;
    if (abortControllerRef.current) {
      heldWritesRef.current = mergeWorldWrites(heldWritesRef.current, writes);
      heldChangesRef.current = reroll?.changes ?? heldChangesRef.current;
    } else landOnLatestTurn(writes, reroll?.changes);
  }, [landOnLatestTurn]);
  useEffect(() => {
    if (isWaitingForAI || abortControllerRef.current || !heldWritesRef.current) return;
    const held = heldWritesRef.current;
    heldWritesRef.current = undefined;
    const changed = heldChangesRef.current;
    heldChangesRef.current = undefined;
    landOnLatestTurn(held, changed);
  }, [isWaitingForAI, fullMessageHistory, landOnLatestTurn]);

  // What a switch run between turns reads and commits through, this render's.
  const switchRunPort = useMemo<SwitchRunPort>(() => ({
    readTraitState: () => liveTraitStateRef.current,
    readCode: () => liveCodeStateRef.current,
    clock: () => ({ elapsedHours: gameTime, calendar }),
    turnRead: currentTurnRead,
    assemble: (stats, base, timing, clock, world) => prepareStatCode(
      stats, stats, [], clock, base, timing, { source: 'liveBase', ...(world && { traitWorld: world }) },
    )?.assembly ?? null,
    commitTraitState,
    log: addLogEntry,
    callouts: announceCallouts,
    codePins: setCodePins,
    loreToggles: setLoreToggles,
    mediaOverrides: setMediaOverrides,
    optionValues: setWorldOptionValues,
    barDeltas: (changes) => addStatDeltas(null, changes),
    turnRunning: () => !!abortControllerRef.current,
    reroll: () => rerollRef.current,
    landOnLatestTurn: landBetweenTurns,
    mounted: () => mounted.current,
    playSignal,
    latest: () => betweenTurnsPortRef.current,
  }), [
    gameTime, calendar, currentTurnRead, prepareStatCode, commitTraitState, addLogEntry, announceCallouts, setCodePins, setLoreToggles, setMediaOverrides,
    setWorldOptionValues, addStatDeltas, landBetweenTurns, mounted, playSignal,
  ]);
  // The When a Trait Switches runs of every trait an in-play action switched, through the between-turns mode.
  const fireSwitchScripts = useCallback(
    (from: TraitRuntimeState, to: TraitRuntimeState, world: TraitWorld, totals: ActionTotals, switched?: { fromWorld?: TraitWorld; toggled?: CausedSwitch }) =>
      fireSwitchRuns(switchRunPort, from, to, world, totals, switched),
    [switchRunPort],
  );

  // The runs before the AI, over a turn's starting stats: on an opening that runs the start scripts, the start
  // scripts first, then the before box over the state they left. Hands back what the runs left, null when
  // neither wrote, and their world writes. The opening of a fresh game restarts from its pre-start state on
  // every redo, so each redo passes `opening`.
  const runBeforeAI = async (
    stats: PlayerStat[], clock: StatClock, preTurn: PreTurnCodeState | undefined, opening: boolean,
    replay: StatCodeReads & { signal?: AbortSignal } = {},
  ): Promise<{
    written: TurnCodeState | null; world?: WorldWrites; optionWrites?: StatCodeTurnResult["optionWrites"]; settled?: TurnCodeState;
  }> => {
    const start = opening ? await runStatCode(stats, stats, [], clock, preTurn, 'start', replay) : null;
    if (replay.signal?.aborted) return { written: null };
    const started = start?.written ?? null;
    const base = started?.globalStats ?? stats;
    const before = await runStatCode(base, base, [], clock, started ?? preTurn, 'before', replay);
    return {
      written: before?.written ?? started, world: mergeWorldWrites(start?.world, before?.world),
      optionWrites: [...start?.optionWrites ?? [], ...before?.optionWrites ?? []],
      settled: before?.settled ?? (before?.written ? undefined : start?.settled),
    };
  };

  // Discard a turn's dangling, unpaired user message. The failure exits (empty narration, request error)
  // and user-initiated Stop can all leave the user message with no assistant reply; left in place it
  // corrupts history pairing — page math and parseTurns both walk strict index pairs — and silently drops
  // every later turn from the model's context. Guarded on the tail actually being a lone user message, so a
  // partially-streamed assistant turn is kept intact. Also restores the choices cleared at turn start.
  const discardUnpairedUserTurn = () => {
    // Half a turn leaves no trace: put back the stats, Code Pins and traits the before box moved. Clearing
    // the bar deltas outright is the box's share alone — the turn drained the previous ones before it ran.
    const undo = beforeBoxUndoRef.current;
    if (undo) {
      beforeBoxUndoRef.current = null;
      beforeBoxDeltasRef.current = {};
      setGlobalStats(undo.globalStats ?? []);
      setCodePins(undo.codePins ?? {});
      setLoreToggles(undo.loreToggles ?? {});
      setMediaOverrides(undo.mediaOverrides ?? {});
      setGlobalTraits(undo.globalTraits ?? []);
      setDisabledTraitIds(undo.disabledTraitIds ?? []);
      setAppliedTraitValues(undo.appliedTraitValues ?? {});
      setCascadeOffTraitIds(undo.cascadeOffTraitIds ?? {});
      setOwnedTraits(undo.ownedTraits ?? {});
      resetEntityStats(undo.entityStats ?? {});
      dropStatDeltas();
    }
    // Item Instances a before-the-AI script wrote go back with the turn.
    const items = turnStartItemsRef.current;
    if (items) {
      turnStartItemsRef.current = null;
      itemRunGenerationRef.current += 1;
      liveItemsRef.current = items;
      setItemInstances(items.instances);
      setItemEffects(items.effects);
      setModifierCopies(items.modifierCopies);
      setBodies(items.bodies);
    }
    setFullMessageHistory((prev) =>
      prev[prev.length - 1]?.role === "user" ? prev.slice(0, -1) : prev,
    );
    // This turn never made it into the context; flag it so the AI-context viewer can hide it.
    setDebugTurns((prev) => {
      if (!prev.length) return prev;
      const next = prev.slice();
      next[next.length - 1] = { ...next[next.length - 1], aborted: true };
      return next;
    });
    // Restore the previous turn's choices from the last committed assistant turn. Reverse-find is
    // closure-agnostic: it lands on the prior assistant whether or not this turn's user message is in the
    // current render's history snapshot (it is in abortGeneration, isn't yet inside sendGameAction).
    const lastAssistant = [...fullMessageHistory].reverse().find((m) => m.role === "assistant");
    const restored = lastAssistant ? parseTurnContent(lastAssistant.content)?.choices : undefined;
    setChoices(Array.isArray(restored) ? [...restored] : []);
  };

  // Function to abort ongoing AI generation
  const abortGeneration = () => {
    const controller = abortControllerRef.current;
    if (!controller) return;
    const stopped = controller.signal.aborted;
    controller.abort();
    // A script waiting on the player fails as canceled, so the stopped turn's run ends.
    cancelOpenPrompts(scriptPrompts);
    // A second press cancels only the questions the landing asked since the first.
    if (stopped) return;
    tellTurnRef.current = null;
    setLiveTurnId(undefined);
    // A scene-image click queued behind this turn dies with it — Stop means stop, not "draw later".
    pendingSceneImageRef.current = null;

    // A landing that started still lands whole (Q30), so the next turn waits for it.
    if (landingControllerRef.current !== controller) {
      abortControllerRef.current = null;
      setIsWaitingForAI(false);
    }
    setAiRequestType(null);
    setChoicesReady(false);

    // The turn under a re-roll landed before it, so its page snapshot stands and only its state goes back.
    const reroll = rerollRef.current ?? choicesRerollRef.current;
    if (reroll) {
      reroll.restore();
      addSystemLogEntry(i18n.t(($) => $.play.gameView.log.stoppedAi));
      return;
    }

    const last = fullMessageHistory[fullMessageHistory.length - 1];
    if (userTurnAddedRef.current && last?.role === "assistant") {
      // Narration came through — keep this turn so the player can stop here and edit it manually. A kept
      // narration means the game is underway (covers aborting the opening turn). Save a snapshot so
      // gameStates stays aligned with history (rollback / regenerate key off the page count). The
      // userTurnAdded guard matters: without it, aborting during the up-front location request (before this
      // turn's user message is added, so the tail is still the *previous* turn's assistant) would land here
      // and overwrite that previous turn's snapshot with the current, choices-cleared state.
      setIsGameStarted(true);
      // The turn is kept, so the before box's writes are kept with it.
      beforeBoxUndoRef.current = null;
      turnStartItemsRef.current = null;
      // Its Tool calls are kept too, so a re-roll replays the On Call writes the kept text was written with (Q43).
      const toolCalls = worldToolTurnRef.current?.calls() ?? [];
      const keepCalls = (history: readonly ChatMessage[]) => (toolCalls.length ? withLatestTurnPatched(history, { toolCalls }) : [...history]);
      if (toolCalls.length) setFullMessageHistory(keepCalls);
      // Event-handler context: saveCurrentGameState reads the latest committed state, and the kept
      // narration already landed during streaming — so a synchronous snapshot here is fresh. Index it by
      // its own history length to keep gameStates aligned (same rule as the normal post-turn save).
      const saved = saveCurrentGameState();
      const snapshot = { ...saved, isGameStarted: true, ...(saved.fullMessageHistory ? { fullMessageHistory: keepCalls(saved.fullMessageHistory) } : {}) };
      const pageIndex = snapshotPageIndex(snapshot.fullMessageHistory?.length ?? 0, messagesPerPage);
      setGameStates((prev) => placeSnapshot(prev, pageIndex, snapshot));
    } else {
      // Either this turn's user message is the unpaired tail (nothing came back), or we aborted before it
      // was added at all (the up-front location request). discardUnpairedUserTurn handles both via its
      // guards: it drops only a lone user tail, flags this turn's debug entry, and restores the prior turn's
      // choices — without re-snapshotting anything.
      discardUnpairedUserTurn();
    }

    addSystemLogEntry(i18n.t(($) => $.play.gameView.log.stoppedAi));
  };

  // Abort any in-flight AI request when GameViewer unmounts (e.g. exiting to the menu mid-turn), so the SSE
  // stream stops instead of a local model generating a whole narration into a torn-down provider. The
  // turn's own `signal.aborted` checks then short-circuit its continuations. A manual scene render runs on
  // its own controller, so it gets the same treatment — otherwise it keeps the image server busy after exit.
  useEffect(() => () => { abortControllerRef.current?.abort(); sceneImageAbortRef.current?.abort(); }, []);

  // The Request Transport's context: plain values, read once per request.
  const transportContext = (): TransportContext => ({
    settings: aiSnapshot,
    resolveEndpoint: resolveEndpointForKind,
    tools: allTools,
    worldTools,
    enabledTools,
    toolsEnabled,
    toolSnapshot: toolWorld,
    showSilentRequests,
    noteReasoningReply,
    noteSchemaRejected,
  });

  /** Updates the debug turn a capture belongs to: the current turn, or the turn a silent request names. */
  const updateDebugTurn = (attachTo: string | null, update: (turn: DebugTurn) => DebugTurn) => setDebugTurns((prev) => {
    if (!prev.length) return prev;
    const idx = attachTo === null ? prev.length - 1 : prev.findIndex((t) => t.turnId === attachTo);
    if (idx === -1) return prev;
    const next = prev.slice();
    next[idx] = update(next[idx]);
    return next;
  });

  /** The AI-context viewer's sink: each capture lands on its turn, the response on its own request. */
  const captureSink = (requestType: AIRequestType): TransportSink => (event) => {
    if (event.type === "requestCaptured") {
      // The dictionary activation rides the narration request only, the sole request that injects lore.
      const dictionary = requestType === "narration" ? pendingDictionaryDebugRef.current ?? undefined : undefined;
      updateDebugTurn(event.attachTo, (turn) => ({ ...turn, requests: [...turn.requests, { ...event.record, dictionary }] }));
    } else if (event.type === "responseCaptured") {
      updateDebugTurn(event.attachTo, (turn) => ({
        ...turn,
        requests: turn.requests.map((r) => (r.id === event.id ? { ...r, ...event.response } : r)),
      }));
    }
  };

  /** Shows what a failure needs: the rejected override's notice, or the one failure toast, naming `turn`. */
  const failureSinkFor = (turn: CantFitTurn): TransportSink => (event) => {
    if (event.type !== "failure") return;
    const { failure } = event;
    if (failure.kind === "rejectedOverride") surfaceRejectedEndpointOverride(failure, disableEndpointOverride);
    else toastAiRequestFailure(failure.error, openLlmGuide, turn);
  };

  /** From a round's Tool calls until the next round's first token, the request waits on those Tools. */
  const lookupSink = (): { sink: TransportSink; end: () => void } => {
    let waiting: readonly string[] | null = null;
    const end = () => {
      const done = waiting;
      if (!done) return;
      waiting = null;
      setToolLookups((rounds) => rounds.filter((round) => round !== done));
    };
    const sink: TransportSink = (event) => {
      if (event.type === "toolCalls") {
        end();
        const round = event.names;
        waiting = round;
        setToolLookups((rounds) => [...rounds, round]);
      }
      if (event.type === "roundStarted") end();
    };
    return { sink, end };
  };

  // The turn end plays in order: the narration's last word fades in, its action row opens, then the choices
  // stream. A turn holds its choices from its start until `landNarration` resolves, or, in a world whose After
  // the AI scripts can change them, until that batch lands.
  const turnSeqRef = useRef(0);
  const landingRef = useRef<{ turn: number; landed: Promise<void> } | null>(null);
  const choicesHeldRef = useRef(false);
  const choicesScriptedRef = useRef(false);
  const heldChoicesRef = useRef<string[] | null>(null);

  const releaseChoices = () => {
    choicesHeldRef.current = false;
    const held = heldChoicesRef.current;
    heldChoicesRef.current = null;
    if (held) setChoices((prev) => keepSameRows(prev, held));
  };

  /** Waits out the narration's reveal (none for written narration), opens the action row, then releases the
   *  choices once it has opened. Called at the narration's end and again by the commit; the first call runs it. */
  const landNarration = (written = false): Promise<void> => {
    const turn = turnSeqRef.current;
    if (landingRef.current?.turn === turn) return landingRef.current.landed;
    const landed = (fadeRevealActive && !written ? fadeReveal.drained() : Promise.resolve()).then(() => {
      if (turnSeqRef.current !== turn) return;
      setNarrationSettled(true);
      return new Promise<void>((resolve) => setTimeout(() => {
        if (turnSeqRef.current === turn && !choicesScriptedRef.current) releaseChoices();
        resolve();
      }, turnChromeEnterMs()));
    });
    landingRef.current = { turn, landed };
    return landed;
  };

  /** Starts landing the turn end as soon as the narration stream finishes. */
  const landingListener: NarrationListener = (event) => {
    if (event.type === "finished") void landNarration();
  };

  /** Live choices: each delta parses the list, and a retracted round clears it. Until the turn end lands they
   *  wait in `heldChoicesRef`, so none shows before the narration settles and its action row opens. */
  const choicesSink: TransportSink = (event) => {
    if (event.type === "retract") {
      heldChoicesRef.current = null;
      setChoices([]);
    }
    if (event.type !== "delta") return;
    const choicesList = parseStreamingChoices(stripReasoningLive(event.content));
    if (choicesList.length === 0) return;
    if (choicesHeldRef.current) heldChoicesRef.current = choicesList;
    else setChoices((prev) => keepSameRows(prev, choicesList));
  };

  /**
   * The live reasoning block, from the transport's reasoning and delta events: it shows the thinking until
   * narration starts, then collapses with the think time (first token to first visible narration).
   */
  const liveReasoningSink = (): TransportSink => {
    let content = "";
    let reasoningText = "";
    let firstTokenAt = 0;
    let narrationAt = 0;
    let lastLiveReasoningTick = 0;

    // Two sources: the native `reasoning` field, and an inline <think> body still open inside `content`.
    const renderLiveReasoning = () => {
      lastLiveReasoningTick = performance.now();
      const liveText = [reasoningText.trim(), extractReasoningLive(content)].filter(Boolean).join("\n\n").trim();
      if (liveText) setLiveReasoning({ text: liveText, ms: 0, active: true });
    };

    return (event) => {
      if (event.type === "opened") {
        turnReasoningRef.current = { text: "", ms: 0 };
        setLiveReasoning({ text: "", ms: 0, active: false });
      } else if (event.type === "reasoning") {
        if (!firstTokenAt) firstTokenAt = performance.now();
        reasoningText = event.text;
        if (!narrationAt) renderLiveReasoning();
      } else if (event.type === "delta") {
        if (!firstTokenAt) firstTokenAt = performance.now();
        content = event.content;
        if (narrationAt) return;
        // Inline <think> rides content, which is unthrottled; reasoning events arrive already throttled.
        if (performance.now() - lastLiveReasoningTick > DEFAULT_REASONING_THROTTLE_MS) renderLiveReasoning();
        if (!stripReasoningLive(content).trim()) return;
        narrationAt = performance.now();
        const lr = getLiveReasoning();
        if (lr.active) setLiveReasoning({ text: lr.text, ms: Math.max(0, Math.round(narrationAt - firstTokenAt)), active: false });
      } else if (event.type === "retract") {
        content = "";
        narrationAt = 0;
      } else if (event.type === "done") {
        // The native field plus any inline <think> body. Stored for the block and the committed turn.
        const reasoning = [event.reasoningText.trim(), extractReasoning(event.raw)].filter(Boolean).join("\n\n").trim();
        const ms = reasoning ? Math.max(0, Math.round((narrationAt || performance.now()) - (firstTokenAt || narrationAt || performance.now()))) : 0;
        turnReasoningRef.current = { text: reasoning, ms };
        setLiveReasoning({ text: reasoning, ms, active: false });
      }
    };
  };

  /** The reveal: fade releases whole sentences paced to Streamdown's per-word fade; smooth crawls the text. */
  const revealListenerFor = (wholeSentences: boolean): NarrationListener => narrationRevealListener({
    fade: fadeReveal, crawl: smoothReveal, paced: fadeRevealActive, wholeSentences,
    onOpened: () => setIsRevealingNarration(true),
  });

  /** Streaming read-aloud: synthesizes each sentence as it completes. */
  const readAloudListener: NarrationListener = (event) => {
    const tts = ttsModalRef.current;
    if (event.type === "opened" || event.type === "retract") tts?.streamStart();
    else if (event.type === "sentence") tts?.streamSentence(event.text);
    else if (event.type === "finished") tts?.streamEnd();
    else if (event.type === "canceled") tts?.streamCancel();
  };

  /**
   * The scene list, rebuilt per completed sentence: a name flips from its alias to the real name the moment
   * the narration says it. The turn reapplies it authoritatively at the end.
   */
  const sceneListListener: NarrationListener = (event) => {
    if (event.type !== "display" || !event.boundary) return;
    const { cast, prior, hidden } = sceneListCtxRef.current;
    const isHidden = hiddenNameCheck(hidden, allEntities);
    setVisibleEntities((previous) => buildSceneList({ cast, entities: allEntities, narrationSoFar: event.text, priorNarration: prior, previous })
      .filter((row) => !isHidden(row.name)));
  };

  /** The in-progress assistant message in history. The turn commits the final text when it finishes. */
  const historyListener: NarrationListener = (event) => {
    if (event.type === "partial") {
      const message = {
        role: "assistant" as const,
        content: JSON.stringify(startedTurn(event.text, currentTurnIdRef.current)),
      };
      setFullMessageHistory((prev) => (prev.at(-1)?.role === "assistant" ? [...prev.slice(0, -1), message] : [...prev, message]));
    } else if (event.type === "retract" && event.hadPartial) {
      setFullMessageHistory((prev) => (prev.at(-1)?.role === "assistant" ? prev.slice(0, -1) : prev));
    }
  };

  /** Opens this turn's During AI Output run over the state the before box left; null when no script or World
   *  Tool has one. */
  const startOutputRun = (): OutputRun | null => {
    const prepared = prepareTurnStartCode(onCallStateRef.current ?? turnBeforeBoxRef.current, 'output');
    // The narration's own offer, as the transport builds it: a Tool it can't call never opens the run.
    const offered = toolsSupported(narrationEndpoint.reasoning)
      ? toolsOfferedTo("narration", allTools, enabledTools, toolsEnabled, worldTools) : [];
    const triggers = worldToolTurnRef.current?.outputTriggers(offered);
    // The crawl shows each sentence as it passes, so only the fade reveal holds any back.
    const run = prepared && openOutputRun(prepared.turn, {
      released: fadeRevealActive ? getRevealReleased : undefined, triggers,
      onShows: (shows) => { if (mounted.current) setLiveShows(shows); },
    });
    outputRunRef.current = prepared && run ? { run, prepared } : null;
    return run;
  };

  /** A run over the turn's start as code has left it: `base`, else the live state; no asks, no regen. */
  const prepareTurnStartCode = (
    // eslint-disable-next-line no-restricted-syntax -- a timing id, not text
    base: TurnCodeState | null, timing: RunTiming = 'before', reads: StatCodeReads = {}, elapsedHours = turnClockRef.current ?? gameTime,
  ) => {
    const stats = base?.globalStats ?? rawGlobalStatsRef.current;
    return prepareStatCode(stats, stats, [], { deltaHours: 0, elapsedHours, calendar }, base ?? undefined, timing, reads);
  };
  toolScriptSourceRef.current = (base) => {
    const world = getInPlayWorldData();
    const played = openingPersonaOf(personaRef, { libraryEntity: persona?.entity });
    const state = prepareTurnStartCode(base)?.turn.state ?? standaloneStateOf(world, played, scriptPlacesNow());
    return { state, authored: world };
  };

  /**
   * The narration's sink: live reasoning on the transport, the rest on the Narration Stream. `settled` answers
   * the narration after its During AI Output scripts, once the last sentence has passed; undefined with none.
   */
  const narrationSink = (): { sink: TransportSink; settled: () => Promise<string | undefined> } => {
    const output = startOutputRun();
    // An output script rewrites whole sentences, so the crawl must not show the raw tail.
    // The quote reader goes first: it must see each arrival before the pacer does.
    const listeners = [quoteReadingListener, revealListenerFor(output !== null), landingListener, sceneListListener, historyListener];
    // Opt-in streaming read-aloud needs a loaded model.
    if (streamNarrationAudio && ttsLoaded) listeners.push(readAloudListener);
    const rewriting = output && rewriteSentences(output.rewrite, ...listeners);
    const toScreen = fanOut([liveReasoningSink(), narrationStream(...(output && rewriting ? [output.listener, rewriting.listener] : listeners))]);
    // Unmount aborts the turn, and its canceled event must not reach the screen. The turn stops waiting on the scripts.
    return {
      sink: (event) => { if (mounted.current) toScreen(event); else rewriting?.abandon(); },
      settled: rewriting ? rewriting.final : () => Promise.resolve(undefined),
    };
  };

  /** Sends one request through the Request Transport, with the sinks its type reports to. */
  const sendAiRequest = async ({ fetchImpl, turnKey, ...args }: ViewRequest): Promise<string> => {
    const { type: requestType, silent = false, quiet = false } = args;
    if (!silent && !quiet) setAiRequestType(requestType);
    const lookups = lookupSink();
    const sinks = [captureSink(requestType), failureSinkFor(cantFitTurnNow()), lookups.sink];
    const narration = requestType === "narration" ? narrationSink() : null;
    if (narration) sinks.push(narration.sink);
    if (requestType === "choices") sinks.push(choicesSink);
    try {
      // Every pass of a turn shares its Formamorph AI turn, a background pass the turn it belongs to.
      const key = turnKey ?? args.attachTurnId;
      const hostedTurn = key ? hostedSession.turnFor(key) : undefined;
      const text = await transportRequest(args, { ...transportContext(), hostedTurn, ...(fetchImpl && { fetchImpl }) }, fanOut(sinks));
      // The turn reads the narration its scripts left, which is what the screen and the save already hold.
      return (narration && text ? await narration.settled() : undefined) ?? text;
    } finally {
      lookups.end();
    }
  };

  // --- Scene images ---------------------------------------------------------------------------------
  // A picture of one turn, assembled from three sources that each own a different part of it: the tag pass
  // writes what is happening, the present characters' authored image tags describe who is in frame, and the
  // location's describe where it is (see lib/sceneTags). Nothing here ever runs alongside a language-model
  // request: a diffusion pass and the model on one graphics card spill each other to system memory, so the
  // auto path is awaited inside the turn and a manual click waits for the turn to finish.
  // Which half of the pipeline is running: the tag pass, the render, or nothing. Both hold the turn.
  const [sceneImageJob, setSceneImageJob] = useState<'tags' | 'image' | null>(null);
  const [sceneImageProgress, setSceneImageProgress] = useState<number | null>(null);
  // The provider's live in-progress frame (A1111/ComfyUI/InvokeAI stream one); cleared with every job.
  const [sceneImagePreview, setSceneImagePreview] = useState<string | null>(null);
  const sceneImageAbortRef = useRef<AbortController | null>(null);
  // A manual click made while the turn's requests are still running, replayed once they finish.
  const pendingSceneImageRef = useRef<{ turnId: string; tags?: string; tagsOnly?: boolean } | null>(null);
  // Image tags derived on the fly for a subject the author never tagged, keyed by entity/location id.
  // Session-only by design: the authored world is immutable during play, and a derived tag line is a guess
  // that shouldn't outlive the session it was made in.
  const derivedTagsRef = useRef(new Map<string, string>());
  // The shipped tag vocabulary, loaded once per session: it decides which of the world's own place names
  // are real tags (a location called Kitchen) and so must survive the scrub below.
  const knownTagsRef = useRef<ReadonlySet<string> | null>(null);
  const loadKnownTags = async (): Promise<ReadonlySet<string>> => {
    if (!knownTagsRef.current) {
      try {
        knownTagsRef.current = new Set((await loadDanbooruTags()).map((t) => t.toLowerCase()));
      } catch {
        knownTagsRef.current = new Set(); // SFW/offline build ships none — then every place name is stripped
      }
    }
    return knownTagsRef.current;
  };

  /** Authored image tags for a subject, else a one-off derived line from its description (cached for the
   *  session). Returns '' when there's nothing to work from, which simply leaves that layer out. */
  const resolveSubjectTags = async (
    subject: { id: string; name: string; imageTags?: string; aiDescription?: string; playerDescription?: string; description?: string },
    kind: "character" | "location",
    signal: AbortSignal,
    /** Applied to a DERIVED line only — a description usually says the place's name in its first sentence,
     *  and a derived line stands in for authored tags, so it would otherwise smuggle the name past the scrub. */
    scrub?: (line: string) => string,
    /** Ignore the session cache and derive again. A cached line is a guess, and an explicit re-roll is the
     *  player asking for a different one — without this, only the action layer could ever change. */
    fresh = false,
  ): Promise<string> => {
    // Authored tags are world text like any other: a chip here is how an author randomizes what the
    // generator draws, so it resolves against the same frozen rolls the narration uses.
    const authored = resolvePH(subject.imageTags ?? "").trim();
    if (authored) return authored;
    const cached = derivedTagsRef.current.get(subject.id);
    if (cached !== undefined && !fresh) return cached;
    const description = (subject.aiDescription || subject.playerDescription || subject.description || "").trim();
    if (!description) return "";
    try {
      // Uses the editor's own description-to-tags helper, minus the name: sent one, the model answers with
      // it ("dean wolfram"), and a person's name is not a tag any image model knows. Only the description
      // describes what a character looks like, which is all this layer wants.
      const tags = await buildImagePrompt(
        { description, kind },
        { snapshot: aiSnapshot, tagPrompt: imageTagPrompt, cleanTags: imageCleanTags, signal },
      );
      const cleaned = scrub ? scrub(tags) : tags;
      derivedTagsRef.current.set(subject.id, cleaned);
      return cleaned;
    } catch (error) {
      // A background pass: a can't-fit says so once a session, and any failure leaves the subject untagged.
      if (isCantFit(error) && hostedSession.claimCantFitNotice("imageTags")) showCantFitNotice(error.cantFit, cantFitTurnNow());
      return "";
    }
  };

  /** The cast in frame: the persona when the player is in the picture, then this turn's participants resolved
   *  to entities, capped at what a booru model can hold apart (see pickSceneCast). */
  const resolveSceneCast = async (
    participants: string[], playerInFrame: boolean | undefined, signal: AbortSignal, scrub?: (line: string) => string, fresh = false,
  ): Promise<SceneCharacter[]> => {
    const found = pickSceneCast({ participants, entities: allEntities, persona: persona?.entity ?? null, playerInFrame });
    const named = resolveEntityTexts(found, resolveEntityText);
    const cast: SceneCharacter[] = [];
    for (const entity of named) {
      cast.push({
        name: entity.name,
        aliases: entity.aliases,
        tags: await resolveSubjectTags(entity, "character", signal, scrub, fresh),
      });
    }
    return cast;
  };

  /** Run the tag pass for a turn and store the composed line. Returns it, or '' if the run was aborted. */
  const runSceneTags = async (args: {
    turnId: string;
    narration: string;
    participants: string[];
    locationId?: string;
    playerInFrame?: boolean;
    /** Re-derive the untagged subjects rather than reusing this session's guesses. */
    fresh?: boolean;
    signal: AbortSignal;
  }): Promise<string> => {
    const { turnId, narration, participants, locationId, playerInFrame, fresh, signal } = args;
    setSceneImageJob("tags");
    // Every place the world knows, not just this one: the narration routinely names somewhere the player
    // is not, and an invented place name is no more useful as a tag for being off-screen.
    const knownTags = await loadKnownTags();
    const places = locations.map((l) => l.name);
    const scrubPlaces = (line: string) =>
      splitTags(line).map((t) => stripPlaces(t, places, knownTags)).filter(Boolean).join(", ");
    const cast = await resolveSceneCast(participants, playerInFrame, signal, scrubPlaces, fresh);
    const location = locations.find((l) => l.id === locationId) ?? currentLocation;
    const locationTags = location ? await resolveSubjectTags(location, "location", signal, scrubPlaces, fresh) : "";
    if (signal.aborted) return "";
    // The tag pass is silent and attached to this turn, so it shows in the AI-context viewer under the
    // scene it describes (with Show Silent Requests on) rather than under whatever turn is current.
    const request = sceneTagsPass.buildRequest(standalonePassInput(), {
      ...emptyTurnMaterial({ action: "", effectiveAction: "", turnId, baseCtx: {}, destinations: [] }),
      ctx: contextValues(),
      narration,
      sceneCast: cast.map((c) => c.name),
    });
    const actionTags = await sendAiRequest({ ...request, signal });
    if (signal.aborted) return "";
    const line = composeSceneTags({
      characters: cast, locationTags, actionTags, places, knownTags, cleanTags: imageCleanTags,
      segmented: takesCharacterPrompts(imageProvider, imageModel),
    });
    // Stored whether or not an image follows, so the player can read and edit what would be sent.
    if (line) setFullMessageHistory((prev) => patchSceneTags(prev, turnId, line) ?? prev);
    return line;
  };

  /**
   * Draw one turn. `tags` skips the tag pass and renders that line verbatim — the path the editable tag
   * field under an image uses. Tag writes go through the turn-id apply-guard; the image write is guarded
   * by the run's abort signal, which rollback / regenerate / load fire before discarding the turn.
   */
  const runSceneImage = async (args: {
    turnId: string;
    narration: string;
    participants: string[];
    locationId?: string;
    playerInFrame?: boolean;
    tags?: string;
    /** Re-write the tag line and stop there — no image. The cheap loop for judging the tags themselves.
     *  Always re-derives: a re-roll that reused the cached guesses could only ever change the action layer,
     *  which on an untagged world is the minority of the line. Drawing keeps the cache, so a picture stays
     *  cheap and the place looks the same from turn to turn. */
    tagsOnly?: boolean;
    signal: AbortSignal;
  }): Promise<void> => {
    const { turnId, signal } = args;
    setSceneImageProgress(null);
    setSceneImagePreview(null);
    try {
      const line = (args.tags ?? "").trim() || await runSceneTags({ ...args, fresh: args.tagsOnly });
      if (signal.aborted) return;
      if (!line) throw new Error("Nothing to draw for this scene.");
      if (args.tagsOnly) return;
      if (args.tags) setFullMessageHistory((prev) => patchSceneTags(prev, turnId, line) ?? prev);

      setSceneImageJob("image");
      // The turn's number as the player counts them, for the file name.
      const turn = fullMessageHistory
        .filter((m) => m.role === "assistant")
        .findIndex((m) => parseTurnContent(m.content)?.turnId === turnId) + 1 || undefined;
      // A scene is landscape by definition; everything else about the request is the user's image preset,
      // shared with the editor's Generate dialog.
      const { provider, params, opts } = buildImageRequest(settings, {
        prompt: line,
        width: imageLandscapeWidth,
        height: imageLandscapeHeight,
        file: { world: worldOverview.name, subject: turn ? `turn-${turn}-scene` : fixedEnglish("scene"), turn },
      });
      const dataUrl = await generateImage(provider, params, {
        ...opts,
        signal,
        onProgress: (p) => {
          setSceneImageProgress(p.progress);
          // The live frame the local providers stream, so the picture is visibly forming.
          if (p.preview) setSceneImagePreview(p.preview);
        },
      });
      if (signal.aborted) return;
      setSceneImages((prev) => addSceneImage(prev, turnId, dataUrl));
    } catch (error) {
      if ((error as Error).name === "AbortError") return;
      if (args.tagsOnly) toastError(error, i18n.t(($) => $.play.gameView.scene.tagsFailed));
      else toastImageFailure(error, i18n.t(($) => $.play.gameView.scene.drawFailed));
      addSystemLogEntry(args.tagsOnly ? i18n.t(($) => $.play.gameView.log.sceneTagsFailed) : i18n.t(($) => $.play.gameView.log.sceneImageFailed));
    } finally {
      setSceneImageJob(null);
      setSceneImageProgress(null);
      setSceneImagePreview(null);
    }
  };

  // Hold the latest runner so the queued-click effect and the turn's auto path call a fresh closure.
  const runSceneImageRef = useRef(runSceneImage);
  runSceneImageRef.current = runSceneImage;

  /** Run the pipeline against `page` (default: the turn the player is looking at). `tagsOnly` stops after the tag line, which
   *  is the cheap loop for judging the tags. Queues behind an in-flight turn rather than competing with it. */
  const startSceneJob = ({ page = currentPage, ...opts }: { tags?: string; tagsOnly?: boolean; page?: number } = {}) => {
    if (imageGenDisabled || sceneImageJob) return;
    const index = pageAssistantIndex(page, messagesPerPage);
    const turn = parseTurnContent(fullMessageHistory[index]?.content ?? "");
    if (!turn?.turnId) {
      toast.info(i18n.t(($) => $.play.gameView.scene.noScene));
      return;
    }
    if (isWaitingForAI) {
      pendingSceneImageRef.current = { turnId: turn.turnId, ...opts };
      toast.info(opts?.tagsOnly ? i18n.t(($) => $.play.gameView.scene.tagsQueued) : i18n.t(($) => $.play.gameView.scene.drawQueued));
      return;
    }
    const controller = new AbortController();
    sceneImageAbortRef.current = controller;
    void runSceneImage({
      turnId: turn.turnId,
      narration: turn.narration ?? "",
      participants: turn.entities ?? [],
      locationId: turn.locationId,
      playerInFrame: turn.playerInFrame,
      ...opts,
      tags: sceneDrawTags(opts, turn.sceneTags),
      signal: controller.signal,
    });
  };
  const handleSceneImage = (tags?: string, page?: number) => startSceneJob({ tags, page });
  const handleSceneTags = (page?: number) => startSceneJob({ tagsOnly: true, page });

  /** Stop the render in flight; the provider interrupts its server where it can. */
  const cancelSceneImage = () => {
    pendingSceneImageRef.current = null;
    sceneImageAbortRef.current?.abort();
  };

  const handleDeleteSceneImage = (turnId: string, index: number) => {
    setSceneImages((prev) => removeSceneImage(prev, turnId, index));
  };

  // Replay a click that landed mid-turn, once the turn's requests are done (the VRAM rule).
  useEffect(() => {
    if (isWaitingForAI || sceneImageJob) return;
    const queued = pendingSceneImageRef.current;
    if (!queued) return;
    pendingSceneImageRef.current = null;
    const turn = fullMessageHistory.find(
      (m) => m.role === "assistant" && parseTurnContent(m.content)?.turnId === queued.turnId,
    );
    const parsed = turn ? parseTurnContent(turn.content) : null;
    if (!parsed) return; // the turn was rolled back while queued
    const controller = new AbortController();
    sceneImageAbortRef.current = controller;
    void runSceneImageRef.current({
      turnId: queued.turnId,
      narration: parsed.narration ?? "",
      participants: parsed.entities ?? [],
      locationId: parsed.locationId,
      playerInFrame: parsed.playerInFrame,
      tags: sceneDrawTags(queued, parsed.sceneTags),
      tagsOnly: queued.tagsOnly,
      signal: controller.signal,
    });
  }, [isWaitingForAI, sceneImageJob, fullMessageHistory]);

  // Hold the latest sendAiRequest so the background passes always call a fresh closure without
  // re-running its effect every render (sendAiRequest is rebuilt each render by design).
  const sendAiRequestRef = useRef(sendAiRequest);
  sendAiRequestRef.current = sendAiRequest;

  // The choices/stats requests for the standalone re-rolls (handleRegenerateChoices/Stats), built by the pass
  // records a live turn uses. Callers own the enable-guard and result handling. `quiet: false` keeps the
  // re-roll's own status label; the pass records quiet it under Concurrent Requests.
  const rerollMaterial = (ctx: TokenValues, action: string, narration: string): TurnMaterial => ({
    ...emptyTurnMaterial({ action, effectiveAction: action, turnId: "", baseCtx: ctx, destinations: [] }),
    ctx,
    narration,
  });
  const requestChoices = (
    ctx: TokenValues,
    sceneEntityTokens: TokenValues,
    action: string,
    narration: string,
    signal: AbortSignal,
  ): Promise<string> =>
    sendAiRequest({
      ...choicesPass.buildRequest(standalonePassInput(), { ...rerollMaterial(ctx, action, narration), sceneEntityTokens }),
      quiet: false,
      signal,
    });
  const requestStats = (
    ctx: TokenValues,
    snapshot: StatRequestSnapshot,
    action: string,
    narration: string,
    signal: AbortSignal,
  ): Promise<string> =>
    sendAiRequest({
      ...statUpdatesPass.buildRequest(standalonePassInput(), {
        ...rerollMaterial(ctx, action, narration), statRequest: snapshot, statItemNames: statItemNames(currentLocation),
      }),
      quiet: false,
      signal,
    });

  /** A stat request snapshot over the player's live `stats`, the played entities' live stats and the live stats
   *  of the `present` entities in `values`, marked for the text pass when its endpoint has refused the schema. */
  const statRequestFor = (stats: readonly PlayerStat[], present: readonly Entity[], values: EntityStatValues, statsOff = inPlay.offStats, resolve = resolvePH): StatRequestSnapshot => {
    const offOf = (ownerId: string) => statsOffFor(statsOff, ownerId);
    const playedOwners = personaStatOwners(
      playedEntities, values, (owned) => resolveStatNames(owned, resolve), offOf,
      (groups) => resolveStatGroupTexts(groups, resolve),
    );
    return createStatRequest(stats, {
      textPass: !schemaAccepted(resolveEndpointForKind("statUpdates").reasoning),
      placement: { groups: resolveStatGroupTexts(authoredStatGroups, resolve), authored: authoredStats },
      // Every played entity's stats are the Player Character's.
      persona: playedOwners.find((owner) => owner.id === persona?.entity.id),
      played: playedOwners.filter((owner) => owner.id !== persona?.entity.id),
      entities: statRequestOwners(
        present, values, personaRef, (owned) => resolveStatNames(owned, resolve), offOf,
        (groups) => resolveStatGroupTexts(groups, resolve),
      ),
      inSceneIds: present.map((entity) => entity.id),
      omit: statPassOmits(standalonePassInput(), worldCurrencies),
    });
  };
  /** The defined entities among a turn's participants, as the diary fan-out resolves them. */
  const presentEntitiesOf = (participants: readonly TurnPassSubject[]): Entity[] =>
    participants.flatMap((subject) => subject.entity ? [subject.entity] : []);

  // DEV-only: expose window.__baseline for the fork-local test harness (no-op in production builds).
  const debugTurnsRef = useRef(debugTurns);
  debugTurnsRef.current = debugTurns;
  // A real turn whose narration and choices stream from canned text: the turn's end runs as in play, so its
  // reveal, action row and choices can be watched without an endpoint. The narration is short enough that
  // the choices stream in view.
  // eslint-disable-next-line no-restricted-syntax -- a profile id, not text
  runTurnTestRef.current = (profileName = 'steady') => {
    const profile = REVEAL_TEST_PROFILES[profileName];
    if (!profile) {
      toast.info(i18n.t(($) => $.play.gameView.slashCommand.unknownProfile, { profiles: formatList(Object.keys(REVEAL_TEST_PROFILES), 'unit') }));
      return;
    }
    void sendGameAction(TURN_TEST_ACTION, {
      script: {
        narration: scriptedFetch(TURN_TEST_NARRATION, profile.schedule(TURN_TEST_NARRATION.length)),
        choices: scriptedFetch(TURN_TEST_CHOICES, REVEAL_TEST_PROFILES.steady.schedule(TURN_TEST_CHOICES.length)),
      },
    });
  };

  const sendGameActionRef = useRef(sendGameAction);
  sendGameActionRef.current = sendGameAction;
  const isGameStartedRef = useRef(isGameStarted);
  isGameStartedRef.current = isGameStarted;
  const historyRef = useRef(fullMessageHistory);
  historyRef.current = fullMessageHistory;
  useBaselineTestHook(debugTurnsRef, sendGameActionRef, abortControllerRef, isGameStartedRef, historyRef);

  // The Background Pass Queue runs the discover, digest, diary and milestone passes between turns. It lives
  // as long as the view: leaving the game disposes it, which cancels its running passes.
  const passSessionRef = useRef(0); // bumped on load and new game, so a pass from the old session applies nothing
  const currentLocationRef = useRef(currentLocation);
  currentLocationRef.current = currentLocation;
  const [passQueue, setPassQueue] = useState<BackgroundPassQueue | null>(null);
  useEffect(() => {
    const queue = createBackgroundPassQueue({
      send: (request) => sendAiRequestRef.current(request),
      digestRequest: (target) => buildDigestRequestRef.current(target),
      discoverRequest: (target) => buildDiscoverRequestRef.current({
        name: target.name, turnId: target.turnId, firstPassage: target.narration,
      }),
      describeItemRequest,
      describeItem: (target, description) => setRuntimeItems((prev) => withItemDescription(prev, target.runtimeItemId, description)),
      diaryRequest: (target) => buildDiaryRequestRef.current(target),
      milestoneRequest: (kept, fresh, attachTurnId) => buildMilestoneSelectRef.current(kept, fresh, attachTurnId),
      setHistory: setFullMessageHistory,
      setMilestoneSelection,
      addDiscovered: (target, description) => {
        const entity = materializeDiscoveredEntity(target.name, description);
        const locationId = target.locationId ?? currentLocationRef.current?.id;
        setDiscoveredEntities((prev) =>
          // One entity per character, variants included.
          prev.some((d) => sameCharacterName(d.entity.name, target.name))
            ? prev
            : [...prev, { entity, locationId, sourceTurnId: target.turnId }],
        );
      },
      session: () => passSessionRef.current,
    });
    setPassQueue(queue);
    return () => queue.dispose();
  }, [setFullMessageHistory, setMilestoneSelection, setDiscoveredEntities, setRuntimeItems]);
  const subscribePasses = useCallback(
    (listener: () => void) => passQueue?.subscribe(listener) ?? (() => {}),
    [passQueue],
  );
  const passesRunning = useSyncExternalStore(subscribePasses, () => passQueue?.running() ?? NO_PASSES);

  // A running turn streams its narration into history sentence by sentence; the queue is busy then, so it
  // reads the history as the turn found it and re-derives once the turn ends.
  const settledHistoryRef = useRef(fullMessageHistory);
  if (!isWaitingForAI) settledHistoryRef.current = fullMessageHistory;
  const settledHistory = settledHistoryRef.current;
  useEffect(() => {
    passQueue?.update({
      history: settledHistory,
      effectiveTurns: parseEffectiveTurns(settledHistory),
      milestoneSelection,
      memoryPins,
      busy: isWaitingForAI || sceneImageJob !== null,
      concurrent: concurrentTurnRequests,
      memoryDigests,
      describeCharacters,
      // Diaries are read only by the staged character pass.
      characterDiaries: characterDiaries && thinkingMode === "staged",
      entityNames: allEntities.map((e) => e.name),
      suppressedNames: suppressedCharacterNames,
      runtimeItems,
      readingNames,
      memoryNarration,
      textEdits: turnTextEdits,
    });
  }, [passQueue, settledHistory, parseEffectiveTurns, milestoneSelection, memoryPins, isWaitingForAI, sceneImageJob, concurrentTurnRequests, memoryDigests, describeCharacters, characterDiaries, thinkingMode, allEntities, suppressedCharacterNames, runtimeItems, readingNames, memoryNarration, turnTextEdits]);

  const fullMessageHistoryRef = useRef(fullMessageHistory);
  fullMessageHistoryRef.current = fullMessageHistory;

  // Scripts ask the player through the inline prompt line while the game is mounted.
  useScriptPromptListener(scriptPrompts);
  // DEV dev-router: `#dev?modal=scriptPrompt&tab=<sample>` fires one canned prompt once a turn is on screen, as a
  // switch script between turns would. A fixture boots a fresh game, then loads its save, so the sample waits.
  const firedPromptSample = useRef<string | null>(null);
  useEffect(() => {
    if (!import.meta.env.DEV || devRoute?.modal !== 'scriptPrompt') return;
    const sample = devRoute.tab;
    if (!isScriptPromptSample(sample) || firedPromptSample.current === sample) return;
    if (isWaitingForAI || !latestTurnId(fullMessageHistory)) return;
    const timer = setTimeout(() => {
      firedPromptSample.current = sample;
      playPrompts('switch').prompt(SCRIPT_PROMPT_SAMPLES[sample]).then(
        (answer) => console.info('[scriptPrompt]', sample, answer),
        () => console.info('[scriptPrompt]', sample, 'canceled'),
      );
    }, 1000);
    return () => clearTimeout(timer);
  }, [devRoute?.modal, devRoute?.tab, isWaitingForAI, fullMessageHistory, playPrompts]);

  // Regenerate one memory on demand (Memory Manager): re-run the digest prompt on that turn and resolve to the
  // new text. The window previews it; Keep writes it to the text edit layer. Silent, like every other digest
  // request. It is a foreground queue job: it waits for running passes, holds the queue, and `signal` cancels it.
  // Returns null when the turn has nothing to summarize or the call fails, and undefined when canceled.
  const regenerateMemory = useCallback(async (turnId: string, signal: AbortSignal): Promise<string | null | undefined> => {
    if (!passQueue) return null;
    try {
      const run = await passQueue.runForeground(async (queueSignal): Promise<string | null> => {
        // Read at start: a pass that ran first may have written this turn's digest.
        const target = digestTarget(fullMessageHistoryRef.current, turnId);
        if (!target) return null;
        const digest = await sendAiRequestRef.current({ ...buildDigestRequestRef.current(target), signal: queueSignal });
        const trimmed = (digest ?? "").trim();
        if (!trimmed || queueSignal.aborted || !mounted.current) return null;
        // The fresh digest replaces the AI's text only; the turn's `memories.append` lines still follow it.
        const codeMemory = parsedTurnById(fullMessageHistoryRef.current, turnId)?.codeMemory;
        return turnMemory({ summary: trimmed, codeMemory }) ?? trimmed;
      }, signal);
      return run ? run.value : undefined;
    } catch {
      return null;
    }
  }, [passQueue, mounted]);

  // Regenerate one diary entry on demand (Memories): the background diary pass's request for that turn and name,
  // run as a foreground queue job like `regenerateMemory`. Resolves the new entry, null on failure, undefined when canceled.
  const memoryNarrationRef = useRef(memoryNarration);
  memoryNarrationRef.current = memoryNarration;
  const regenerateDiary = useCallback(async (turnId: string, name: string, signal: AbortSignal): Promise<string | null | undefined> => {
    if (!passQueue) return null;
    try {
      const run = await passQueue.runForeground(async (queueSignal): Promise<string | null> => {
        const input = diaryPassInput(fullMessageHistoryRef.current, turnId, name, memoryNarrationRef.current);
        if (!input) return null;
        const reply = await sendAiRequestRef.current({ ...buildDiaryRequestRef.current(input.target), signal: queueSignal });
        const entry = input.scrub(reply ?? "").trim();
        if (!entry || queueSignal.aborted || !mounted.current) return null;
        return entry;
      }, signal);
      return run ? run.value : undefined;
    } catch {
      return null;
    }
  }, [passQueue, mounted]);

  // Embedding drainer: keep a vector on hand for everything the semantic features and the recall Tool score —
  // turn digests, diary entries and dictionary entries — so scoring is a sync lookup.
  // Cache-first (IndexedDB, hash-keyed so save/world switches just repopulate), then batch-embeds the
  // rest in the worker. Runs off the LLM path entirely — it only serializes against itself. Until an
  // item is covered it simply can't score (band: the newest go in; lore: entry can't fire).
  useEffect(() => {
    if (!(needsModel || recallSearches) || embedDrainingRef.current) return;
    if (!isEmbeddingModelReady()) {
      if (!needsModel) return; // the recall Tool opens the model itself, and only from the cache
      // A session that starts with a toggle already on re-opens the model from the browser cache
      // (or retries a failed first download) in the background, once. No row of Settings shows that download.
      if (!embedModelKickedRef.current) {
        embedModelKickedRef.current = true;
        loadEmbeddingModel('game').catch(() => {}); // failure keeps everything fail-open
      }
      return;
    }
    const wanted = new Map<string, string>(); // vector key → text to embed
    if (indexesMemories) {
      for (const { summary } of parseEffectiveTurns(fullMessageHistory)) {
        const d = summary?.trim();
        if (d) wanted.set(vectorKey(d), d);
      }
    }
    if (indexesDiaries) {
      for (const m of fullMessageHistory) {
        if (m.role !== "assistant") continue;
        const parsed = parseTurnContent(m.content);
        if (!parsed) continue;
        for (const text of Object.values(turnDiaries(parsed, turnTextEdits))) {
          const t = text?.trim();
          if (t && t.toLowerCase() !== "nothing notable") wanted.set(vectorKey(t), t);
        }
      }
    }
    if (indexesLore) {
      for (const entry of dictionary) {
        if (entry.enabled === false || entry.constant) continue;
        wanted.set(entryVectorKey(entry), entryEmbedText(entry));
      }
    }
    if ([...wanted.keys()].every((k) => embedVectorsRef.current.has(k))) return;

    embedDrainingRef.current = true;
    (async () => {
      try {
        // Nothing re-triggers this effect when a batch lands (unlike the background passes, it never touches
        // history), so a first-enable backfill must finish in one pass.
        await fillVectors(wanted, embedVectorsRef.current);
        // A clean drain looks again, so an item wanted while it ran is queued now (Q28).
        if (mounted.current) setEmbedDrains((n) => n + 1);
      } catch {
        // Non-fatal: uncovered items stay fail-open; retried on a later history/dictionary change.
      } finally {
        embedDrainingRef.current = false;
      }
    })();
  }, [needsModel, recallSearches, indexesMemories, indexesDiaries, indexesLore, fullMessageHistory, parseEffectiveTurns, turnTextEdits, dictionary, embedDrains, embeddingModelReady]);

  // --- Discovered-character description: player edit + regenerate -----------------------------------
  // A discovered character's description is minted from the single passage that introduced them, so it
  // ages badly (and a bad first roll has no recovery). These two write through to `discoveredEntities`,
  // which is per-save state — the authored world is never touched.

  /** Overwrite a discovered character's stored description. */
  const updateDiscoveredDescription = useCallback((entityId: string, text: string) => {
    const next = text.trim();
    if (!next) return;
    setDiscoveredEntities((prev) => prev.map((d) =>
      d.entity.id === entityId ? { ...d, entity: { ...d.entity, aiDescription: next } } : d,
    ));
  }, [setDiscoveredEntities]);

  /** A regeneration waits behind the turn, a scene render and running passes, so it never contends with
   *  them for a single local GPU. */
  const regenWaiting = useSyncExternalStore(subscribePasses, () => passQueue?.waiting() ?? false);

  /**
   * Rewrite a discovered character's description from everything the story has shown of them since.
   * The supplemental context comes from exactly one source: the closest memories when the model is on the
   * device, else the one the memory settings pick; see lib/discoveredRegen. A foreground queue job: `signal`
   * cancels it while it waits or runs.
   * Resolves to the new text, null when nothing usable came back, or undefined when canceled.
   */
  const discoveredDescriptionJob = useCallback(async (entity: Entity, signal: AbortSignal): Promise<string | null> => {
    const record = discoveredEntities.find((d) => d.entity.id === entity.id);
    const name = entity.name;
    const fallback = selectRegenFallback({ characterDiaries, memoryDigests });
    // Read at start: a pass that ran first may have written the digests and diaries this reads.
    const history = fullMessageHistoryRef.current;
    const appearances = collectAppearances(history, name, record?.sourceTurnId, turnTextEditsRef.current);

    // The closest memories rank against who the character is now.
    const queryVec = await embedForRewrite({
      query: `${name}. ${entity.aiDescription ?? ''}`.trim(),
      texts: appearances.flatMap(({ summary }) => summary ?? []),
      vectors: embedVectorsRef.current,
      signal,
    });
    if (signal.aborted) return null;

    const context = buildRegenContext({
      history,
      appearances,
      sourceTurnId: record?.sourceTurnId,
      fallback,
      diaryEntries: fallback === 'diary' ? collectCharacterDiary(history, name, -1, turnTextEditsRef.current) : undefined,
      semantic: queryVec && { queryVec, vectorsByKey: embedVectorsRef.current },
    });

    const response = await sendAiRequestRef.current({
      ...buildDiscoverRequestRef.current({
        name,
        turnId: record?.sourceTurnId,
        firstPassage: context.firstPassage,
        laterMaterial: context.supplemental,
      }),
      signal,
    });
    if (signal.aborted) return null;
    return cleanDiscoveredDescription(response ?? "", name) || null;
  }, [discoveredEntities, characterDiaries, memoryDigests]);

  const regenerateDiscoveredDescription = useCallback(
    async (entity: Entity, signal: AbortSignal): Promise<string | null | undefined> => {
      if (!passQueue) return null;
      const run = await passQueue.runForeground((queueSignal) => discoveredDescriptionJob(entity, queueSignal), signal);
      return run ? run.value : undefined;
    },
    [passQueue, discoveredDescriptionJob],
  );

  // An empty action box sends when Since Last Turn tells the AI something: Pages only, thinking off (Q11, Q32).
  const sendsEmpty = tellsActionList && listCounts(actionList).shown > 0;
  const handleSendAction = () => {
    const input = playerInput.trim();
    // A scene render holds the turn as well as the input: the model and the image server share one card.
    if ((!input && !sendsEmpty) || isWaitingForAI || sceneImageJob) return;
    if (input.startsWith("/")) {
      runSlashCommand(input);
      setPlayerInput("");
      return;
    }
    sendGameAction(input, { attachments: pendingAttachments });
  };

  // Enter submits; Shift+Enter inserts a newline (the action box is a multi-line textarea).
  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey && !isWaitingForAI && !sceneImageJob) {
      e.preventDefault();
      handleSendAction();
    }
  };

  // The banner naming what the player's last switch or persona change turned off. Session-only.
  const [traitCascade, setTraitCascade] = useState<TraitCascade | null>(null);
  const traitName = useCallback((trait: Trait) => resolveTraitText(trait, trait.name), [resolveTraitText]);
  /** Item grants, item effects, trait gates and equip requirements settled together over `state` (Q48, Q123).
   *  The same state, and no `items`, when nothing moves. */
  const settleWorldOf = useCallback(
    // Every world entity, so a `you` owner finds the Custom Persona, which is never in the cast.
    (world: TraitWorld, nameOf: (trait: Trait) => string = traitName, previousPersona?: PersonaRef) => ({
      items: worldItems, effects: worldEffects, traits: world, entities: traitEntities, nameOf, resolve: resolvePH, bodies: inventoryWorld,
      ...(previousPersona && { previousPersona }),
    }),
    [worldItems, worldEffects, traitEntities, traitName, resolvePH, inventoryWorld],
  );
  // The turn's settle runs after the clock advances, so this is where timed effects end (Q40).
  const settleWithItems = useCallback((state: TraitRuntimeState, world: TraitWorld, nameOf: (trait: Trait) => string, previousPersona?: PersonaRef, instances: readonly ItemInstance[] = itemInstances): GatedTraitResult => (
    settleTraitsWithItems(state, { instances, runtimeItems, ledger: itemEffects, modifiers: modifierCopies, now: effectTimeRef.current ?? gameTime, bodies }, settleWorldOf(world, nameOf, previousPersona))
  ), [itemInstances, runtimeItems, itemEffects, modifierCopies, gameTime, bodies, settleWorldOf]);
  const commitSettledItems = useCallback((result: GatedTraitResult) => {
    if (!result.items) return;
    liveItemsRef.current = heldItemsOf(result.items);
    if (result.items.instances !== itemInstances) setItemInstances([...result.items.instances]);
    setItemEffects(result.items.ledger);
    setModifierCopies(result.items.modifiers);
    setBodies(result.items.bodies);
  }, [itemInstances, setItemInstances, setItemEffects, setModifierCopies, setBodies]);
  /** Commits a trait and item settle with its banner; hands back the item events it settled, which the caller fires. */
  const commitGatedTraits = useCallback(
    (result: GatedTraitResult, because: CascadeReason): readonly ItemScriptEvent[] => {
      if (result.state !== traitState) commitTraitState(result.state);
      commitSettledItems(result);
      for (const line of [...result.log, ...(result.items?.bodyLog ?? [])]) addLogEntry(line);
      announceCallouts(result.items?.changes ?? []);
      setTraitCascade(result.cascadeNames.length ? { off: result.cascadeNames, because } : null);
      return result.items?.events ?? [];
    },
    [traitState, commitTraitState, commitSettledItems, addLogEntry, announceCallouts],
  );
  // The load settle fires no item script and writes no Body line; what Bodies took off is one diagnostic (Q42).
  const commitLoadSettle = useCallback(
    (result: GatedTraitResult) => {
      const n = result.items?.bodyUnequipped ?? 0;
      commitGatedTraits(result.items ? { ...result, items: { ...result.items, bodyLog: [], events: [], changes: [] } } : result, { kind: 'worldChange' });
      if (n) addSystemLogEntry(i18n.t(($) => $.play.gameView.log.unequippedNoFit, { count: n }));
    },
    [commitGatedTraits, addSystemLogEntry],
  );
  const settleHistory = useMemo(() => ({ states: gameStates, commit: setGameStates }), [gameStates, setGameStates]);
  useSettleOnSaveLoad(saveLoads, !personaPending, traitState, gatedWorld, traitName, commitLoadSettle, settleHistory, settleWithItems, recordOwned);
  useSeedAvatarOnSaveLoad(saveLoads, !personaPending, persona);
  // A load places the cast under the gates of the state before it; place it again under the loaded state's (Q52).
  const placedLoads = useRef(saveLoads);
  useEffect(() => {
    if (saveLoads === placedLoads.current) return;
    placedLoads.current = saveLoads;
    if (authoredLocations.every((l) => inPlay.isLocationOn(l.id))) return;
    placeCast(positionWorldAt(storyNow, currentLocation?.id));
  }, [saveLoads, authoredLocations, inPlay, placeCast, positionWorldAt, storyNow, currentLocation]);
  // The per-turn settle writes log lines and leaves the banner alone, as a stat-code switch does (Q26).
  const commitTurnSettle = useCallback(
    (result: GatedTraitResult, totals: ActionTotals) => {
      commitTraitState(result.state);
      commitSettledItems(result);
      for (const line of [...result.log, ...(result.items?.bodyLog ?? [])]) addLogEntry(line);
      announceCallouts(result.items?.changes ?? []);
      // The settle waits for these runs, so the turn's snapshot holds their writes.
      return runTurnSettleRuns(switchRunPort, result.items?.events ?? [], traitState, result.state, gatedWorld(), totals);
    },
    [commitTraitState, commitSettledItems, addLogEntry, switchRunPort, traitState, gatedWorld, announceCallouts],
  );
  // After the stat pass and stat code, so a lost requirement unequips this turn (Q123).
  const settleTurn = useTurnSettle(traitState, gatedWorld, traitName, commitTurnSettle, settleWithItems);

  // A library persona settles once its entity loads, so the settle and the run read it (Q15). `from` is the
  // world the traits still hold under.
  const [waitingPersona, setWaitingPersona] = useState<{ ref: PersonaRef; name: string | null; from: TraitWorld } | null>(null);
  // Script runs a panel action started and still going; a listed action and undo wait for them.
  const [panelRuns, setPanelRuns] = useState(0);
  const listBusy = panelRuns > 0 || waitingPersona !== null;
  const trackPanelRun = useCallback((run: Promise<unknown> | undefined) => {
    if (!run) return;
    setPanelRuns((n) => n + 1);
    void run.finally(() => { if (mounted.current) setPanelRuns((n) => n - 1); });
  }, [mounted]);
  /** Tracks each of `runs`; resolves when all have. */
  const trackPanelRuns = useCallback((...runs: (Promise<unknown> | undefined)[]) => {
    runs.forEach(trackPanelRun);
    return Promise.all(runs);
  }, [trackPanelRun]);
  const takeActionSnapshot = useCallback((): ActionSnapshot => ({ state: saveCurrentGameState(), persona: personaRef ?? null }), [saveCurrentGameState, personaRef]);
  /** Restores the state from before a listed action (Q6). What the player wrote by hand since stays (Q29). */
  const restoreActionSnapshot = useCallback(({ state, persona: ref }: ActionSnapshot) => {
    const live = saveCurrentGameState();
    const handWritten = handWrittenOf(live);
    const hides = hidesAfterUndo(live, state, snapshotBook(state), positionWorldAt(storyNow, state.locationId));
    if (!loadGameState(withStateHides({ ...state, ...handWritten }, hides), locations, { keepLiveHistory: true })) return;
    // Item script runs still in flight belong to the undone action.
    itemRunGenerationRef.current += 1;
    liveItemsRef.current = heldItemsOf({ instances: state.itemInstances ?? [], ledger: state.itemEffects ?? {}, modifiers: withoutTraitCopies(state.modifiers), bodies: state.bodies ?? {} });
    setTraitCascade(null);
    if (ref ? !(personaRef && samePersonaRef(ref, personaRef)) : personaRef) setPersonaRef(ref ?? undefined);
  }, [saveCurrentGameState, loadGameState, locations, personaRef, setPersonaRef, positionWorldAt, storyNow]);
  /** Undoes the newest entry when `facts` exactly reverses it (Q17). True when it did. */
  const reverseListedAction = useCallback((facts: ListedActionFacts) => {
    const reversal = reversalOf(actionList, facts);
    if (!reversal) return false;
    setActionList(reversal.list);
    restoreActionSnapshot(reversal.restore);
    return true;
  }, [actionList, setActionList, restoreActionSnapshot]);
  const addListedAction = useCallback((facts: ListedActionFacts, snapshot: ActionSnapshot) => {
    setActionList((list) => addAction(list, facts, snapshot, randomUUID()));
  }, [setActionList]);
  const panelActions = useMemo<PanelActionList>(
    () => ({ reverse: reverseListedAction, snapshot: takeActionSnapshot, add: addListedAction }),
    [reverseListedAction, takeActionSnapshot, addListedAction],
  );
  const undoNewestAction = useCallback(() => {
    const undo = undoNewest(actionList);
    if (!undo) return;
    setActionList(undo.list);
    restoreActionSnapshot(undo.restore);
    const { facts } = actionList[actionList.length - 1];
    if (facts.kind === 'stat') revertManualStatEditPage(facts.owner?.id ?? null, facts.stat.id, facts.from);
    if (facts.kind === 'edit') setItemRedos((now) => withUndoneEdit(now, facts));
  }, [actionList, setActionList, setItemRedos, restoreActionSnapshot, revertManualStatEditPage]);

  /** The start of the newest list entry when it is a clock edit, which the next edit merges into. */
  const mergedClockFrom = mergingClockFrom(actionList);
  /** Lands a clock edit from `from` to `to` over the live game. */
  const landClockAt = (from: number, to: number, play?: AbortSignal) => landClockEdit({
    from, to, calendar, thresholdStats: playedSideFor(globalStats, entityStats, resolveEntityText), location: currentLocation ?? null, book: currentBook(),
  }, turnLandingPort(() => [], runtimeItems, undefined, play));
  /** Moves the story clock to `target` at once, forward or back, and lists the edit (Q4, Q5, Q6). */
  const setClockTo = (target: number) => {
    if (isWaitingForAI || isViewingPast || listBusy) return;
    const from = gameTime;
    const to = clampClockEdit(target, from, mergedClockFrom);
    if (sameStoryMinute(from, to, calendar)) return;
    // Back to the merged entry's starting minute: restore its first snapshot instead of landing (Q13).
    if (reverseListedAction({ kind: 'clock', from, to })) return;
    const snapshot = takeActionSnapshot();
    trackPanelRun(landClockAt(from, to));
    addListedAction({ kind: 'clock', from, to }, snapshot);
  };
  /** Switches a trait and settles. The runs it started; null when the switch changes nothing. */
  const switchTraitNow = useCallback((traitId: string, enabled: boolean, ownerId: OwnerId, name: string) => {
    const world = gatedWorld();
    const switched = switchPlayerTrait(traitState, traitId, enabled, world, traitName, ownerId);
    if (!switched) return null;
    const items = settleWithItems(switched.state, world, traitName);
    const result = {
      ...items, log: [...switched.log, ...items.log], cascade: [...switched.cascade, ...items.cascade],
      cascadeNames: [...switched.cascadeNames, ...items.cascadeNames],
    };
    const totals = startActionTotals();
    return trackPanelRuns(
      runCommittedEvents(switchRunPort, commitGatedTraits(result, { kind: 'name', name }), totals),
      fireSwitchScripts(traitState, result.state, world, totals, { toggled: { traitId, enabled, ownerId } }),
    );
  }, [traitState, gatedWorld, traitName, commitGatedTraits, fireSwitchScripts, settleWithItems, startActionTotals, trackPanelRuns, switchRunPort]);

  /**
   * Switch a trait on or off mid-play, acquiring it first if the player doesn't have it yet. Every trait the
   * author marked switchable is available whenever its gate holds; everything the trait does beyond its stat changes (AI
   * text, stat availability, placeholder pins) is derived from the active set and simply follows. An acquired
   * trait freezes the world's stat changes as they stand right now, authored and chips intact, as seeding does.
   */
  const toggleTrait = useCallback(
    (traitId: string, enabled: boolean, ownerId: OwnerId, ownerName: string | null = null) => {
      if (isWaitingForAI || listBusy) return;
      const world = gatedWorld();
      const name = traitNameIn(world, traitId, traitName, ownerId) ?? traitId;
      const facts: ListedActionFacts = {
        kind: 'trait', trait: { id: traitId, name }, owner: ownerId === null ? null : { id: ownerId, name: ownerName ?? ownerId }, enabled,
      };
      if (reverseListedAction(facts)) return;
      const snapshot = takeActionSnapshot();
      if (switchTraitNow(traitId, enabled, ownerId, name)) addListedAction(facts, snapshot);
    },
    [isWaitingForAI, listBusy, gatedWorld, traitName, switchTraitNow, reverseListedAction, takeActionSnapshot, addListedAction],
  );

  /** Sets an Option and settles the gates on it at once, as after a trait toggle (Q41). The runs it started. */
  const setOptionNow = useCallback((option: ValuedWorldOption, value: WorldOptionValueOf) => {
    const values = { ...worldOptionValues, [option.id]: value };
    setWorldOptionValues(values);
    const world = { ...gatedWorld(), optionValues: values };
    const result = settleWithItems(traitState, world, traitName);
    const totals = startActionTotals();
    return trackPanelRuns(
      runCommittedEvents(switchRunPort, commitGatedTraits(result, { kind: 'name', name: option.name }), totals),
      fireSwitchScripts(traitState, result.state, world, totals),
    );
  }, [
    worldOptionValues, traitState, gatedWorld, traitName, settleWithItems, commitGatedTraits, fireSwitchScripts, switchRunPort,
    startActionTotals, trackPanelRuns, setWorldOptionValues,
  ]);

  /** Set a mid-game World Option between turns. It applies at once and lists as a hidden action (Q41, Q42). */
  const changeWorldOption = useCallback((option: ValuedWorldOption, value: WorldOptionValueOf) => {
    if (isWaitingForAI || listBusy) return;
    const from = optionValue(option, worldOptionValues);
    if (from === value) return;
    const facts: ListedActionFacts = {
      kind: 'option', option: { id: option.id, name: option.name }, from: optionValueRef(option, from), to: optionValueRef(option, value),
    };
    const snapshot = takeActionSnapshot();
    void setOptionNow(option, value);
    addListedAction(facts, snapshot);
  }, [isWaitingForAI, listBusy, worldOptionValues, setOptionNow, addListedAction, takeActionSnapshot]);

  const applyScriptOps = useCallback(
    (instances: readonly ItemInstance[], ops: readonly InventoryOp[], over?: TraitRuntimeState, replay?: Pick<QuietReplay, "items" | "optionValues">, baseWrites?: Record<string, BodyPick>) =>
      applyScriptInventoryOps({
        world: inventoryWorld, items: worldItems, effects: worldEffects, persona: personaRef, gameTime, gatedWorld, settleWorldOf,
        liveTraits: () => liveTraitStateRef.current, liveItems: () => liveItemsRef.current, liveRuntimeItems: () => liveRuntimeItemsRef.current,
      }, instances, ops, over, replay, baseWrites),
    [inventoryWorld, personaRef, gameTime, settleWorldOf, gatedWorld, worldItems, worldEffects],
  );
  // A run's inventory step reads this at each write: the latest render's world.
  inventoryReadsRef.current = {
    traits, world: inventoryWorld, items: worldItems, effects: worldEffects, persona: personaRef, gameTime, gatedWorld, settleWorldOf,
    liveTraits: () => liveTraitStateRef.current, liveItems: () => liveItemsRef.current, liveRuntimeItems: () => liveRuntimeItemsRef.current,
    effectTime: () => effectTimeRef.current,
  };

  /** `instances` settled over `live` and committed, `previous` naming the items whose grants leave. The between-turns
   *  mode fires the switch scripts the commit settled. */
  const commitItemInstances = useCallback(
    (instances: readonly ItemInstance[], previous: readonly ItemInstance[], lines: readonly string[], itemUses: readonly ItemUse[], live: TraitRuntimeState = liveTraitStateRef.current, baseWrites?: Record<string, BodyPick>, chainOff?: readonly ItemInstance[], effectWrites?: readonly EffectCodeWrite[]): ItemCommit => {
      const world = gatedWorld();
      const settled = settleInventory(
        {
          instances, runtimeItems: liveRuntimeItemsRef.current, previous, traits: live, ledger: liveItemsRef.current.effects, modifiers: liveItemsRef.current.modifierCopies, itemUses, now: effectTimeRef.current ?? gameTime, bodies: liveItemsRef.current.bodies,
          ...(baseWrites && { baseWrites }), ...(chainOff && { chainOff }), ...(effectWrites && { effectWrites }),
        },
        settleWorldOf(world),
      );
      liveItemsRef.current = heldItemsOf(settled);
      if (settled.traits !== live) commitTraitState(settled.traits);
      setItemInstances([...settled.instances]);
      setItemEffects(settled.ledger);
      setModifierCopies(settled.modifiers);
      setBodies(settled.bodies);
      for (const line of [...lines, ...settled.log, ...settled.bodyLog]) addLogEntry(line);
      announceCallouts(settled.changes);
      setTraitCascade(settled.cascadeNames.length ? { off: settled.cascadeNames, because: { kind: 'itemChange' } } : null);
      return { events: settled.events, from: live, to: settled.traits, world };
    },
    [gatedWorld, gameTime, settleWorldOf, commitTraitState, setItemInstances, setItemEffects, setModifierCopies, setBodies, addLogEntry, announceCallouts],
  );

  /** The live Item Instances and traits settled with the base Bodies a script wrote; null when nothing moved. */
  const settleLive = useCallback((baseWrites?: Record<string, BodyPick>) => {
    const live = liveTraitStateRef.current;
    const held = liveItemsRef.current;
    const world = gatedWorld();
    const settled = settleInventory(
      { instances: held.instances, runtimeItems: liveRuntimeItemsRef.current, traits: live, ledger: held.effects, modifiers: held.modifierCopies, now: effectTimeRef.current ?? gameTime, bodies: held.bodies, ...(baseWrites && { baseWrites }) },
      settleWorldOf(world),
    );
    const moved = settled.instances !== held.instances || JSON.stringify(settled.ledger) !== JSON.stringify(held.effects ?? {})
      || JSON.stringify(settled.modifiers) !== JSON.stringify(held.modifierCopies ?? {}) || JSON.stringify(settled.bodies) !== JSON.stringify(held.bodies) || settled.bodyLog.length > 0;
    if (settled.traits === live && !moved) return null;
    const result: GatedTraitResult = {
      state: settled.traits, log: settled.log, cascade: settled.cascade, cascadeNames: settled.cascadeNames,
      items: {
        instances: settled.instances, ledger: settled.ledger, modifiers: settled.modifiers, bodies: settled.bodies, bodyLog: settled.bodyLog,
        bodyUnequipped: settled.bodyUnequipped, events: settled.events, changes: settled.changes,
      },
    };
    return { result, from: live, world };
  }, [gatedWorld, gameTime, settleWorldOf]);

  // What item and Effect runs between turns read and commit through, this render's.
  const betweenTurnsPort = useMemo<BetweenTurnsPort>(() => ({
    ...switchRunPort,
    readItems: () => liveItemsRef.current,
    items: worldItems,
    effects: worldEffects,
    holderOf: (holderId) => {
      const played = holderId === 'you' || (!!personaRef && playedEntityIds(personaRef, traitEntities).includes(holderId));
      return played ? { kind: 'you' } : { kind: 'entity', id: holderId };
    },
    resolvePH,
    latestGatedWorld: () => gatedWorldRef.current(),
    itemRunGeneration: () => itemRunGenerationRef.current,
    awaitLandedWrites,
    applyScriptOps: (instances, ops, over, baseWrites) => applyScriptOps(instances, ops, over, undefined, baseWrites),
    commitItemInstances,
    commitGatedTraits,
    settleLive,
  }), [switchRunPort, worldItems, worldEffects, personaRef, traitEntities, resolvePH, awaitLandedWrites, applyScriptOps, commitItemInstances, commitGatedTraits, settleLive]);
  betweenTurnsPortRef.current = betweenTurnsPort;

  /** A panel write's equip check and settle over the live state; the settle fires the switch scripts and the
   *  item scripts run against the committed state. */
  const inventorySettle = useMemo<InventoryPanelSettle>(() => {
    const world = gatedWorld();
    const settleWorld = settleWorldOf(world);
    return {
      requirement: equipRequirement({ traits: traitState, ledger: itemEffects, modifiers: modifierCopies, now: gameTime }, settleWorld),
      modifierPicks: bodyPicks,
      basePicks: bodies.base,
      actions: panelActions,
      commit: (instances, previous, lines, itemUses, events) => {
        trackPanelRun(runPanelCommit(betweenTurnsPort, startActionTotals(), events, instances, previous, lines, itemUses));
      },
      busy: listBusy,
    };
  }, [gatedWorld, settleWorldOf, traitState, itemEffects, modifierCopies, gameTime, betweenTurnsPort, bodyPicks, startActionTotals, panelActions, listBusy, trackPanelRun]);

  /** The present items whose stat effects the game applies, which the stat request names (Q53). */
  const statItemNames = (location: GameLocation | null): string[] =>
    statEffectItems(itemInstances, worldItems, { locationId: location?.id, entityIds: liveScene(location, null).presentIds })
      .map((item) => resolvePH(item.name));

  /** The trait state the turn's stat commit starts from: `base`'s fields over the live state. */
  const traitStateOver = (base: TurnCodeState | null): TraitRuntimeState => codeStateOver(base, liveTraitStateRef.current, traits);

  /** Q62: the owners at `location` after the turn's moves (live positions when none are given), and who the
   *  turn discovered. */
  const inventoryOwnersAt = (
    location: GameLocation | null,
    discovered: readonly InventoryOwner[],
    standings?: Standings,
  ): InventoryOwner[] => inventoryOwnersIn(liveScene(location, null), location, discovered, standings);

  /**
   * The Inventory pass's operations through the validator and the inventory settle, with nothing committed. `owners`
   * are the entities present (Q62); `from` holds what it applies over, under `world`'s gates. A re-roll's payments read
   * the turn's Stat Enabled `gates` (Q40), and the live ones when absent. `moved` is what the pass left, null when nothing moved. Answers null with no operations.
   */
  const inventoryPassOver = (
    ops: readonly InventoryPassOp[],
    location: GameLocation | null,
    owners: readonly InventoryOwner[],
    base: TurnCodeState | null,
    from: InventoryPassFrom,
    world: TraitWorld = gatedWorld(),
    told: readonly ToldAction[] = [],
    gates?: TurnStatGates,
    story?: TurnStory,
  ) => {
    if (!ops.length) return null;
    const traitsBefore = traitStateOver(base);
    const settleWorld = settleWorldOf(world);
    const entityStatsBefore = traitsBefore.entityStats ?? {};
    const entityStatsOff = gates ? (ownerId: string) => statsOffFor(gates.sent, ownerId) : entityStatsOffIn();
    const enabledOf = (ownerId: string | null, stats: readonly PlayerStat[]) => {
      if (ownerId !== null) return activeStatEnabled(stats, entityStatsOff(ownerId));
      return gates ? activeStatEnabled(stats, gates.player) : statEnabledRef.current;
    };
    const result = applyInventoryPass(from.instances, ops, {
      items: worldItems, runtimeItems: from.runtimeItems, playerNames: [...new Set([...playerNames, ...playedNames(playedEntities)])],
      // Rebuilt live from the ids, so a re-roll's stored owners match by Alias too (Q18).
      owners: passOwners(owners, allEntities, strangerAliasesRef.current),
      location: location && { id: location.id, name: location.name }, resolve: resolvePH, told, story,
      money: {
        currencies: worldCurrencies, placements: worldPlacements,
        stats: { globalStats: traitsBefore.stats, entityStats: entityStatsBefore },
        playedIds: playedEntities.map((entity) => entity.id),
        statsOn: (ownerId, stats) => enabledStats([...stats], enabledOf(ownerId, stats)),
      },
    }, {
      // The Bodies it applies over: a script can have written one since the render.
      world: { ...inventoryWorld, modifierPicks: bodyPicksInPlay(from.bodies, traitsBefore, world, { items: worldItems, effects: worldEffects }), basePicks: from.bodies.base },
      newId: randomUUID, persona: personaRef,
      requirement: equipRequirement({ traits: traitsBefore, ledger: from.effects, modifiers: from.modifierCopies, now: gameTime }, settleWorld),
    });
    const paid = !!result.stats && (result.stats.globalStats !== traitsBefore.stats || result.stats.entityStats !== entityStatsBefore);
    if (!paid && sameInstances(result.instances, from.instances)) return { result, moved: null };
    const traitsPaid = paid && result.stats
      ? { ...traitsBefore, stats: [...result.stats.globalStats], entityStats: result.stats.entityStats } : traitsBefore;
    const settled = settleInventory(
      { instances: result.instances, runtimeItems: result.runtimeItems, previous: from.instances, traits: traitsPaid, ledger: from.effects, modifiers: from.modifierCopies, itemUses: result.itemUses, now: effectTimeRef.current ?? gameTime, bodies: from.bodies },
      settleWorld,
    );
    return { result, moved: { traitsBefore, traitsPaid, settled, state: codeStateOf(settled.traits, base ?? liveCodeStateRef.current), world } };
  };

  /**
   * The Inventory pass committed before the stat deltas (Q53). `landed` holds the state the stat commit then starts
   * from and the item events the caller fires once the turn settles, and is null when nothing moved. `kept` holds
   * the operations left after the `told` guard (Q50) and the check of prices against `story`.
   */
  const landInventoryPass = (
    ops: readonly InventoryPassOp[],
    location: GameLocation | null,
    owners: readonly InventoryOwner[],
    base: TurnCodeState | null,
    from: InventoryPassFrom,
    totals: ActionTotals,
    told: readonly ToldAction[] = [],
    gates?: TurnStatGates,
    story?: TurnStory,
  ): { kept: InventoryPassOp[]; landed: { state: TurnCodeState; events: ItemScriptEvent[] } | null } => {
    const pass = inventoryPassOver(ops, location, owners, base, from, gatedWorld(), told, gates, story);
    if (!pass) return { kept: [], landed: null };
    const { result, moved } = pass;
    for (const line of result.diagnostics) addSystemLogEntry(line);
    if (result.runtimeItems.length !== from.runtimeItems.length) {
      liveRuntimeItemsRef.current = result.runtimeItems;
      setRuntimeItems(result.runtimeItems);
    }
    if (!moved) return { kept: result.ops, landed: null };
    const { traitsBefore, traitsPaid, settled, state, world } = moved;
    // A paid stat joins the turn's held bar deltas, as the runs before the AI do.
    const paidDeltas = appliedStatDeltas(resolveStatNames(traitsBefore.stats, resolvePH), resolveStatNames(traitsPaid.stats, resolvePH));
    addStatDeltas(null, paidDeltas);
    beforeBoxDeltasRef.current = sumDeltas(beforeBoxDeltasRef.current, paidDeltas);
    commitTraitState(settled.traits);
    // The turn's later script writes apply over these Item Instances, before React renders them.
    liveItemsRef.current = heldItemsOf(settled);
    setItemInstances([...settled.instances]);
    setItemEffects(settled.ledger);
    setModifierCopies(settled.modifiers);
    setBodies(settled.bodies);
    for (const line of [...settled.log, ...settled.bodyLog]) addLogEntry(line);
    announceCallouts(settled.changes);
    void fireSwitchScripts(traitsBefore, settled.traits, world, totals);
    return { kept: result.ops, landed: { state, events: [...result.events, ...settled.events] } };
  };

  /** Hand the possessions over and give a first-played owner its start, move the stats onto the new persona, whose
   *  linked stat traits replace the old one's, then settle the traits under it, which can open or close "playing as"
   *  gates. `seeded` overrides the owners that had their start. The runs it started. */
  const settlePersonaTraits = useCallback(
    (ref: PersonaRef, name: string | null, from: TraitWorld, seeded: readonly string[] | null = seededOwnerIds) => {
      const gatesTo = gatedWorld(ref);
      const was = from.persona ?? { source: 'none' as const };
      const handed = handOverPersona(
        {
          instances: itemInstances, ownedTraits,
          seededOwnerIds: seeded ?? fallbackSeededOwners(authoredEntities, was, ownedTraits),
        },
        was, ref,
        {
          ...inventoryWorld, entities: authoredEntities, locations: authoredLocations, placements: worldPlacements,
          options: worldOptions, optionValues: optionsRead(), gates: traitGateInput(traitState, gatesTo),
        },
        randomUUID,
      );
      setSeededOwnerIds(handed.seededOwnerIds);
      setPlayedLibraryPersonaIds(withPlayedLibraryPersonas(playedLibraryPersonaIds, was, ref));
      const to: TraitWorld = { ...gatesTo, itemInstances: handed.instances };
      const moved = switchPersonaStats({ ...traitState, ownedTraits: handed.ownedTraits }, from, to, traitName);
      // The `you` Item Instances' effects and grants move onto the new played entity (Q107, Q117).
      const settled = settleWithItems(moved.state, to, traitName, from.persona, handed.instances);
      if (!settled.items && handed.instances !== itemInstances) {
        liveItemsRef.current = heldItemsOf({ instances: handed.instances, ledger: itemEffects, modifiers: modifierCopies, bodies });
        setItemInstances([...handed.instances]);
      }
      const totals = startActionTotals();
      return trackPanelRuns(
        runCommittedEvents(switchRunPort, commitGatedTraits({ ...settled, log: [...moved.log, ...settled.log] }, cascadeReason(name, 'personaChange')), totals),
        fireSwitchScripts(traitState, settled.state, to, totals, { fromWorld: from }),
      );
    },
    [traitState, gatedWorld, traitName, commitGatedTraits, fireSwitchScripts, settleWithItems, startActionTotals, trackPanelRuns, switchRunPort,
      itemInstances, ownedTraits, seededOwnerIds, setSeededOwnerIds, playedLibraryPersonaIds, setPlayedLibraryPersonaIds, authoredEntities, authoredLocations, inventoryWorld, worldPlacements, worldOptions, optionsRead,
      itemEffects, modifierCopies, bodies, setItemInstances],
  );
  /** Runs after PersonaRow set the new reference, so the live state and `personaRef` still read the old persona.
   *  It cannot refuse, so PersonaRow's Change is the mid-turn block. */
  const changePersona = useCallback(
    (ref: PersonaRef, name: string | null) => {
      const facts: ListedActionFacts = {
        kind: 'persona', from: { id: personaKey(personaRef ?? { source: 'none' }), name: persona?.entity.name ?? null }, to: { id: personaKey(ref), name },
      };
      if (reverseListedAction(facts)) return;
      addListedAction(facts, takeActionSnapshot());
      setItemRedos(NO_ITEM_REDOS);
      const from = waitingPersona?.from ?? gatedWorld();
      if (ref.source === 'library') {
        setWaitingPersona({ ref, name, from });
        return;
      }
      setWaitingPersona(null);
      settlePersonaTraits(ref, name, from);
    },
    [personaRef, persona, reverseListedAction, addListedAction, setItemRedos, takeActionSnapshot, waitingPersona, gatedWorld, settlePersonaTraits],
  );
  useEffect(() => {
    if (!waitingPersona || personaPending || !personaRef || !samePersonaRef(personaRef, waitingPersona.ref)) return;
    setWaitingPersona(null);
    settlePersonaTraits(waitingPersona.ref, waitingPersona.name, waitingPersona.from);
  }, [waitingPersona, personaPending, personaRef, settlePersonaTraits]);

  const changeLocation = useCallback(
    (newLocation: GameLocation, options: { reportWeather?: boolean } = {}) => {
      if (options.reportWeather !== false) {
        reportWeather(landedWeatherChange({
          before: weatherRef.current, after: weatherRef.current, from: currentLocationRef.current, to: newLocation,
          isOpeningTurn: !isGameStarted, nightfall: false,
        }));
      }
      currentLocationRef.current = newLocation;
      setCurrentLocation(newLocation);
      placeCast(positionWorldAt(storyNow, newLocation.id));
      // Read in the updater, so followers a move offer adds after this call keep their rows.
      setVisibleEntities((rows) => sceneAfterMove(rows, currentFollowers(), allEntities));

      if (newLocation.ambientSound) {
        setAmbientSound(newLocation.ambientSound);
      } else {
        setAmbientSound(null);
      }
    },
    [setCurrentLocation, placeCast, positionWorldAt, storyNow, setVisibleEntities, currentFollowers, allEntities, reportWeather, isGameStarted],
  );
  /** The travel gate from where the player stands (Q3). */
  const canEnterFromHere = useCallback((id: string) => inPlay.canEnter(currentLocation?.id, id), [inPlay, currentLocation]);
  /** Travel through the map, a listed action (Q42). */
  const travel = useCallback(
    (to: GameLocation) => {
      if (isWaitingForAI || listBusy) return;
      const facts: ListedActionFacts = {
        kind: 'travel', from: currentLocation ? { id: currentLocation.id, name: resolvePH(currentLocation.name) } : null,
        to: { id: to.id, name: resolvePH(to.name) },
      };
      if (reverseListedAction(facts)) return;
      const snapshot = takeActionSnapshot();
      changeLocation(to);
      addListedAction(facts, snapshot);
    },
    [isWaitingForAI, listBusy, currentLocation, resolvePH, reverseListedAction, takeActionSnapshot, changeLocation, addListedAction],
  );

  /** Lays the location, weather and cast of `state` on the live game: where they stood before the live entries. */
  const layListWorld = (state: GameState) => {
    const location = locations.find((loc) => loc.id === state.locationId);
    if (location) {
      currentLocationRef.current = location;
      setCurrentLocation(location);
    }
    weatherRef.current = state.weather ?? 'clear';
    setWeather(weatherRef.current);
    applyFollowerState(snapshotBook(state));
  };
  /** Runs the panel op that does what `facts` did over the live Item Instances, and commits what it leaves. */
  const landPanelOpAgain = async (facts: ListedActionFacts): Promise<ListedActionFacts | 'unlanded'> => {
    const instances = liveItemsRef.current.instances;
    const op = panelOpOf(facts, instances);
    if (!op) return 'unlanded';
    const result = applyInventoryOps(instances, [op], {
      world: { ...inventoryWorld, modifierPicks: bodyPicks, basePicks: bodies.base }, source: 'panel', newId: randomUUID, persona: personaRef,
      runtimeItems: liveRuntimeItemsRef.current, requirement: inventorySettle.requirement,
      presence: { locationId: currentLocation?.id, entityIds: new Set(presentIdsAt(currentLocation)) },
    });
    if (!instancesChanged(instances, result.instances)) return 'unlanded';
    await runPanelCommit(betweenTurnsPort, startActionTotals(), result.events, result.instances, instances, result.diagnostics, result.itemUses);
    return ranFacts(facts, instances, result.instances);
  };
  /**
   * Lands one repeat of a live entry again over the live game (Q16): its facts as it landed now. `persona` is the
   * persona the entry moved to.
   */
  const landEntryAgain = async ({ facts, snapshots }: ListedAction<ActionSnapshot>, persona: PersonaRef): Promise<ListedActionFacts | 'unlanded'> => {
    switch (facts.kind) {
      case 'stat': {
        if (!facts.owner) {
          const held = rawGlobalStats.find((s) => s.id === facts.stat.id);
          if (!held) return 'unlanded';
          if (held.value !== facts.to) commitManualStatEdit(rawGlobalStats.map((s) => (s === held ? { ...s, value: facts.to } : s)));
          return { ...facts, from: held.value };
        }
        const from = entityStats[facts.owner.id]?.find((s) => s.id === facts.stat.id)?.value;
        if (from === undefined) return 'unlanded';
        if (from !== facts.to) commitManualEntityStatEdit(facts.owner.id, facts.stat.id, facts.to);
        return { ...facts, from };
      }
      case 'trait': {
        const runs = switchTraitNow(facts.trait.id, facts.enabled, facts.owner?.id ?? null, facts.trait.name);
        if (!runs) return 'unlanded';
        await runs;
        return facts;
      }
      case 'option': {
        const option = midGameOptions(worldOptions).find((o) => o.id === facts.option.id);
        const value = option ? optionValueOfRef(option, facts.to.id) : null;
        if (!option || value === null) return 'unlanded';
        const from = optionValue(option, worldOptionValues);
        if (from !== value) await setOptionNow(option, value);
        return { ...facts, from: optionValueRef(option, from) };
      }
      case 'travel': {
        const to = locations.find((loc) => loc.id === facts.to.id);
        if (!to || to.id === currentLocation?.id || !inPlay.canEnter(currentLocation?.id, to.id)) return 'unlanded';
        changeLocation(to);
        return { ...facts, from: currentLocation ? { id: currentLocation.id, name: resolvePH(currentLocation.name) } : null };
      }
      case 'persona': {
        // The re-roll laid the pre-turn stats, traits and items, so the handover runs again from the persona before it.
        const before = snapshots[0];
        if (!before) return 'unlanded';
        await settlePersonaTraits(persona, facts.to.name, gatedWorld(before.persona ?? { source: 'none' }), before.state.seededOwnerIds ?? null);
        return facts;
      }
      case 'edit': {
        const item = liveRuntimeItemsRef.current.find((r) => actionItemKey({ kind: 'runtime', runtimeItemId: r.id }) === facts.item.key);
        if (!item) return 'unlanded';
        const edited = setRuntimeItem(item, { description: facts.description?.to, slotIds: facts.slotIds?.to });
        if (!edited) return facts;
        liveRuntimeItemsRef.current = liveRuntimeItemsRef.current.map((r) => (r.id === item.id ? edited.item : r));
        setRuntimeItems(liveRuntimeItemsRef.current);
        return { kind: 'edit', item: facts.item, ...edited.fields };
      }
      default:
        return landPanelOpAgain(facts);
    }
  };
  const listReland = {
    list: actionList, now: gameTime, calendar, persona: personaRef, landClock: landClockAt, land: landEntryAgain, lay: layListWorld, snapshot: takeActionSnapshot,
  };
  // The latest render's, which a re-roll reads after each of its landings renders.
  const listRelandRef = useRef(listReland);
  listRelandRef.current = listReland;
  /** Lands every live entry again on the re-rolled turn, after its page snapshot renders (Q14, Q16). */
  const relandLiveList = (play: AbortSignal) => {
    const left = () => play.aborted || !mounted.current;
    const run = (async () => {
      // The page snapshot's effect is declared before this wait's, so the page commits first.
      await awaitLandedWrites();
      const { list, now, calendar: at, lay, persona: live } = listRelandRef.current;
      const before = beforeLiveList(list);
      if (!before || left()) return;
      // Each entry's persona after it: the next entry's before, or the live one for the last.
      const personaAfter = new Map(list.map((entry, i) =>
        [entry.id, (i + 1 < list.length ? list[i + 1].snapshots[0]?.persona : live) ?? { source: 'none' as const }]));
      lay(before);
      const relanded = await relandEntries(list, now, {
        // The re-roll leaves the persona as it is now, so each snapshot takes the persona from before its entry.
        snapshot: async (entry) => {
          await awaitLandedWrites();
          return { ...listRelandRef.current.snapshot(), persona: entry.snapshots[0]?.persona ?? null };
        },
        landClock: async (from, to) => !left() && listRelandRef.current.landClock(from, to, play),
        land: async (entry) => (left() ? 'left' : listRelandRef.current.land(entry, personaAfter.get(entry.id)!)),
        dropped: (entry) => !left() && addSystemLogEntry(i18n.t(($) => $.play.gameView.log.notLandedAgain, { action: entryLine({ ...entry, count: 1 }) })),
      }, at);
      if (relanded && !left()) setActionList(relanded);
    })();
    // The list and the send wait for it, a Stop included.
    trackPanelRun(run);
    return run;
  };
  /** The state before the first live entry. */
  const beforeLiveList = (list: typeof actionList) => list[0]?.snapshots[0]?.state;
  /** `live` with the location, weather and cast from before the live entries: a stat re-roll's page (Q16). */
  const withoutListWorld = (live: GameState): GameState => {
    const before = beforeLiveList(listRelandRef.current.list);
    if (!before) return live;
    const { locationId, weather, entityPositions, uniqueStates, genericStates, entityHides } = before;
    return { ...live, locationId, weather, entityPositions, uniqueStates, genericStates, entityHides };
  };
  /** `live` as a choice re-roll's page keeps it: the state before the live clock entries, with the turn and the
   *  player's own text as they stand now (Q14). */
  const withoutLiveClock = (live: GameState): GameState => {
    const before = listRelandRef.current.list.find((entry) => entry.facts.kind === 'clock')?.snapshots[0]?.state;
    return before ? { ...before, ...handWrittenOf(live), fullMessageHistory: live.fullMessageHistory, choices: live.choices } : live;
  };

  const isInitialized = useRef(false);

  useEffect(() => {
    // Gate on the world being loaded, NOT on `locations.length` — a world with no locations authored yet
    // (every freshly created one) would otherwise never initialize, silently skipping the stat baselines,
    // traits, dictionaries and the opening-cue pre-fill below. `worldLoaded` turns true in the same batch
    // as the rest of the world data, and holds for a world file with no id.
    if (!isInitialized.current && worldLoaded) {
      isInitialized.current = true;
      passSessionRef.current += 1;

      // Cold-load from the main menu: restore the save instead of starting a fresh game. Its world is
      // already in GameData (loaded before this view mounted), so `locations` here are the right ones.
      if (initialSaveId) {
        void loadGame(initialSaveId, authoredLocations, authoredStats, authoredEntities, worldOverview.vrmStore, worldItems, savedOwnerTraits, authoredConnections, inPlay.isEntityOn, worldEffects ?? [])
          .then((loaded) => { if (loaded && mounted.current) rebaseRightDots(); });
        return;
      }
      // The seeded state is the new game's baseline.
      rebaseRightDots();

      // New game, once: a loaded save returned above. The fold reads the authored world, chips and all.
      const ids = idLog();
      openingIdsRef.current = ids;
      const opening = openingFold(getWorldData(), { traits: initialTraits, owned: initialOwnedTraits, options: initialOptionValues }, {
        ...(initialPersona ?? { ref: { source: 'none' } }), characters: initialCharacters ?? [],
      }, ids.newId);
      const acquired = opening.state.ownerTraits.acquired;
      const seedLibrary = opening.state.ownerTraits.library ?? [];
      newPlaythroughRef.current = true;
      // A log line is frozen when written, so each authored trait resolves now with its owner's pins.
      const ownerEntity = (id: string | null) =>
        (id == null ? null : traitEntities.find((e) => e.id === id) ?? seedLibrary.find((e) => e.id === id) ?? null);
      for (const { trait, ownerId } of opening.startingTraits) {
        for (const line of startingTraitLog([trait], (t) => resolveTraitText(t, t.name, ownerEntity(ownerId)))) addLogEntry(line);
      }
      commitTraitState(opening.traitState);
      setItemInstances(opening.state.itemInstances ?? []);
      setSeededOwnerIds(openingSeededOwners([...authoredEntities, ...seedLibrary], initialPersona?.ref ?? { source: 'none' }));
      setPlayedLibraryPersonaIds(withPlayedLibraryPersonas([], initialPersona?.ref));
      setItemEffects(opening.itemEffects.ledger);
      setModifierCopies(opening.itemEffects.modifiers);
      setBodies(opening.bodies);
      setRuntimeItems([]);
      for (const line of opening.itemEffects.log) addLogEntry(resolvePH(line));
      // The seeded entity stats are also the baseline their first changes read from.
      resetEntityStats(opening.entityStats);
      // A new game starts with no entity picked in the stat panel or the entity view.
      setSelectedEntityId(undefined);

      // The player's chosen start, else a random one, skipping locations the gates turn off or lock at the start (Q12).
      const startOpen = startLocationIdsOpen(
        getWorldData(), playedEntityIdOf(initialPersona?.ref, authoredEntities), initialOptionValues, scoped(initialTraits, initialOwnedTraits),
        seedLibrary,
      );
      const startId = startingLocationIn(authoredLocations, (id) => startOpen.has(id), initialLocationId)?.id;
      const startRaw = authoredLocations.find((l) => l.id === startId);
      const location = locations.find((l) => l.id === startId) ?? (startRaw && { ...startRaw, name: resolvePH(startRaw.name) });
      const authoredLocation = location ? authoredLocations.find((l) => l.id === location.id) ?? location : null;
      // The pins the game opens under, from every source: the traits just applied, the starting location
      // and the bands the post-trait stats fall in. None of it is in state yet, so anything written in this
      // pass resolves against these rather than the (empty) pins still in force.
      const openingPins = ownerPins({
        world: ownerWorld,
        persona: initialPersona?.ref,
        library: seedLibrary,
        globalTraits: acquired,
        owned: initialOwnedTraits,
        sharedPlaceholders: worldPlaceholders,
        entityStats: opening.entityStats,
        blueprints: pinBlueprints,
        optionStats: { options: worldOptions, optionValues: initialOptionValues },
        statGatesOff: opening.statsOff,
      }, {
        location: authoredLocation, stats: opening.traitState.stats, placeholders, rolls: sessionRolls,
      }).world;
      if (location && authoredLocation) {
        // A start fires no Weather Change.
        changeLocation(location, { reportWeather: false });
        // A log line is frozen the moment it is written.
        addLogEntry(i18n.t(($) => $.play.gameView.log.startingIn, { location: resolveWith(openingPins, authoredLocation.name) }));
      }

      // Seed the per-playthrough dictionary set: the entry-step selection, or the world's authored books
      // when the step was skipped. A loaded save overrides this later via loadGame.
      const runBooks = initialDictionaries ?? dictionaries;
      setRuntimeDictionaries(runBooks);

      // Fresh playthrough: no memory pins, Code Pins, selection or player overrides yet. loadGame overrides.
      setMemoryPins({});
      setCodePins({});
      setLoreToggles({});
      setMediaOverrides({});
      setWorldOptionValues(initialOptionValues);
      setEntityVisualPreference({});
      // A new game always holds a reference; None is a choice, and absence means a save from before personas.
      const personaPick: PersonaPick = initialPersona ?? { ref: { source: 'none' } };
      setPersonaRef(personaPick.ref);
      setOpeningTurnAction(null);
      // Drawn now, so page one reads the Wildcard values every later turn reads.
      setSessionPersona(personaPick.libraryEntity ?? null);
      setEntityImageIndex({});
      setLocationImageIndex({});
      setMilestoneSelection(null);
      setTurnTextEdits({});
      setMemoryNotes([]);

      // Seed the entry-step characters into the starting location as runtime-only entities (never written
      // to the authored world). They flow through the existing discovered-entity path; loadGame overrides.
      // The opening draw reads the same list, so a reload's pool matches this one.
      const picked = location ? initialCharacters ?? [] : [];
      if (location && picked.length > 0) {
        setDiscoveredEntities(
          picked.map((entity) => ({ entity, locationId: location.id, sourceTurnId: INITIAL_SOURCE_TURN_ID })),
        );
      }
      // Their placeholders and the library books' are drawn now too, for the same reason as the persona's.
      const libraryBooks = libraryBooksInPlay(runBooks, dictionaries);
      const openingRolls = setSessionLibraryAdditions(picked, libraryBooks);

      // Pre-fill the drawn opening so the player can shape the first turn before submitting it. Resolved
      // here (against the pins the traits above are about to impose) so the player reads plain prose.
      // An Opening Narration is page one: the game starts on it at once, with the box left empty.
      // Each Unique entity rolls its Start, so the opening pool reads who stands at the start.
      setPlayerStartLocationId(location?.id);
      // Every authored entity rolls every Routine's Start; Routine gates read the state after the setup picks (Q12).
      const startBook = placeAll(EMPTY_BOOK, positionWorld(
        castCourses(positionedCast(authoredEntities, personaPick.ref), [], gatePick(opening.gate)), storyMinute(0), location?.id, locations, connections,
        undefined, location?.id,
      ));
      const startPositions = startBook.positions;
      setEntityPositions(startPositions);
      setUniqueStates(startBook.uniques);
      setGenericStates(startBook.generics);
      setEntityHides(startBook.hides);
      setOpeningPlacement(placementOf(startBook));
      setMetEntities([]);
      setStrangerAliases({});
      entityOfferRef.current = NO_ENTITY_OFFER;
      // The whole world, since the cast in state still reads the persona from before this seed.
      const { persona: drawnPersona, draw: drawn, owner: drawnOwner } = drawNewGameOpening({
        pick: personaPick, worldEntities: traitEntities, placesOf: positionsIn(startBook), overview: worldOverview, locations, startingLocationId: location?.id,
        picked, random: Math.random,
      });
      openingSessionRef.current = {
        ...newOpeningSession(), drawn: { opening: drawn.opening, ownerId: drawn.ownerId }, shown: drawn.shown,
        startLocationId: location?.id ?? null,
      };
      setDrawnOpening(drawnOpeningKey(drawn));
      // Set before page one is written, so its clock line carries the authored hour.
      applyResolvedStart(drawn.opening, worldOverview, { setStartHour, setWeather, setStartWeatherSet });
      clearWeatherChange();
      // Placement picked this Opening under the world defaults; the traits settle again under its own start.
      settleStartUnder(drawn);
      const openingText = resolveOpening(drawn.opening.text, {
        extraPins: openingPins, persona: drawnPersona, rolls: openingRolls, libraryAdditions: [...picked, ...libraryBooks], owner: drawnOwner,
      });
      if (drawn.opening.kind === "narration") {
        pendingTurnRef.current = { action: OPENING_STAND_IN, writtenNarration: openingText };
        setPendingTurnNonce((n) => n + 1);
      } else {
        setPlayerInput(openingText);
      }
    }
  }, [
    initialSaveId,
    loadGame,
    connections,
    setUniqueStates,
    setPlayerStartLocationId,
    setOpeningPlacement,
    resetEntityStats,
    setSelectedEntityId,
    initialTraits,
    initialOwnedTraits,
    initialOptionValues,
    worldOptions,
    setWorldOptionValues,
    traitEntities,
    initialLocationId,
    placeholders,
    sessionRolls,
    initialDictionaries,
    initialCharacters,
    initialPersona,
    dictionaries,
    getWorldData,
    authoredLocations,
    pinBlueprints,
    ownerWorld,
    worldPlaceholders,
    locations,
    worldLoaded,
    worldOverview,
    entities,
    authoredStats,
    resolveWith,
    resolveOpening,
    commitTraitState,
    codeEntities,
    authoredEntities,
    inPlay,
    resolveTraitText,
    changeLocation,
    addLogEntry,
    setRuntimeDictionaries,
    setPersonaRef,
    setOpeningTurnAction,
    setDrawnOpening,
    setSessionPersona,
    setSessionLibraryAdditions,
    setDiscoveredEntities,
    setPlayerInput,
    setMemoryPins,
    setCodePins,
    setEntityPositions,
    setEntityVisualPreference,
    setEntityImageIndex,
    setLocationImageIndex,
    setMilestoneSelection,
    setTurnTextEdits,
    setMemoryNotes,
    rebaseRightDots,
  ]);

  const scrollToBottom = useCallback(() => {
    logsEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [logsEndRef]);

  useEffect(() => {
    scrollToBottom();
  }, [logEntries, scrollToBottom]);

  // What scripts set in place of the authored media, as play stands now.
  const liveMediaOverrides = useMemo(() => mediaOverrideReader(mediaOverrides, worldOverview?.mediaList, {
    genericStates, locationId: currentLocation?.id, personaId: personaEntityId(personaRef),
  }), [mediaOverrides, worldOverview?.mediaList, genericStates, currentLocation?.id, personaRef]);
  // Mention cards rebuild only when an override changes, so they read no per-place copy (positions move every turn).
  const mentionMediaOverrides = useMemo(
    () => mediaOverrideReader(mediaOverrides, worldOverview?.mediaList, { personaId: personaEntityId(personaRef) }),
    [mediaOverrides, worldOverview?.mediaList, personaRef],
  );
  useLoopingAudio(bgmEnabled ? resolveSound(soundWithOverride(worldOverview?.bgm, liveMediaOverrides.music()), worldOverview?.mediaList)?.data : null, musicVolume);
  useLoopingAudio(resolveSound(
    soundWithOverride(ambientSound, currentLocation ? liveMediaOverrides.location(currentLocation.id, 'ambience') : undefined), worldOverview?.mediaList,
  )?.data);

  // Extract the displayed narration from an assistant message (see lib/aiResponse).
  const parseAssistantMessage = (content: string) => narrationOf(content) ?? "";

  // The status strip names the running request: a turn's AI request, a Tool round, or a background pass.
  // One start per busy stretch, so the timer spans every request of the turn and resets with the next.
  const busyStartedAtRef = useRef<number | null>(null);
  if (!isWaitingForAI) busyStartedAtRef.current = null;
  else busyStartedAtRef.current ??= Date.now();
  const turnStartedAt = busyStartedAtRef.current ?? undefined;

  const questionOpen = useSyncExternalStore(scriptPrompts.subscribe, isQuestionOpen);

  const progressBar = (() => {
    if (isWaitingForAI && questionOpen) {
      return <RequestStatusRow label={WAITING_FOR_ANSWER_STATUS.label} glyph={WAITING_FOR_ANSWER_STATUS.glyph} startedAt={turnStartedAt} />;
    }
    // The active turn's request takes the status row; a silent memory digest (which runs between turns)
    // shows here too when no turn is in flight, but only when "Show Silent Requests" is enabled. Tool
    // rounds are silent requests, so their line follows the same setting.
    const toolStatus = toolCallStatus(toolLookups);
    if (toolStatus && showSilentRequests) return <RequestStatusRow label={toolStatus} glyph={TOOL_GLYPH} startedAt={turnStartedAt} />;
    if (isWaitingForAI) {
      const status = requestStatus(aiRequestType);
      return <RequestStatusRow label={requestLabel(status)} glyph={status.glyph} startedAt={turnStartedAt} />;
    }
    // Null when no pass runs, so the footer floats no empty strip and the narration takes no strip fade.
    return showSilentRequests && passesRunning.size > 0 ? <BackgroundPassStatus running={passesRunning} /> : null;
  })();

  // The context meter's history math is O(turns) (parseTurns + banding), so memoize it. A running turn
  // writes its narration into history sentence by sentence, so the meter holds its last reading until the
  // turn ends.
  const memoryStatsRef = useRef<{ promptTokens: number; trimmed: ChatMessage[]; bandCounts: BandCounts | null; historyTokens: number } | null>(null);
  const memoryStats = useMemo(() => {
    if (isWaitingForAI && memoryStatsRef.current) return memoryStatsRef.current;
    const promptTokens = estimateTokens(lastPromptChars);
    const { messages: trimmed } = getTrimmedMessageHistory(promptTokens, "", lastRelevanceScoresRef.current, lastActionVecRef.current);
    return {
      promptTokens,
      trimmed,
      bandCounts: lastBandCountsRef.current, // set as a side effect of the call above
      historyTokens: estimateTokens(estimateHistoryChars(trimmed)),
    };
  }, [getTrimmedMessageHistory, lastPromptChars, isWaitingForAI]);
  memoryStatsRef.current = memoryStats;

  const memoryBar = (() => {
    // Token breakdown of the model's context window: prompt + history + reserved output vs the window.
    const windowTokens = contextWindow || 1;
    const { promptTokens, trimmed, bandCounts, historyTokens } = memoryStats;
    const outputTokens = reserveTokens;
    const usedTokens = promptTokens + historyTokens + outputTokens;
    const pct = (n: number) => (n / windowTokens) * 100;
    const usedPct = pct(usedTokens);
    const availableTokens = Math.max(0, windowTokens - usedTokens);
    const fillPct = Math.min(100, usedPct);
    const barColor =
      usedPct >= 90
        ? "bg-destructive"
        : usedPct >= 70
          ? "bg-warning"
          : "bg-success";
    // The percent rounds as `toFixed(0)` does, then formats as a number.
    const tokensText = (tokens: number, percent: number) =>
      t(($) => $.play.gameView.contextWindow.tokens, { tokens, percent: Number(percent.toFixed(0)) });
    const row = (label: string, tokens: number) => (
      <div className="flex justify-between"><span>{label}</span><span>{tokensText(tokens, pct(tokens))}</span></div>
    );
    const turnParts = bandCounts ? [
      t(($) => $.play.gameView.contextWindow.turnsFull, { turns: bandCounts.turnsVerbatim }),
      t(($) => $.play.gameView.contextWindow.turnsSummarized, { turns: bandCounts.turnsBanded }),
      ...(bandCounts.turnsTotal - bandCounts.turnsVerbatim - bandCounts.turnsBanded > 0
        ? [t(($) => $.play.gameView.contextWindow.turnsDropped, { turns: bandCounts.turnsTotal - bandCounts.turnsVerbatim - bandCounts.turnsBanded })]
        : []),
      ...(bandCounts.turnsRelevanceDropped > 0
        ? [t(($) => $.play.gameView.contextWindow.turnsByRelevance, { turns: bandCounts.turnsRelevanceDropped })]
        : []),
      ...(bandCounts.turnsRehydrated > 0
        ? [t(($) => $.play.gameView.contextWindow.turnsRecalled, { turns: bandCounts.turnsRehydrated })]
        : []),
    ] : [];
    return (
      <div className="flex items-center gap-2 mb-1">
        <Popover>
          <Tip tip={t(($) => $.play.gameView.contextWindow.tip)}>
            <PopoverTrigger asChild>
              <button className="text-muted-foreground hover:text-foreground">
                <Database className="h-4 w-4" />
              </button>
            </PopoverTrigger>
          </Tip>
          <PopoverContent align="start" className="w-64 text-meta space-y-1">
            <div className="font-semibold">{t(($) => $.play.gameView.contextWindow.heading, { tokens: windowTokens })}</div>
            {row(t(($) => $.play.gameView.contextWindow.prompt), promptTokens)}
            {row(t(($) => $.play.gameView.contextWindow.history), historyTokens)}
            {bandCounts && (
              <div className="pl-3 text-muted-foreground space-y-0.5">
                {row(t(($) => $.play.gameView.contextWindow.summaries), bandCounts.bandTokens)}
                {/* TODO(rehydration): restore when rehydration is re-enabled — it is disabled in
                    turnBanding.ts (drove the charged-scene freeze), so this row is always 0. */}
                {/* {row("Rehydrated", bandCounts.rehydratedTokens)} */}
              </div>
            )}
            {row(t(($) => $.play.gameView.contextWindow.reservedOutput), outputTokens)}
            <div className="flex justify-between font-medium"><span>{t(($) => $.play.gameView.contextWindow.available)}</span><span>{tokensText(availableTokens, Math.max(0, 100 - usedPct))}</span></div>
            {bandCounts ? (
              // Banding keeps every turn — verbatim or folded into the digest band — so frame it as
              // "full vs digested", not "kept vs lost". Dropped only shows if a turn truly fell off.
              <div className="flex justify-between">
                <span>{t(($) => $.play.gameView.contextWindow.turns)}</span>
                <span>{t(($) => $.play.gameView.contextWindow.turnsBreakdown, { total: bandCounts.turnsTotal, parts: formatList(turnParts, 'unit') })}</span>
              </div>
            ) : (
              <div className="flex justify-between">
                <span>{t(($) => $.play.gameView.contextWindow.turnsKept)}</span>
                <span>{t(($) => $.play.gameView.contextWindow.turnsKeptValue, { kept: Math.floor(trimmed.length / 2), total: Math.floor(fullMessageHistory.length / 2) })}</span>
              </div>
            )}
          </PopoverContent>
        </Popover>
        <div className="flex-grow h-2 rounded-full bg-muted/70 overflow-hidden">
          <div
            className={`h-full ${barColor} transition-all`}
            style={{ width: `${fillPct}%` }}
          />
        </div>
      </div>
    );
  })();

  // DEV dev-router: `#dev?modal=likePrompt` asks about a canned listing, because a dev world has no
  // listing and the card's answer comes from the server. Tree-shaken in prod.
  const devLikePrompt = import.meta.env.DEV && devRoute?.modal === 'likePrompt';
  const likePromptCard = (
    <LikePrompt
      listingId={devLikePrompt ? 'dev-listing' : likeAsk.listingId}
      worldName={worldOverview.name}
      onClosed={likeAsk.closed}
      readListing={devLikePrompt
        ? async () => ({ status: 'ok' as const, liked: false, ownListing: false, anonymousLikes: true })
        : undefined}
      className="w-full max-w-xl"
    />
  );

  // AI location-change suggestion (rendered at the bottom of the center panel, above pagination).
  const locationSuggestion = suggestedLocation ? (
    <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 z-30 flex items-center justify-center gap-2 whitespace-nowrap rounded-md border bg-background px-3 py-2 text-label shadow-lg">
      <span>
        <Trans t={t} i18nKey={($) => $.play.gameView.locationOffer.moveTo} components={{ place: <b>{suggestedLocation.name}</b> }} />
      </span>
      <Button
        size="sm"
        onClick={() => {
          // The place may have locked since the offer (Q56).
          if (!inPlay.canEnter(currentLocation?.id, suggestedLocation.id)) {
            setSuggestedLocation(null);
            return;
          }
          changeLocation(suggestedLocation);
          addLogEntry(i18n.t(($) => $.play.gameView.log.movedTo, { location: suggestedLocation.name }));
          if (earlyGoRef.current.pending) {
            // The turn still commits; it joins its replies to this move.
            earlyGoRef.current = { pending: true, to: suggestedLocation };
            setSuggestedLocation(null);
            return;
          }
          const offer = entityOfferRef.current;
          entityOfferRef.current = NO_ENTITY_OFFER;
          // A hidden entity stays behind, as an Away one does.
          const comeAlong = offer.comeAlong.filter((id) => entityHides[id] === undefined);
          if (hasEntityOffer({ comeAlong })) {
            applyFollowerState(moveWithPlayer(liveFollowerState(), { comeAlong }, suggestedLocation.id, positionWorldAt(storyNow, suggestedLocation.id)));
          }
          setSuggestedLocation(null);
        }}
      >
        {t(($) => $.play.gameView.locationOffer.go)}
      </Button>
      <Button
        size="sm"
        variant="ghost"
        onClick={() => {
          entityOfferRef.current = NO_ENTITY_OFFER;
          setSuggestedLocation(null);
        }}
      >
        {t(($) => $.play.gameView.locationOffer.dismiss)}
      </Button>
    </div>
  ) : null;

  // The left panel's top row; the rail draws its own labeled pair.
  const backButton = (
    <Tip tip={t(($) => $.play.gameView.header.exitToMainMenu)}>
      <Button variant="ghost" size="icon" className="border-transparent" onClick={() => setShowExitConfirm(true)}>
        <ArrowLeft className="h-5 w-5" />
      </Button>
    </Tip>
  );
  const musicButton = <MusicVolumeControl placement="header" />;
  const leftPanelAt = (placement: PanelPlacement) => (
    <LeftPanel
      placement={placement}
      // In the drawer, Back and Music stay on the rail.
      rowStart={placement === 'docked' ? backButton : undefined}
      rowEnd={placement === 'docked' ? musicButton : undefined}
      // Runtime-discovered characters must be in this list or they render as disabled, portrait-less
      // rows the player can't open — and the Discovered badge/remove control never resolves them.
      entities={allEntities}
      onEntityClick={(entityId) => {
        setSelectedEntity(entityId);
        setIsEntityModalOpen(true);
      }}
      onStrangerClick={(entityId, label) => {
        setSelectedStranger({ entityId, label });
      }}
      onRegenerateMemory={regenerateMemory}
      onRegenerateDiary={regenerateDiary}
      memoriesRequest={memoriesRequest}
      onMemoriesOpened={clearMemoriesRequest}
      narrationPrompt={systemPrompt}
      requestedTab={placement === 'drawer' ? leftTab : surfaceNav.tab('gameViewer')}
      requestKey={surfaceNav.key}
      // Docking after the drawer, or after a collapse, opens on the tab last shown. Mobile keeps its own default.
      initialTab={isMobile ? undefined : leftTab}
      onTabChange={setLeftTab}
    />
  );
  const leftPanel = leftPanelAt('docked');

  // The mention cards' rows (Q46, Q63) and the speaker colors they allow, from the entity state alone, only while
  // Character Mentions is on. Equal content keeps the previous maps, so the narration renderer never remounts for it.
  const closedTurnCount = useMemo(() => closedTurns(fullMessageHistory), [fullMessageHistory]);
  const mentionWorld = useMemo(
    () => inPlayWorldData({ entities: authoredEntities, locations: authoredLocations, connections: authoredConnections }, inPlay),
    [authoredEntities, authoredLocations, authoredConnections, inPlay],
  );
  const savedVisible = useMemo(() => gameStates.slice(0, closedTurnCount).map((s) => s.visibleEntities), [gameStates, closedTurnCount]);
  const currentLocationId = currentLocation?.id;
  const { cardRows, pickBase } = useMemo(() => {
    if (!settings.characterMentions) return { cardRows: NO_CARD_ROWS, pickBase: NO_PICK_IDS };
    const view = {
      entities: buildPlayerViewEntities({
        world: mentionWorld,
        current: { discoveredEntities, entityPositions, genericStates, entityHides, uniqueStates, locationId: currentLocationId, metEntities: [...metEntities], strangerAliases },
        savedVisible, currentVisible: visibleEntities, persona: persona?.entity ?? null, resolve: resolvePH, isEntityOn: inPlay.isEntityOn,
        gate: liveGate, media: worldOverview.mediaList, mediaOverrides: mentionMediaOverrides,
      }),
    };
    return {
      cardRows: mentionCardRows(view, presenceById, {
        imageOf: (entity) => visibleImages(entity, liveGate, worldOverview.mediaList, mentionMediaOverrides.entityPicture(entity.id))[0]?.data,
        describe: (entity) => (entity.strangerDescription ? resolveEntityText(entity, entity.strangerDescription) : ''),
      }),
      pickBase: pickListBase(view, presenceById, metEntities),
    };
  }, [settings.characterMentions, mentionWorld, discoveredEntities, entityPositions, genericStates, entityHides, uniqueStates, currentLocationId, metEntities,
    strangerAliases, savedVisible, visibleEntities, persona, resolvePH, inPlay, liveGate, worldOverview.mediaList, mentionMediaOverrides, presenceById, resolveEntityText]);
  const steadyCardRows = useKeepEqualMap(cardRows, shallowEqualRow);
  const shownQuoteColors = useKeepEqualMap(useMemo(() => cardColors(quoteColors, steadyCardRows), [quoteColors, steadyCardRows]));
  const pickable = useCallback(
    (turnId: string) => {
      // An older page reads its saved state, as Look Around does; the newest reads the live one.
      const page = turnPage(fullMessageHistory, turnId);
      const saved = page !== undefined && page < totalPages ? gameStates[page - 1] : undefined;
      const here = saved ? presentInState(allEntities, saved, currentLocationId) : presentIdsAt(currentLocation);
      return turnPickList(pickBase, correctedReadings[turnId]?.reading, here);
    },
    [pickBase, correctedReadings, fullMessageHistory, totalPages, gameStates, allEntities, currentLocationId, presentIdsAt, currentLocation],
  );

  // A card's correction joins its turn, against the narration that turn's reading read. With Contribute
  // Corrections on, the turn's passage and every correction for it so far go to the review queue; the first
  // correction of an account never asked asks once (Q64).
  const contributeAccess = useContributeAccess();
  // The send reads the latest corrections even when two land before a render.
  const correctionsRef = useRef(mentionCorrections);
  correctionsRef.current = mentionCorrections;
  const personaEntity = persona?.entity;
  const sendTurnCorrections = useCallback((optedInAccount: string, turnId: string) => {
    const passage = turnNarration(fullMessageHistory, turnId);
    if (passage === undefined) return;
    void contributeTurn(optedInAccount, contributeAccess, {
      worldId: worldId ? String(worldId) : null,
      passage,
      entry: mentionReadings[turnId],
      corrections: correctionsRef.current[turnId]?.corrections ?? [],
      entities: allEntities,
      persona: personaEntity,
    });
  }, [fullMessageHistory, contributeAccess, worldId, mentionReadings, allEntities, personaEntity]);
  const { corrected, asks: asksContribute, answerContribute } = useCorrectionContribution(
    settings.contributeCorrections, settings.setContributeCorrections, contributeAccess, sendTurnCorrections,
  );
  const correctMention = useCallback((correction: CardCorrection) => {
    setMentionCorrections((prev) => applyCardCorrection(prev, mentionReadings, correction));
    correctionsRef.current = applyCardCorrection(correctionsRef.current, mentionReadings, correction);
    corrected(correction.turnId);
  }, [mentionReadings, setMentionCorrections, corrected]);

  // The scene images belonging to the page being viewed (one turn per page).
  const viewedTurn = parseTurnContent(fullMessageHistory[pageAssistantIndex(currentPage, messagesPerPage)]?.content ?? "");

  // DEV dev-router: the story card `modal=storyCard&tab=…` forces, whatever the counts say.
  const devStoryCard = import.meta.env.DEV && devRoute?.modal === 'storyCard'
    // eslint-disable-next-line i18next/no-literal-string -- dev route tab ids, not text
    ? (devRoute.tab === 'engine' || devRoute.tab === 'mentions' || devRoute.tab === 'mentionsAsk' || devRoute.tab === 'mentionsPreview' ? devRoute.tab : 'demo')
    : null;

  const middlePanel = (
    <MentionCardsProvider colors={shownQuoteColors} rows={steadyCardRows} onCorrect={correctMention} pickable={pickable} askContribute={asksContribute} onContributeAnswer={answerContribute}>
    <MiddlePanel
      parseAssistantMessage={parseAssistantMessage}
      narrationBadge={<DemoAIBadge onOpen={openDemoAIDialog} />}
      narrationLine={demoAIEntryLine ? <DemoAIEntryLine /> : null}
      storyCard={engineCard.showing || devStoryCard === 'engine' ? (
        <StoryCard className="my-4" testId="engine-story-card" {...ENGINE_CARD_COPY} onNotNow={engineCard.dismiss} onAction={() => { engineCard.dismiss(); openRoadScene('engine'); }} />
      ) : storyCard.showing || devStoryCard === 'demo' ? (
        <StoryCard className="my-4" onNotNow={storyCard.dismiss} onAction={() => { storyCard.dismiss(); openRoadScene('demo'); }} />
      ) : devStoryCard === 'mentionsAsk' ? (
        <MentionsStoryCard className="my-4" accepted asking onTurnOn={() => {}} onNotNow={() => {}} onAnswer={() => {}} />
      ) : devStoryCard === 'mentionsPreview' ? (
        <MentionsStoryCard className="my-4" accepted={false} previewOpen onTurnOn={() => {}} onNotNow={() => {}} />
      ) : mentionsCard.showing || devStoryCard === 'mentions' ? (
        <MentionsStoryCard className="my-4" accepted={mentionsCard.accepted} onTurnOn={mentionsCard.accept} onNotNow={mentionsCard.dismiss} asking={mentionsCard.asking} onAnswer={mentionsCard.answer} />
      ) : null}
      totalPages={totalPages}
      handlePageChange={handlePageChange}
      handleSendAction={handleSendAction}
      emptySendHeld={actionList.length > 0 && !sendsEmpty}
      handleKeyPress={handleKeyPress}
      handleRollback={handleRollback}
      handleRegenerate={handleRegenerate}
      handleRegenerateChoices={handleRegenerateChoices}
      handleRegenerateStats={handleRegenerateStats}
      abortGeneration={abortGeneration}
      // A scene render holds the next action too: the image has the graphics card until it's done.
      disabled={(isWaitingForAI && !choicesReady) || sceneImageJob !== null}
      sceneImages={(viewedTurn?.turnId && sceneImages[viewedTurn.turnId]) || EMPTY_IMAGES}
      sceneTags={viewedTurn?.sceneTags ?? ""}
      sceneTurnId={viewedTurn?.turnId}
      liveTurnId={liveTurnId}
      liveShows={liveShows}
      speakerColors={shownQuoteColors}
      liveQuotes={liveQuotes}
      sceneImageJob={sceneImageJob}
      sceneImageProgress={sceneImageProgress}
      sceneImagePreview={sceneImagePreview}
      sceneImagesAvailable={!imageGenDisabled}
      onSceneImage={handleSceneImage}
      onSceneTags={handleSceneTags}
      onCancelSceneImage={cancelSceneImage}
      onDeleteSceneImage={handleDeleteSceneImage}
      onTTSClick={() => setIsTTSModalOpen(true)}
      onExportStory={() => setIsExportModalOpen(true)}
      onRegenerateTTS={handleRegenerateTTS}
      ttsLoaded={ttsLoaded}
      ttsGenerating={ttsGenerating}
      ttsProgress={ttsProgress}
      memoryBar={memoryBar}
      progressBar={progressBar}
      likePrompt={likePromptCard}
      locationSuggestion={locationSuggestion}
      actionTray={(
        <ActionListTray
          entries={actionList}
          disabled={isWaitingForAI || isViewingPast || listBusy}
          onUndo={undoNewestAction}
          onToggleHidden={(id) => setActionList((list) => toggleHidden(list, id))}
        />
      )}
      commandPreview={commandPreview}
      commandChoices={commandChoices}
      commandRunId={commandRunId}
      commandAction={commandChoices ? CHOICES_TEST_ACTION : null}
      onDismissCommandPreview={stopCommandPreview}
      onRescanNarration={rescanNarration}
      storyWidth={isMobile ? undefined : storyWidth}
      onStoryWidthChange={setStoryWidth}
    />
    </MentionCardsProvider>
  );

  const rightPanelAt = (placement: PanelPlacement, asRail = false) => (
    <ModifierCalloutsProvider value={calloutLookup}>
    <RightPanel
      placement={placement}
      // The panel draws its own rail: only it knows which tabs it shows.
      collapsed={asRail}
      railOpen={drawerSide === 'right'}
      railDots={rightDots}
      onShownTab={setShownRightTab}
      onRailOpen={(tab) => openDrawer('right', tab)}
      onRailClose={closeDrawer}
      onLocationClick={() => setIsLocationModalOpen(true)}
      onToggleTrait={toggleTrait}
      onChangeWorldOption={changeWorldOption}
      actionsBusy={listBusy}
      onSetClock={isGameStarted ? setClockTo : undefined}
      mergedClockFrom={mergedClockFrom}
      inventorySettle={inventorySettle}
      onPersonaChange={changePersona}
      traitCascade={traitCascade}
      onDismissTraitCascade={() => setTraitCascade(null)}
      onRegenerateStats={handleRegenerateStats}
      sceneImageJob={sceneImageJob}
    />
    </ModifierCalloutsProvider>
  );
  const rightPanel = rightPanelAt('docked');

  // Only a collapsed desktop side has a drawer.
  const openDrawerSide = !isMobile && (drawerSide === 'left' ? leftCollapsed : drawerSide === 'right' && rightCollapsed) ? drawerSide : null;
  // A side that docks, or a switch to mobile, closes its drawer for good, so a later collapse opens none.
  if (drawerSide && !openDrawerSide) setDrawerSide(null);
  const dockFromDrawer = (side: PanelSide) => {
    setDrawerSide(null);
    if (side === 'left') setLeftCollapsed(false);
    else setRightCollapsed(false);
  };
  // The left panel keeps one mount docked, in its drawer and stowed, so the Entity View's model never reloads.
  const leftHost = (docked: boolean) => (
    <PanelDrawer
      side="left"
      mode={docked ? 'docked' : openDrawerSide === 'left' ? 'drawer' : 'stowed'}
      onClose={closeDrawer}
      onDock={() => dockFromDrawer('left')}
    >
      {leftPanelAt(docked ? 'docked' : 'drawer')}
    </PanelDrawer>
  );
  const rightDrawer = openDrawerSide === 'right' && (
    <PanelDrawer side="right" onClose={closeDrawer} onDock={() => dockFromDrawer('right')}>
      {rightPanelAt('drawer')}
    </PanelDrawer>
  );
  const sideStrip = (side: PanelSide, collapsed: boolean, setCollapsed: (update: (c: boolean) => boolean) => void) =>
    openDrawerSide === side
      ? <EdgeToggleSpacer />
      : <EdgeToggle side={side} collapsed={collapsed} onToggle={() => setCollapsed((c) => !c)} />;

  // The location whose background the scene shows — the paged turn's when browsing history, else live.
  const viewLocation = isViewingPast
    ? (locations.find((l) => l.id === viewLocationId) ?? currentLocation)
    : currentLocation;
  const { picture: backdrop, mask: backdropMask, count: backdropCount, onStep: stepBackdrop } = useLocationBackdrop(viewLocation);
  const mapBackdrop = useMapBackdrop(worldOverview);
  // The dev weather bar's backdrop override draws with no mask.
  const weatherBg = weatherView({
    weatherOn,
    worldWeather: viewWeather,
    sheltered: !!viewLocation?.sheltered,
    locationArt: locationBackground && !!backdrop && !devBackdrop,
    mask: backdropMask,
    daylight: isDaylight(viewGameTime, calendar),
    background: weatherBackground,
    foreground: false,
    reducedMotion,
    change: null,
  }).background;
  // The foreground follows the live game, not the paged turn.
  const weatherFg = weatherView({
    weatherOn,
    worldWeather: weather,
    sheltered: !!currentLocation?.sheltered,
    locationArt: false,
    mask: undefined,
    daylight: isDaylight(gameTime, calendar),
    background: false,
    foreground: weatherForeground,
    reducedMotion,
    change: weatherChange?.change ?? null,
  }).foreground;
  if (import.meta.env.DEV) fireWeatherRef.current = (kind) => {
    reportWeather(landedWeatherChange({
      before: weatherRef.current, after: kind, from: currentLocationRef.current, to: currentLocationRef.current,
      isOpeningTurn: false, nightfall: false,
    }));
    weatherRef.current = kind;
    setWeather(kind);
  };

  // Menu save/load handlers, extracted so the desktop (header) and mobile (tab-row) MenuModal instances share them.
  const handleMenuSave = (name: string, opts?: { overwriteId?: string; includeSceneImages?: boolean }) =>
    saveGame(name, worldOverview.name, worldId ? String(worldId) : undefined, opts?.overwriteId, {
      includeSceneImages: opts?.includeSceneImages,
    });
  /** Ends everything still running from the play a loaded save replaced: nothing of it lands or goes back. */
  const abandonPlay = () => {
    playControllerRef.current?.abort();
    playControllerRef.current = null;
    rerollRef.current?.abandon();
    choicesRerollRef.current?.abandon();
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    cancelOpenPrompts(scriptPrompts);
    heldWritesRef.current = undefined;
    heldChangesRef.current = undefined;
    beforeBoxUndoRef.current = null;
    turnStartItemsRef.current = null;
    tellTurnRef.current = null;
    pendingSceneImageRef.current = null;
    clearTurnReads();
    setLiveTurnId(undefined);
    setLiveShows(NO_SHOWS);
    setIsWaitingForAI(false);
    setIsRevealingNarration(false);
    setAiRequestType(null);
  };
  const handleMenuLoad = async (id: string, targetWorldId?: string) => {
    clearWeatherChange();
    // A render or a background pass from the outgoing session must not finish into the loaded one.
    cancelSceneImage();
    passSessionRef.current += 1;
    passQueue?.abort();
    // The loaded save's list wins over a running turn's.
    unlandedListRef.current = null;
    // The loaded save draws its own opening on first need, with nothing shown yet.
    openingSessionRef.current = newOpeningSession();
    // The loaded save keeps its own traits, so no new-game settle applies to it.
    openingIdsRef.current = null;
    // A save from another (installed) world: swap GameData to that world first, then restore the save against
    // its locations — otherwise the save would run inside the current world's shell.
    if (targetWorldId && targetWorldId !== (worldId ? String(worldId) : undefined)) {
      try {
        const world = await WorldStorageService.getWorldData(targetWorldId) as World;
        // Use the migrated world for the save restore — the raw one may be a legacy shape whose locations/
        // stats lack the migration fixes (morph bindings, renamed keys) that loadWorldData just applied.
        const { world: migrated } = loadWorldData(world, false, { stored: true });
        // As play reads it: Blueprints out of the global stats, each entity's links laid into its own stats.
        const played = playStatWorld({
          stats: Array.isArray(migrated.stats) ? migrated.stats : [], statGroups: Array.isArray(migrated.statGroups) ? migrated.statGroups : [],
          entities: Array.isArray(migrated.entities) ? migrated.entities : [],
        });
        const loaded = await loadGame(
          id, Array.isArray(migrated.locations) ? migrated.locations : [], played.stats,
          played.entities, migrated.worldOverview?.vrmStore,
          Array.isArray(migrated.items) ? migrated.items : [], undefined, Array.isArray(migrated.connections) ? migrated.connections : [],
          undefined, migrated.effects ?? [],
        );
        if (loaded && mounted.current) {
          abandonPlay();
          rebaseRightDots();
        }
        return loaded;
      } catch (error) {
        console.error('Cross-world load failed:', error);
        if (!offerNewerContentUpdate(error)) toastError(error, { headline: i18n.t(($) => $.play.gameView.saveWorldLoadFailed) });
        return false;
      }
    }
    const loaded = await loadGame(id, authoredLocations, authoredStats, authoredEntities, worldOverview.vrmStore, worldItems, savedOwnerTraits, authoredConnections, inPlay.isEntityOn, worldEffects ?? []);
    // A loaded game starts with no dots, from its own state.
    if (loaded && mounted.current) {
      abandonPlay();
      rebaseRightDots();
    }
    return loaded;
  };
  const menuModal = (directActions: boolean) => (
    <MenuModal
      directActions={directActions}
      onSettingsClick={() => openSettings()}
      onReportBug={canReportBug ? () => openFeedback('bug', null) : undefined}
      onSave={handleMenuSave}
      onLoad={handleMenuLoad}
      worldOverview={worldOverview}
      worldId={worldId ? String(worldId) : undefined}
      onExit={() => setShowExitConfirm(true)}
      onEditWorld={() => setIsEditingWorld(true)}
      onShowAiContext={() => setIsDebugOpen(true)}
    />
  );

  return (
    <div
      className={`flex ${isMobile ? "flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]" : `p-4 ${GAME_VIEW_CONTAINER}`} app-viewport isolate text-label md:text-body bg-background overflow-hidden`}
      data-game-raised-panels={!isMobile && !uiHidden ? "" : undefined}
      {...GAME_VIEW_PROPS}
    >
      {(locationBackground || devBackdrop) && (
        <LocationBackdrop
          image={devBackdrop?.data ?? backdrop}
          overlay={backgroundOverlay}
          overlayHidden={uiHidden}
        />
      )}
      <WeatherBackground
        kind={weatherBg.kind}
        mode={weatherBg.mode}
        plain={!devBackdrop && (!locationBackground || !backdrop)}
        mask={weatherBg.mask}
        art={backdrop && (isLayeredPicture(backdrop) ? backdrop.canvas : backdrop)}
      />
      <WeatherForeground kind={weatherFg} play={weatherChange?.seq ?? 0} />
      {/* DEV: `#dev?…&weatherBar` shows a bar that steps through every weather, flips day and night and swaps backdrop art. */}
      {import.meta.env.DEV && window.location.hash.includes('weatherBar') && (
        <DevWeatherBar
          kind={weather}
          onKind={(kind) => fireWeatherRef.current(kind)}
          day={isDaylight(gameTime, calendar)}
          onToggleDay={() => setGameTime((t) => t + (calendar?.hoursPerDay ?? 24) / 2)}
          backdrop={devBackdrop?.name ?? null}
          onNextBackdrop={nextDevBackdrop}
        />
      )}
      {/* Above the location art, behind the panels and buttons. Windows desktop only. */}
      <div aria-hidden data-window-corner-gradient="" className="window-corner-gradient -z-[5] hidden [[data-window-overlay]_&]:block" />

      {!uiHidden && (isMobile ? (
        <Tabs value={mobilePanel} onValueChange={(next) => setMobilePanel(next as MobilePanel)} className="flex-grow min-h-0 flex flex-col">
          <div className="flex shrink-0 items-center gap-1 mb-1">
            <CollapsingTabsList aria-label={t(($) => $.play.gameView.mobileTabs.label)} value={mobilePanel} tabs={MOBILE_PANEL_TABS} follow={mobileSwipe} className="flex-1" />
            {/* The single menu joins the tab row on mobile. */}
            {menuModal(false)}
          </div>
          <MobilePanelStage
            tabs={MOBILE_PANEL_TABS}
            value={mobilePanel}
            onValueChange={setMobilePanel}
            progress={mobileSwipe}
            renderPanel={(panel) => (panel === "character" ? leftPanel : panel === "game" ? middlePanel : rightPanel)}
          />
        </Tabs>
      ) : (
        <>
          <SideColumn
            side="left"
            motion={leftMotion}
            rail={(
              <PanelRail
                side="left"
                label={t(($) => $.play.gameView.header.railStory)}
                tabs={LEFT_PANEL_TABS}
                top={(
                  <>
                    <RailAction icon={<ArrowLeft className="h-5 w-5" />} label={t(($) => $.play.gameView.header.railExit)} tip={t(($) => $.play.gameView.header.exitToMainMenu)} onClick={() => setShowExitConfirm(true)} />
                    <MusicVolumeControl placement="rail" />
                  </>
                )}
                openTab={openDrawerSide === 'left' ? leftTab : undefined}
                onOpen={(tab) => openDrawer('left', tab)}
                onClose={closeDrawer}
              />
            )}
            panel={leftHost}
          />
          {sideStrip('left', leftCollapsed, setLeftCollapsed)}
          <NarrationColumn left={leftMotion} right={rightMotion} width={storyWidth}>{middlePanel}</NarrationColumn>
          {sideStrip('right', rightCollapsed, setRightCollapsed)}
          <SideColumn
            side="right"
            motion={rightMotion}
            rail={rightPanelAt('docked', true)}
            // Collapsed, the right side's drawer is its own mount, outside the column.
            panel={(docked) => docked && rightPanel}
          />
          {rightDrawer}
        </>
      ))}

      {/* Hide-UI toggle: reveals the background image. While the UI is hidden the button fades out completely
          until hovered. Hidden on mobile — the panels already fill the screen there, so it isn't needed. */}
      {!isMobile && (
      <Tip tip={uiHidden ? t(($) => $.play.gameView.header.showUi) : t(($) => $.play.gameView.header.hideUi)}>
        <Button
          onClick={() => { setUiHidden((h) => !h); closeDrawer(); }}
          className={`absolute bottom-2 left-2 z-30 flex items-center justify-center rounded-full w-10 h-10 p-0 transition-opacity ${
            uiHidden ? "opacity-0 hover:opacity-100" : "opacity-100"
          }`}
        >
          {uiHidden ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
        </Button>
      </Tip>
      )}
      {/* With the UI hidden, the location's other visible pictures page in from the screen edges. */}
      {!isMobile && uiHidden && locationBackground && !devBackdrop && backdropCount > 1 && ([-1, 1] as const).map((dir) => (
        <Tip key={dir} tip={dir < 0 ? t(($) => $.game.gallery.previousImage) : t(($) => $.game.gallery.nextImage)}>
          <Button
            onClick={() => stepBackdrop(dir)}
            className={`absolute top-1/2 -translate-y-1/2 ${dir < 0 ? "left-2" : "right-2"} z-30 flex items-center justify-center rounded-full w-10 h-10 p-0 transition-opacity opacity-0 hover:opacity-100 focus-visible:opacity-100`}
          >
            {dir < 0 ? <ChevronLeft className="h-5 w-5" /> : <ChevronRight className="h-5 w-5" />}
          </Button>
        </Tip>
      ))}

      {/* The right column's header. */}
      {!uiHidden && !isMobile && (
      <div ref={headerWidthRef} className="absolute top-2 right-[calc(0.5rem+var(--window-buttons-width))] flex gap-2">
        {menuModal(true)}
      </div>
      )}
      <ConfirmDialog
        open={showExitConfirm}
        onOpenChange={setShowExitConfirm}
        title={EXIT_TO_MENU_PROMPT.title}
        icon={<DoorOpen className="h-4 w-4" />}
        description={EXIT_TO_MENU_PROMPT.description}
        onConfirm={onExitToMenu}
      />

      {/* Modals */}
      {readmeText && (
        <ReadmeModal
          readme={readmeResolved}
          open={showReadmeModal}
          onOpenChange={setShowReadmeModal}
          show={showReadme(worldId)}
          onShowChange={(s) => setShowReadme(worldId, s)}
        />
      )}

      {selectedStranger && (
        <StrangerModal
          entity={allEntities.find((e) => e.id === selectedStranger.entityId) ?? null}
          label={selectedStranger.label}
          isOpen
          onOpenChange={(open) => { if (!open) setSelectedStranger(null); }}
        />
      )}

      {selectedEntity && (() => {
        // A runtime-discovered character only ever gets the one generated description, stored as the
        // AI-facing field, so show that as its player description or the modal reads "No description
        // provided". Scoped to discovered characters: an authored entity's aiDescription is author-only
        // notes and must never surface to the player.
        // The persona opens from the Entities tab too, though it is never part of the cast.
        const found = allEntities.find((f) => f.name === selectedEntity)
          ?? (persona?.entity.name === selectedEntity ? persona.entity : null);
        const isDiscovered = !!found && discoveredEntities.some((d) => d.entity.name === found.name);
        const shown = found && isDiscovered && !found.playerDescription?.trim()
          ? { ...found, playerDescription: found.aiDescription }
          : found;
        return (
          <EntityModal
            entity={shown}
            isOpen={isEntityModalOpen}
            onOpenChange={setIsEntityModalOpen}
            // Edit + regenerate are offered for discovered characters only; an authored entity belongs to
            // the world, which play never writes.
            editing={found && isDiscovered ? {
              waiting: regenWaiting,
              onSave: (text) => updateDiscoveredDescription(found.id, text),
              onRegenerate: (signal) => regenerateDiscoveredDescription(found, signal),
            } : undefined}
            diary={found ? { count: readEntryCount(popupDiaries, found.name), onOpen: () => openMemories({ diary: found.name }) } : undefined}
            inventorySettle={inventorySettle}
          />
        );
      })()}

      <LocationModal
        isOpen={isLocationModalOpen}
        onOpenChange={setIsLocationModalOpen}
        locations={locations}
        connections={connections}
        currentLocationId={currentLocation?.id ?? null}
        entitiesAt={mapEntities}
        mapBackground={mapBackdrop}
        changeLocation={travel}
        resolveText={resolvePH}
        canEnter={canEnterFromHere}
        lockLineOf={inPlay.lockLine}
      />


      {/* Edit-world popup: non-fullscreen; keeps GameViewer + live session mounted */}
      <Dialog
        open={isEditingWorld}
        onOpenChange={(open) => {
          if (open) { setIsEditingWorld(true); return; }
          // Guard close (X / Esc / overlay): the same leave as any other.
          leaveEditorThen(() => {}, () => {});
        }}
      >
        <DialogContent surface="worldEditor" aria-describedby={undefined} className="max-w-[95vw] w-[95vw] h-[90dvh] p-0 overflow-hidden">
          <DialogTitle className="sr-only">{t(($) => $.play.gameView.worldEditorTitle)}</DialogTitle>
          <WorldEditor
            embedded
            inGame
            onClose={() => setIsEditingWorld(false)}
            initialTab={surfaceNav.tab('worldEditor')}
            initialBenchTab={surfaceNav.tab('worldEditorBench')}
            initialBenchLocation={(surfaceNav.tab('worldEditorBench') && cantFitBenchLocation) || undefined}
            initialTarget={surfaceNav.target}
            requestKey={surfaceNav.key}
            exitRef={editorExit}
          />
        </DialogContent>
      </Dialog>
      <UnsavedChangesDialog
        open={showEditorExitPrompt && !worldChangedElsewhere}
        // A dismissal is a refusal of whatever waited on the prompt.
        onOpenChange={(open) => { setShowEditorExitPrompt(open); if (!open) takeEditorLeave()?.cancel(); }}
        autoSaved={editorPromptAutoSaved}
        // The editor saves and discards, so the prompt shares autosave's lock and its failure toast.
        onSave={async () => {
          // No editor means nothing to save; the prompt stays up rather than close on a save that never ran.
          const exit = editorExit.current;
          if (!exit) return;
          const next = takeEditorLeave();
          const saved = await exit.save();
          if (!mounted.current) return;
          setShowEditorExitPrompt(false);
          // A failed save stops the request and keeps the editor open with its edits, as the menu editor does.
          if (saved) { setIsEditingWorld(false); next?.then(); } else next?.cancel();
        }}
        onExit={() => {
          const next = takeEditorLeave();
          setShowEditorExitPrompt(false);
          const leave = () => { setIsEditingWorld(false); next?.then(); };
          if (editorExit.current) editorExit.current.discard(leave); else leave();
        }}
      />
      {/* A surface request for the main menu asks the in-game Exit's question, then the editor's. */}
      <ConfirmDialog
        open={leaveForMenu !== null}
        onOpenChange={(open) => {
          if (open) return;
          if (!leavingForMenu.current) leaveForMenu?.cancel();
          leavingForMenu.current = false;
          setLeaveForMenu(null);
        }}
        title={EXIT_TO_MENU_PROMPT.title}
        icon={<DoorOpen className="h-4 w-4" />}
        description={EXIT_TO_MENU_PROMPT.description}
        onConfirm={() => {
          leavingForMenu.current = true;
          const { then, cancel } = leaveForMenu ?? { then: () => {}, cancel: () => {} };
          leaveEditorThen(() => { onExitToMenu(); then(); }, cancel);
        }}
      />

      {import.meta.env.DEV && devMentionReadingOpen && (
        <MentionReadingDevDialog
          open
          onOpenChange={setDevMentionReadingOpen}
          history={fullMessageHistory}
          readings={mentionReadings}
          cast={allEntities}
        />
      )}
      {/* Full AI context sent each turn, paginated by turn */}
      <Dialog open={isDebugOpen} onOpenChange={setIsDebugOpen}>
        <DialogContent surface="aiContext" aria-describedby={undefined} className={AI_CONTEXT_DIALOG_SIZE}>
          <RenderMounted render={() => {
            const palette = HIGHLIGHT_PALETTE;
            // Stable per-entry color + name lookups (by the live dictionary's order), shared by the legend,
            // the inline match-chips, and the reason popovers so one accent always means one entry.
            const colorMap: Record<string, string> = {};
            const nameById = new Map<string, string>();
            dictionary.forEach((entry, i) => {
              colorMap[entry.id] = palette[i % palette.length];
              nameById.set(entry.id, entry.name || parseKeywords(entry)[0] || t(($) => $.play.gameView.aiContext.unnamed));
            });
            // Search marks the text where it stands and steps between the marks. It never rewrites what
            // is on screen, so the regions, the chat stagger, and the dictionary highlights all survive it.
            const findTerms = debugFindTerms;
            const searchActive = findTerms.length > 0;
            // Page = turn; show the requests captured for the currently selected (visible) turn.
            const totalDebugPages = visibleDebugTurns.length;
            const pageIndex = Math.min(Math.max(debugPage, 1), Math.max(totalDebugPages, 1)) - 1;
            const currentTurn = visibleDebugTurns[pageIndex];
            const currentRequests = currentTurn?.requests ?? [];
            /* Every block of this turn, in the order the viewer draws them: each request's input blocks
               (System Prompt region before Messages, as the anatomy lays them out), then its raw output.
               Numbering the hits over that sequence is what makes "3 of 11" mean the third mention of the
               turn, whatever the reader has collapsed. */
            const findChunks = currentRequests.flatMap((req, i) => {
              const regions = anatomyRegions(toAnatomyBlocks(req.messages, req.anatomy));
              const inputs = [...regions.system, ...regions.messages].map(([block, bi]) => ({ blockIndex: bi, text: block.content }));
              const chunks = inputs.map(({ blockIndex, text }) => ({
                key: `${i}:in:${blockIndex}`, group: `group-${i}`, section: i as string | number, request: i, text,
              }));
              if (req.reasoning) {
                chunks.push({ key: `${i}:reasoning`, group: `group-${i}`, section: `reasoning-${i}`, request: i, text: req.reasoning });
              }
              if (typeof req.response === "string") {
                chunks.push({ key: `${i}:out`, group: `group-${i}`, section: `out-${i}`, request: i, text: req.response });
              }
              return chunks;
            });
            const findPlan = planFindHits(findChunks.map((c) => c.text), findTerms);
            const findByKey = new Map(findChunks.map((c, k) => [c.key, findPlan.blocks[k]]));
            // Which request and section owns each hit, so navigating to one opens whatever hides it, and
            // how many hits each request holds, which is what decides the fold.
            const hitOwners: { group: string; section: string | number }[] = [];
            const hitsPerRequest = currentRequests.map(() => 0);
            findChunks.forEach((chunk, k) => {
              hitsPerRequest[chunk.request] += findPlan.blocks[k].hits.length;
              findPlan.blocks[k].hits.forEach(() => hitOwners.push({ group: chunk.group, section: chunk.section }));
            });
            const hitTotal = findPlan.total;
            const currentHit = hitTotal > 0 ? Math.min(debugHitIndex, hitTotal - 1) : 0;
            const goToHit = (next: number) => {
              if (hitTotal === 0) return;
              const wrapped = ((next % hitTotal) + hitTotal) % hitTotal;
              const owner = hitOwners[wrapped];
              // A hit inside something collapsed is still a hit; opening it is part of going there.
              if (owner) setCollapsedDebug((prev) => ({ ...prev, [owner.group]: false, [owner.section]: false }));
              debugHitRef.current = wrapped;
              setDebugHitIndex(wrapped);
            };
            const stepHit = (delta: number) => goToHit(debugHitRef.current + delta);
            // One inline match-chip: the entry it belongs to plus the exact hit behind it (drives the popover).
            interface DictChip { entryId: string; color: string; activation: EntryActivation; hit: MatchHit; }
            // A rendered run of text — plain, a legacy flat color mark (hydrations), or a dictionary match-chip.
            interface Seg { text: string; color?: string; chip?: DictChip; }
            // Dictionary highlighter — the truthful path. Marks ONLY the real activation hits, located inside
            // the exact scanned strings (`dict.sources`) captured for this turn, so a highlight means the text
            // genuinely drove an entry to activate. `dict` is undefined for non-narration requests and raw
            // output (never scanned) — those render plain. Honors the legend toggles.
            const buildDictSegments = (text: string, dict?: DictionaryDebug): Seg[] => {
              if (!dict) return text ? [{ text }] : [];
              // Locate real activation hits (lib does the offset math + overlap resolution); paint on the color.
              return locateMatches(
                text,
                dict.report,
                dict.sources,
                (entryId) => disabledHighlights[entryId] || !colorMap[entryId],
              ).map((seg) =>
                seg.chip
                  ? { text: seg.text, color: colorMap[seg.chip.entryId], chip: { entryId: seg.chip.entryId, color: colorMap[seg.chip.entryId], activation: seg.chip.activation, hit: seg.chip.hit } }
                  : { text: seg.text },
              );
            };
            // Hydration highlighter: no section/declaration logic — just mark the (active) hydration terms.
            const buildHydrationSegments = (text: string, rules: HighlightRule[]): HighlightSegment[] =>
              highlightSegments(text, rules);
            // Human labels for a scanned region + an entry's match rule, shown in the reason popover.
            // Scene regions are the prompt token that produced the block, so the label names the scope the
            // player actually sees in the prompt (here / sub-locations / nearby).
            // Each label fills the region of the "Matched … in" sentence only.
            const regionLabel = (region: string): string => {
              if (region === "action") return t(($) => $.play.gameView.aiContext.matchedIn.action);
              if (region === "notes") return t(($) => $.play.gameView.aiContext.matchedIn.notes);
              if (region.startsWith("history:")) return t(($) => $.play.gameView.aiContext.matchedIn.history);
              if (region.startsWith("recursion:")) {
                const src = nameById.get(region.slice("recursion:".length));
                return src ? t(($) => $.play.gameView.aiContext.matchedIn.valueOf, { name: src }) : t(($) => $.play.gameView.aiContext.matchedIn.anotherValue);
              }
              if (region.startsWith("<LOCATION") || region.startsWith("<ENTITIES")) {
                return sceneRegionLabel(region.startsWith("<LOCATION"), tokenVariant(region) ?? "");
              }
              return region;
            };
            const sceneRegionLabel = (location: boolean, variant: string): string => {
              const summary = variant.includes("summary");
              if (variant.includes("sublocations")) {
                if (location) return summary ? t(($) => $.play.gameView.aiContext.matchedIn.locationSublocationsSummary) : t(($) => $.play.gameView.aiContext.matchedIn.locationSublocations);
                return summary ? t(($) => $.play.gameView.aiContext.matchedIn.entitiesSublocationsSummary) : t(($) => $.play.gameView.aiContext.matchedIn.entitiesSublocations);
              }
              if (variant.includes("reachable")) {
                if (location) return summary ? t(($) => $.play.gameView.aiContext.matchedIn.locationNearbySummary) : t(($) => $.play.gameView.aiContext.matchedIn.locationNearby);
                return summary ? t(($) => $.play.gameView.aiContext.matchedIn.entitiesNearbySummary) : t(($) => $.play.gameView.aiContext.matchedIn.entitiesNearby);
              }
              if (variant.includes("destinations")) {
                if (location) return summary ? t(($) => $.play.gameView.aiContext.matchedIn.locationDestinationsSummary) : t(($) => $.play.gameView.aiContext.matchedIn.locationDestinations);
                return summary ? t(($) => $.play.gameView.aiContext.matchedIn.entitiesDestinationsSummary) : t(($) => $.play.gameView.aiContext.matchedIn.entitiesDestinations);
              }
              if (variant.includes("known")) {
                if (location) return summary ? t(($) => $.play.gameView.aiContext.matchedIn.locationKnownSummary) : t(($) => $.play.gameView.aiContext.matchedIn.locationKnown);
                return summary ? t(($) => $.play.gameView.aiContext.matchedIn.entitiesKnownSummary) : t(($) => $.play.gameView.aiContext.matchedIn.entitiesKnown);
              }
              if (location) return summary ? t(($) => $.play.gameView.aiContext.matchedIn.locationHereSummary) : t(($) => $.play.gameView.aiContext.matchedIn.locationHere);
              return summary ? t(($) => $.play.gameView.aiContext.matchedIn.entitiesHereSummary) : t(($) => $.play.gameView.aiContext.matchedIn.entitiesHere);
            };
            const ruleLabel = (rule: MatchRule): string => {
              const parts = [rule.regex ? t(($) => $.play.gameView.aiContext.rule.regex)
                : rule.wholeWord ? t(($) => $.play.gameView.aiContext.rule.wholeWord)
                : t(($) => $.play.gameView.aiContext.rule.substring)];
              if (rule.regex && rule.wholeWord) parts.push(t(($) => $.play.gameView.aiContext.rule.wholeWord));
              if (rule.caseSensitive) parts.push(t(($) => $.play.gameView.aiContext.rule.caseSensitive));
              return formatList(parts, 'unit');
            };
            const reasonBadge = (reason: EntryActivation["reason"]): string =>
              reason === "constant" ? t(($) => $.play.gameView.aiContext.reason.constant)
              : reason === "recursive" ? t(($) => $.play.gameView.aiContext.reason.recursive)
              : reason === "semantic" ? t(($) => $.play.gameView.aiContext.reason.semantic)
              : t(($) => $.play.gameView.aiContext.reason.keyword);
            const secondaryLine = (sec: NonNullable<EntryActivation["secondary"]>): string => {
              const keywords = formatList(sec.keywords.map((keyword) => t(($) => $.play.gameView.aiContext.quotedKeyword, { keyword })), 'unit');
              const s = { keywords };
              if (sec.requireAll) {
                if (sec.present) return sec.exclude ? t(($) => $.play.gameView.aiContext.secondary.allPresentInverted, s) : t(($) => $.play.gameView.aiContext.secondary.allPresent, s);
                return sec.exclude ? t(($) => $.play.gameView.aiContext.secondary.allAbsentInverted, s) : t(($) => $.play.gameView.aiContext.secondary.allAbsent, s);
              }
              if (sec.present) return sec.exclude ? t(($) => $.play.gameView.aiContext.secondary.anyPresentInverted, s) : t(($) => $.play.gameView.aiContext.secondary.anyPresent, s);
              return sec.exclude ? t(($) => $.play.gameView.aiContext.secondary.anyAbsentInverted, s) : t(($) => $.play.gameView.aiContext.secondary.anyAbsent, s);
            };
            // The "why it fired" popover for one match-chip.
            const renderReason = (chip: DictChip) => {
              const { activation: act, hit } = chip;
              const sec = act.secondary;
              return (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">{nameById.get(chip.entryId) ?? t(($) => $.play.gameView.aiContext.unnamed)}</span>
                    <span className="rounded px-1 py-0.5 text-[10px]" style={{ backgroundColor: chip.color, color: "#000" }}>
                      {reasonBadge(act.reason)}
                    </span>
                  </div>
                  <div>
                    {hit.keyword !== hit.matchedText ? (
                      <Trans
                        t={t}
                        i18nKey={($) => $.play.gameView.aiContext.matchedKeyword}
                        components={{ match: <span className="font-medium" />, text: <>{hit.matchedText}</>, region: <>{regionLabel(hit.region)}</>, code: <code />, keyword: <>{hit.keyword}</> }}
                      />
                    ) : (
                      <Trans
                        t={t}
                        i18nKey={($) => $.play.gameView.aiContext.matched}
                        components={{ match: <span className="font-medium" />, text: <>{hit.matchedText}</>, region: <>{regionLabel(hit.region)}</> }}
                      />
                    )}
                  </div>
                  <div className="text-muted-foreground">{t(($) => $.play.gameView.aiContext.matchRule, { rule: ruleLabel(act.rule) })}</div>
                  {sec ? <div className="text-muted-foreground">{secondaryLine(sec)}</div> : null}
                </div>
              );
            };
            /* A search hit's face: one amber accent over whatever the highlighters already drew, with a
               stronger fill for the hit being read. On a dictionary chip the accent is a ring, so the
               entry keeps its own color and its popover keeps answering — a find mark opens nothing. */
            const findFill = (find: FindMarked<Seg>["find"], onChip: boolean) => {
              if (!find) return "";
              const current = find.index === currentHit;
              if (onChip) return current ? "ring-2 ring-amber-600" : "ring-1 ring-amber-500";
              return current
                ? "bg-amber-400 text-black ring-2 ring-amber-600"
                : "bg-amber-200 text-black ring-1 ring-amber-500";
            };
            // Only the run holding a hit's first character is addressable, so a hit split across runs is
            // still one place to scroll to and one tick on the ruler.
            const findAttrs = (find: FindMarked<Seg>["find"]) =>
              find?.head ? { "data-find-hit": String(find.index) } : {};
            const renderSegs = (segs: FindMarked<Seg>[]) =>
              segs.map((seg, k) => {
                if (seg.chip) {
                  return (
                    <Popover key={k}>
                      <PopoverTrigger asChild>
                        <mark
                          {...findAttrs(seg.find)}
                          style={{ backgroundColor: seg.color, color: "#000" }}
                          className={`rounded px-0.5 cursor-pointer hover:ring-2 hover:ring-ring ${findFill(seg.find, true)}`}
                        >
                          {seg.text}
                        </mark>
                      </PopoverTrigger>
                      <PopoverContent align="start" className="w-72 text-meta">
                        {renderReason(seg.chip)}
                      </PopoverContent>
                    </Popover>
                  );
                }
                if (seg.color) {
                  return (
                    <mark
                      key={k}
                      {...findAttrs(seg.find)}
                      style={{ backgroundColor: seg.color, color: "#000" }}
                      className={`rounded px-0.5 ${findFill(seg.find, true)}`}
                    >
                      {seg.text}
                    </mark>
                  );
                }
                return seg.find ? (
                  <mark key={k} {...findAttrs(seg.find)} className={`rounded px-0.5 ${findFill(seg.find, false)}`}>
                    {seg.text}
                  </mark>
                ) : (
                  <span key={k}>{seg.text}</span>
                );
              });
            // This turn's narration activation report drives the legend's activated/dimmed state.
            const activationById = new Map(
              (currentRequests.find((r) => r.type === "narration")?.dictionary?.report ?? []).map((a) => [a.entryId, a]),
            );
            // The hydration signal for this turn: the action's keywords (matched vs summaries) + the action's
            // entities (matched vs participation) — exactly what selectRehydrations sees. Deduped, colored.
            const hydrationTerms: string[] = [];
            const hydrationColorMap: Record<string, string> = {};
            {
              const seen = new Set<string>();
              const action = currentTurn?.action || "";
              const raw = [
                ...extractKeywords(action, dictionary),
                ...findEntityNames(action, allEntities, { requireCapital: false }),
              ];
              for (const term of raw) {
                const key = term.toLowerCase();
                if (term && !seen.has(key)) {
                  seen.add(key);
                  hydrationColorMap[key] = palette[hydrationTerms.length % palette.length];
                  hydrationTerms.push(term);
                }
              }
            }
            const activeHydrationRules: HighlightRule[] = hydrationTerms
              .filter((term) => !disabledHydrations[term])
              .map((term) => ({ term, color: hydrationColorMap[term.toLowerCase()] }));
            // Per-block segmenter honoring the mode. Hydrations mark only inside the narration request;
            // dictionary marks come from that request's captured activation and never touch the raw output.
            const segmentsFor = (text: string, req: AiRequestRecord, isOutput: boolean): Seg[] =>
              debugHighlightMode === "hydrations"
                ? buildHydrationSegments(text, req.type === "narration" ? activeHydrationRules : [])
                : buildDictSegments(text, isOutput ? undefined : req.dictionary);
            /* One slice of one block, marked by the highlighters and then by the search. `key` names the
               block in this turn's hit plan and `start` is where the slice begins inside it, so a block
               drawn in pieces still marks the same hits under the same numbers. */
            const renderBlock = (text: string, req: AiRequestRecord, isOutput: boolean, key: string, start = 0) => {
              const segs = segmentsFor(text, req, isOutput);
              const plan = searchActive ? findByKey.get(key) : undefined;
              return renderSegs(plan ? markFindHits(segs, plan.hits, start, plan.base) : segs);
            };
            // The memory digest for this turn (stored on its assistant message), if one has been generated.
            const currentParsed = currentTurn?.turnId ? parsedTurnById(fullMessageHistory, currentTurn.turnId) : undefined;
            const currentSummary = currentParsed ? turnMemory(currentParsed) : undefined;
            // Collapse keys: one per request group ("group-<i>"), one per request body, plus one per
            // captured reasoning ("reasoning-<i>") and raw output ("out-<i>"). Collapse/expand all toggles every level.
            const collapseKeys: (string | number)[] = [];
            currentRequests.forEach((req, i) => {
              collapseKeys.push(`group-${i}`);
              collapseKeys.push(i);
              if (req.reasoning) collapseKeys.push(`reasoning-${i}`);
              if (typeof req.response === "string") collapseKeys.push(`out-${i}`);
            });
            const allCollapsed =
              collapseKeys.length > 0 && collapseKeys.every((k) => collapsedDebug[k]);
            const toggleAll = () => {
              if (allCollapsed) {
                setCollapsedDebug({});
              } else {
                const next: Record<string | number, boolean> = {};
                collapseKeys.forEach((k) => { next[k] = true; });
                setCollapsedDebug(next);
              }
            };
            // The search effect above resets the hit position when the text empties.
            const clearSearch = () => {
              setDebugSearch("");
              debugSearchInputRef.current?.focus();
            };
            return (
              <>
                {/* The header row: the title beside the search field. Below md the title goes back to
                    being screen-reader-only. */}
                <div className={cn(dialogTitleRow, 'gap-2 flex-shrink-0')}>
                  <DialogTitle className="sr-only md:not-sr-only md:flex md:flex-shrink-0 md:items-center md:gap-1.5">
                    <ScrollText className="h-4 w-4" />
                    {t(($) => $.play.gameView.aiContext.title)}
                  </DialogTitle>
                  {/* The find controls share the search field's frame, so the toolbar keeps its one row. */}
                  <div className="relative min-w-0 flex-grow">
                    <Search className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      ref={debugSearchInputRef}
                      value={debugSearch}
                      onChange={(e) => setDebugSearch(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key !== "Enter") return;
                        e.preventDefault();
                        stepHit(e.shiftKey ? -1 : 1);
                      }}
                      placeholder={t(($) => $.play.gameView.aiContext.searchPlaceholder)}
                      className={`pl-8 ${debugSearch !== "" ? "pr-36" : ""}`}
                    />
                    {/* Any text shows the group. The X follows the counter, whose width changes with the count. */}
                    {debugSearch !== "" && (
                      <div className="absolute right-1 top-1/2 flex -translate-y-1/2 items-center gap-0.5">
                        <Meta className="px-1 tabular-nums">
                          {t(($) => $.play.gameView.aiContext.hitCount, { current: hitTotal > 0 ? currentHit + 1 : 0, total: hitTotal })}
                        </Meta>
                        <ClearSearchButton size="sm" onClick={clearSearch} />
                        <Tip tip={t(($) => $.play.gameView.aiContext.previousMatchTip)}>
                          <button
                            type="button"
                            onClick={() => stepHit(-1)}
                            disabled={hitTotal === 0}
                            aria-label={t(($) => $.play.gameView.aiContext.previousMatch)}
                            className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-40"
                          >
                            <ChevronUp className="h-4 w-4" />
                          </button>
                        </Tip>
                        <Tip tip={t(($) => $.play.gameView.aiContext.nextMatchTip)}>
                          <button
                            type="button"
                            onClick={() => stepHit(1)}
                            disabled={hitTotal === 0}
                            aria-label={t(($) => $.play.gameView.aiContext.nextMatch)}
                            className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-40"
                          >
                            <ChevronDown className="h-4 w-4" />
                          </button>
                        </Tip>
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 flex-shrink-0 text-meta">
                  {/* Highlight-mode toggle: dictionary entries vs the per-turn rehydration signal. */}
                  <div className="inline-flex flex-shrink-0 overflow-hidden rounded border border-border">
                    {/* eslint-disable-next-line i18next/no-literal-string -- highlight mode ids, not text */}
                    {(["dictionary", "hydrations"] as const).map((m) => (
                      <button
                        key={m}
                        onClick={() => setDebugHighlightMode(m)}
                        className={`px-2 py-0.5 ${
                          debugHighlightMode === m ? "bg-muted font-medium" : "text-muted-foreground"
                        }`}
                      >
                        {m === "dictionary" ? t(($) => $.play.gameView.aiContext.dictionaryMode) : t(($) => $.play.gameView.aiContext.hydrationsMode)}
                      </button>
                    ))}
                  </div>
                  {debugHighlightMode === "dictionary" ? (
                    dictionary.length > 0 ? (
                      dictionary.map((entry) => {
                        // Only entries that actually activated this turn are togglable; the rest read as
                        // dimmed, non-interactive tags so the full set stays visible.
                        const activation = activationById.get(entry.id);
                        const activated = !!activation?.activated;
                        // Semantic activations have no text span to highlight, so the legend chip is
                        // their visible evidence: ≈ plus the similarity in the tooltip.
                        const semantic = activation?.reason === "semantic";
                        const label = (semantic ? "≈ " : "") + (entry.name || parseKeywords(entry)[0] || t(($) => $.play.gameView.aiContext.unnamed));
                        if (!activated) {
                          return (
                            <Tip key={entry.id} tip={t(($) => $.play.gameView.aiContext.notActivated)} labelsChild={false}>
                              <span className="rounded border border-border px-1.5 py-0.5 opacity-40 text-muted-foreground">
                                {label}
                              </span>
                            </Tip>
                          );
                        }
                        const disabled = disabledHighlights[entry.id];
                        return (
                          <Tip
                            key={entry.id}
                            labelsChild={false}
                            tip={
                              semantic
                                ? t(($) => $.play.gameView.aiContext.activatedByMeaning, { similarity: activation?.semanticSimilarity != null ? formatNumber(activation.semanticSimilarity, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "?" })
                                : disabled ? t(($) => $.play.gameView.aiContext.showHighlights) : t(($) => $.play.gameView.aiContext.hideHighlights)
                            }
                          >
                            <button
                              onClick={() =>
                                setDisabledHighlights((prev) => ({ ...prev, [entry.id]: !prev[entry.id] }))
                              }
                              className="rounded border px-1.5 py-0.5"
                              style={
                                disabled
                                  ? { borderColor: colorMap[entry.id], opacity: 0.5 }
                                  : { backgroundColor: colorMap[entry.id], borderColor: colorMap[entry.id], color: "#000" }
                              }
                            >
                              {label}
                            </button>
                          </Tip>
                        );
                      })
                    ) : (
                      <span className="text-muted-foreground">{t(($) => $.play.gameView.aiContext.noDictionaryEntries)}</span>
                    )
                  ) : hydrationTerms.length > 0 ? (
                    hydrationTerms.map((term) => {
                      const disabled = disabledHydrations[term];
                      const color = hydrationColorMap[term.toLowerCase()];
                      return (
                        <Tip
                          key={term}
                          labelsChild={false}
                          tip={disabled ? t(($) => $.play.gameView.aiContext.enableHighlight) : t(($) => $.play.gameView.aiContext.disableHighlight)}
                        >
                          <button
                            onClick={() =>
                              setDisabledHydrations((prev) => ({ ...prev, [term]: !prev[term] }))
                            }
                            className="rounded border px-1.5 py-0.5"
                            style={
                              disabled
                                ? { borderColor: color, opacity: 0.5 }
                                : { backgroundColor: color, borderColor: color, color: "#000" }
                            }
                          >
                            {term}
                          </button>
                        </Tip>
                      );
                    })
                  ) : (
                    <span className="text-muted-foreground">{t(($) => $.play.gameView.aiContext.noHydrationTerms)}</span>
                  )}
                </div>
                {/* The turn line and the view controls share one row: the text truncates on the left,
                    the buttons keep their size on the right and wrap among themselves when the row is short. */}
                <div className="flex items-center gap-2 flex-shrink-0">
                  <div data-content-clamp={currentTurn?.action ? "" : undefined} className="min-w-0 flex-grow truncate text-meta text-muted-foreground">
                    {currentTurn && (
                      <>
                        <span className={currentTurn.regenerated || currentTurn.pruned ? "line-through" : ""}>
                          {currentTurn.action
                            ? t(($) => $.play.gameView.aiContext.turnOfAction, { turn: pageIndex + 1, total: totalDebugPages, action: currentTurn.action })
                            : t(($) => $.play.gameView.aiContext.turnOf, { turn: pageIndex + 1, total: totalDebugPages })}
                        </span>
                        {currentTurn.regenerated ? (
                          <span className="ml-2 font-medium text-warning">{t(($) => $.play.gameView.aiContext.regenerated)}</span>
                        ) : currentTurn.pruned ? (
                          <span className="ml-2 font-medium text-warning">{t(($) => $.play.gameView.aiContext.pruned)}</span>
                        ) : null}
                      </>
                    )}
                  </div>
                  <div className="flex min-w-0 flex-wrap items-center justify-end gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={toggleAll}
                      disabled={currentRequests.length === 0}
                      className="h-8 flex-shrink-0 gap-1"
                    >
                      {allCollapsed ? (
                        <ChevronsUpDown className="h-4 w-4" />
                      ) : (
                        <ChevronsDownUp className="h-4 w-4" />
                      )}
                      {allCollapsed ? t(($) => $.play.gameView.aiContext.expandAll) : t(($) => $.play.gameView.aiContext.collapseAll)}
                    </Button>
                    <label className="flex flex-shrink-0 items-center gap-1.5 text-meta text-muted-foreground cursor-pointer select-none">
                      <Checkbox
                        checked={debugCurrentContextOnly}
                        onCheckedChange={(checked) => setDebugCurrentContextOnly(checked === true)}
                      />
                      {t(($) => $.play.gameView.aiContext.currentContextOnly)}
                    </label>
                    {/* The full turn history, exactly the structure this viewer draws, for a bug report. */}
                    <AiContextExportButton data={debugTurns} name={worldOverview?.name || t(($) => $.play.gameView.aiContext.exportFallbackName)} tip={t(($) => $.play.gameView.aiContext.exportTip)} disabled={debugTurns.length === 0} blockedReason={playBlock(supporterCopy, carriedSupporterCopy, 'exportAiContext')} />
                  </div>
                </div>
                {showSilentRequests && currentSummary && (
                  <div className="flex-shrink-0 rounded-md border border-border bg-muted/40 p-2 text-meta">
                    <div className="mb-1 font-semibold text-muted-foreground">{t(($) => $.play.gameView.aiContext.memorySummary)}</div>
                    <pre className="whitespace-pre-wrap break-words">{currentSummary}</pre>
                  </div>
                )}
                <div className="flex-grow min-h-0">
                  {/* While searching, the bar stays out so its ticks do — an overview that hides when the
                      pointer leaves is no overview. */}
                  <ScrollArea
                    className="h-full"
                    viewportRef={debugViewportRef}
                    type={searchActive ? "always" : undefined}
                    marks={searchActive
                      ? debugTicks.map((tick) => ({
                          fraction: tick.fraction,
                          current: tick.index === currentHit,
                          label: t(($) => $.play.gameView.aiContext.matchMark, { index: tick.index + 1, total: hitTotal }),
                        }))
                      : undefined}
                    onMarkSelect={(k) => goToHit(debugTicks[k].index)}
                  >
                    <div className="space-y-4 text-meta">
                      {totalDebugPages === 0 ? (
                        <p className="text-muted-foreground">
                          {debugCurrentContextOnly && debugTurns.length > 0
                            ? t(($) => $.play.gameView.aiContext.onlyHiddenTurns)
                            : t(($) => $.play.gameView.aiContext.noContextYet)}
                        </p>
                      ) : (
                        currentRequests.map((req, i) => {
                          /* A search folds a request with no hits shut and says so, so the turn keeps its
                             shape without the noise. The fold is derived, never stored: it neither reads
                             nor writes the reader's own collapse map, so clearing the search restores
                             exactly the arrangement they made. Opening a folded request by hand still works. */
                          const folded = searchActive && hitsPerRequest[i] === 0;
                          // The collapse map keys this card's sections by request index, in the names the
                          // find plan opens them by (`group-<i>`, <i>, `reasoning-<i>`, `out-<i>`).
                          const sectionKey = (section: AiContextCardSection): string | number =>
                            section === "group" ? `group-${i}`
                            : section === "input" ? i
                            : section === "output" ? `out-${i}`
                            : `${section}-${i}`;
                          /* eslint-disable i18next/no-literal-string -- search chunk keys, not text */
                          const chunkKey = (slot: AiContextTextSlot) =>
                            slot.part === "input" ? `${i}:in:${slot.blockIndex}`
                            : slot.part === "reasoning" ? `${i}:reasoning`
                            : `${i}:out`;
                          /* eslint-enable i18next/no-literal-string */
                          return (
                            <AiContextRequestCard
                              key={i}
                              record={req}
                              index={i}
                              folded={folded}
                              isOpen={(section) => (section === "group" && folded
                                ? !!debugUnfolded[`group-${i}`]
                                : !collapsedDebug[sectionKey(section)])}
                              onOpenChange={(section, o) => (section === "group" && folded
                                ? setDebugUnfolded((prev) => ({ ...prev, [`group-${i}`]: o }))
                                : setCollapsedDebug((prev) => ({ ...prev, [sectionKey(section)]: !o })))}
                              renderText={(text, slot) => renderBlock(text, req, slot.part !== "input", chunkKey(slot), slot.start)}
                            />
                          );
                        })
                      )}
                    </div>
                  </ScrollArea>
                </div>
                {totalDebugPages > 1 && (
                  <div className="flex-shrink-0 flex justify-center pt-2">
                    <Pager page={debugPage} pageCount={totalDebugPages} onPageChange={setDebugPage} />
                  </div>
                )}
              </>
            );
          }} />
        </DialogContent>
      </Dialog>

      {ttsRequested && (
        <LoadFailureBoundary fallback={null} onError={onTtsLoadFailure}>
          <Suspense fallback={null}>
            <TTSModal
              ref={ttsModalRef}
              isOpen={isTTSModalOpen}
              onOpenChange={setIsTTSModalOpen}
              onLoadedChange={setTtsLoaded}
            />
          </Suspense>
        </LoadFailureBoundary>
      )}

      <DemoAINotice ref={demoAINoticeRef} />


      <AlertDialog open={isExportModalOpen} onOpenChange={setIsExportModalOpen}>
        <AlertDialogContent surface="export">
          <AlertDialogHeader>
            <AlertDialogTitle>{t(($) => $.play.gameView.storyExport.title)}</AlertDialogTitle>
            <AlertDialogDescription>
              <Trans t={t} i18nKey={($) => $.play.gameView.storyExport.description} components={{ strong: <strong /> }} />
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter {...targetAttribute('export', 'story-format')}>
            <AlertDialogCancel>{t(($) => $.shared.buttons.cancel)}</AlertDialogCancel>
            <AlertDialogAction onClick={() => exportStory('txt')}>{t(($) => $.play.gameView.storyExport.plainText)}</AlertDialogAction>
            <AlertDialogAction onClick={() => exportStory('md')}>{t(($) => $.play.gameView.storyExport.markdown)}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default GameViewer;
