/**
 * The help session: one question in, one streamed answer and its sources out. It has no React and reads no
 * world or save. It sends through the AI Request Spec and the tool loop, the same path as every other call.
 */
import { i18n } from '@/i18n/instance';
import { buildAiRequestSpec, type AiRequestSpec, type AiSettingsSnapshot } from '@/lib/aiRequest/aiRequestSpec';
import { ABORTED_FINISH_REASON, type AiStreamResult } from '@/lib/aiRequest/aiStream';
import { streamAiToolLoop, type AiToolRound, type ToolExecutor } from '@/lib/aiRequest/toolLoop';
import { HostedTurn } from '@/lib/hostedAi/hostedTurn';
import { extractReasoningLive, stripReasoningLive } from '@/lib/aiResponse';
import { snapshotToolExecutor } from '@/lib/tools/toolOffer';
import { isTool, type OfferedFunction } from '@/lib/tools/toolSchema';
import { emptyToolSnapshot } from '@/lib/tools/toolSnapshot';
import { CHANGELOG_PAGE, type DocSection, type DocsIndex } from '@/lib/docs/docsIndex';
import { sectionWithId } from '@/lib/docs/docsReader';
import { toDebugEndpoint } from '@/lib/promptEndpoints';
import { resolvePromptReasoning, resolvePromptReasoningSetting, toolsSupported, type PromptReasoningSetting } from '@/lib/reasoningEffort';
import type { SurfaceId } from '@/lib/docs/surfaceMap';
import type { Surface } from '@/lib/surface/surfaceRegistry';
import { withImageParts } from '@/lib/aiRequest/imageParts';
import type { ImageAttachment, RequestMessage } from '@/types';
import { createDocsLookup, DOCS_LOOKUP } from './docsLookup';
import { CODE_TEST_RIDER_LINE, createCodeTest, HELP_CODE_TEST } from './helpCodeTest';
import { GENERAL_KNOWLEDGE_MARKER, isGeneralKnowledge, readMarker } from './generalKnowledge';
import { helpChipValues, renderHelpPrompt } from './helpChips';
import { isOnCodeTab, QUICK_REFERENCE_SECTION, scriptHomeLine, withCodeRider, withRiderLine, WORLD_SCRIPT_TAB } from './helpCodeRider';
import { createFaceCall } from './helpFace';
import { requestPicks, requestWorldPicks } from './helpPicks';
import { HELP_ROLL } from './helpRoll';
import { activeHelpOptions, activeHelpPreset, activeHelpPrompts, isHelpPromptEdited } from './helpPresets';
import { helpRoutes } from './helpRoutes';
import { deviceEmbedder, semanticRanking, worldSemanticRanking, type HelpEmbedder, type SectionRanking } from './helpSemantic';
import { firedLore, gameWorldIndex, loreSource, type GameWorldInput } from './gameWorld';
import type { OverWindow } from '@/lib/hostedAi/hostedPromptCount';
import { budgetFit } from '@/lib/hostedAi/hostedFit';
import type { StorySoFar } from './storySoFar';
import { EMBED_BOUND_MS } from '@/lib/memoryRelevance';
import { withTimeout } from '@/lib/withTimeout';
import type { DictionaryEntry } from '@/types';
// Type-only: the session reads every setting from the question, never from this module's defaults.
import type { HelpSettings } from './helpSettings';
import { activeMascotRig } from './mascotPresets';
import { requestIntent } from './helpIntent';
import { codeHelpPlan, fullHelpPlan, intentHelpPlan, turnLead } from './helpRequestPlan';
import { entityAddNote } from './entityBlock';
import { createContextOf, createUserMessage } from './helpCreate';
import {
  emptySearchRecord, recordQuery, searchTraceOf, traceSection, traceSource,
  type HelpRequestTrace, type HelpSearchRecord, type HelpSource, type HelpTrace,
} from './helpTrace';
import { requestStatsOf } from '@/lib/aiContext/requestStats';
import { libraryItemRules } from './helpWorldRules';
import { isWorldSource, sourceKey, type AnswerSource, type WorldSource } from './helpWorldSource';
import { worldIndexOf, type WorldIndex } from './worldIndex';
import { openItemPage, withoutJoined, type OpenItemPage } from './openItemPage';
import { tabListLine } from './tabList';
import type { HelpFocus } from './helpFocus';
import type { CodeTestOwner } from './helpCodeTestRun';
import type { OpenWorld, WorldLean } from './helpWorld';
import { mergeRanks } from './rankMerge';
import { focusWords, openFocus, surfaceHint, surfaceWords, type SurfaceHint } from './surfaceHint';
import { helpLookupUserMessage, helpSystemPrompt, helpUserMessage, type WorldBlockSection } from './helpPrompt';

/** The fewest sections of each source's ranking the merge reads; a search that asks for more gets more. */
const HELP_MERGE_DEPTH = 50;

/** The most docs sections the search puts in one help request, or returns for one lookup call. */
export const HELP_SECTION_LIMIT = 5;

/**
 * The most characters of docs section text the prompt of one help question holds, so the request fits a
 * small model's context.
 */
export const HELP_DOCS_CHAR_BUDGET = 12_000;

/** The least share of a search's top hit score another of its hits needs to join the docs block of a help question. */
export const HELP_SCORE_FLOOR = 0.2;

/** The most characters of docs section text the lookup calls of one question return together, in addition to the prompt's. */
export const HELP_LOOKUP_CHAR_BUDGET = 12_000;

/** The most world sections one help request holds, apart from the docs sections. */
export const HELP_WORLD_SECTION_LIMIT = 5;

/** The most characters of world section text one help request holds, apart from the docs budget. */
export const HELP_WORLD_CHAR_BUDGET = 12_000;

/** The most world sections fired dictionary entries take in a game world block. */
export const HELP_FIRED_LORE_SECTION_LIMIT = 3;

/** An earlier question of the conversation and the answer text it got. */
export interface EarlierExchange {
  question: string;
  answer: string;
  /** The answer did not come from the guide. */
  flagged?: boolean;
  /** The docs sections and world items that reached the model for this answer. */
  sources?: readonly AnswerSource[];
  /** The open screen's section that led those sources. */
  lead?: DocSection;
  /** The open item among those sources, sent whatever the search found. */
  pin?: WorldSource;
}

