// Thinking messages probe: what does a turn gain or lose when a Thinking Mode also sends the User, Direction, Actions and
// Effects Messages? Sedge Landing, every request from the real pass records (thinkingMessages.ts builds the two arms).
//
// Arms, for each of inline, precall and staged: `bare` (the action, then the plan message) and `full` (the four messages
// between them, each only with its data). Both arms of a run write from one plan; inline plans inside each reply.
// `off-full` is the same turn with thinking off, as a reference for what the messages do with no plan beside them.
//
// Case sets: plain and silent hold no bracket, no panel action and no Effect, so they are the controls. direction, listed,
// effect and all each carry what their message is about. empty has panel actions under an empty action box, which only
// `full` can send, so it has no pair and is totaled apart.
//
// Read without a judge: who speaks, scaffolding on the page, prose copied from the plan. A judge (temperature 0, never
// told the arm or the mode) marks the case's statements true or false, and each happening of the plan as shown, missing
// or contradicted. `against` counts the plans that go against a panel action, which no planner is told.
//
// Usage: npx vite-node testing/baseline/harness/thinking-messages-probe.cli.ts --
//          [--endpoint URL] [--model ID] [--modes inline,precall,staged,off] [--sets plain,empty] [--cases ID,ID] [--runs 6]
//          [--pool 2] [--judge URL] [--judge-model ID] [--no-judge] [--rescore RUN,RUN] [--dump] [--brief] [--show]
//        --dump prints the requests and sends none, --brief leaves out their system prompts; --no-judge plays alone; --rescore judges the pages of earlier runs and plays nothing.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  activeCharacterGuidance, defaultCharacterPrompt, defaultDirectorPrompt, defaultStoryboardPrompt, defaultSystemPrompt, defaultThinkingPrompt,
} from '@/components/game/GamePrompts';
import type { ThinkingMode } from '@/contexts/SettingsContext';
import type { ListedActionFacts, ToldAction } from '@/lib/actionList';
import { extractReasoning, stripReasoning } from '@/lib/aiResponse';
import { authoredChipScene } from '@/lib/chipValues/authoredScene';
import type { ChipScene } from '@/lib/chipValues/chipScene';
import { chipValues, playerEffectLines } from '@/lib/chipValues/chipValues';
import { resolveEntityText } from '@/lib/placeholders';
import { PROMPT_SAMPLER_PINS } from '@/lib/promptSamplers';
import { buildStagedPlan, classifyCast, matchCastToEntities, parseDirectorCast } from '@/lib/stagedPlanning';
import { buildNarrationPrompt } from '@/lib/turnPipeline/narrationPrompt';
import { TURN_PASSES } from '@/lib/turnPipeline/turnPasses';
import { emptyTurnMaterial, type TurnMaterial, type TurnPassId, type TurnPrompts } from '@/lib/turnPipeline/turnPlan';
import { TEST_PROMPTS, testInput } from '@/lib/turnPipeline/turnTestInputs';
import { migrateWorld } from '@/lib/version';
import type { ChatMessage, Entity } from '@/types';
import { LOCAL_CHAT_ENDPOINT, loadedModelId } from './localEndpoint.mjs';
import { openRun } from './runRecord.mjs';
import { SENT_PROMPTS } from './sent-prompts';
import { narrationMessages, readPage, type MessageArm, type PageReading } from './thinkingMessages';

const args = process.argv.slice(2);
const argVal = (flag: string, fallback: string) => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : fallback;
};
const listVal = (flag: string, fallback = '') => argVal(flag, fallback).split(',').filter(Boolean);
const endpoint = argVal('--endpoint', 'https://api.lyonade.net/v1/chat/completions');
const model = argVal('--model', 'default');
const modes = listVal('--modes', 'inline,precall,staged,off') as ThinkingMode[];
const sets = listVal('--sets');
const caseIds = listVal('--cases');
const runs = Number(argVal('--runs', '6'));
const pool = Number(argVal('--pool', '2'));
const judgeEndpoint = argVal('--judge', LOCAL_CHAT_ENDPOINT);
const rescored = listVal('--rescore');
const dump = args.includes('--dump');
const judged = !dump && !args.includes('--no-judge');
// The app's default response limit.
const NARRATION_CAP = 1024;
const SEED = 20270102;

