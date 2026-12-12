// The five arms over one fixed turn: each planner request, the reading of its reply, and the narration request.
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
import { planCastIds, readPlanReply } from '@/lib/storyPlanning/planReply';
import { planRecords, type PlanRecord } from '@/lib/storyPlanning/planRecords';
import { fitRecordIndex } from '@/lib/storyPlanning/recordIndex';
import { PARITY_PROMPTS, PARITY_SETTINGS } from '@/lib/turnPipeline/parityTestInputs';
import { buildPlannerBand } from '@/lib/turnPipeline/plannerBand';
import { passesInStage, planTurn } from '@/lib/turnPipeline/planTurn';
import { TURN_PASS_CAPS } from '@/lib/turnPipeline/turnPasses';
import { emptyTurnMaterial, type TurnMaterial, type TurnPlanInput, type TurnPrompts, type TurnStage } from '@/lib/turnPipeline/turnPlan';
import type { Message } from '../retrievalScore';
import { CONTEXT_WINDOW, isCreatureOrGroup, worldLore, type PlanningCase } from './cases';
import { NARRATION_PARAMS, PLANNER_PARAMS, type HostedReply } from './hosted';
import { FORMAT_LINE, indexBlock, NEW_CLOSING, NEW_PLANNER_PROMPT, offerDirective, recordsDirective, TODAY_CLOSING } from './prompts';
import { readText } from './records';
import { BEATS_LABEL, type HiddenName, type PickedRecord, type PlannedTurn, type PlannerStep, type PlanningArmId } from './shapes';

/** The app's default for how many recent turns the planner reads word for word. */
const PLANNER_VERBATIM_TURNS = 1;
/** Arm 5's reply cap, high enough to measure how long its replies run. */
export const NEW_PLANNER_CAP = 1024;
/** What the app keeps free of a window beside the reply. */
const WINDOW_MARGIN = Math.round(CONTEXT_WINDOW * 0.05);

type Request = PlannedTurn['request'];
export type PlannerArmId = Extract<PlanningArmId, 'planning-today' | 'planning-index' | 'planner-new'>;
const PLANNER_ARMS: readonly PlanningArmId[] = ['planning-today', 'planning-index', 'planner-new'] satisfies PlannerArmId[];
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
    recapPrompt: defaultRecapUserPrompt, relevanceScores: null, bandCap: 0, stickyIds: null, notes: [], stripMedia: true,
    fallbackLastStory: String(history.findLast((m) => m.role === 'assistant')?.content ?? ''),
  });
  return {
    ...emptyTurnMaterial({ action: turn.action, effectiveAction: turn.action, turnId: turn.id, baseCtx: ctx, destinations: [] }),
    ctx, narrationSystemPrompt: String(off[0].content), trimmedHistory: history, lastStory: planner.lastStory, plannerRecap: planner.recap,
  };
}