export interface HelpQuestion {
  question: string;
  /** The earlier exchanges of the conversation, oldest first. The request keeps the newest that have an answer. */
  history?: readonly EarlierExchange[];
  /** The names of the entities the player added from entity blocks since the last question. */
  added?: readonly string[];
  /** The AI Language setting. */
  language?: string;
  /** The Formaquestion settings. The window passes its value; tests and probes pass their own. */
  settings: HelpSettings;
  snapshot: AiSettingsSnapshot;
  index: DocsIndex;
  /**
   * What the player has open when they send. Its mapped section leads the docs, except on a code turn off the
   * Code tab; an excluded Surface adds nothing.
   */
  surface?: Surface;
  /** The selected item. It counts only while its panel is open in `surface`. */
  focus?: HelpFocus;
  /** The images the player attached to this question. They go on the question alone, never on history. */
  images?: readonly ImageAttachment[];
  /**
   * The open world, read once at the first call that needs it. None: a Tool runs on an empty snapshot (Q36),
   * and the code test checks no names.
   */
  world?: OpenWorld;
  /** Off lets every pick count on a question that points at the open screen: tests and a probe's control arm. */
  screenRule?: boolean;
  /** Off adds the open page's how-tos to every question: tests and a probe's control arm. */
  howToRule?: boolean;
  /** The embedder of the semantic source, in place of the device's: tests. */
  embedder?: HelpEmbedder;
  /** The semantic source's floor in place of `HELP_SEMANTIC_FLOOR`: tests and a probe arm. */
  semanticFloor?: number;
  /** Stop: the stream ends and the answer so far is kept. */
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
  /** The question's Formamorph AI turn; absent, the question opens its own. */
  hostedTurn?: HostedTurn;
}

/**
 * What a question waits on before its answer text. `checking` is the reachability check the chat runs
 * before the question; the rest come from the question as stage events, each when it starts.
 */
export type HelpStage = 'checking' | 'searching' | 'picking' | 'waiting' | 'lookingUp';

export type HelpEvent =
  /** A new stage started. The next stage, or the first answer text, ends it. */
  | { type: 'stage'; stage: HelpStage }
  /** The answer so far. `flagged` once the general-knowledge marker came in. `reasoning` is the model's, native or inline. */
  | { type: 'answer'; text: string; flagged: boolean; reasoning: string }
  /**
   * The end of the answer, with the docs sections that reached the model. A flagged answer did not come
   * from the guide, and `nearest` holds the search's sections for the question. `lead` is the open screen's
   * section among the sources, and `pin` the open item.
   */
  | { type: 'done'; text: string; sources: AnswerSource[]; lead?: DocSection; pin?: WorldSource; stopped: boolean; flagged: boolean; nearest: DocSection[]; reasoning: string }
  /** The AI set the Mascot's face: the layer id of an enabled expression of the rig. Each call yields one. */
  | { type: 'face'; face: string }
  /**
   * What the question sent, for AI Context: once the search is done and the answer request is built, again
   * after each tool round, and once more with the reply. Each event carries the whole trace so far.
   */
  | { type: 'trace'; trace: HelpTrace };

/** The pick and Intent Classifier requests never reason (Q28). */
// eslint-disable-next-line no-restricted-syntax -- reasoning level id
const NO_REASONING: PromptReasoningSetting = { enabled: false, level: 'global' };

/**
 * The snapshot of one help request: the help kind sent along `routes` (the first preset id of them that exists,
 * else the active endpoint), with `reasoning` in place of any game setting for the kind.
 */
function helpSnapshot(snapshot: AiSettingsSnapshot, routes: readonly string[], reasoning: PromptReasoningSetting, budgetPct?: number): AiSettingsSnapshot {
  const promptReasoning = { ...snapshot.promptReasoning, help: resolvePromptReasoningSetting(reasoning) };
  const reasons = resolvePromptReasoning('help', promptReasoning, snapshot.reasoningEffort, snapshot.thinkingMode) !== 'none';
  return {
    ...snapshot,
    resolveTarget: (kind) => snapshot.resolveTarget(kind, routes),
    promptReasoning,
    ...(budgetPct !== undefined && { promptReasoningBudget: { ...snapshot.promptReasoningBudget, help: budgetPct } }),
    keptReasoning: { ...snapshot.keptReasoning, prompts: { ...snapshot.keptReasoning?.prompts, help: reasoning } },
    reasoningEngaged: snapshot.reasoningEngaged || reasons,
  };
}

/** The reasoning parts that came in, as one text. */
const joinReasoning = (...parts: string[]): string => parts.filter(Boolean).join('\n\n');

/** One request as the trace records it: the wire messages and the endpoint, and the reply once it came. */
/** The help requests a trace records. */
type TracedRequest = 'search' | 'worldSearch' | 'sorting' | 'creating' | 'answer';

/** A traced request's name in AI Context, in the UI Language of the question. */
function tracedRequestLabel(request: TracedRequest): string {
  switch (request) {
    case 'search': return i18n.t(($) => $.help.trace.search);
    case 'worldSearch': return i18n.t(($) => $.help.trace.worldSearch);
    case 'sorting': return i18n.t(($) => $.help.trace.sorting);
    case 'creating': return i18n.t(($) => $.help.trace.creating);
    case 'answer': return i18n.t(($) => $.help.trace.answer);
  }
}

function requestTrace(request: TracedRequest, { target, body }: AiRequestSpec, customPrompt: boolean, result?: AiStreamResult, toolRounds?: readonly AiToolRound[]): HelpRequestTrace {
  const type = tracedRequestLabel(request);
  const endpoint = { presetId: target.presetId ?? null, presetName: target.presetName ?? target.endpointId, model: target.model, url: target.url, apiToken: target.apiToken };
  return {
    record: {
      type,
      messages: body.messages,
      endpoint: toDebugEndpoint(endpoint, body, target.reasoning.dialect),
      ...(toolRounds?.length && { toolRounds: [...toolRounds] }),
      ...(result && { response: result.content, reasoning: result.reasoningText, stats: requestStatsOf(result) }),
    },
    customPrompt,
  };
}

/** The exchanges that got answer text. */
const answered = (history: readonly EarlierExchange[]): EarlierExchange[] => history.filter((exchange) => exchange.answer.trim());

