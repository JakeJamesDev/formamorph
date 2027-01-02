import type { useSettings } from '@/contexts/SettingsContext';
import { outputCaps, type AiSettingsSnapshot } from '@/lib/aiRequest/aiRequestSpec';
import { wearableSlots } from '@/lib/bodies';
import { isWaiting, toldActions, usedSkillsOf } from '@/lib/actionList';
import { castNamesIn, storedNamesOf } from '@/lib/castNames';
import { chipValues, entityStatsField, playerEffectLines } from '@/lib/chipValues/chipValues';
import type { SceneMention } from '@/lib/chipValues/chipScene';
import { liveChipScene, sceneRosterValues, type LiveSceneSources, type SceneWrites } from '@/lib/chipValues/liveScene';
import { currenciesSettle } from '@/lib/currency';
import { embedTexts, isEmbeddingModelReady } from '@/lib/embeddingWorkerClient';
import { embeddingModelNeeds, needsEmbeddingModel } from '@/lib/embeddingModelNeeds';
import { entityMoveRequests } from '@/lib/entityFollowing';
import { sameCharacterName } from '@/lib/entityMatch';
import { positionedCast } from '@/lib/entityPresence';
import { personaStatOwners, statOwnerEntities, statRequestOwners } from '@/lib/entityStats';
import { currentBook } from '@/lib/followerBook';
import { buildStamper, hoursByPosition, storyMinute } from '@/lib/gameClock';
import { planHistoryRecall, type HistoryPicks } from '@/lib/historyRecall';
import { statEffectItems } from '@/lib/inventory';
import { loreEntries, playthroughBooks } from '@/lib/loreToggles';
import { minorMemories } from '@/lib/memoryFilter';
import { buildRelevanceScores, EMBED_BOUND_MS } from '@/lib/memoryRelevance';
import { activeNotes, applyMemoryOverrides } from '@/lib/memoryOverrides';
import { agedMilestoneCandidates, memoryEligibility } from '@/lib/milestoneMemory';
import { outputReserve } from '@/lib/outputLength';
import type { PlayState } from '@/lib/playReads';
import type { PlaythroughStore } from '@/lib/playthroughState';
import { placeAll } from '@/lib/positionPlay';
import { IN_SCENE_TURNS } from '@/lib/presence';
import type { PreviewTurn } from '@/lib/previewValuePool';
import { renderPromptTemplate } from '@/lib/promptTemplate';
import { layerValues, omitValues, type TokenValues } from '@/lib/promptValues';
import { variableForToken } from '@/lib/promptVariables';
import { schemaAccepted } from '@/lib/reasoningEffort';
import type { AnatomyRun } from '@/lib/requestAnatomy';
import { resolveDictionaryEntryNames, resolveStatGroupTexts, resolveStatNames } from '@/lib/resolveWorldNames';
import { selectSemanticRehydrations } from '@/lib/semanticRehydration';
import { rollSkillOutcomes } from '@/lib/skillOutcomes';
import { rolledSkillStats, usedSkillStats } from '@/lib/skillPass';
import { createStatRequest, keyedScene, statAddress, type StatRequestSnapshot, type StatRequestTarget } from '@/lib/statRequest';
import { statTextFor } from '@/lib/statTextPrompts';
import { enabledStats, statsOffFor } from '@/lib/traitEffects';
import { buildBandedHistory, buildVerbatimHistory, extractKeywords, historyReserve, parseTurns, type BandCounts, type TakeScene } from '@/lib/turnBanding';
import { recentParticipants } from '@/lib/turnDigest';
import type { TurnCodeState } from '@/lib/turnPipeline/scriptLanding';
import type { TurnPassSubject, TurnPlanInput, TurnPrompts, TurnSettings } from '@/lib/turnPipeline/turnPlan';
import { statPassOmits } from '@/lib/turnPipeline/turnPasses';
import { isDaylight, offeredWeatherKinds } from '@/lib/weather';
import { appliedWorldPrompt, resolveWorldPrompt, worldPromptChipValues } from '@/lib/worldPrompt';
import type { ChatMessage, DictionaryEntry, Entity, EntityStatValues, GameLocation, PlayerStat } from '@/types';
import type { Handle } from './runControl';
import type { PlayContext } from './playContext';
import { playReadsFrom } from './playReadsFrom';
import type { RunControl } from './runControl';

