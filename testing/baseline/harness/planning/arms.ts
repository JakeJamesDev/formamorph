// The arms over one fixed turn: each planner request, the reading of its reply, and the narration request.
// The app's own turn passes build the requests of Thinking off and today's Planning; the other arms add to those.
import { defaultRecapUserPrompt, defaultThinkingPrompt } from '@/components/game/GamePrompts';
import { chipValues } from '@/lib/chipValues/chipValues';
import { namedRecordIds } from '@/lib/contextSelection';
import { matchNames } from '@/lib/entityMatch';
import { estimateTokens } from '@/lib/memoryUtils';
import { parseDirectorCast, sanitizePlanForReveal } from '@/lib/stagedPlanning';
import { fullRecords } from '@/lib/storyPlanning/fullRecords';
import { hideUnheardNames } from '@/lib/storyPlanning/hiddenNames';
import { offerRecords } from '@/lib/storyPlanning/offeredRecords';
import { planCastIds, readPlanReply, type NamedRecords } from '@/lib/storyPlanning/planReply';
import { planRecords, type PlanRecord } from '@/lib/storyPlanning/planRecords';
import { fitRecordIndex } from '@/lib/storyPlanning/recordIndex';
import { PARITY_PROMPTS, PARITY_SETTINGS } from '@/lib/turnPipeline/parityTestInputs';
import { buildPlannerBand } from '@/lib/turnPipeline/plannerBand';
import { passesInStage, planTurn } from '@/lib/turnPipeline/planTurn';
import { TURN_PASS_CAPS } from '@/lib/turnPipeline/turnPasses';
import { emptyTurnMaterial, type TurnMaterial, type TurnPlanInput, type TurnPrompts, type TurnStage } from '@/lib/turnPipeline/turnPlan';
import type { Message } from '../retrievalScore';
import { CONTEXT_WINDOW, isCreatureOrGroup, VERBATIM_TURNS, worldLore, type PlanningCase } from './cases';
import { NARRATION_PARAMS, PLANNER_PARAMS, type HostedReply } from './hosted';
import {
  DIRECTION_CLOSING, DIRECTION_PROMPT, FIRST_BEAT, FORMAT_LINE, indexBlock, NEW_CLOSING, NEW_PLANNER_PROMPT, offerDirective, recordsDirective, REWRITTEN_CLOSING,
  REWRITTEN_PROMPT, SCENE_CLOSING, SCENE_PROMPT, sceneDirective, TODAY_CLOSING,
} from './prompts';
import { readText } from './records';
import { BEATS_LABEL, isNewPlanner, type CallCost, type HiddenName, type PickedRecord, type PlannedTurn, type PlannerStep, type PlanningArmId } from './shapes';

/** The app's default for how many recent turns the planner reads word for word. */
const PLANNER_VERBATIM_TURNS = 1;
/** The reply cap of every prompt the probe writes itself, high enough to measure how long the replies run. */
export const NEW_PLANNER_CAP = 1024;
/** What the app keeps free of a window beside the reply. */
const WINDOW_MARGIN = Math.round(CONTEXT_WINDOW * 0.05);

type Request = PlannedTurn['request'];
export type PlannerArmId = Extract<PlanningArmId, 'planning-today' | 'planning-index' | 'planner-new' | 'planner-two' | 'planning-first-beat' | 'planning-rewrite' | 'planning-rewrite-beat'>;
const PLANNER_ARMS: readonly PlanningArmId[] = [
  'planning-today', 'planning-index', 'planner-new', 'planner-two', 'planning-first-beat', 'planning-rewrite', 'planning-rewrite-beat',
] satisfies PlannerArmId[];
/** The planner arms that read the world's records as an index. */
const INDEX_ARMS: readonly PlannerArmId[] = ['planning-index', 'planner-new', 'planner-two'];
/** The arms whose narration also gets Off's line about the action. */
const FIRST_BEAT_ARMS: readonly PlannerArmId[] = ['planning-first-beat', 'planning-rewrite-beat'];
export const isPlannerArm = (arm: PlanningArmId): arm is PlannerArmId => PLANNER_ARMS.includes(arm);