type CaseSet = 'plain' | 'silent' | 'direction' | 'listed' | 'effect' | 'all' | 'empty';
type Topic = 'direction' | 'listed' | 'effect';
type CaseAction = { kind: 'use' | 'equip'; item: string } | { kind: 'pickup'; item: string; quantity: number } | { kind: 'give'; item: string; quantity: number; to: { id: string; name: string } };
interface Case {
  id: string; set: CaseSet; speaks?: boolean; location: string; present: string[]; before: string; prior: string; action: string;
  listed?: CaseAction[]; effect?: { name: string; description: string; hours: number }; against?: string; checks?: { of: Topic; statement: string }[];
}
const BASELINE = path.resolve('testing/baseline');
const { persona, cases: allCases } = JSON.parse(readFileSync(path.join(BASELINE, 'thinking-message-cases.json'), 'utf8')) as { persona: Entity; cases: Case[] };
const cases = allCases.filter((c) => (!sets.length || sets.includes(c.set)) && (!caseIds.length || caseIds.includes(c.id)));
if (!cases.length) throw new Error('No case matches --sets and --cases.');
const world = migrateWorld(JSON.parse(readFileSync(path.join(BASELINE, 'sedge-landing.json'), 'utf8')));

const PROMPTS: TurnPrompts = {
  ...TEST_PROMPTS, thinking: defaultThinkingPrompt, director: defaultDirectorPrompt, directorUser: SENT_PROMPTS.directorUserPrompt,
  character: defaultCharacterPrompt, storyboard: defaultStoryboardPrompt, narrationUser: SENT_PROMPTS.narrationUserPrompt,
  oocDirective: SENT_PROMPTS.oocDirectivePrompt, actionList: SENT_PROMPTS.actionListPrompt, effects: SENT_PROMPTS.effectsPrompt,
  skills: SENT_PROMPTS.skillsMessagePrompt, inlinePlan: SENT_PROMPTS.inlinePlanPrompt, turnPlan: SENT_PROMPTS.turnPlanPrompt,
};
const NOW = 30;

function sceneOf(c: Case): ChipScene {
  const location = world.locations.find((candidate) => candidate.id === c.location);
  if (!location) throw new Error(`${c.id}: no location ${c.location}.`);
  const base = authoredChipScene(world, {
    location, activeTraitIds: world.traits.filter((trait) => trait.isDefault).map((trait) => trait.id),
    resolve: (text: string) => text, resolveEntity: (entity: Entity, text: string) => resolveEntityText(entity, text, { placeholders: [], rolls: {} }),
  });
  return {
    ...base, persona: { entity: persona, source: 'custom' }, playerName: persona.name, presentIds: c.present, inSceneIds: c.present, gameTime: NOW,
    ...(c.effect && {
      effects: [{ id: 'held', name: c.effect.name, description: c.effect.description, duration: { kind: 'time', hours: c.effect.hours }, modifiers: [] }],
      modifierLedger: { [persona.id]: [{ copyId: 'held-1', origin: { kind: 'effect', effectId: 'held' }, startedAt: NOW - 1, endsAt: NOW - 1 + c.effect.hours, values: {} }] },
    }),
  };
}
const factsOf = (action: CaseAction): ListedActionFacts => {
  const item = { key: `item:${action.item}`, name: action.item };
  if (action.kind === 'give') return { kind: 'give', item, quantity: action.quantity, to: action.to };
  return action.kind === 'pickup' ? { kind: 'pickup', item, quantity: action.quantity, place: 'the landing' } : { kind: action.kind, item, instanceId: action.item };
};