/** The earlier exchanges a request carries: the newest that got answer text, at most the History Length. */
function keptHistory(history: readonly EarlierExchange[], historyLength: number): EarlierExchange[] {
  return historyLength > 0 ? answered(history).slice(-historyLength) : [];
}

/**
 * The topic of an answer: its first source other than the open screen's lead and the open item, else the lead,
 * else the open item. None for an answer that did not come from the guide.
 */
function topicOf({ sources = [], lead, pin, flagged }: EarlierExchange): AnswerSource | undefined {
  if (flagged) return undefined;
  const fromScreen = [lead, pin].flatMap((source) => (source ? [sourceKey(source)] : []));
  // Guide sections come before world items among the sources, so the lead comes before the open item.
  return sources.find((source) => !fromScreen.includes(sourceKey(source))) ?? sources[0];
}

/** The section whose page a follow-up favors: the topic when it is a docs section. A world topic favors no page. */
function favoredSection(previous: EarlierExchange): DocSection | undefined {
  const topic = topicOf(previous);
  return topic && !isWorldSource(topic) ? topic : undefined;
}

/** The query a follow-up searches with after its own: the previous question and this one together. */
const followUpQuery = (previous: EarlierExchange, question: string) => `${previous.question} ${question}`;

/** Every query the docs block of a question searches for. */
function helpQueries(question: string, previous: EarlierExchange | undefined): string[] {
  return previous ? [question, followUpQuery(previous, question)] : [question];
}

/** One search source and its name, for the merge and the trace. */
interface NamedRanking {
  source: HelpSource;
  ranking: SectionRanking;
}

/**
 * One search over the rankings of several sources, merged by reciprocal rank fusion. A merged ranking has no
 * score the floor fits, so the floor does not apply. The release sections of a what's-new question stay first,
 * with any mix of sources. Other changelog sections come from the keyword search alone and stay under every
 * guide section. Each query goes in the record, when one is given.
 */
function mergedSearch(index: DocsIndex, sources: readonly NamedRanking[], record?: HelpSearchRecord): DocsIndex {
  return {
    ...index,
    search: (query, limit = HELP_SECTION_LIMIT, favor, options) => {
      const hits = sources.map(({ ranking }) => ranking(query, Math.max(limit, HELP_MERGE_DEPTH), favor, options?.onSurface));
      const sectionOf = new Map(hits.flat().map((section) => [section.id, section]));
      const isGuide = (section: DocSection) => section.page !== CHANGELOG_PAGE;
      const guide = mergeRanks(hits.map((list) => list.filter(isGuide).map((section) => section.id))).flatMap((id) => sectionOf.get(id) ?? []);
      const lead = index.whatsNew(query);
      const others = hits.flat().filter((section) => !isGuide(section) && !lead.some((release) => release.id === section.id));
      const merged = [...lead, ...guide, ...others];
      // Every source that was on gets a row; one that gave no ranking has no sections.
      if (record) recordQuery(record, { query, sources: record.on.map((source) => ({ source, sections: hits[sources.findIndex((named) => named.source === source)] ?? [] })), merged });
      return merged.slice(0, limit);
    },
  };
}

/**
 * The keyword search alone, with each query put in the record. The index's own search ranks and then cuts,
 * so a deeper call cut to the limit returns what the limit alone would.
 */
function recordedKeyword(index: DocsIndex, record: HelpSearchRecord): DocsIndex {
  return {
    ...index,
    search: (query, limit, favor, options) => {
      const hits = index.search(query, limit === undefined ? undefined : Math.max(limit, HELP_MERGE_DEPTH), favor, options);
      recordQuery(record, { query, sources: record.on.map((source) => ({ source, sections: source === 'keyword' ? hits : [] })), merged: hits });
      return limit === undefined ? hits : hits.slice(0, limit);
    },
  };
}

/** The most how-to sections of the open page that join the block, after the question's own top hit. */
const HELP_PAGE_HITS = 2;

/** A docs heading that starts a task: "How to Add a Location". */
const HOW_TO_HEADING = /^how to\b/i;

/** The words with which a question points at the open screen. */
const POINTS_AT_SCREEN = /\b(?:here|this|these)\b/i;

/**
 * The docs block for a question, best first, while the text stays inside the budget and the section limit.
 * The lead section, when given, goes first, then the pinned sections; each is always kept and counts once
 * toward both. The top hit is always kept. A follow-up such as "and then?" has few keywords of its own, so
 * its own top hit favors the page of the previous answer's topic, and after it come the hits of the previous
 * question and the follow-up searched together. A question that points at the open screen gets the lead
 * page's best how-to sections next, so a "here" question reaches them; any other question keeps those slots for its own hits. Any
 * other hit under the score floor of its own search stays out.
 */
export function helpSections(index: DocsIndex, question: string, { history = [], budget = HELP_DOCS_CHAR_BUDGET, limit = HELP_SECTION_LIMIT, lead, pinned = [], howToRule = true }: {
  /** The exchanges the request carries. The newest with answer text is the one a follow-up continues. */
  history?: readonly EarlierExchange[];
  budget?: number;
  /** The most sections the block holds. */
  limit?: number;
  lead?: DocSection;
  /** The sections every request of the turn sends after the lead, whatever the search finds. */
  pinned?: readonly DocSection[];
  howToRule?: HelpQuestion['howToRule'];
} = {}): DocSection[] {
  const previous = answered(history).at(-1);
  const options = { onSurface: lead !== undefined, floor: HELP_SCORE_FLOOR };
  const hits = previous
    ? [...index.search(question, 1, favoredSection(previous), options), ...index.search(followUpQuery(previous, question), limit, undefined, options)]
    : index.search(question, limit, undefined, options);
  const addsPageHowTos = lead && (!howToRule || POINTS_AT_SCREEN.test(question));
  // The open page's how-tos skip the floor: a "here" question's key often scores far below its top hit.
  const onPage = addsPageHowTos ? index.search(question, Infinity, undefined, { onSurface: true }).filter((hit) => hit.page === lead.page && hit.id !== lead.id && HOW_TO_HEADING.test(hit.heading)).slice(0, HELP_PAGE_HITS) : [];
  const ordered = [...hits.slice(0, 1), ...onPage, ...hits.slice(1)];
  const kept: DocSection[] = [];
  for (const section of [...(lead ? [lead] : []), ...pinned]) if (!kept.some((held) => held.id === section.id)) kept.push(section);
  return fillWithin(kept, ordered, budget, limit);
}