// The lore chip, whose blocks play fills per turn instead of from the scene.
// eslint-disable-next-line no-restricted-syntax -- a prompt token id, not text
const DICTIONARY_VARIABLE = variableForToken('<DICTIONARY>')!;

// Cap on older turns rehydrated to full text per turn — rehydration is a targeted aid, not bulk restore.
const DIGEST_MAX_REHYDRATIONS = 3;

/** A running turn's view of the history. Each absent field reads live state. */
export interface HistoryTurnView {
  /** Story hours the recap's stamps and now-line read. */
  nowHours?: number;
  /** The context values the now-line renders from. */
  values?: TokenValues;
  /** The first trim's picks, on a re-render. */
  picks?: HistoryPicks;
  /** The lore the turn's code left in play. */
  dictionary?: DictionaryEntry[];
  /** The most tokens the history may hold, when a fit rebuilds it for the window. */
  budgetCap?: number;
}

export interface TrimmedHistory {
  messages: ChatMessage[];
  runs: AnatomyRun[][];
  tokens: number;
  picks?: HistoryPicks;
}

/** The memory changes a history read applies. */
export type MemoryEdits = Pick<PlayState, 'turnTextEdits' | 'memoryNotes'>;

/** The settings a turn read takes, read when it runs. */
export interface TurnReadSettings {
  settings: ReturnType<typeof useSettings>;
  aiSnapshot: AiSettingsSnapshot;
  /** The player declined this world's own prompts. */
  declinedWorldPrompts: boolean;
  /** Images may ride the action, the setting or the dev route's sample. */
  imageAttachments: boolean;
}

/** The effects and session state the reads take from outside the stores. */
export interface TurnReadsPort {
  settings: () => TurnReadSettings;
  /** This session's drawn opening cue, resolved. */
  openingCue: () => string;
}

/** The handles the history trim and the semantic reads keep between calls. Nothing renders from them. */
export interface TurnReadBook {
  /** The digest vectors by key, which the drainer fills. */
  embedVectors: Handle<Map<string, Float32Array>>;
  /** The live narration's band membership, fed back as ranking hysteresis. */
  lastBandIds: Handle<Set<string>>;
  /** The last trim's band counts, which the memory bar reads. */
  lastBandCounts: Handle<BandCounts | null>;
  lastRecallTurn: Handle<number | null>;
  rehydrateLastFired: Handle<Map<string, number>>;
  /** The last turn's relevance scores and action vector, which the memory bar re-trims with. */
  lastRelevanceScores: Handle<Map<string, number> | null>;
  lastActionVec: Handle<Float32Array | null>;
}

export const createTurnReadBook = (): TurnReadBook => ({
  embedVectors: { current: new Map() },
  lastBandIds: { current: new Set() },
  lastBandCounts: { current: null },
  lastRecallTurn: { current: null },
  rehydrateLastFired: { current: new Map() },
  lastRelevanceScores: { current: null },
  lastActionVec: { current: null },
});

export interface TurnReadsDeps {
  playStore: PlaythroughStore;
  play: PlayContext;
  run: Pick<RunControl, 'runningTurn'>;
  /** The state a turn's runs land on: the store, or a stat re-roll's open draft. */
  target: () => PlayState;
  port: TurnReadsPort;
  book: TurnReadBook;
}

/** The narration endpoint's window, its history reserve and its answer cap. */
export const narrationBudgetOf = ({ settings, aiSnapshot }: Pick<TurnReadSettings, 'settings' | 'aiSnapshot'>) => {
  const endpoint = settings.resolveEndpointForKind('narration');
  const caps = outputCaps({ ...aiSnapshot, resolveTarget: () => endpoint }, { requestType: 'narration' });
  const { maxTokens, margin } = historyReserve(endpoint.hosted === true, outputReserve(caps.reserve));
  return { contextWindow: endpoint.contextWindow, reserveTokens: maxTokens, historyMargin: margin, answerCap: caps.answerCap };
};