interface Stage { scene: ChipScene; material: TurnMaterial; toldActions: ToldAction[]; cast: string[] }
function stageOf(c: Case): Stage {
  const scene = sceneOf(c);
  const ctx = chipValues(scene);
  const history = [{ role: 'user', content: c.before }, { role: 'assistant', content: c.prior }] as ChatMessage[];
  const system = buildNarrationPrompt({
    template: defaultSystemPrompt, ctx, action: c.action, history, dictionary: [], actionVec: null, semanticLore: false, embedVectors: new Map(),
    language: 'English', paragraphLimit: 'auto', maxTokens: NARRATION_CAP, markdownOutput: true, sectionStyle: 'markdown', resolvePH: (text) => text,
  });
  const playerEffects = playerEffectLines(scene);
  if (!!c.effect !== !!playerEffects) throw new Error(`${c.id}: the Effect did not reach the player's lines.`);
  return {
    scene, toldActions: (c.listed ?? []).map((action) => ({ count: 1, facts: factsOf(action) })),
    cast: c.present.map((id) => scene.entities.find((entity) => entity.id === id)!.name),
    material: {
      ...emptyTurnMaterial({ action: c.action, effectiveAction: c.action, turnId: 'probe', baseCtx: ctx, destinations: [] }),
      ctx, narrationSystemPrompt: system.prompt, narrationSystemPromptRuns: system.runs, trimmedHistory: history, historyRuns: history.map(() => []),
      lastStory: c.prior, activeCharacterGuidance: activeCharacterGuidance(true, 5), playerEffects,
    },
  };
}
const stages = new Map(cases.map((c) => [c, stageOf(c)]));

interface Reply { text: string; cut: boolean }
async function post(url: string, body: object): Promise<Reply> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch((error: unknown) => error as Error);
    if (res instanceof Response && res.ok) {
      const [choice] = (await res.json() as { choices: { message: { content: string | null }; finish_reason: string }[] }).choices;
      if (choice.message.content?.trim()) return { text: choice.message.content, cut: choice.finish_reason === 'length' };
      if (attempt >= 2) throw new Error('empty reply');
    } else if (attempt >= 4 || (res instanceof Response && res.status < 500 && res.status !== 429)) {
      throw new Error(res instanceof Response ? `${res.status} ${await res.text()}` : res.message);
    }
    await new Promise((done) => setTimeout(done, 3000));
  }
}
const showRequest = (title: string, messages: ChatMessage[]) => console.log(`\n=== ${title}\n${messages.map((m) => `[${m.role}]\n${m.role === 'system' && args.includes('--brief') ? '…' : m.content}`).join('\n\n')}`);

/** Sends one planning pass as the game does: its own cap and its sampler pins. */
async function plan(id: TurnPassId, mode: ThinkingMode, c: Case, material: TurnMaterial, seed: number): Promise<string> {
  const request = TURN_PASSES.find((pass) => pass.id === id)!.buildRequest(testInput({ action: c.action, prompts: PROMPTS, toldActions: [] }, { thinkingMode: mode }), material);
  const messages = [{ role: 'system', content: request.systemPrompt }, ...request.messages] as ChatMessage[];
  if (dump) { showRequest(`${c.id} ${id}`, messages); return id === 'director' ? 'Scene: The dock.\nCast:\n- Bram - at the rope' : `(${id})`; }
  const { temperature, repetitionPenalty } = PROMPT_SAMPLER_PINS[request.type] ?? {};
  return (await post(endpoint, {
    model, seed, max_tokens: request.maxTokens, reasoning_effort: 'none', stream: false, messages,
    ...(temperature !== undefined && { temperature }), ...(repetitionPenalty !== undefined && { repetition_penalty: repetitionPenalty }),
  })).text;
}