/** `kept` plus `candidates` once each, in order, while the text stays inside `budget` and `limit`. The first section is always kept. */
function fillWithin(kept: DocSection[], candidates: readonly DocSection[], budget: number, limit: number): DocSection[] {
  let size = kept.reduce((sum, section) => sum + section.markdown.length, 0);
  for (const section of candidates) {
    if (kept.length === limit) break;
    if (kept.some((held) => held.id === section.id)) continue;
    if (kept.length > 0 && size + section.markdown.length > budget) break;
    kept.push(section);
    size += section.markdown.length;
  }
  return kept;
}

/** The kept exchanges as chat messages: the question, and the answer as the model wrote it, marker included. */
function historyMessages(kept: readonly EarlierExchange[]): RequestMessage[] {
  return kept.flatMap((exchange): RequestMessage[] => [
    { role: 'user', content: exchange.question },
    { role: 'assistant', content: exchange.flagged ? `${GENERAL_KNOWLEDGE_MARKER}\n${exchange.answer}` : exchange.answer },
  ]);
}

export interface HelpSearchQuestion extends Pick<HelpQuestion, 'question' | 'history' | 'settings' | 'snapshot' | 'index' | 'screenRule' | 'embedder' | 'semanticFloor' | 'signal' | 'fetchImpl' | 'hostedTurn'> {
  /** The open screen and its section. */
  hint?: SurfaceHint | null;
  /** Gets each source's ranking of each query, and the pick request, for the trace. */
  record?: HelpSearchRecord;
  /** The open world's index, the second pool ranked by the same sources, and the lean it was read in. */
  world?: { index: WorldIndex; lean: WorldLean };
  /** Gets each source's ranking of the world pool. */
  worldRecord?: HelpSearchRecord;
}

/**
 * The picks a question keeps. A question that points at the open screen keeps only the picks on the screen's
 * page: a pick from another page reads as an answer about another screen.
 */
function screenPicks(question: string, picks: DocSection[], lead: DocSection | undefined): DocSection[] {
  return lead && POINTS_AT_SCREEN.test(question) ? picks.filter((section) => section.page === lead.page) : picks;
}

/**
 * The search of one question: the rankings of the sources that are on, merged into one. AI picks sends its
 * one request here. A source that gives no ranking is left out: a failed or unusable pick, a pick list the
 * screen rule empties, or a semantic source with no model on the device. The keyword search alone is the
 * index's own search, with its score floor.
 */
export async function helpSearch(ask: HelpSearchQuestion): Promise<DocsIndex> {
  return (await helpSearches(ask)).guide;
}

/** The search of one pool from the rankings its sources gave. The keyword search alone is the index's own. */
function poolSearch(index: DocsIndex, on: HelpSettings['sources'], picks: readonly DocSection[], semantic: SectionRanking | null, record: HelpSearchRecord | undefined): DocsIndex {
  const picked: SectionRanking = (_query, limit) => picks.slice(0, limit);
  const sources: NamedRanking[] = [
    // eslint-disable-next-line i18next/no-literal-string -- source and prompt ids
    ...(on.keyword ? [{ source: 'keyword' as const, ranking: keywordRanking(index) }] : []),
    ...(picks.length > 0 ? [{ source: 'aiPicks' as const, ranking: picked }] : []),
    // eslint-disable-next-line i18next/no-literal-string -- source and prompt ids
    ...(semantic ? [{ source: 'semantic' as const, ranking: semantic }] : []),
  ];
  if (on.keyword && sources.length === 1) return record ? recordedKeyword(index, record) : index;
  return mergedSearch(index, sources, record);
}

/**
 * The searches of one question: the guide's, and the world's when a world index is given. Each pool gets its
 * own pick request, sent in parallel, so the guide's request is the same with or without a world.
 */
export async function helpSearches({ question, history = [], settings, snapshot, index, hint, screenRule = true, embedder, semanticFloor = HELP_SEMANTIC_FLOOR, signal, fetchImpl, hostedTurn, record, world, worldRecord }: HelpSearchQuestion): Promise<{ guide: DocsIndex; world?: DocsIndex }> {
  const on = settings.sources;
  // The embedder takes no stop signal, so Stop ends the wait for it here.
  const stopped = new Promise<null>((resolve) => signal?.addEventListener('abort', () => resolve(null), { once: true }));
  const previous = keptHistory(history, settings.historyLength).at(-1);
  const prompts = activeHelpPrompts(settings.presets);
  const prompt = renderHelpPrompt(prompts.pick, helpChipValues('pick', settings));
  const edited = isHelpPromptEdited(prompts, 'pick');
  const observe = record && ((spec: AiRequestSpec, result?: AiStreamResult) => { record.pick = requestTrace('search', spec, edited, result); });
  const observeWorld = worldRecord && ((spec: AiRequestSpec, result?: AiStreamResult) => { worldRecord.pick = requestTrace('worldSearch', spec, edited, result); });
  const pickSnapshot = helpSnapshot(snapshot, helpRoutes(settings).pick, NO_REASONING);
  const pickAsk = { question, prompt, earlier: previous?.question, earlierAnswer: previous?.answer, where: hint?.where };
  const sampling = activeHelpOptions(settings.presets).pick;
  const queries = helpQueries(question, previous);
  const [guidePicks, worldPicks, semantic, worldSemantic] = await Promise.all([
    on.aiPicks ? requestPicks(index, pickAsk, pickSnapshot, sampling, { signal, fetchImpl, hostedTurn, observe }).catch(() => []) : [],
    on.aiPicks && world ? requestWorldPicks(world.index.pickList(), world.lean, pickAsk, pickSnapshot, sampling, { signal, fetchImpl, hostedTurn, observe: observeWorld }).catch(() => []) : [],
    on.semantic ? Promise.race([semanticRanking(index, queries, { embedder, floor: semanticFloor }), stopped]) : null,
    on.semantic && world ? Promise.race([worldSemanticRanking(world.index, queries, { embedder, floor: semanticFloor }), stopped]) : null,
  ]);
  const picks = screenRule ? screenPicks(question, guidePicks, hint?.section) : guidePicks;
  return {
    guide: poolSearch(index, on, picks, semantic, record),
    ...(world && { world: poolSearch(world.index.docs, on, worldPicks, worldSemantic, worldRecord) }),
  };
}