export const turnInput = (c: PlanningCase, thinkingMode: TurnPlanInput['settings']['thinkingMode'], prompts: Partial<TurnPrompts> = {}): TurnPlanInput => ({
  action: c.turn.action, isGameStarted: true, destinationCount: 0, locationCount: c.scene.locations.length, hasCurrentLocation: true,
  settings: { ...PARITY_SETTINGS, thinkingMode }, prompts: { ...PARITY_PROMPTS, ...prompts },
});

/** A turn's material as the app assembles it under its default settings. */
export function turnMaterial({ turn, scene, band, off }: PlanningCase): TurnMaterial {
  const ctx = chipValues(scene);
  const history = off.slice(1, -1) as TurnMaterial['trimmedHistory'];
  const planner = buildPlannerBand({
    turns: band, template: defaultThinkingPrompt, ctx, contextWindow: CONTEXT_WINDOW, verbatimFloor: PLANNER_VERBATIM_TURNS, milestoneDrop: null,
    recapPrompt: defaultRecapUserPrompt, relevanceScores: null, memoryLimit: null, memoryPriority: 0, memoryFloor: VERBATIM_TURNS, stickyIds: null, notes: [], stripMedia: true,
    fallbackLastStory: String(history.findLast((m) => m.role === 'assistant')?.content ?? ''),
  });
  return {
    ...emptyTurnMaterial({ action: turn.action, effectiveAction: turn.action, turnId: turn.id, baseCtx: ctx, destinations: [] }),
    ctx, narrationSystemPrompt: String(off[0].content), trimmedHistory: history, lastStory: planner.lastStory, plannerRecap: planner.recap,
  };
}

/** The Planning arms were run with the action alone before the plan. `planning-first-beat` has the line that the app sends. */
export const ACTION_ALONE: Partial<TurnPrompts> = { narrationUser: '<PLAYER ACTION>', oocDirective: '' };

/** The messages the app's own pass of a stage sends for this turn, with a Planning narration under ACTION_ALONE. */
function appMessages(c: PlanningCase, stage: TurnStage, thinkingMode: 'off' | 'precall', { turnPlan = '', thinking = defaultThinkingPrompt } = {}): Message[] {
  const input = turnInput(c, thinkingMode, { thinking, ...(thinkingMode === 'precall' && ACTION_ALONE) });
  const [pass] = passesInStage(planTurn(input), stage);
  const built = pass.buildRequest(input, { ...turnMaterial(c), turnPlan });
  return [{ role: 'system', content: built.systemPrompt }, ...built.messages as Message[]];
}

/** The world's records as this turn's planner reads them. */
export const recordsOf = ({ turn, scene, lore }: PlanningCase): PlanRecord[] => (
  planRecords(scene, worldLore(turn.world, lore), readText(turn.past))
);

const tokensOf = (messages: readonly Message[]) => messages.reduce((sum, m) => sum + estimateTokens(String(m.content).length), 0);

/** `text` with one part replaced; a prompt that no longer holds the part stops the run. */
function swap(text: string, from: string, to: string): string {
  if (text.split(from).length !== 2) throw new Error(`a planner prompt holds "${from}" ${text.split(from).length - 1} times`);
  return text.replace(from, () => to);
}

/** The arms with a prompt of their own over the app's planner messages. Arm 6's is its first call. */
const OWN_PROMPTS: Partial<Record<PlannerArmId, { system: string; closing: string }>> = {
  'planner-new': { system: NEW_PLANNER_PROMPT, closing: NEW_CLOSING },
  'planner-two': { system: DIRECTION_PROMPT, closing: DIRECTION_CLOSING },
  'planning-rewrite': { system: REWRITTEN_PROMPT, closing: REWRITTEN_CLOSING },
  'planning-rewrite-beat': { system: REWRITTEN_PROMPT, closing: REWRITTEN_CLOSING },
};