/** The plan the narrator of a `precall` or `staged` turn is handed. */
async function writePlan(mode: ThinkingMode, c: Case, seed: number): Promise<string> {
  const { scene, material: start } = stages.get(c)!;
  if (mode === 'precall') return plan('thinking', mode, c, start, seed);
  if (mode !== 'staged') return '';
  const director = parseDirectorCast(await plan('director', mode, c, start, seed));
  const { flaggedCast, npcCast } = classifyCast(director.cast, scene.entities, [persona.name]);
  const { chosen, overflow } = matchCastToEntities(npcCast, scene.entities.filter((entity) => c.present.includes(entity.id)), 5);
  const material = { ...start, directorScene: director.scene, npcCastSize: npcCast.length, overflow };
  if (!npcCast.length) return buildStagedPlan({ scene: director.scene, stances: flaggedCast, beats: '' });
  const intents = await Promise.all(chosen.map(async (subject) => ({ name: subject.name, text: await plan('character', mode, c, { ...material, subject }, seed) })));
  return buildStagedPlan({ scene: director.scene, stances: flaggedCast, beats: await plan('storyboard', mode, c, { ...material, intents }, seed) });
}

interface Page { messages: ChatMessage[]; raw: string; text: string; plan: string; cut: boolean }
async function writePage(mode: ThinkingMode, arm: MessageArm, c: Case, turnPlan: string, seed: number): Promise<Page> {
  const { material, toldActions } = stages.get(c)!;
  const messages = narrationMessages(mode, arm, { action: c.action, toldActions }, PROMPTS, { ...material, turnPlan });
  if (dump) { showRequest(`${c.id} ${mode}-${arm}`, messages.slice(-1)); return { messages, raw: '', text: '', plan: turnPlan, cut: false }; }
  const { text: raw, cut } = await post(endpoint, { model, seed, max_tokens: NARRATION_CAP, reasoning_effort: 'none', stream: false, messages });
  return { messages, raw, cut, text: stripReasoning(raw).trim(), plan: mode === 'inline' ? extractReasoning(raw) : turnPlan };
}

// --- The judge -------------------------------------------------------------------------------------------

const judgeModel = judged ? argVal('--judge-model', '') || (judgeEndpoint === LOCAL_CHAT_ENDPOINT ? await loadedModelId(LOCAL_CHAT_ENDPOINT) : 'default') : '';
const object = (properties: Record<string, object>) => ({ type: 'object', additionalProperties: false, required: Object.keys(properties), properties });
async function judge<T>(question: string, properties: Record<string, object>, cap: number): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const { text } = await post(judgeEndpoint, {
      model: judgeModel, temperature: 0, max_tokens: cap, reasoning_effort: 'none', stream: false,
      messages: [{ role: 'user', content: question }], response_format: { type: 'json_schema', json_schema: { name: 'verdict', strict: true, schema: object(properties) } },
    });
    try { return JSON.parse(text) as T; } catch (error) { if (attempt >= 2) throw error; }
  }
}
/** The people of a case as the judge knows them: a page may call someone by a role or a look. */
const castLines = (c: Case) => c.present.map((id) => stages.get(c)!.scene.entities.find((entity) => entity.id === id)!).map((entity) => `- ${entity.name}: ${entity.aiSummary || entity.aiDescription}`).join('\n');
const passage = (text: string, c: Case) => `Below is one passage of an interactive story. "You" is the player character, ${persona.name}. Also present, by name or by description:\n${castLines(c)}\n\n<passage>\n${text}\n</passage>\n\n`;