/** The least similarity a section needs to join a question's search by meaning; weaker hits pull answers off topic. */
export const HELP_SEMANTIC_FLOOR = 0.7;

/** The Docs Index search as a source. */
const keywordRanking = (index: DocsIndex): SectionRanking => (query, limit, favor, onSurface) => index.search(query, limit, favor, { onSurface });

/**
 * The least similarity a section needs to join the Search tab's results by meaning. Gibberish queries on the
 * shipped vectors score under it.
 */
export const GUIDE_SEMANTIC_FLOOR = 0.7;

/**
 * The Search tab's search: the keyword search and the semantic ranking, merged as a question's search merges
 * them. AI Search stays off. With the semantic source off or unable to run, the keyword search alone.
 */
export async function guideSearch(index: DocsIndex, query: string, { semantic, limit, embedder }: {
  semantic: boolean;
  limit: number;
  embedder?: HelpEmbedder;
}): Promise<DocSection[]> {
  const ranking = semantic ? await semanticRanking(index, [query], { embedder, floor: GUIDE_SEMANTIC_FLOOR }) : null;
  if (!ranking) return index.search(query, limit);
  return mergedSearch(index, [{ source: 'keyword', ranking: keywordRanking(index) }, { source: 'semantic', ranking }]).search(query, limit);
}

/** The script home the open panel shows: the world's Scripts tab, or the open stat or trait. Other focus kinds hold no scripts. */
const codeTestHomeOf = (surface: Surface | null | undefined, focus: HelpFocus | undefined): CodeTestOwner | undefined => {
  if (surface?.tabs.includes(WORLD_SCRIPT_TAB)) return { kind: 'world' };
  return focus?.kind === 'stat' || focus?.kind === 'trait' ? { kind: focus.kind, name: focus.name } : undefined;
};


/** The question's vector for lore by meaning; null when the model is not on the device or the embed fails. */
async function questionVector(question: string, embedder: HelpEmbedder): Promise<Float32Array | null> {
  try {
    if (!(await embedder.open())) return null;
    return (await withTimeout(embedder.embed([question], 'query'), EMBED_BOUND_MS, null))?.[0] ?? null;
  } catch {
    return null;
  }
}

/** The world a question reads while Read the World is on. */
interface WorldRead {
  index: WorldIndex;
  /** In game: the game's world and the entries its context fired. */
  game?: { input: GameWorldInput; fired: DictionaryEntry[] };
}

/** The editor's live world, or in game the Player View with the lore the question's context fires. */
async function readWorld(world: OpenWorld | undefined, question: string, embedder: HelpEmbedder): Promise<WorldRead | undefined> {
  if (world?.lean === 'editor' && world.world) return { index: worldIndexOf(world.world(), { library: world.library }) };
  if (world?.lean !== 'game' || !world.game) return undefined;
  const input = world.game();
  const fired = firedLore(input, question, input.loreVectors?.size ? await questionVector(question, embedder) : null);
  return { index: gameWorldIndex(input, fired), game: { input, fired } };
}

/** The game world block: capped fired lore ahead of the ranked rows; lore drops from the end until the top row fits. */
function gameWorldSections(index: WorldIndex, fired: readonly DictionaryEntry[], rows: readonly DocSection[]): DocSection[] {
  const lore = fired.flatMap((entry) => index.sectionsOf(loreSource(entry))).slice(0, HELP_FIRED_LORE_SECTION_LIMIT);
  const top = rows[0];
  const size = (sections: readonly DocSection[]) => sections.reduce((sum, section) => sum + section.markdown.length, 0);
  while (top && lore.length > 0 && size(lore) + top.markdown.length > HELP_WORLD_CHAR_BUDGET) lore.pop();
  return fillWithin([], [...lore, ...rows], HELP_WORLD_CHAR_BUDGET, HELP_WORLD_SECTION_LIMIT);
}

/** The library editors that show a library item's one-item world. */
const LIBRARY_EDITORS: ReadonlySet<SurfaceId> = new Set(['entityEditor', 'dictionaryEditor']);

type ReadableWorld = OpenWorld & Required<Pick<OpenWorld, 'world'>>;

/** Whether the open world is the editor the surface shows: a World Editor's on the World Editor, a library item's in its library editor. */
const readsOpenEditor = (world: OpenWorld | undefined, surface: Surface): world is ReadableWorld => {
  const open = surface.dialog ?? surface.screen;
  return world?.lean === 'editor' && world.world !== undefined && (world.library ? open !== null && LIBRARY_EDITORS.has(open) : open === 'worldEditor');
};

/** The page of the open item while Read the World is on. None in game, and for an item the world does not hold. */
function pinnedItem(world: OpenWorld | undefined, surface: Surface | null | undefined, focus: HelpFocus | undefined, settings: HelpSettings): OpenItemPage | undefined {
  if (!focus || !surface || !settings.readWorld || !readsOpenEditor(world, surface)) return undefined;
  return openItemPage(worldIndexOf(world.world(), { library: world.library }), surface, focus);
}

/** The names on the World Editor's open tab while Read the World is on. None in game or in a library editor. */
function openTabList(world: OpenWorld | undefined, surface: Surface | null | undefined, settings: HelpSettings): string | undefined {
  if (!surface || !settings.readWorld || world?.library || !readsOpenEditor(world, surface)) return undefined;
  const live = world.world();
  return tabListLine(live, worldIndexOf(live), surface);
}

/** The items the sections belong to, once each, in order. */
function worldSourcesOf(index: WorldIndex, sections: readonly DocSection[]): WorldSource[] {
  const items = new Map<string, WorldSource>();
  for (const section of sections) {
    const source = index.sourceOf(section);
    if (source && !items.has(sourceKey(source))) items.set(sourceKey(source), source);
  }
  return [...items.values()];
}