const asRequest = (max_tokens: number, system: string, user: string): Request => ({ ...PLANNER_PARAMS, max_tokens, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] as Message[] });
const planningTexts = (c: PlanningCase, thinking?: string) => appMessages(c, 'planning', 'precall', { thinking }).map((m) => String(m.content));

/** A planner arm's first request, with the index records that did not fit. */
export function plannerRequest(c: PlanningCase, arm: PlannerArmId): { request: Request; dropped: PlanRecord[] } {
  const own = OWN_PROMPTS[arm];
  const cap = own ? NEW_PLANNER_CAP : TURN_PASS_CAPS.thinking;
  const [system, user] = planningTexts(c, own?.system);
  const ask = own ? swap(user, TODAY_CLOSING, own.closing) : user;
  if (!INDEX_ARMS.includes(arm)) return { request: asRequest(cap, system, ask), dropped: [] };
  const room = CONTEXT_WINDOW - cap - WINDOW_MARGIN - tokensOf(asRequest(cap, system + indexBlock(''), ask).messages);
  const { text, dropped, fits } = fitRecordIndex(recordsOf(c), room);
  if (!fits) throw new Error(`${c.turn.id}: the records here and nearby do not fit the planner's window`);
  return { request: asRequest(cap, swap(system, FORMAT_LINE, indexBlock(text) + FORMAT_LINE), ask), dropped };
}

/** Arm 6's second request, with the records in full under their real names. `bare` leaves them out; null when there are none. */
export function sceneRequest(c: PlanningCase, direction: string, directionIds: readonly string[]): { request: Request; bare: Request | null } {
  const records = recordsOf(c);
  const ids = new Set([...directionIds, ...namedRecordIds(c.turn.action, records)]);
  const block = fullRecords(c.scene, c.lore, records.filter((r) => ids.has(r.id)), {});
  const [system, user] = planningTexts(c, SCENE_PROMPT);
  const request = (full: string) => asRequest(NEW_PLANNER_CAP, system, swap(user, TODAY_CLOSING, sceneDirective(full, direction) + SCENE_CLOSING));
  return { request: request(block), bare: block ? request('') : null };
}

/** The narration request of a turn with no plan, and with one. */
const offRequest = (c: PlanningCase): Request => ({ ...NARRATION_PARAMS, messages: appMessages(c, 'narration', 'off') });
const planRequest = (c: PlanningCase, plan: string): Request => ({ ...NARRATION_PARAMS, messages: appMessages(c, 'narration', 'precall', { turnPlan: plan }) });

const withLast = (request: Request, edit: (content: string) => string): Request => ({
  ...request, messages: request.messages.map((m, i, all) => (i === all.length - 1 ? { ...m, content: edit(String(m.content)) } : m)),
});

/** What an arm puts before the narrator. */
export interface Narration {
  request: Request;
  picked: PickedRecord[];
  /** The request without the picked records the system prompt already holds in full; null when there are none. */
  unrepeated: Request | null;
}

/** Arm 3: the Off request, with up to two unused records offered after the action. */
export function offeredNarration(c: PlanningCase): Narration {
  const offered = offerRecords(c.scene, recordsOf(c), c.turn.action);
  const block = fullRecords(c.scene, c.lore, offered);
  const off = offRequest(c);
  return {
    request: block ? withLast(off, (content) => content + offerDirective(block)) : off,
    picked: offered.map((r) => ({ key: keyOf(c, r.id), by: 'code' })), unrepeated: null,
  };
}

const keyOf = ({ turn }: PlanningCase, id: string) => {
  const found = turn.records.find((r) => r.id === id);
  if (!found) throw new Error(`${turn.id} holds no record ${id}`);
  return found.key;
};

const playerNames = ({ scene }: PlanningCase) => (scene.playerName ? [scene.playerName] : []);