/** What the semantic features need of the embedding model. */
export const modelNeedsUnder = (settings: TurnReadSettings['settings']) => embeddingModelNeeds({
  memoryDigests: settings.memoryDigests, limitMemories: settings.limitMemories, memoryLimit: settings.memoryLimit,
  memoryPriority: settings.memoryPriority, sceneRecall: settings.sceneRecall, semanticLore: settings.semanticLore,
  thinkingMode: settings.thinkingMode, characterDiaries: settings.characterDiaries, limitDiaryEntries: settings.limitDiaryEntries,
  diaryEntryLimit: settings.diaryEntryLimit, diaryPriority: settings.diaryPriority,
});

/** Whether a semantic feature needs the embedding model loaded. */
const needsModelUnder =(settings: TurnReadSettings['settings']): boolean => needsEmbeddingModel(modelNeedsUnder(settings));

/** The defined entities among a turn's participants, as the diary fan-out resolves them. */
export const presentEntitiesOf = (participants: readonly TurnPassSubject[]): Entity[] =>
  participants.flatMap((subject) => subject.entity ? [subject.entity] : []);

/**
 * The turn's pure reads. Each takes `at`, the play state it reads where a value is the playthrough's, and reads the
 * settings, the play inputs and the running turn when it runs.
 */
export const turnReadsOver = (deps: TurnReadsDeps) => {
  const { playStore, play, run, target, port, book } = deps;
  const readsOf = (state: PlayState) => playReadsFrom(state, play, run);
  const world = () => play.read().playWorld;
  const settingsNow = () => port.settings();

  // Keyed by state; both caches reset when a play input the reads take changes.
  let resolvedCache = new WeakMap<PlayState, ReturnType<typeof resolveAt>>();
  let sourcesCache = new WeakMap<PlayState, LiveSceneSources>();
  let cachedInputs: readonly unknown[] = [];
  const freshCaches = () => {
    const inputs = play.read();
    const now = [
      inputs.playWorld, inputs.libraryPersona.libraryPersona, inputs.playSession,
      inputs.narrationVerbatimTurns, inputs.characterMentions, inputs.sceneSwitches, run.runningTurn.current?.reads.options?.(),
      run.runningTurn.current?.reads.names,
    ];
    if (now.some((value, i) => value !== cachedInputs[i])) {
      resolvedCache = new WeakMap();
      sourcesCache = new WeakMap();
      cachedInputs = now;
    }
  };
  /** The resolved names, cast and lore `at` holds. */
  const resolveAt = (at: PlayState) => {
    const reads = readsOf(at);
    const { resolvePH } = reads.resolvers();
    return {
      reads,
      resolvePH,
      dictionary: resolveDictionaryEntryNames(loreEntries(playthroughBooks(at.runtimeDictionaries, world().dictionaries), at.loreToggles), resolvePH),
      allEntities: reads.allEntities(),
      location: reads.location(),
    };
  };
  const resolved = (at: PlayState) => {
    freshCaches();
    let built = resolvedCache.get(at);
    if (!built) resolvedCache.set(at, built = resolveAt(at));
    return built;
  };

  const sourcesOf = (state: PlayState) => {
    freshCaches();
    let sources = sourcesCache.get(state);
    if (!sources) sourcesCache.set(state, sources = readsOf(state).chipSceneSources());
    return sources;
  };
  /** `mention` with the names the running turn's characters had before a rename. */
  const withFormer = (mention: SceneMention): SceneMention => {
    const former = run.runningTurn.current?.reads.names?.former.characters;
    return former?.length ? { ...mention, former } : mention;
  };
  /** The names the history holds for the characters `action` names. */
  const actionNames = (action: string, allEntities: Entity[]): string[] => {
    const names = run.runningTurn.current?.reads.names;
    const found = castNamesIn(action, allEntities, names?.former.characters, { requireCapital: false });
    return names ? [...new Set(found.flatMap((name) => storedNamesOf(names, name)))] : found;
  };
  /** The Chip Scene a turn, a run and a landing read over the target, at a turn's location and under a before box in flight. */
  const liveScene = (location?: GameLocation | null, box?: SceneWrites | null) => liveChipScene(sourcesOf(target()), location, box);

  /** The prompt chip values a turn, a run and a landing read. */
  const contextValues = (
    locationOverride?: GameLocation | null,
    /** The world under a before box's writes; absent, every value reads live state. */
    box?: SceneWrites | null,
    /** The stat pass's request: every owned stat then reads under its request key. Narration passes none. */
    statRequest?: StatRequestSnapshot,
    /** The turn's action and last narration, which the narration's roster scans for names. */
    mention?: SceneMention,
  ): TokenValues => {
    const live = liveScene(locationOverride, box);
    const base = mention ? { ...live, mention: withFormer(mention) } : live;
    const scene = statRequest ? keyedScene(base, statRequest) : base;
    // Lore activates per turn inside the narration prompt builder, so the scene-level lore blocks are
    // dropped here. The lore chip is the one in-game token the Preview tab reads from the pool's samples.
    const values = omitValues(chipValues(scene), (key) => variableForToken(key) === DICTIONARY_VARIABLE);
    // The placeholder chips this world's own custom prompts place, keyed by token. A preset places none.
    return layerValues(values, worldPromptChipValues(world().worldOverview, settingsNow().declinedWorldPrompts, scene.resolve));
  };

  /** Scene-roster override for the entity chips: choices and re-roll prompts see who is in the scene, and whom `mention` names. */
  const sceneEntityOverride = (sceneLoc: GameLocation | null, sceneEntities: Entity[], mention: SceneMention, box?: SceneWrites | null): TokenValues =>
    sceneRosterValues(liveScene(sceneLoc, box), sceneLoc, sceneEntities, withFormer(mention));

  /** The lore a running turn's prompts read under its code's lore writes; the entries of `at` when they changed none. */
  const turnLore = (at: PlayState, over: TurnCodeState | null, view: SceneWrites | null): DictionaryEntry[] => {
    if (!over?.loreToggles || over.loreToggles === playStore.get('loreToggles')) return resolved(at).dictionary;
    return resolveDictionaryEntryNames(
      loreEntries(playthroughBooks(at.runtimeDictionaries, world().dictionaries), over.loreToggles), view?.resolve ?? resolved(at).resolvePH,
    );
  };

  /** The memory changes `at` holds, applied at the single point every memory consumer reads through. */
  const memoryOverrides = (at: MemoryEdits) => ({ textEdits: at.turnTextEdits, notes: at.memoryNotes });
  const effectiveNotes = (at: MemoryEdits) => activeNotes(memoryOverrides(at));
  const parseEffectiveTurns = (at: MemoryEdits, history: ChatMessage[]) => applyMemoryOverrides(parseTurns(history), memoryOverrides(at));

  /** Which memories are out and which are pinned, for every stage's history. */
  const memoryEligible = (at: Pick<PlayState, 'memoryPins'>, turns: ReturnType<typeof parseTurns>) => {
    const candidates = agedMilestoneCandidates(turns, settingsNow().settings.narrationVerbatimTurns);
    if (candidates.length === 0) return null;
    return memoryEligibility(candidates, at.memoryPins);
  };
  const milestoneDrop = (at: Pick<PlayState, 'memoryPins'>, turns: ReturnType<typeof parseTurns>) =>
    memoryEligible(at, turns)?.drop ?? null;
  const pinnedMemories = (at: Pick<PlayState, 'memoryPins'>, turns: ReturnType<typeof parseTurns>) =>
    memoryEligible(at, turns)?.pinned ?? null;

  /** The passing moments, which Limit Memories leaves out first. Null without a limit, or until every memory has its vector. */
  const minorMemoryIds = (turns: ReturnType<typeof parseTurns>) =>
    (settingsNow().settings.limitMemories ? minorMemories(turns, book.embedVectors.current) : null);

  /** The history sent to the model. `liveRecall` marks the real turn's call, which records what fired. */
  const trimmedHistory = (
    at: PlayState, promptTokens = 0, action = '', relevanceScores: Map<string, number> | null = null,
    actionVec: Float32Array | null = null, liveRecall = false, turnView: HistoryTurnView = {},
  ): TrimmedHistory => {
    const current = settingsNow();
    const { settings } = current;
    const { memoryDigests, narrationVerbatimTurns, stripLinksAndImages: stripMedia, recapUserPrompt } = settings;
    const { contextWindow, reserveTokens, historyMargin } = narrationBudgetOf(current);
    const memoryLimit = settings.limitMemories ? settings.memoryLimit : null;
    const turns = parseEffectiveTurns(at, at.fullMessageHistory);
    const notes = effectiveNotes(at);
    if (memoryDigests) {
      const { dictionary, allEntities, location } = resolved(at);
      const keywords = extractKeywords(action, turnView.dictionary ?? dictionary);
      // Entities the action references (case-insensitive — actions are lowercase) drive participation rehydration.
      const actionEntities = actionNames(action, allEntities);
      const rehydrateCap = Math.round(Math.max(0, contextWindow - promptTokens - reserveTokens) * 0.25);
      // Scene Recall offers the old scenes this action returns to; the floor and band split approximates buildBandedHistory's.
      const select = settings.sceneRecall && actionVec ? (blocked: ReadonlySet<string>, take: TakeScene) => {
        const floorCount = Math.min(narrationVerbatimTurns, turns.length);
        const floorTurns = turns.slice(turns.length - floorCount);
        const drop = milestoneDrop(at, turns);
        const band = turns.slice(0, turns.length - floorCount).filter(
          (t) => t.summary?.trim() && !(drop && t.turnId && drop.has(t.turnId)),
        );
        selectSemanticRehydrations(band, floorTurns, actionVec, book.embedVectors.current, blocked, take);
      } : null;
      const recallBook = { lastRecallTurn: book.lastRecallTurn.current, lastFired: book.rehydrateLastFired.current };
      // A re-render keeps the picks its turn's first trim made, so the recall records once.
      const recall = planHistoryRecall({
        picks: turnView.picks, live: liveRecall, turnCount: turns.length, book: recallBook, sticky: book.lastBandIds.current, select,
      });
      // The recap's closer, and each remembered moment stamped with when it happened.
      const stamp = settings.timeContext
        ? buildStamper({ nowHours: turnView.nowHours ?? at.gameTime, hoursAt: hoursByPosition(turns), calendar: readsOf(at).calendar() })
        : undefined;
      const nowLine = location ? renderPromptTemplate(settings.nowLinePrompt, turnView.values ?? contextValues()) : undefined;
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
        milestoneDrop: milestoneDrop(at, turns),
        pinnedIds: pinnedMemories(at, turns),
        recapPrompt: recapUserPrompt,
        nowLine,
        relevanceScores,
        minorIds: relevanceScores && minorMemoryIds(turns),
        memoryLimit,
        memoryPriority: settings.memoryPriority,
        stickyIds: recall.stickyIds,
        semanticRehydrate: recall.scenes,
        rehydratePrompt: settings.rehydrateUserPrompt,
        notes,
        stamp,
        stripMedia,
        margin: historyMargin,
        budgetCap: turnView.budgetCap,
      });
      const picks = recall.settle(rehydratedTurnIds);
      book.lastRecallTurn.current = recallBook.lastRecallTurn;
      // A fit's trial builds may never be sent, so they leave the meter and the Memory panel alone.
      if (turnView.budgetCap !== undefined) return { messages, runs, tokens, picks };
      book.lastBandCounts.current = counts;
      // The Memory panel reports what was sent: the real turn's call and its re-render, never a preview.
      if (liveRecall || turnView.picks) {
        book.lastBandIds.current = new Set(bandTurnIds);
        playStore.set('contextMemoryIds', bandTurnIds);
        playStore.set('rehydratedMemoryIds', rehydratedTurnIds);
      }
      return { messages, runs, tokens, picks };
    }
    book.lastBandCounts.current = null;
    // Digests off: no band to anchor into, so the player's own memories lead as a standing block.
    return buildVerbatimHistory(turns, contextWindow, promptTokens, reserveTokens, notes, recapUserPrompt, stripMedia, {
      margin: historyMargin, budgetCap: turnView.budgetCap,
    });
  };

  /** A search text's embedding; null when the model is not loaded, the text is empty or the worker stalls. */
  const embedQuery = async (text: string): Promise<Float32Array | null> => {
    if (!isEmbeddingModelReady() || !text.trim()) return null;
    try {
      const vecs = await embedTexts([text], 'query', EMBED_BOUND_MS);
      return vecs.length > 0 ? vecs[0] : null;
    } catch {
      return null;
    }
  };

  // The action's embedding, shared by every semantic consumer this turn. The query is the bare action: location
  // terms in it measurably poison the ranking (semantic-band-probe trim stage).
  const embedActionVec = async (action: string): Promise<Float32Array | null> =>
    (needsModelUnder(settingsNow().settings) ? embedQuery(action) : null);

  // Memory Priority scores every digest against the action. Null on any miss, so banding takes the newest.
  const relevanceScores = (at: MemoryEdits & Pick<PlayState, 'fullMessageHistory'>, actionVec: Float32Array | null): Map<string, number> | null => {
    if (!actionVec || !modelNeedsUnder(settingsNow().settings).memoryPriority) return null;
    return buildRelevanceScores(parseEffectiveTurns(at, at.fullMessageHistory), actionVec, book.embedVectors.current);
  };

  /** The live stats a stat request could hold: the player's, the played entities', and every entity's that can be present. */
  const requestStatCount = (at: PlayState): number => {
    const reads = readsOf(at);
    const offIn = reads.entityStatsOffIn();
    return enabledStats(at.globalStats, reads.statEnabled()).length
      + [
        ...personaStatOwners(reads.playedEntities(), at.entityStats, (owned) => owned, offIn, (groups) => groups),
        ...statRequestOwners(statOwnerEntities(reads.cast().codeEntities), at.entityStats, at.personaRef, (owned) => owned, offIn, (groups) => groups),
      ].reduce((n, owner) => n + owner.stats.length, 0);
  };

  /** Whether this world's own stat prompt applies. */
  const worldStatPromptApplies = () => appliedWorldPrompt(world().worldOverview, 'statUpdates', settingsNow().declinedWorldPrompts) !== null;

  /** The prompt texts this turn's passes render from — the active preset's fields, as authored. */
  const turnPrompts = (): TurnPrompts => {
    const { settings, declinedWorldPrompts } = settingsNow();
    const { worldOverview } = world();
    return {
      locationChange: settings.locationChangePromptText || '',
      locationChangeUser: settings.locationChangeUserPrompt,
      moveCheck: settings.moveCheckPrompt,
      moveCheckUser: settings.moveCheckUserPrompt,
      narratedMove: settings.narratedMovePrompt,
      narratedMoveUser: settings.narratedMoveUserPrompt,
      entityLocation: settings.entityLocationPrompt,
      entityLocationUser: settings.entityLocationUserPrompt,
      thinking: settings.thinkingPrompt,
      thinkingUser: settings.thinkingUserPrompt,
      director: settings.directorPrompt,
      directorUser: settings.directorUserPrompt,
      character: settings.characterPrompt,
      characterUser: settings.characterUserPrompt,
      storyboard: settings.storyboardPrompt,
      storyboardUser: settings.storyboardUserPrompt,
      narrationUser: settings.narrationUserPrompt,
      oocDirective: settings.oocDirectivePrompt,
      actionList: settings.actionListPrompt,
      effects: settings.effectsPrompt,
      skills: settings.skillsMessagePrompt,
      inlinePlan: settings.inlinePlanPrompt,
      turnPlan: settings.turnPlanPrompt,
      // This session's opening, resolved: an old save's history holds the sentinel rather than the text.
      openingCue: port.openingCue(),
      choices: resolveWorldPrompt(worldOverview, 'choices', settings.choicesPrompt, declinedWorldPrompts),
      choicesUser: settings.choicesUserPrompt,
      statPick: settings.statPickPrompt,
      statPickUser: settings.statPickUserPrompt,
      statUpdates: resolveWorldPrompt(worldOverview, 'statUpdates', settings.statUpdatesPrompt, declinedWorldPrompts),
      statUpdatesUser: settings.statUpdatesUserPrompt,
      statText: statTextFor(settings.statTextPrompts, { worldPrompt: worldStatPromptApplies() }),
      summary: settings.summaryPrompt,
      summaryUser: settings.summaryUserPrompt,
      timePassed: settings.timePassedPrompt,
      timePassedUser: settings.timePassedUserPrompt,
      openingTime: settings.openingTimePrompt,
      openingTimeUser: settings.openingTimeUserPrompt,
      weather: settings.weatherPrompt,
      weatherUser: settings.weatherUserPrompt,
      diary: settings.diaryPrompt,
      diaryUser: settings.diaryUserPrompt,
      discoverEntity: settings.discoverEntityPrompt,
      discoverEntityUser: settings.discoverEntityUserPrompt,
      sceneTags: settings.sceneTagsPrompt,
      sceneTagsUser: settings.sceneTagsUserPrompt,
      inventory: settings.inventoryPrompt,
      inventoryUser: settings.inventoryUserPrompt,
      itemPick: settings.itemPickPrompt,
      itemPickUser: settings.itemPickUserPrompt,
      skillUses: settings.skillUsesPrompt,
      skillUsesUser: settings.skillUsesUserPrompt,
      itemDescription: settings.itemDescriptionPrompt,
      itemDescriptionUser: settings.itemDescriptionUserPrompt,
    };
  };

  /** The settings-derived booleans this turn's shape depends on. */
  const turnSettings = (at: PlayState): TurnSettings => {
    const { settings, imageAttachments } = settingsNow();
    const { items, currencies, skills } = world();
    const kind = settings.resolveEndpointForKind;
    return {
      thinkingMode: settings.thinkingMode,
      concurrentTurnRequests: settings.concurrentTurnRequests,
      choicesEnabled: settings.choicesEnabled,
      statUpdatesEnabled: settings.statUpdatesEnabled,
      worldStatPrompt: worldStatPromptApplies(),
      statCount: requestStatCount(at),
      locationChangeEnabled: settings.locationChangeEnabled,
      locationAutoApply: settings.locationAutoApply,
      entityMovement: settings.entityMovement,
      aiClock: settings.aiClock,
      memoryDigests: settings.memoryDigests,
      characterDiaries: settings.characterDiaries,
      describeCharacters: settings.describeCharacters,
      inventoryDue: items.length > 0 || at.itemInstances.length > 0 || currenciesSettle(currencies ?? []),
      inventoryTextPass: !schemaAccepted(kind('inventory').reasoning),
      skillUsesDue: (skills ?? []).length > 0,
      skillUsesTextPass: !schemaAccepted(kind('skillUses').reasoning),
      inventorySlots: wearableSlots(readsOf(at).inventoryWorld()).map((slot) => slot.name),
      entityLocationTextPass: !schemaAccepted(kind('entityLocation').reasoning),
      clockTextPass: !schemaAccepted(kind('timePassed').reasoning),
      weatherTextPass: !schemaAccepted(kind('weather').reasoning),
      imageAttachments,
      promptAttachments: settings.promptAttachments,
      language: settings.language,
      stripLinksAndImages: settings.stripLinksAndImages,
    };
  };

  /** The plan input of a pass sent outside a turn. */
  const standalonePassInput = (at: PlayState): TurnPlanInput => ({
    action: '',
    isGameStarted: true,
    destinationCount: 0,
    locationCount: readsOf(at).places().locations.length,
    hasCurrentLocation: !!resolved(at).location,
    settings: turnSettings(at),
    prompts: turnPrompts(),
  });

  /** The stat request over `stats`, the played entities and the `present` ones; `picked` narrows it to a Stat Pick's. */
  const statRequestFor = (
    at: PlayState, stats: readonly PlayerStat[], present: readonly Entity[], values: EntityStatValues,
    { statsOff, resolve, picked, textPass = !schemaAccepted(settingsNow().settings.resolveEndpointForKind('statUpdates').reasoning) }: {
      statsOff?: ReturnType<ReturnType<typeof readsOf>['inPlay']>['offStats']; resolve?: (text: string) => string; picked?: readonly StatRequestTarget[];
      textPass?: boolean;
    } = {},
  ): StatRequestSnapshot => {
    const reads = readsOf(at);
    const off = statsOff ?? reads.inPlay().offStats;
    const resolveName = resolve ?? readsOf(target()).resolvers().resolvePH;
    const offOf = (ownerId: string) => statsOffFor(off, ownerId);
    const { statGroups, playStats, currencies } = world();
    const persona = reads.cast().persona;
    const playedOwners = personaStatOwners(
      reads.playedEntities(), values, (owned) => resolveStatNames(owned, resolveName), offOf,
      (groups) => resolveStatGroupTexts(groups, resolveName),
    );
    return createStatRequest(stats, {
      textPass,
      placement: { groups: resolveStatGroupTexts(statGroups, resolveName), authored: playStats },
      // Every played entity's stats are the Player Character's.
      persona: playedOwners.find((owner) => owner.id === persona?.entity.id),
      played: playedOwners.filter((owner) => owner.id !== persona?.entity.id),
      entities: statRequestOwners(
        present, values, at.personaRef, (owned) => resolveStatNames(owned, resolveName), offOf,
        (groups) => resolveStatGroupTexts(groups, resolveName),
      ),
      inSceneIds: present.map((entity) => entity.id),
      omit: statPassOmits(standalonePassInput(at), currencies ?? []),
      ...(picked && { keep: new Set(picked.map(statAddress)) }),
    });
  };

  /** The position engine's view of the world `at` holds at `now`, with the player at `playerAt`. */
  const positionWorldAt = (at: PlayState, now: number, playerAt: string | undefined) => readsOf(at).positionWorld(now, playerAt);

  /** The turn the game would send now, for the prompt previews. Its data is what the requests read at a send. */
  const previewTurn = (): PreviewTurn => {
    const at = target();
    const { reads, location, allEntities, resolvePH } = resolved(at);
    const { items, effects, worldOverview } = world();
    const scene = liveScene(location);
    const calendar = reads.calendar();
    const now = storyMinute(at.gameTime, calendar);
    const present = scene.entities.filter(({ id }) => scene.presentIds.includes(id));
    // An empty seed is no game's, so the preview never gives away what the next turn rolls.
    const skills = rollSkillOutcomes(reads.skillPlay(scene.presentIds), { seed: '', turn: 0 }, scene);
    const { stats, entityStats = {} } = reads.traitState();
    const request = statRequestFor(at, enabledStats(stats, reads.statEnabled()), present, entityStats, { textPass: false });
    const positions = positionWorldAt(at, now, location?.id);
    const { locations, connections } = reads.places();
    const runtime = reads.discovered();
    const recent = recentParticipants(at.fullMessageHistory, IN_SCENE_TURNS, reads.participants());
    return {
      slots: wearableSlots(reads.inventoryWorld()).map((slot) => slot.name),
      weather: { current: at.weather, offered: offeredWeatherKinds(worldOverview?.weather, isDaylight(at.gameTime, calendar)), startWeatherSet: false },
      calendar,
      statRequest: { ...request, context: layerValues(contextValues(location, null, request), request.context) },
      statItems: statEffectItems(at.itemInstances, items, { locationId: location?.id, entityIds: scene.presentIds }).map((item) => resolvePH(item.name)),
      // As the turn: with no Skill Updates prompt, nothing finds the story's uses.
      skillStats: [
        ...usedSkillStats(usedSkillsOf(at.actionList), world(), scene),
        ...(turnPrompts().skillUses !== '' ? rolledSkillStats(skills, effects ?? []) : []),
      ],
      skills,
      // A queued Skill has no result until the send lands it.
      toldActions: toldActions(at.actionList.filter((entry) => !isWaiting(entry))),
      heldEffects: playerEffectLines(scene),
      present: present.map((entity) => ({ entity, stats: entityStatsField(scene, entity) })),
      moves: entityMoveRequests(
        positionedCast(allEntities, at.personaRef), reads.cast().entities, placeAll(currentBook({ get: (key) => at[key] }), positions), location?.id, positions,
        locations, connections,
        { runtime, inScene: new Set(runtime.filter((d) => recent.some((name) => sameCharacterName(name, d.entity.name))).map((d) => d.entity.id)) },
      ),
    };
  };

  /** The lore `at` holds, resolved. One copy per state, so a turn can tell when its code changed the lore. */
  const dictionaryAt = (at: PlayState): DictionaryEntry[] => resolved(at).dictionary;

  return {
    dictionaryAt, liveScene, contextValues, previewTurn, sceneEntityOverride, turnLore, memoryOverrides, effectiveNotes, parseEffectiveTurns, milestoneDrop, pinnedMemories,
    trimmedHistory, embedQuery, embedActionVec, relevanceScores, minorMemoryIds, requestStatCount, turnPrompts, turnSettings, standalonePassInput,
    statRequestFor, positionWorldAt, worldStatPromptApplies,
  };
};

export type TurnReads = ReturnType<typeof turnReadsOver>;