/** The world search as the trace lists it: each ranked section as its item. */
function worldSearchTraceOf(index: WorldIndex, record: HelpSearchRecord, sent: readonly DocSection[]) {
  return searchTraceOf(record, sent, (section) => index.sourceOf(section) ?? traceSection(section));
}

/**
 * Asks one help question, after the earlier exchanges. The mode is picked before anything is sent, and a
 * failed request is never sent again in the other mode (ADR-0008). The Help Request Plan decides what the
 * answer request carries. While the Intent Classifier is on, its request runs alongside the picks and its
 * Intent picks a narrower plan; a reply that names no Intent, and every question while it is off, gets the
 * full plan, whose rules follow. A Create question in a World Editor sends the Create request in place of
 * the answer request: the Create prompt on the Create endpoint, with the world's Create context.
 *
 * In both modes the sections that match the question go in the prompt. The search sources that are on find
 * them. AI picks sends one request of its own first; when that fails, the other sources find the sections,
 * and the answer request is still sent once.
 *
 * - Lookup mode, only while the lookup setting is on and the endpoint is known to take function calls: the
 *   model reads more sections through the docs lookup.
 * - The help dice roll joins either mode while its setting is on and the endpoint is known to take function
 *   calls. It is no source, so it never decides the mode.
 * - The face call joins either mode on the same gate while the Mascot is on and the rig has an enabled
 *   expression. It is no source either.
 * - The code test joins a code turn of either mode on the same gate while its setting is on. It reads the
 *   open world's authored data, and is no source.
 * - Retrieval mode, everywhere else: one request. The capability check does not run.
 * - With an item open in an editor, its page ends the world block, whatever the search finds.
 * - A code turn sends the Quick Reference in either mode, with every source off too.
 * - A bare question, when every source is off, lookup mode is off and no lead section applies: the
 *   question alone, with no search. A search that runs and misses still sends the empty guide block.
 *
 * The player's Formaquestion Tools that are on go with the request on the same gate, in either mode. They
 * are no source (Q51): they change neither the prompt nor the bare rule. A Tool reads the open world.
 *
 * Throws the request pipeline's errors, and an error for an empty answer.
 */