/** What is wrong with a reply's record line. */
const recordCauses = (named: PlannerStep['named']): string[] => (
  named === null ? ['no record line'] : named.length && named.every((n) => !n.keys.length) ? ['a record line where no name matches'] : []
);

/** What keeps a planner's reply from being read in full, or null. */
function unreadableCause(raw: string, plan: string | null, named: PlannerStep['named'], cut: boolean, wantsRecords: boolean): string | null {
  if (!raw.trim()) return 'empty reply';
  if (plan === null) return 'neither cast nor beats';
  const causes = [
    ...(cut ? ['cut off at the cap'] : []),
    ...(wantsRecords ? recordCauses(named) : []),
    ...(parseDirectorCast(plan).cast.length ? [] : ['no cast']),
    ...(BEATS_LABEL.test(plan) ? [] : ['no Beats label']),
  ];
  return causes.length ? causes.join(', ') : null;
}

type Reading = Pick<PlannerStep, 'unreadable' | 'named' | 'cut' | 'plan' | 'hidden'>;

const hiddenNames = (c: PlanningCase, names: Iterable<string>): HiddenName[] => [...names].map((name) => ({ name, creatureOrGroup: isCreatureOrGroup(c.scene.entities, name) }));

const keysOf = (c: PlanningCase, matched: readonly NamedRecords[] | null): PlannerStep['named'] => matched?.map(({ name, ids }) => ({ name, keys: ids.map((id) => keyOf(c, id)) })) ?? null;

/** A new planner's plan as its narration request. A null `plannerIds` gives the turn no records, not even the cast's or the action's. */
function narratePlan(c: PlanningCase, plan: string, plannerIds: readonly string[] | null): Narration & Pick<Reading, 'plan' | 'hidden'> {
  const records = recordsOf(c);
  const { plan: shown, hidden, labelsFor, hide } = hideUnheardNames({
    plan, records, strangerNames: Object.fromEntries(c.scene.entities.flatMap((e) => (e.strangerName?.trim() ? [[e.id, e.strangerName]] : []))),
    narration: readText(c.turn.past), playerWords: [...c.turn.past.map((t) => t.action), c.turn.action].join('\n'), playerNames: playerNames(c),
  });
  const by = new Map<string, PickedRecord['by']>();
  if (plannerIds) {
    const add = (ids: readonly string[], why: PickedRecord['by']) => ids.forEach((id) => { if (!by.has(id)) by.set(id, why); });
    add(plannerIds, 'planner');
    add(planCastIds(plan, records), 'cast');
    add(namedRecordIds(c.turn.action, records), 'action');
  }
  const picked = records.filter((r) => by.has(r.id));
  const request = (full: readonly PlanRecord[]) => {
    const block = hide(fullRecords(c.scene, c.lore, full, labelsFor(full.map((r) => r.id))));
    return block ? withLast(planRequest(c, shown), (content) => c.turn.action + recordsDirective(block) + content.slice(c.turn.action.length)) : planRequest(c, shown);
  };
  const firedLore = new Set(c.scene.lore.map((e) => e.id));
  const fresh = picked.filter((r) => r.reach !== 'here' && !firedLore.has(r.id));
  return {
    request: request(picked), unrepeated: fresh.length < picked.length ? request(fresh) : null,
    picked: [...by].map(([id, why]) => ({ key: keyOf(c, id), by: why })), plan: shown, hidden: hiddenNames(c, hidden),
  };
}

const withoutPlan = (c: PlanningCase): Narration => ({ request: offRequest(c), picked: [], unrepeated: null });

type Reply = Pick<HostedReply, 'text' | 'finish'>;