/** The messages the app's own pass of a stage sends for this turn. */
function appMessages(c: PlanningCase, stage: TurnStage, thinkingMode: 'off' | 'precall', { turnPlan = '', thinking = defaultThinkingPrompt } = {}): Message[] {
  const input = turnInput(c, thinkingMode, { thinking });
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

/** A planner arm's request, with the index records that did not fit. Arm 5 sends its own prompt over today's blocks. */
export function plannerRequest(c: PlanningCase, arm: PlannerArmId): { request: Request; dropped: PlanRecord[] } {
  const isNew = arm === 'planner-new';
  const cap = isNew ? NEW_PLANNER_CAP : TURN_PASS_CAPS.thinking;
  const [system, user] = appMessages(c, 'planning', 'precall', isNew ? { thinking: NEW_PLANNER_PROMPT } : {}).map((m) => String(m.content));
  const request = (s: string, u: string) => ({ ...PLANNER_PARAMS, max_tokens: cap, messages: [{ role: 'system', content: s }, { role: 'user', content: u }] as Message[] });
  if (arm === 'planning-today') return { request: request(system, user), dropped: [] };
  const ask = isNew ? swap(user, TODAY_CLOSING, NEW_CLOSING) : user;
  const room = CONTEXT_WINDOW - cap - WINDOW_MARGIN - tokensOf(request(system + indexBlock(''), ask).messages);
  const { text, dropped, fits } = fitRecordIndex(recordsOf(c), room);
  if (!fits) throw new Error(`${c.turn.id}: the records here and nearby do not fit the planner's window`);
  return { request: request(swap(system, FORMAT_LINE, indexBlock(text) + FORMAT_LINE), ask), dropped };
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

/** What keeps a planner's reply from being read in full, or null. */
function unreadableCause(raw: string, plan: string | null, named: PlannerStep['named'], cut: boolean, wantsRecords: boolean): string | null {
  if (!raw.trim()) return 'empty reply';
  if (plan === null) return 'neither cast nor beats';
  const causes = [
    ...(cut ? ['cut off at the cap'] : []),
    ...(wantsRecords && named === null ? ['no record line'] : []),
    ...(wantsRecords && named?.length && named.every((n) => !n.keys.length) ? ['a record line where no name matches'] : []),
    ...(parseDirectorCast(plan).cast.length ? [] : ['no cast']),
    ...(BEATS_LABEL.test(plan) ? [] : ['no Beats label']),
  ];
  return causes.length ? causes.join(', ') : null;
}

type Reading = Pick<PlannerStep, 'unreadable' | 'named' | 'cut' | 'plan' | 'hidden'>;

const hiddenNames = (c: PlanningCase, names: Iterable<string>): HiddenName[] => [...names].map((name) => ({ name, creatureOrGroup: isCreatureOrGroup(c.scene.entities, name) }));

/** A planner arm's reply as its narration request. Without a plan, arm 5 sends the Off request, and today's arms the bare action, as the app does. */
export function readPlanned(c: PlanningCase, arm: PlannerArmId, reply: Pick<HostedReply, 'text' | 'finish'>): Narration & { reading: Reading } {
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
    return { request: planRequest(c, plan), picked: [], unrepeated: null, reading };
  }
  const records = recordsOf(c);
  const { plan, named: matched } = readPlanReply(raw, records, cut);
  const named = matched?.map(({ name, ids }) => ({ name, keys: ids.map((id) => keyOf(c, id)) })) ?? null;
  const unreadable = unreadableCause(raw, plan, named, cut, true);
  if (plan === null) return { request: offRequest(c), picked: [], unrepeated: null, reading: { unreadable, named, cut, plan } };

  const { plan: shown, hidden, labelsFor, hide } = hideUnheardNames({
    plan, records, strangerNames: Object.fromEntries(c.scene.entities.flatMap((e) => (e.strangerName?.trim() ? [[e.id, e.strangerName]] : []))),
    narration: readText(c.turn.past), playerWords: [...c.turn.past.map((t) => t.action), c.turn.action].join('\n'), playerNames: playerNames(c),
  });
  const by = new Map<string, PickedRecord['by']>();
  // A reply with no record line gets no records; one that names nothing the world holds keeps the cast's and the action's.
  if (matched) {
    const add = (ids: readonly string[], why: PickedRecord['by']) => ids.forEach((id) => { if (!by.has(id)) by.set(id, why); });
    add(matched.flatMap((n) => n.ids), 'planner');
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
    picked: [...by].map(([id, why]) => ({ key: keyOf(c, id), by: why })),
    reading: { unreadable, named, cut, plan: shown, hidden: hiddenNames(c, hidden) },
  };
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

/** Plans and narrates one turn under one arm. `count` gives a prompt's own token count. */
export async function runArm(c: PlanningCase, arm: PlanningArmId, run: number, call: Call, count: (messages: Message[]) => Promise<number | null>): Promise<PlannedTurn> {
  const steps: PlannerStep[] = [];
  let narration: Narration;
  if (isPlannerArm(arm)) {
    const { request } = plannerRequest(c, arm);
    const failed = (error: unknown) => ({ text: '', finish: null, promptTokens: null, replyTokens: null, ms: null, error: error instanceof Error ? error.message : String(error) });
    const reply = await call(request).catch(failed);
    const { reading, ...read } = readPlanned(c, arm, reply);
    const { promptTokens, replyTokens, ms, text } = reply;
    steps.push({ step: 'plan', request, reply: text, ...reading, ...('error' in reply && { unreadable: reply.error }), promptTokens, replyTokens, ms });
    narration = read;
  } else {
    narration = arm === 'off' ? { request: offRequest(c), picked: [], unrepeated: null } : offeredNarration(c);
  }
  const { text, finish: _finish, ...cost } = await call(narration.request);
  const without = narration.unrepeated ? await count(narration.unrepeated.messages) : cost.promptTokens;
  return {
    turn: c.turn, arm, run, planner: steps, picked: narration.picked, request: narration.request, narration: text, narrationCost: cost,
    repeatedTokens: !narration.picked.length || arm !== 'planner-new' || without === null || cost.promptTokens === null ? null : cost.promptTokens - without,
  };
}