export async function* askHelp({
  question, history = [], added = [], language = '', settings, snapshot, index, surface, focus, images = [], world, screenRule, howToRule, embedder, semanticFloor, signal, fetchImpl,
  hostedTurn = new HostedTurn(),
}: HelpQuestion): AsyncGenerator<HelpEvent, void, void> {
  // The Code tab and the focus count only while the open screen does.
  const openSurface = settings.openScreen ? surface : null;
  const shownFocus = openFocus(openSurface, focus);
  const openItem = pinnedItem(world, openSurface, shownFocus, settings);
  const tabList = openItem ? undefined : openTabList(world, openSurface, settings);
  // Outside the game the request says the item's name as the author reads it, never as a stored chip token.
  const namedFocus = shownFocus && { kind: shownFocus.kind, name: openItem?.source.name ?? (world?.lean === 'game' ? shownFocus.name : shownFocus.shownName ?? shownFocus.name) };
  const hint = settings.openScreen ? surfaceHint(surface, index, namedFocus) : null;
  const quickReference = sectionWithId(index, QUICK_REFERENCE_SECTION);
  const routes = helpRoutes(settings);
  const answerSnapshot = helpSnapshot(snapshot, routes.answer, settings.reasoning, settings.reasoningBudget);
  const answerTarget = answerSnapshot.resolveTarget('help');
  const createSnapshot = helpSnapshot(snapshot, routes.create, settings.reasoning, settings.reasoningBudget);
  const planInput = {
    question, settings, surface: openSurface, hint, quickReference, takesFunctions: toolsSupported(answerTarget.reasoning),
    // Only a World Editor can take a new entity, so only its world gets the Create plan.
    inEditor: world?.addEntity !== undefined,
    unasked: openItem !== undefined || tabList !== undefined,
    createTakesFunctions: toolsSupported(createSnapshot.resolveTarget('help').reasoning),
  };
  const kept = keptHistory(history, settings.historyLength);
  const prompts = activeHelpPrompts(settings.presets);
  // The classifier runs alongside the picks, so the search and the world read cover the Code plan, which holds every other Intent's.
  const classifies = settings.intentClassifier && answerTarget.url !== '';
  const reach = classifies ? codeHelpPlan(planInput) : fullHelpPlan(planInput);
  const intentRecord: { request?: HelpRequestTrace } = {};
  // The last exchange, whatever the History Length: a short follow-up needs it to keep its Intent (Q22).
  const previous = answered(history).at(-1);
  const reading = classifies
    ? requestIntent(
      { question, prompt: renderHelpPrompt(prompts.intent, helpChipValues('intent', settings)), earlier: previous?.question, earlierAnswer: previous?.answer, where: hint?.where },
      helpSnapshot(snapshot, routes.intent, NO_REASONING),
      activeHelpOptions(settings.presets).intent,
      { signal, fetchImpl, hostedTurn, observe: (spec, result) => { intentRecord.request = requestTrace('sorting', spec, isHelpPromptEdited(prompts, 'intent'), result); } },
    ).catch(() => null)
    : null;
  const record = !reach.guide && !reach.world ? null : emptySearchRecord((Object.keys(settings.sources) as HelpSource[]).filter((source) => settings.sources[source]));
  // The keyword search is instant. The pick request and the semantic ranking take time, and picks take the name.
  if (record && settings.sources.aiPicks) yield { type: 'stage', stage: 'picking' };
  else if (record && settings.sources.semantic) yield { type: 'stage', stage: 'searching' };
  const read = reach.world ? await readWorld(world, question, embedder ?? deviceEmbedder) : undefined;
  const worldIndex = read?.index;
  const game = read?.game;
  const worldRecord = worldIndex && record ? emptySearchRecord(record.on) : undefined;
  const searches = record
    ? await helpSearches({ question, history, settings, snapshot, index, hint, screenRule, embedder, semanticFloor, signal, fetchImpl, hostedTurn, record, world: worldIndex && { index: worldIndex, lean: game ? 'game' : 'editor' }, worldRecord })
    : { guide: index };
  // With no search run, a plan that still carries the guide gets its lead and pinned sections alone.
  const search = record ? searches.guide : { ...index, search: () => [] };
  const intent = await reading;
  const plan = intent ? intentHelpPlan(planInput, intent, read !== undefined) : fullHelpPlan(planInput);
  const { lead, pinned, where } = plan.guide ? turnLead(hint, plan.code ? quickReference : null, isOnCodeTab(openSurface)) : { pinned: [] };
  if (signal?.aborted) {
    yield { type: 'done', text: '', sources: [], lead, stopped: true, flagged: false, nearest: [], reasoning: '' };
    return;
  }
  const face = plan.face ? createFaceCall(activeMascotRig(settings.mascotPresets)) : null;
  const codeTest = plan.code?.test ? createCodeTest(world?.authored, codeTestHomeOf(openSurface, shownFocus)) : null;
  // The question goes alone, and its answer is never flagged.
  const bare = !plan.guide && !plan.world;
  const inPrompt = plan.guide ? helpSections(search, question, { history: kept, lead, pinned, howToRule }) : [];
  // The world the answer request carries: the one read, while the plan holds the world block.
  const shownIndex = plan.world ? worldIndex : undefined;
  const shownGame = plan.world ? game : undefined;
  const pin = shownIndex && openItem;
  const listed = shownIndex && tabList;
  // On a Help question, or one with no Intent, what was sent unasked does not back the answer.
  const uncounted = intent === null || intent.intent === 'Help';
  const uncountedPin = pin !== undefined && uncounted;
  // With nothing else sent, the question is as bare as with no item open.
  const unbacked = bare || (uncounted && (pin !== undefined || listed !== undefined) && !plan.guide);
  // The names are no source, and an answer can rest on them alone.
  const listBacks = listed !== undefined && !uncounted ? 1 : 0;
  // The world pool fills its own budget, so a full world block never pushes out a guide section.
  const ranked = shownIndex && searches.world ? helpSections(pin ? withoutJoined(searches.world, pin) : searches.world, question, { history: kept, budget: HELP_WORLD_CHAR_BUDGET - (listed?.length ?? 0), limit: HELP_WORLD_SECTION_LIMIT, pinned: pin ? [pin.section] : [] }) : [];
  const worldInPrompt = shownGame && shownIndex ? gameWorldSections(shownIndex, shownGame.fired, ranked) : ranked;
  // The open item's page goes last, nearest the question, where the model answers from it best (`probe:world-layout`).
  const blockOrder = pin ? [...worldInPrompt.filter(({ id }) => id !== pin.section.id), pin.section] : worldInPrompt;
  const worldBlock: WorldBlockSection[] | undefined = shownIndex && blockOrder.flatMap((section) => {
    const source = shownIndex.sourceOf(section);
    return source ? [{ kind: source.worldKind, markdown: section.markdown }] : [];
  });
  // The names go last, where the open item's page would.
  if (listed) worldBlock?.push({ line: listed });
  const worldSources = shownIndex ? worldSourcesOf(shownIndex, worldInPrompt) : [];
  const lookup = plan.lookup
    ? createDocsLookup(index, { budget: HELP_LOOKUP_CHAR_BUDGET, searchLimit: HELP_SECTION_LIMIT, held: inPrompt })
    : null;
  const gameInput = plan.story ? shownGame?.input : undefined;
  // A Create plan comes only with a World Editor's world.
  const createWorld = plan.create ? world?.world?.() : undefined;
  // The home line and the test-first line are the app's, so they ride a cleared rider too. The test line goes last.
  const home = scriptHomeLine(openSurface);
  const riderWithHome = home ? withRiderLine(prompts.code, home) : prompts.code;
  const rider = codeTest ? withRiderLine(riderWithHome, CODE_TEST_RIDER_LINE) : riderWithHome;
  const worldRulesKey = shownGame ? 'worldGame' : 'worldEditor';
  // A library editor's one-item world names itself in place of the World Editor's world.
  const worldRules = !shownGame && world?.library ? libraryItemRules(prompts.worldEditor, isHelpPromptEdited(prompts, 'worldEditor')) : prompts[worldRulesKey];
  // The note of the entities added since the last question rides last, whatever the plan.
  const riders = added.length ? [...plan.riders, entityAddNote(added)] : plan.riders;
  /** The question's message around the story so far. */
  const userMessageWith = (story: string | undefined): string => {
    const turnMessage = createWorld
      ? createUserMessage(question, createContextOf(createWorld))
      : bare
      ? question
      : lookup ? helpLookupUserMessage(question, inPrompt, where, worldBlock, story) : helpUserMessage(question, inPrompt, where, worldBlock, story, plan.guide);
    const withCode = plan.code !== null ? withCodeRider(turnMessage, rider) : turnMessage;
    // The world rules ride after the code rider the same way, and the plan's riders after them.
    const withWorldRules = shownIndex ? withCodeRider(withCode, worldRules) : withCode;
    return riders.reduce((message, line) => withCodeRider(message, line), withWorldRules);
  };
  // The prompt the request runs on, with its option block.
  // eslint-disable-next-line i18next/no-literal-string -- source and prompt ids
  const promptKey = plan.create ? 'create' : lookup ? 'lookup' : 'answer';
  const options = activeHelpOptions(settings.presets)[promptKey];
  // The fixed functions first, then the player's Tools. The lookup, the face call and the code test keep their
  // own executors; the roll and the Tools run on the one world snapshot of the question, which the roll does not read.
  const offered: OfferedFunction[] = [
    ...(lookup ? [{ ...DOCS_LOOKUP, callLimit: settings.lookupCallLimit }] : []),
    ...(plan.roll ? [{ ...HELP_ROLL, callLimit: settings.rollCallLimit }] : []),
    ...(face ? [face.fn] : []),
    ...(codeTest ? [{ ...HELP_CODE_TEST, callLimit: settings.codeTestCallLimit }] : []),
    ...plan.tools,
  ];
  const runTool = snapshotToolExecutor(world ? () => world.snapshot(game?.fired) : emptyToolSnapshot);
  // The offered functions without a handler, by id: each is offered only while its executor is here.
  const internal = new Map<string, ToolExecutor<OfferedFunction>>([
    ...(lookup ? [[DOCS_LOOKUP.id, lookup.execute] as const] : []),
    ...(face ? [[face.fn.id, face.execute] as const] : []),
    ...(codeTest ? [[HELP_CODE_TEST.id, codeTest] as const] : []),
  ]);
  const execute: ToolExecutor<OfferedFunction> = (fn, argumentsText, callSignal) =>
    (isTool(fn) ? runTool(fn, argumentsText, callSignal) : internal.get(fn.id)!(fn, argumentsText, callSignal));
  const buildSpec = (exchanges: readonly EarlierExchange[], story: StorySoFar | undefined) => buildAiRequestSpec(plan.create ? createSnapshot : answerSnapshot, {
    systemPrompt: helpSystemPrompt(language, renderHelpPrompt(prompts[promptKey], helpChipValues(promptKey, settings)), plan.create ? { world: true, guide: false } : { world: shownIndex !== undefined }),
    messages: withImageParts([...historyMessages(exchanges), { role: 'user', content: userMessageWith(story?.text) }], images),
    requestType: 'help',
    maxTokensOverride: options.maxTokens,
    samplerOverride: { temperature: options.temperature, repetitionPenalty: options.repetitionPenalty },
    ...(offered.length > 0 && { tools: offered }),
  });
  // The trace so far. Each yield builds it anew, so a viewer that keeps an earlier one sees no later change.
  const rounds: AiToolRound[] = [];
  // Over the Formamorph AI window, the earlier exchanges drop oldest first, then the story so far shrinks.
  let fitted = { exchanges: kept, story: gameInput?.story };
  const fitStory = gameInput?.storyWithin && budgetFit(gameInput.storyWithin, (story) => story.text.length, gameInput.story, 1);
  const fit = (over: OverWindow) => {
    if (fitted.exchanges.length) fitted = { ...fitted, exchanges: fitted.exchanges.slice(1) };
    else {
      const story = fitStory?.(over);
      if (!story) return null;
      fitted = { ...fitted, story };
    }
    const { body } = buildSpec(fitted.exchanges, fitted.story);
    // The trace shows the first round as it was sent.
    if (!rounds.length) firstSpec = { ...firstSpec, body };
    return body;
  };
  let firstSpec: AiRequestSpec = { ...buildSpec(kept, gameInput?.story), fit };
  const spec = firstSpec;
  const customPrompt = isHelpPromptEdited(prompts, promptKey) || (plan.code !== null && isHelpPromptEdited(prompts, 'code'))
    || (shownIndex !== undefined && isHelpPromptEdited(prompts, worldRulesKey));
  const traceOf = (result?: AiStreamResult): HelpTrace => ({
    surface: surface ? surfaceWords(surface) : null,
    focus: (namedFocus && focusWords(namedFocus)) || null,
    openScreen: settings.openScreen,
    ...(lead && { lead: traceSection(lead) }),
    preset: activeHelpPreset(settings.presets).name,
    search: record && searchTraceOf(record, inPrompt),
    ...(worldIndex && worldRecord && { worldSearch: worldSearchTraceOf(worldIndex, worldRecord, worldInPrompt) }),
    sent: [...inPrompt.map(traceSource), ...worldSources],
    ...(classifies && { intent: intent?.intent ?? null }),
    requests: [...(intentRecord.request ? [intentRecord.request] : []), ...(record?.pick ? [record.pick] : []), ...(worldRecord?.pick ? [worldRecord.pick] : []), requestTrace(plan.create ? 'creating' : 'answer', firstSpec, customPrompt, result, rounds)],
  });
  yield { type: 'trace', trace: traceOf() };
  yield { type: 'stage', stage: 'waiting' };
  let text = '';
  let marked = false;
  // Native reasoning of every round, inline reasoning of earlier rounds, and this round's content.
  let native = '';
  let earlierInline = '';
  let content = '';
  let reasoning = '';
  const reasoningNow = () => joinReasoning(native, earlierInline, extractReasoningLive(content));
  for await (const event of streamAiToolLoop(spec, { signal, fetchImpl, hostedTurn, captureRounds: true, ...(offered.length > 0 && { execute }), ...(face && { unseen: new Set([face.fn.id]) }) })) {
    if (event.type === 'toolRound') {
      for (const id of face?.takeFaces() ?? []) yield { type: 'face', face: id };
      rounds.push(event.round);
      yield { type: 'trace', trace: traceOf() };
      yield { type: 'stage', stage: 'waiting' };
    } else if (event.type === 'toolCalls') {
      // What the model wrote before a call is not the answer, but its inline reasoning still is reasoning.
      earlierInline = joinReasoning(earlierInline, extractReasoningLive(content));
      content = '';
      if (text || marked) yield { type: 'answer', text: '', flagged: false, reasoning };
      text = '';
      marked = false;
      yield { type: 'stage', stage: 'lookingUp' };
    } else if (event.type === 'reasoning' || event.type === 'delta') {
      if (event.type === 'reasoning') native = event.text;
      else content = event.content;
      const next = readMarker(stripReasoningLive(content));
      const nextReasoning = reasoningNow();
      if (next.text === text && next.marked === marked && nextReasoning === reasoning) continue;
      ({ text, marked } = next);
      reasoning = nextReasoning;
      yield { type: 'answer', text, flagged: marked && !unbacked, reasoning };
    } else if (event.type === 'done') {
      native = event.result.reasoningText;
      content = event.result.content;
      const sources: AnswerSource[] = [...(lookup?.fetched() ?? []), ...inPrompt, ...worldSources];
      const stopped = event.result.finishReason === ABORTED_FINISH_REASON;
      // A Stop can land while a start of the marker is held back; that start stays hidden.
      const answer = readMarker(stripReasoningLive(event.result.content), { final: !stopped });
      // The trace goes out first, so an empty reply is in AI Context.
      yield { type: 'trace', trace: traceOf(event.result) };
      if (!answer.text && !stopped) {
        throw new Error(`The model sent an empty answer (finish reason: ${event.result.finishReason ?? 'none'})`);
      }
      const flagged = !unbacked && isGeneralKnowledge(answer.marked, sources.length - (uncountedPin ? 1 : 0) + listBacks);
      const nearest = flagged ? helpSections(search, question, { history: kept }) : [];
      yield { type: 'done', text: answer.text, sources, lead, ...(pin && { pin: pin.source }), stopped, flagged, nearest, reasoning: reasoningNow() };
    }
  }
}