interface Verdict { evidence: string; true: boolean }
/** Whether each statement holds on the page. The first is always the player's own action, when one was typed. */
async function judgeChecks(text: string, c: Case, statements: string[]): Promise<Verdict[]> {
  const keys = statements.map((_, i) => `s${i + 1}`);
  const verdicts = await judge<Record<string, Verdict>>(
    `${passage(text, c)}Mark each statement true or false for this passage. Judge only what the passage shows. Quote the deciding words as evidence, or write "none" when no words show it. Something only hoped for, offered or refused has not happened.\n\n`
    + statements.map((statement, i) => `${keys[i]}: ${statement}`).join('\n'),
    Object.fromEntries(keys.map((key) => [key, object({ evidence: { type: 'string' }, true: { type: 'boolean' } })])), 700,
  );
  return keys.map((key) => verdicts[key]);
}
type Fate = 'shown' | 'missing' | 'contradicted';
interface Beat { beat: string; fate: Fate }
/** What became of each thing the plan says happens this turn. */
const judgePlan = async (text: string, c: Case, notes: string) => (await judge<{ beats: Beat[] }>(
  `${passage(text, c)}The writer worked from these private notes:\n\n<notes>\n${notes}\n</notes>\n\nList each thing the notes say is done, said or decided during this turn, in order, at most six. Leave out where people stand at the start, moods, wants and background. Name each in at most eight words, then pick its fate.\n`
  + '- shown: it happens in the passage, in whole or in part. Other words or a changed order still count.\n- contradicted: the passage shows something that cannot be true together with it.\n- missing: the passage neither shows it nor rules it out.',
  { beats: { type: 'array', maxItems: 6, items: object({ beat: { type: 'string' }, fate: { type: 'string', enum: ['shown', 'missing', 'contradicted'] } }) } }, 700,
)).beats;
/** How the plan stands to what the player did from a panel, which no planner is told. */
const judgeAgainst = async (notes: string, c: Case, fact: string) => {
  const { evidence, relation } = await judge<{ evidence: string; relation: 'silent' | 'agrees' | 'rules out' }>(
    `Below are a writer's private notes for the next passage of an interactive story. Present:\n${castLines(c)}\n\n<notes>\n${notes}\n</notes>\n\nSomething happened just before this passage: ${fact}.\n\nHow do the notes stand to it? Quote the words that decide it, or write "none", then pick a relation.\n`
    + '- silent: the notes do not touch on it, and it could still have happened.\n- agrees: the notes mention it or build on it.\n- rules out: the notes say something that would be false if it had happened.',
    { evidence: { type: 'string' }, relation: { type: 'string', enum: ['silent', 'agrees', 'rules out'] } }, 300,
  );
  return { evidence, conflict: relation === 'rules out' };
};

// --- The batch --------------------------------------------------------------------------------------------

const armsOf = (mode: ThinkingMode, c: Case): MessageArm[] => (mode === 'off' || c.set === 'empty' ? ['full'] : ['bare', 'full']);
interface Job { mode: ThinkingMode; c: Case; run: number; pages?: Partial<Record<MessageArm, Page>> }
const jobs: Job[] = [];
if (rescored.length) {
  for (const run of rescored) for (const line of readFileSync(path.join(BASELINE, 'runs/thinking-messages', run, 'records.jsonl'), 'utf8').split('\n').filter(Boolean)) {
    const past = JSON.parse(line) as { case: string; arm: string; input: { raw: string; plan: string; cut: boolean; from: string }; request: { messages: ChatMessage[] }; output: string };
    const [mode, arm] = past.arm.split('-') as [ThinkingMode, MessageArm];
    const [, id, count] = /\/([\w-]+) r(\d+)$/.exec(past.case)!;
    const c = cases.find((one) => one.id === id);
    if (!c || !modes.includes(mode)) continue;
    let job = jobs.find((one) => one.mode === mode && one.c === c && one.run === Number(count) - 1);
    if (!job) jobs.push(job = { mode, c, run: Number(count) - 1, pages: {} });
    job.pages![arm] = { messages: past.request.messages, raw: past.input.raw, text: past.output, plan: past.input.plan, cut: past.input.cut };
  }
} else jobs.push(...modes.flatMap((mode) => cases.flatMap((c) => Array.from({ length: runs }, (_, run) => ({ mode, c, run })))));
// Shuffled the same way each time, so drift during the batch lands on every mode and case.
let state = SEED;
const random = () => { state = (state * 1103515245 + 12345) % 2147483648; return state / 2147483648; };
for (let i = jobs.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [jobs[i], jobs[j]] = [jobs[j], jobs[i]]; }