/** The reply of a one-call planner arm as its narration request. Without a plan, arm 5 sends the Off request, and the other arms the action alone. */
export function readPlanned(c: PlanningCase, arm: Exclude<PlannerArmId, 'planner-two'>, reply: Reply): Narration & { reading: Reading } {
  const cut = reply.finish === 'length';
  const raw = reply.text;
  if (arm !== 'planner-new') {
    // The app takes any reply that is not empty as the plan.
    const hidden = new Set<string>();
    const isRevealed = (name: string) => {
      const revealed = matchNames(readText(c.turn.past), [name]).length > 0;
      if (!revealed) hidden.add(name);
      return revealed;
    };
    const plan = sanitizePlanForReveal(raw, isRevealed, { otherNames: [...c.scene.entities.map((e) => e.name), ...playerNames(c)] });
    const reading = { unreadable: unreadableCause(raw, raw || null, null, cut, false), named: null, cut, plan: plan || null, hidden: hiddenNames(c, hidden) };
    const request = planRequest(c, plan);
    const narrated = FIRST_BEAT_ARMS.includes(arm) ? withLast(request, (content) => c.turn.action + FIRST_BEAT + content.slice(c.turn.action.length)) : request;
    return { request: narrated, picked: [], unrepeated: null, reading };
  }
  const { plan, named: matched } = readPlanReply(raw, recordsOf(c), cut);
  const named = keysOf(c, matched);
  const unreadable = unreadableCause(raw, plan, named, cut, true);
  if (plan === null) return { ...withoutPlan(c), reading: { unreadable, named, cut, plan } };
  // A reply with no record line gets no records; one that names nothing the world holds keeps the cast's and the action's.
  const { plan: shown, hidden, ...narration } = narratePlan(c, plan, matched?.flatMap((n) => n.ids) ?? null);
  return { ...narration, reading: { unreadable, named, cut, plan: shown, hidden } };
}