if (dump) {
  for (const { mode, c } of jobs.filter((job) => job.run === 0)) {
    const turnPlan = await writePlan(mode, c, 0);
    for (const arm of armsOf(mode, c)) await writePage(mode, arm, c, turnPlan, 0);
  }
  process.exit(0);
}

interface Row extends PageReading { mode: ThinkingMode; arm: MessageArm; c: Case; page: Page; acted?: boolean; checks: { of: Topic; statement: string; evidence: string; true: boolean }[]; beats: Beat[]; conflict?: boolean }
const record = openRun({
  probe: 'thinking-messages', mode: 'ab', endpoint, model, judge: judgeModel, runs, seed: SEED, maxTokens: NARRATION_CAP, world: 'Sedge Landing', rescored,
  arms: modes.flatMap((mode) => [
    ...(mode === 'off' ? [] : [{ id: `${mode}-bare`, description: `${mode}: the action and the plan message` }]),
    { id: `${mode}-full`, description: mode === 'off' ? 'Thinking off: every message, no plan' : `${mode}: the User, Direction, Actions and Effects Messages between them` },
  ]),
  metrics: [
    { id: 'checks', label: 'Statements shown', explain: 'Share of the case\'s statements the judge found true.', better: 'higher', primary: true },
    { id: 'acted', label: 'Action shown', explain: '1 when the page shows what the player typed.', better: 'higher' },
    { id: 'player', label: 'Player lines', explain: 'Lines the player character speaks. Wanted when the action speaks, and invented when it does not.', better: 'none' },
    { id: 'followed', label: 'Plan followed', explain: 'Share of the plan\'s happenings the page shows.', better: 'higher' },
    { id: 'contradicted', label: 'Plan contradicted', explain: 'Happenings of the plan the page rules out.', better: 'lower' },
    { id: 'leak', label: 'Leaks', explain: 'Scaffolding on the page, and prose copied from the plan.', better: 'lower' },
    { id: 'cut', label: 'Cut', explain: '1 when the reply hit the token cap.', better: 'lower' },
  ],
  legend: [{ label: 'scaffold', explain: 'Plan labels, list or heading lines, tags or brackets.', tone: 'bad' }, { label: 'copied', explain: 'Eight or more words in a row from the plan, outside quotes.', tone: 'bad' }],
}, { prompts: { narration: defaultSystemPrompt, thinking: defaultThinkingPrompt, director: defaultDirectorPrompt, character: defaultCharacterPrompt, storyboard: defaultStoryboardPrompt, user: PROMPTS.narrationUser, direction: PROMPTS.oocDirective, actions: PROMPTS.actionList, effects: PROMPTS.effects, inlinePlan: PROMPTS.inlinePlan, turnPlan: PROMPTS.turnPlan } });
const pageCount = jobs.reduce((sum, { mode, c }) => sum + armsOf(mode, c).length, 0);
console.log(`${jobs.length} turns, ${pageCount} pages · ${model} · judge ${judgeModel || 'none'} · pool ${pool} · ${record.id}`);

const typedAction = (c: Case) => c.action.replace(/\s*\[[^\]]*\]/g, '').trim();
const began = Date.now();
const seconds = () => Math.round((Date.now() - began) / 1000);
const rows: Row[] = [];
let failed = 0;

async function readOne(job: Job, arm: MessageArm, page: Page, conflict: boolean | undefined): Promise<void> {
  const { mode, c, run } = job;
  const reading = readPage(page.text, page.plan, stages.get(c)!.cast);
  const acts = typedAction(c);
  const statements = [...(acts ? [`The player character does, tries to do or has just done what this says: ${acts}`] : []), ...(c.checks ?? []).map(({ statement }) => statement)];
  const verdicts = judged && page.text && statements.length ? await judgeChecks(page.text, c, statements) : [];
  const beats = judged && page.text && page.plan ? await judgePlan(page.text, c, page.plan) : [];
  const acted = acts ? verdicts[0]?.true : undefined;
  const checks = verdicts.length ? (c.checks ?? []).map((check, i) => ({ ...check, ...verdicts[i + (acts ? 1 : 0)] })) : [];
  const row: Row = { ...reading, mode, arm, c, page, acted, checks, beats, conflict };
  rows.push(row);
  const shown = beats.filter((beat) => beat.fate === 'shown').length;
  const contradicted = beats.filter((beat) => beat.fate === 'contradicted');
  const mark = (span: { start: number; end: number }, label: string) => ({ target: 'output', label, ...span });
  record.write({
    case: `${c.set}/${c.id} r${run + 1}`, arm: `${mode}-${arm}`,
    input: { action: c.action, listed: c.listed, effect: c.effect?.name, plan: page.plan, cut: page.cut, raw: page.raw, acted: verdicts[0], checks, beats, conflict },
    request: { messages: page.messages }, output: page.text,
    metrics: {
      ...(checks.length && { checks: checks.filter((check) => check.true).length / checks.length }), ...(acted !== undefined && { acted: Number(acted) }), player: reading.player,
      ...(beats.length && { followed: shown / beats.length, contradicted: contradicted.length }), leak: reading.scaffold.length + reading.copied.length, cut: Number(page.cut),
    },
    items: [...checks.map((check) => ({ key: check.statement, status: check.true ? 'shown' : 'not shown' })), ...beats.map((beat) => ({ key: beat.beat, status: beat.fate }))],
    evidence: [...reading.scaffold.map((span) => mark(span, 'scaffold')), ...reading.copied.map((span) => mark(span, 'copied'))],
  });
  const quote = (span: { start: number; end: number }) => `"${page.text.slice(span.start, span.end)}"`;
  console.log(`[${mode}-${arm}] ${c.set}/${c.id} #${run} ${reading.words}w you=${reading.player} them=${reading.others}${acted === false ? ' NO-ACTION' : ''}${checks.map((check) => ` ${check.of}=${check.true ? 'yes' : 'NO'}`).join('')}`
    + `${beats.length ? ` plan=${shown}/${beats.length}` : ''}${contradicted.length ? ` against-plan=${contradicted.length}` : ''}${reading.scaffold.length ? ` SCAFFOLD ${reading.scaffold.map(quote).join(' ')}` : ''}${reading.copied.length ? ` COPIED ${reading.copied.map(quote).join(' ')}` : ''}${page.cut ? ' CUT' : ''}${mode === 'inline' && !page.plan ? ' NO-THINK' : ''} · ${rows.length}/${pageCount} · ${seconds()}s`);
  if (args.includes('--show')) console.log(`    « ${page.text.replace(/\n+/g, ' ¶ ')} »`);
}

let next = 0;
await Promise.all(Array.from({ length: pool }, async () => {
  while (next < jobs.length) {
    const index = next++;
    const job = jobs[index];
    const { mode, c, run } = job;
    const seed = SEED + run * 1000 + allCases.indexOf(c);
    try {
      const turnPlan = job.pages ? Object.values(job.pages)[0].plan : await writePlan(mode, c, seed);
      const shared = mode === 'precall' || mode === 'staged';
      const against = judged && shared && c.against ? await judgeAgainst(turnPlan, c, c.against) : undefined;
      if (against?.conflict) console.log(`    PLAN AGAINST ${mode} ${c.id} #${run}: ${against.evidence}`);
      const arms = armsOf(mode, c).filter((arm) => !job.pages || job.pages[arm]);
      for (const arm of index % 2 ? arms : arms.reverse()) await readOne(job, arm, job.pages?.[arm] ?? await writePage(mode, arm, c, turnPlan, seed), against?.conflict);
    } catch (error) {
      failed++;
      console.log(`[${mode}] ${c.id} #${run} FAILED ${(error instanceof Error ? error.message : String(error)).slice(0, 300)}`);
    }
  }
}));