const RECORD_LINE = /^[\s*_#>-]*(?:world\s+)?records?\b[^:\n]*:/i;
const DIRECTION_LABEL = /^[\s*_#>-]*direction\s*[*_]*\s*:[\s*_]*/i;
/** A sentence's end, with the quotation mark or bracket that closes after it. */
const SENTENCE_END = /(?<!\b(?:Mr|Mrs|Ms|Mx|Dr|St|Sr|Jr|Prof|Capt|Lt|Sgt|Col|Gen|Rev|Mt))[.!?…]["”'’)*_]*(?=\s|$)/g;
/** A direction says who does what, so one word such as "none" is no direction. */
const SENTENCE = /\p{L}\S*\s+\S*\p{L}/u;

/** A cut reply up to its last complete part: a record line that stopped halfway drops whole, and so does half a sentence. */
function completePart(raw: string): string {
  const lines = raw.trimEnd().split('\n');
  if (RECORD_LINE.test(lines.at(-1)!)) return lines.slice(0, -1).join('\n');
  const end = [...raw.matchAll(SENTENCE_END)].at(-1);
  return end ? raw.slice(0, end.index + end[0].length) : '';
}

/** The reply of arm 6's first call. Its plan is the direction alone; `ids` are the records it names. */
export function readDirection(c: PlanningCase, reply: Reply): { reading: Reading; ids: string[] } {
  const cut = reply.finish === 'length';
  const { plan, named: matched } = readPlanReply(cut ? completePart(reply.text) : reply.text, recordsOf(c));
  const text = (plan ?? '').split('\n').map((line) => line.replace(DIRECTION_LABEL, '')).join('\n').trim();
  const direction = SENTENCE.test(text) ? text : null;
  const named = keysOf(c, matched);
  const ids = matched?.flatMap((n) => n.ids) ?? [];
  const causes = [...(cut ? ['cut off at the cap'] : []), ...recordCauses(named)];
  const unreadable = !reply.text.trim() ? 'empty reply' : direction === null ? 'no direction' : causes.join(', ') || null;
  return { reading: { unreadable, named, cut, plan: direction }, ids };
}

/** The reply of arm 6's second call as its narration request: the records of its direction, its cast and the action. */
export function readScene(c: PlanningCase, reply: Reply, directionIds: readonly string[]): Narration & { reading: Reading } {
  const cut = reply.finish === 'length';
  const { plan } = readPlanReply(reply.text, recordsOf(c), cut);
  const unreadable = unreadableCause(reply.text, plan, null, cut, false);
  if (plan === null) return { ...withoutPlan(c), reading: { unreadable, named: null, cut, plan } };
  const { plan: shown, hidden, ...narration } = narratePlan(c, plan, directionIds);
  return { ...narration, reading: { unreadable, named: null, cut, plan: shown, hidden } };
}

/** What makes a case's arms unfit to compare, one line each: the app's Off request or record list differs from the sample's. */
export function requestProblems(c: PlanningCase): string[] {
  const problems: string[] = [];
  if (JSON.stringify(offRequest(c).messages) !== JSON.stringify(c.off)) problems.push(`${c.turn.id} sends another Off request than the app`);
  const used = (list: readonly { id: string; used: boolean }[]) => list.map((r) => `${r.id} ${r.used}`).sort().join('\n');
  if (used(recordsOf(c)) !== used(c.turn.records.filter((r) => r.status !== 'off').map((r) => ({ id: r.id, used: r.status === 'used' })))) problems.push(`${c.turn.id} reads other records than the sample lists`);
  return problems;
}

/** Sends one request; a failed call throws. */
export type Call = (request: Request) => Promise<HostedReply>;

/** A planner call; a failed one is an empty reply with its cause. */
type PlannerReply = Omit<HostedReply, 'promptTokens' | 'replyTokens' | 'ms'> & CallCost & { error?: string };

const stepOf = (step: PlannerStep['step'], request: Request, reply: PlannerReply, reading: Reading): PlannerStep => ({
  step, request, reply: reply.text, ...reading, ...(reply.error !== undefined && { unreadable: reply.error }),
  promptTokens: reply.promptTokens, replyTokens: reply.replyTokens, ms: reply.ms,
});

/** Plans and narrates one turn under one arm. `count` gives a prompt's own token count. */
export async function runArm(c: PlanningCase, arm: PlanningArmId, run: number, call: Call, count: (messages: Message[]) => Promise<number | null>): Promise<PlannedTurn> {
  const send = (request: Request): Promise<PlannerReply> => call(request)
    .catch((error: unknown) => ({ text: '', finish: null, promptTokens: null, replyTokens: null, ms: null, error: error instanceof Error ? error.message : String(error) }));
  const steps: PlannerStep[] = [];
  let narration: Narration;
  if (arm === 'planner-two') {
    const { request } = plannerRequest(c, arm);
    const reply = await send(request);
    const { reading, ids } = readDirection(c, reply);
    steps.push(stepOf('direction', request, reply, reading));
    narration = withoutPlan(c);
    if (reading.plan !== null) {
      const scene = sceneRequest(c, reading.plan, ids);
      const sceneReply = await send(scene.request);
      const { reading: sceneReading, ...read } = readScene(c, sceneReply, ids);
      const bare = scene.bare && sceneReply.promptTokens !== null ? await count(scene.bare.messages) : null;
      const recordTokens = scene.bare === null ? 0 : bare === null || sceneReply.promptTokens === null ? null : sceneReply.promptTokens - bare;
      steps.push({ ...stepOf('scene', scene.request, sceneReply, sceneReading), recordTokens });
      narration = read;
    }
  } else if (isPlannerArm(arm)) {
    const { request } = plannerRequest(c, arm);
    const reply = await send(request);
    const { reading, ...read } = readPlanned(c, arm, reply);
    steps.push(stepOf('plan', request, reply, reading));
    narration = read;
  } else {
    narration = arm === 'off' ? withoutPlan(c) : offeredNarration(c);
  }
  const { text, finish: _finish, ...cost } = await call(narration.request);
  const without = narration.unrepeated ? await count(narration.unrepeated.messages) : cost.promptTokens;
  return {
    turn: c.turn, arm, run, planner: steps, picked: narration.picked, request: narration.request, narration: text, narrationCost: cost,
    repeatedTokens: !narration.picked.length || !isNewPlanner(arm) || without === null || cost.promptTokens === null ? null : cost.promptTokens - without,
  };
}