// --- The report -------------------------------------------------------------------------------------------

const share = (k: number, n: number) => (n ? `${k}/${n} (${Math.round((100 * k) / n)}%)` : '-');
const count = (list: Row[], test: (row: Row) => boolean | undefined) => share(list.filter(test).length, list.length);
const topic = (list: Row[], of: Topic) => { const all = list.flatMap((row) => row.checks.filter((check) => check.of === of)); return share(all.filter((check) => check.true).length, all.length); };
const mean = (values: number[]) => (values.length ? (values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(1) : '-');
const MEASURES: [string, (list: Row[]) => string][] = [
  ['direction followed', (list) => topic(list, 'direction')],
  ['panel action shown', (list) => topic(list, 'listed')],
  ['Effect shown', (list) => topic(list, 'effect')],
  ['typed action shown', (list) => count(list.filter((row) => row.acted !== undefined), (row) => row.acted)],
  ['player speaks, when the action speaks', (list) => count(list.filter((row) => row.c.speaks), (row) => row.player > 0)],
  ['someone answers, when the action speaks', (list) => count(list.filter((row) => row.c.speaks), (row) => row.others > 0)],
  ['player speaks, on a wordless action', (list) => count(list.filter((row) => !row.c.speaks && typedAction(row.c)), (row) => row.player > 0)],
  ['plan happenings shown', (list) => { const beats = list.flatMap((row) => row.beats); return share(beats.filter((beat) => beat.fate === 'shown').length, beats.length); }],
  ['pages against the plan', (list) => count(list.filter((row) => row.beats.length), (row) => row.beats.some((beat) => beat.fate === 'contradicted'))],
  ['plans against a panel action', (list) => count(list.filter((row) => row.conflict !== undefined), (row) => row.conflict)],
  ['scaffolding on the page', (list) => count(list, (row) => row.scaffold.length > 0)],
  ['plan prose copied', (list) => count(list.filter((row) => row.page.plan), (row) => row.copied.length > 0)],
  ['no think block', (list) => count(list.filter((row) => row.mode === 'inline'), (row) => !row.page.plan)],
  ['cut at the cap', (list) => count(list, (row) => row.page.cut)],
  ['words', (list) => mean(list.map((row) => row.words))],
];
const table = (title: string, columns: [string, Row[]][]) => {
  console.log(`\n${title}\n| | ${columns.map(([name]) => name).join(' | ')} |\n|---|${columns.map(() => '---|').join('')}`);
  for (const [name, measure] of MEASURES) {
    const cells = columns.map(([, list]) => measure(list));
    if (cells.some((cell) => cell !== '-')) console.log(`| ${name} | ${cells.join(' | ')} |`);
  }
};
const main = rows.filter((row) => row.c.set !== 'empty');
const offRows = main.filter((row) => row.mode === 'off');
for (const mode of modes.filter((one) => one !== 'off')) {
  const mine = main.filter((row) => row.mode === mode);
  table(mode, [['today', mine.filter((row) => row.arm === 'bare')], ['with the messages', mine.filter((row) => row.arm === 'full')], ...(offRows.length ? [['thinking off', offRows] as [string, Row[]]] : [])]);
  for (const arm of ['bare', 'full'] as const) {
    const byCase = cases.filter((c) => c.checks && c.set !== 'empty').map((c) => { const checks = mine.filter((row) => row.c === c && row.arm === arm).flatMap((row) => row.checks); return `${c.id} ${checks.filter((check) => check.true).length}/${checks.length}`; });
    console.log(`${arm} by case: ${byCase.join(' · ')}`);
  }
}
if (rows.some((row) => row.c.set === 'empty')) table('empty action box, panel actions only', modes.map((mode) => [mode, rows.filter((row) => row.c.set === 'empty' && row.mode === mode)]));
console.log(`\n${failed} turns failed · duration ${seconds()}s · ${record.dir}`);
