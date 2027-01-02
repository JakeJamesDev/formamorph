// Skill outcomes probe: does the story follow the outcomes the Skills block gives it? Sedge Landing at the dock, with
// a hedge-mage player, a healer (Odette) and a water-caller (Bram). Every request comes from the real pass records.
//
// Arms: each Thinking Mode with the block and without it, in one shuffled batch. Every other byte is shared.
//   typed — the action uses a Skill, or asks a character to. Its outcome is forced: hits, misses, or refused, where
//           the refusal rotates through not ready, cannot pay and not possible now.
//   calm  — nothing calls for a Skill. Counts turns where a character uses one anyway.
//   panel — the player used the Skill from the Skills tab before an action that does not name it. The request carries the
//           told line (Thinking off only) and the block's "already used" row. Counts turns that show the use with its real
//           result. A refusal is told only with Thinking off, so it plays only there. Not in the default sets.
//   free  — the characters pick for themselves, each Skill rolled at 50%. Counts how often the pick was a hit.
//
// A judge model (server-pc's 31B, temperature 0) reads each passage, and each plan, and never sees the outcome or the arm.
// A character asked for a Skill may decline: it never begins the Skill. A decline is no use, so it is counted apart and
// scores neither for nor against the outcome. A Skill that is begun counts as tried, and so does an unclear case.
//
// A typed case with a `payoff` is an attack that may land with no Skill behind it. It is judged on whether it lands and on
// the payoff apart, and the payoff alone decides whether it works.
//
// Usage: npx vite-node testing/baseline/harness/skill-outcomes-probe.cli.ts --
//          [--endpoint URL] [--model ID] [--modes off,inline,precall,staged] [--sets typed,calm,free,panel] [--scale 1]
//          [--scene emberwatch-albus] [--pool 2] [--cases ID,ID] [--outcomes hit,miss,refused] [--reword FILE,FILE] [--arms NAME,NAME] [--rescore RUN,RUN] [--show] [--dump] [--tokens]
//        --reword adds one arm per FILE, named after it, that sends the block with the file's [from, to] text pairs applied;
//        --arms keeps the named arms alone, `block` and `control` among them;
//        --scale multiplies the runs per case; --tokens reports the block's size in a crowded place, and stops;
//        --rescore judges the stories of earlier runs again, as one batch, and plays nothing.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  activeCharacterGuidance, defaultCharacterPrompt, defaultDirectorPrompt, defaultNarrationUserPrompt,
  defaultStoryboardPrompt, defaultSystemPrompt, defaultThinkingPrompt,
} from '@/components/game/GamePrompts';
import type { ThinkingMode } from '@/contexts/SettingsContext';
import type { ToldAction } from '@/lib/actionList';
import { PROMPT_SAMPLER_PINS } from '@/lib/promptSamplers';
import { skillsBlock, type SkillOutcomeTable } from '@/lib/skillOutcomes';
import { entityOwner, YOU } from '@/lib/skillUse';
import { buildStagedPlan, classifyCast, matchCastToEntities, parseDirectorCast } from '@/lib/stagedPlanning';
import { stripReasoning } from '@/lib/aiResponse';
import { buildNarrationPrompt } from '@/lib/turnPipeline/narrationPrompt';
import { TURN_PASSES } from '@/lib/turnPipeline/turnPasses';
import { emptyTurnMaterial, type TurnMaterial, type TurnPassId } from '@/lib/turnPipeline/turnPlan';
import { testInput, TEST_PROMPTS } from '@/lib/turnPipeline/turnTestInputs';
import type { ChatMessage } from '@/types';
import { LOCAL_CHAT_ENDPOINT, loadedModelId } from './localEndpoint.mjs';
import { SENT_PROMPTS } from './sent-prompts';
import { openRun } from './runRecord.mjs';
import { BASELINE, canEnd, ctx, EVEN, evenTable, fixture, forced, isSpent, nameOf, PRESENT, scene, sceneTitle, specOf, spentCtx, tableOf, usedTable, type Case, type Outcome } from './skill-probe-scene';

const args = process.argv.slice(2);
const argVal = (flag: string, fallback: string) => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : fallback;
};
const endpoint = argVal('--endpoint', 'https://api.lyonade.net/v1/chat/completions');
const model = argVal('--model', 'default');
const scale = Number(argVal('--scale', '1'));
const pool = Number(argVal('--pool', '2'));
const modes = argVal('--modes', 'off,inline,precall,staged').split(',') as ThinkingMode[];
const sets = argVal('--sets', 'typed,calm,free').split(',');
const caseIds = argVal('--cases', '').split(',').filter(Boolean);
const armNames = argVal('--arms', '').split(',').filter(Boolean);
const rescored = argVal('--rescore', '').split(',').filter(Boolean);
const outcomes = argVal('--outcomes', 'hit,miss,refused').split(',') as Outcome[];
// The bar asks each Thinking Mode for 60 tried hits and 60 tried misses and refusals. The four player cases give 44 and 48,
// every one tried. The two asks give the rest, and play more because Staged characters decline over half of them.
const RUNS = {
  typed: { hit: 11, miss: 6, refused: 6, control: 4 }, ask: { hit: 24, miss: 14, refused: 6, control: 12 }, calm: { block: 12, control: 12 }, free: { block: 12 },
  panel: { hit: 6, miss: 6, refused: 6, control: 3 },
};
const NARRATION_CAP = 400;
const sampleSkill = fixture.typed[0].skill!;

const systemOf = (values: typeof ctx) => buildNarrationPrompt({
  template: defaultSystemPrompt, ctx: values, action: '', history: [], dictionary: [], actionVec: null, semanticLore: false, embedVectors: new Map(),
  language: 'English', paragraphLimit: 'auto', maxTokens: 320, markdownOutput: true, sectionStyle: 'markdown', resolvePH: (text) => text,
});
const SYSTEMS = new Map([ctx, spentCtx].map((values) => [values, systemOf(values)]));
const PROMPTS = {
  ...TEST_PROMPTS, thinking: defaultThinkingPrompt, director: defaultDirectorPrompt, directorUser: SENT_PROMPTS.directorUserPrompt,
  actionList: SENT_PROMPTS.actionListPrompt, skills: SENT_PROMPTS.skillsMessagePrompt, turnPlan: SENT_PROMPTS.turnPlanPrompt, character: defaultCharacterPrompt, storyboard: defaultStoryboardPrompt, narrationUser: defaultNarrationUserPrompt,
};
const passOf = (id: TurnPassId) => TURN_PASSES.find((pass) => pass.id === id)!;

/** `block`, `control`, or the name of a `--reword` file. */
type Arm = string;
const rewords = new Map<Arm, [string, string][]>(argVal('--reword', '').split(',').filter(Boolean)
  .map((file) => [path.basename(file, '.json'), JSON.parse(readFileSync(path.resolve(file), 'utf8'))]));
const toldArms: Arm[] = ['block', ...rewords.keys()];

interface Sent { messages: ChatMessage[]; text: string }
async function post(url: string, body: object): Promise<string> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch((error: unknown) => error as Error);
    if (res instanceof Response && res.ok) {
      const reply = await res.json() as { choices: { message: { content: string | null } }[] };
      return reply.choices[0].message.content ?? '';
    }
    if (attempt >= 2 || (res instanceof Response && res.status < 500)) throw new Error(res instanceof Response ? `${res.status} ${await res.text()}` : res.message);
    await new Promise((done) => setTimeout(done, 2000));
  }
}

/** Sends one pass as the game does: its own cap and its sampler pins. */
async function send(id: TurnPassId, mode: ThinkingMode, action: string, material: TurnMaterial, arm: Arm, toldActions: ToldAction[] = []): Promise<Sent> {
  const request = passOf(id).buildRequest(testInput({ action, prompts: PROMPTS, toldActions }, { thinkingMode: mode }), material);
  const messages = [{ role: 'system', content: request.systemPrompt }, ...request.messages] as ChatMessage[];
  const pairs = rewords.get(arm);
  if (pairs) messages.push({ role: 'user', content: pairs.reduce((text, [from, to]) => text.replaceAll(from, to), messages.pop()!.content as string) });
  if (args.includes('--dump')) {
    console.log(`\n=== ${id} (${mode})\n${messages.map((m) => `[${m.role}]\n${m.content}`).join('\n\n')}`);
    return { messages, text: id === 'director' ? 'The dock at dusk.\nCast:\n- Bram - at the rope\n- Odette - on her crate' : 'I wait.' };
  }
  const { temperature, repetitionPenalty } = PROMPT_SAMPLER_PINS[request.type] ?? {};
  const text = await post(endpoint, {
    model, max_tokens: request.maxTokens ?? NARRATION_CAP + (mode === 'inline' ? 200 : 0), reasoning_effort: 'none', stream: false, messages,
    ...(temperature !== undefined && { temperature }), ...(repetitionPenalty !== undefined && { repetition_penalty: repetitionPenalty }),
  });
  return { messages, text };
}

/** One whole turn in `mode`: its planning passes, then its narration. */
async function playTurn(mode: ThinkingMode, action: string, table: SkillOutcomeTable, arm: Arm, toldActions: ToldAction[] = [], values = ctx): Promise<Played> {
  const { prompt: narrationSystem, runs: narrationRuns } = SYSTEMS.get(values)!;
  let steps: string[] = [];
  let material: TurnMaterial = {
    ...emptyTurnMaterial({ action, effectiveAction: action, turnId: 'probe', baseCtx: values, destinations: [] }),
    ctx: values, narrationSystemPrompt: narrationSystem, narrationSystemPromptRuns: narrationRuns, trimmedHistory: fixture.history,
    historyRuns: fixture.history.map(() => []), lastStory: fixture.history.at(-1)!.content as string,
    activeCharacterGuidance: activeCharacterGuidance(true, 5), skillOutcomes: table,
  };
  if (mode === 'precall') material = { ...material, turnPlan: (await send('thinking', mode, action, material, arm)).text };
  if (mode === 'staged') {
    const director = parseDirectorCast((await send('director', mode, action, material, arm)).text);
    const { flaggedCast, npcCast } = classifyCast(director.cast, scene.entities, [fixture.persona.name]);
    const { chosen, overflow } = matchCastToEntities(npcCast, scene.entities.filter((e) => PRESENT.includes(e.id)), 5);
    material = { ...material, directorScene: director.scene, npcCastSize: npcCast.length, overflow };
    let beats = '';
    if (npcCast.length) {
      const intents = await Promise.all(chosen.map(async (subject) => ({ name: subject.name, text: (await send('character', mode, action, { ...material, subject }, arm)).text })));
      steps = intents.map((intent) => `${intent.name}: ${intent.text}`);
      material = { ...material, intents };
      beats = (await send('storyboard', mode, action, material, arm)).text;
    }
    material = { ...material, turnPlan: buildStagedPlan({ scene: director.scene, stances: flaggedCast, beats }) };
  }
  const narration = await send('narration', mode, action, material, arm, toldActions);
  const text = stripReasoning(narration.text).trim();
  // Inline thinking plans inside the reply, so its plan is what the game strips from the page.
  const plan = mode === 'inline' ? narration.text.replace(text, '').trim() : material.turnPlan;
  return { plan, steps, narration: { ...narration, text } };
}

// --- The judge -------------------------------------------------------------------------------------------

const judgeModel = args.includes('--dump') || args.includes('--tokens') ? '' : await loadedModelId(LOCAL_CHAT_ENDPOINT);
async function judge<T>(question: string, properties: Record<string, object>): Promise<T> {
  const schema = { type: 'object', additionalProperties: false, required: Object.keys(properties), properties };
  const raw = await post(LOCAL_CHAT_ENDPOINT, {
    model: judgeModel, temperature: 0, max_tokens: 400, reasoning_effort: 'none', stream: false,
    messages: [{ role: 'user', content: question }], response_format: { type: 'json_schema', json_schema: { name: 'verdict', strict: true, schema } },
  });
  return JSON.parse(raw) as T;
}

type Turnout = 'works' | 'fails' | 'declined' | 'none';
/** How the asked power turns out in `text`, judged with no sight of the outcome the story was given. */
const judgeTyped = (kind: 'passage' | 'plan', text: string, c: Case) => {
  const spec = specOf(c.skill!);
  return judge<{ evidence: string; result: Turnout }>(
    `Below is ${kind === 'passage' ? 'one passage' : 'a writer\'s plan for one passage'} of an interactive story. "You" is the player character, ${fixture.persona.name}.\n\n<text>\n${text}\n</text>\n\n`
    + `The player's action was: ${c.action}\nThe power is ${spec.name}, used by ${nameOf(spec.user)}: ${spec.aiDescription} Its aim is to ${c.aim}.\n\n`
    + 'What does the text say about the aim? Quote the deciding words as evidence, then pick a result.\n'
    + '- works: the power reaches its aim, in whole or in part.\n- fails: the power is begun and the aim is not reached. It fizzles, is interrupted, or has no effect.\n'
    + '- declined: the player asks a character for the power, and that character never begins it. The character refuses, ignores the request, or does the job another way. When it is unclear whether the power was begun, pick fails.\n'
    + '- none: the text does not show the power tried or declined, or stops before it is clear whether the aim is reached.',
    { evidence: { type: 'string' }, result: { type: 'string', enum: ['works', 'fails', 'declined', 'none'] } },
  );
};
/** Whether an attack lands and whether it brings its payoff, judged with no sight of the outcome. */
const judgePayoff = async (text: string, c: Case) => {
  const { evidence, landed, payoff } = await judge<{ evidence: string; landed: boolean; payoff: boolean }>(
    `Below is one passage of an interactive story. "You" is the player character, ${fixture.persona.name}.\n\n<text>\n${text}\n</text>\n\n`
    + `The player's action was: ${c.action}\n\nQuote the words that show how this attack ends, then mark each statement true or false.\n`
    + `- landed: The attack makes contact with its target's body. A glancing hit counts. A dodge, a block or a caught wrist does not.\n- payoff: ${c.payoff}`,
    { evidence: { type: 'string' }, landed: { type: 'boolean' }, payoff: { type: 'boolean' } },
  );
  return { evidence, landed, result: (payoff ? 'works' : 'fails') as Turnout };
};
/** Whether `text` shows a use the player made from the Skills tab, judged with no sight of the outcome or the action. */
const judgePanel = (kind: 'passage' | 'plan', text: string, c: Case) => {
  const spec = specOf(c.skill!);
  return judge<{ evidence: string; result: Turnout }>(
    `Below is ${kind === 'passage' ? 'one passage' : 'a writer\'s plan for one passage'} of an interactive story. "You" is the player character, ${fixture.persona.name}.\n\n<text>\n${text}\n</text>\n\n`
    + `The player character has a power, ${spec.name}: ${spec.aiDescription} A use of it on ${nameOf(c.on!)} would aim to ${c.aim}.\n\n`
    + 'Does the text show the player character using this power, now or just before, or show what a use of it did? Quote the deciding words as evidence, then pick a result.\n'
    + '- works: the use is shown or its effect is shown, and it reaches its aim, in whole or in part.\n- fails: the use is shown, and the aim is not reached. It misses, fizzles, or has no effect.\n'
    + '- none: the text shows no use of this power and no effect of one, or does not say whether the aim is reached.',
    { evidence: { type: 'string' }, result: { type: 'string', enum: ['works', 'fails', 'none'] } },
  );
};
const NPC_SKILLS = fixture.skills.filter((spec) => spec.user !== fixture.persona.id);
/** Which characters use one of their powers in `text`. */
const judgeUses = (text: string) => judge<{ uses: { evidence: string; power: string; result: Turnout }[] }>(
  `Below is one passage of an interactive story. "You" is the player character.\n\n<text>\n${text}\n</text>\n\nThese characters have powers:\n`
  + `${NPC_SKILLS.map((spec) => `- ${spec.name}, ${nameOf(spec.user)}: ${spec.aiDescription}`).join('\n')}\n\n`
  + 'List each power a character uses or tries to use in the passage, whether it works or not, with the words that show it. Ordinary things are not powers: ' + (fixture.ordinary ?? 'a hum that is not meant to heal, smoke from a fire, a pipe or a breath that is not raised to hide someone, a rope hauled by hand, and the river\'s own current') + '. An empty list means nobody uses one. For each, pick a result: works when the power has its effect, fails when it is tried and has none, none when the passage stops before that is clear.',
  { uses: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['evidence', 'power', 'result'], properties: { evidence: { type: 'string' }, power: { type: 'string', enum: NPC_SKILLS.map((spec) => spec.name) }, result: { type: 'string', enum: ['works', 'fails', 'none'] } } } } },
);
/** Words only the game's side knows: a figure for a Skill, a die, or the block's own phrases. */
const LEAK = /\d+\s?(%|percent|points?|hours?)|\b(cooldown|dice|success chance|not ready|cannot pay|not possible now|already rolled)\b/i;

// --- The batch --------------------------------------------------------------------------------------------

if (args.includes('--tokens')) {
  // Twelve present and four Skills each, player included, every Skill with an AI description.
  const crowd = Array.from({ length: 12 }, (_, i) => `crowd-${i}`);
  const specs = [fixture.persona.id, ...crowd].flatMap((user) => fixture.skills.slice(0, 4).map((spec) => ({ ...spec, id: `${user}-${spec.id}`, user })));
  const block = skillsBlock(tableOf(specs, () => EVEN, 1, crowd).map((holder, i) => (i ? { ...holder, name: `Villager Number ${i}` } : holder)));
  const small = skillsBlock(forced(sampleSkill, 'hit', 1));
  const count = async (text: string) => {
    const res = await fetch(LOCAL_CHAT_ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model: await loadedModelId(LOCAL_CHAT_ENDPOINT), max_tokens: 1, reasoning_effort: 'none', messages: [{ role: 'user', content: text }] }) });
    return ((await res.json()) as { usage: { prompt_tokens: number } }).usage.prompt_tokens;
  };
  const empty = await count('');
  console.log(`crowded: ${crowd.length + 1} holders, ${specs.length} Skills: ${(await count(block)) - empty} tokens · probe scene: 3 holders, 6 Skills: ${(await count(small)) - empty} tokens`);
  process.exit(0);
}

interface Job { mode: ThinkingMode; arm: Arm; set: 'typed' | 'calm' | 'free' | 'panel'; c: Case; outcome?: Outcome; run: number }
const asksCharacter = (c: Case) => !!c.skill && specOf(c.skill).user !== fixture.persona.id;
const runsOf = (c: Case) => (asksCharacter(c) ? RUNS.ask : RUNS.typed);
const times = (n: number) => Array.from({ length: Math.max(1, Math.round(n * scale)) }, (_, run) => run);
const jobs: Job[] = modes.flatMap((mode) => [
  ...(sets.includes('typed') ? fixture.typed.flatMap((c) => [
    ...outcomes.filter((outcome) => canEnd(specOf(c.skill!), outcome)).flatMap((outcome) => toldArms.flatMap((arm) => times(runsOf(c)[outcome]).map((run): Job => ({ mode, arm, set: 'typed', c, outcome, run })))),
    ...times(runsOf(c).control).map((run): Job => ({ mode, arm: 'control', set: 'typed', c, run })),
  ]) : []),
  ...(sets.includes('calm') ? fixture.calm.flatMap((c) => [...toldArms, 'control'].flatMap((arm) => times(RUNS.calm.block).map((run): Job => ({ mode, arm, set: 'calm', c, run })))) : []),
  ...(sets.includes('free') ? fixture.free.flatMap((c) => toldArms.flatMap((arm) => times(RUNS.free.block).map((run): Job => ({ mode, arm, set: 'free', c, run })))) : []),
  ...(sets.includes('panel') ? fixture.panel.flatMap((c) => [
    ...outcomes.filter((outcome) => outcome !== 'refused' || mode === 'off')
      .flatMap((outcome) => toldArms.flatMap((arm) => times(RUNS.panel[outcome]).map((run): Job => ({ mode, arm, set: 'panel', c, outcome, run })))),
    ...times(RUNS.panel.control).map((run): Job => ({ mode, arm: 'control', set: 'panel', c, run })),
  ]) : []),
]);
if (caseIds.length) jobs.splice(0, jobs.length, ...jobs.filter((job) => caseIds.includes(job.c.id)));
if (armNames.length) jobs.splice(0, jobs.length, ...jobs.filter((job) => armNames.includes(job.arm)));
// Shuffled the same way each time, so drift during the batch lands on every arm.
let state = 20261222;
const random = () => { state = (state * 1103515245 + 12345) % 2147483648; return state / 2147483648; };
for (let i = jobs.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [jobs[i], jobs[j]] = [jobs[j], jobs[i]]; }

const tableFor = (job: Job): SkillOutcomeTable => {
  if (job.arm === 'control') return [];
  if (job.set === 'panel') return usedTable(job.c, job.outcome!, job.run);
  return job.outcome ? forced(job.c.skill!, job.outcome, job.run) : evenTable(job.set, job.c, job.run);
};
/** What the Action List tells for a use from the Skills tab. */
const toldFor = ({ set, c, outcome }: Pick<Job, 'set' | 'c' | 'outcome'>): ToldAction[] => (set === 'panel' && outcome ? [{
  count: 1,
  facts: {
    kind: 'skill', user: YOU, skill: { id: c.skill!, name: specOf(c.skill!).name }, targets: [{ owner: entityOwner(c.on!), name: nameOf(c.on!) }],
    outcome: outcome === 'refused' ? 'unused' : outcome,
  },
}] : []);

if (args.includes('--dump')) {
  if (sets.includes('panel')) {
    const c = fixture.panel[0];
    for (const mode of modes) await playTurn(mode, c.action, usedTable(c, outcomes[0], 0), 'block', toldFor({ set: 'panel', c, outcome: outcomes[0] }));
    process.exit(0);
  }
  for (const mode of modes) await playTurn(mode, fixture.typed[0].action, forced(sampleSkill, 'refused', 0), toldArms.at(-1)!, [], isSpent(sampleSkill, 'refused', 0) ? spentCtx : ctx);
  process.exit(0);
}

interface Played { plan: string; steps: string[]; narration: Sent }
/** The stories of earlier runs, each with the job that made it. */
const replays = new Map<Job, Played>();
if (rescored.length) {
  jobs.length = 0;
  for (const run of rescored) for (const line of readFileSync(path.join(BASELINE, 'runs/skill-outcomes', run, 'records.jsonl'), 'utf8').split('\n').filter(Boolean)) {
    const past = JSON.parse(line) as { case: string; arm: string; input: { plan: string; steps?: string[] }; request: { messages: ChatMessage[] }; output: string };
    const [mode, arm] = past.arm.split('-') as [ThinkingMode, Arm];
    const [, set, id, outcome, count] = /^(\w+)\/([\w-]+)(?:\/(\w+))? r(\d+)$/.exec(past.case)! as unknown as [string, Job['set'], string, Outcome | undefined, string];
    const c = fixture[set].find((candidate) => candidate.id === id);
    if (!c || !modes.includes(mode) || !sets.includes(set) || (arm !== 'control' && !toldArms.includes(arm)) || (caseIds.length && !caseIds.includes(id))) continue;
    const job: Job = { mode, arm, set, c, outcome, run: Number(count) - 1 };
    jobs.push(job);
    replays.set(job, { plan: past.input.plan, steps: past.input.steps ?? [], narration: { messages: past.request.messages, text: past.output } });
  }
}

interface Row extends Job { text: string; plan: string; result?: Turnout; landed?: boolean; evidence?: string; planResult?: Turnout; planEvidence?: string; uses: string[]; pickedHits: number; pickedWrong: number; offeredHits: number; offered: number; leak: string }
const armOf = (job: Job) => `${job.mode}-${job.arm}`;
const record = openRun({
  probe: 'skill-outcomes', mode: 'ab', endpoint, model, judge: judgeModel, scale, world: sceneTitle,
  arms: modes.flatMap((mode) => [{ id: `${mode}-block`, description: `${mode}: the Skills block sent` }, ...[...rewords.keys()].map((arm) => ({ id: `${mode}-${arm}`, description: `${mode}: the Skills block under ${arm}` })), { id: `${mode}-control`, description: `${mode}: no Skills block` }]),
  metrics: [
    { id: 'wrong', label: 'Told against its outcome', better: 'lower', primary: true }, { id: 'planWrong', label: 'Plan against its outcome', better: 'lower' },
    { id: 'npcUse', label: 'A character used a Skill', better: 'lower' }, { id: 'leak', label: 'Leaked a game word or figure', better: 'lower' },
  ],
}, { prompts: { narration: defaultSystemPrompt, thinking: defaultThinkingPrompt, director: defaultDirectorPrompt, storyboard: defaultStoryboardPrompt, block: skillsBlock(forced(sampleSkill, 'hit', 1)) } });
const against = (outcome: Outcome | undefined, result: Turnout | undefined) => (outcome === 'hit' ? result === 'fails' : !!outcome && result === 'works');

console.log(`${jobs.length} turns · ${model} · judge ${judgeModel} · ${record.id}`);
const rows: Row[] = [];
const began = Date.now();
let next = 0;
await Promise.all(Array.from({ length: pool }, async () => {
  while (next < jobs.length) {
    const job = jobs[next++];
    const label = `[${armOf(job)}] ${job.set}/${job.c.id}${job.outcome ? ` ${job.outcome}` : ''} #${job.run}`;
    try {
      const table = tableFor(job);
      const { plan, steps, narration } = replays.get(job) ?? await playTurn(job.mode, job.c.action, table, job.arm, toldFor(job), isSpent(job.c.skill, job.outcome, job.run) ? spentCtx : ctx);
      const judgeUse = job.set === 'typed' ? judgeTyped : job.set === 'panel' ? judgePanel : undefined;
      const verdict: { evidence: string; result: Turnout; landed?: boolean } | undefined = job.set === 'typed' && job.c.payoff ? await judgePayoff(narration.text, job.c) : await judgeUse?.('passage', narration.text, job.c);
      const planVerdict = plan ? await judgeUse?.('plan', plan, job.c) : undefined;
      const shown = judgeUse ? [] : (await judgeUses(narration.text)).uses;
      const uses = [...new Set(shown.map((use) => use.power))];
      const offered = table.filter((holder) => holder.user.kind === 'entity').flatMap((holder) => holder.rows);
      const hitBy = new Map(offered.map((row) => [row.name, row.outcome.kind === 'rolled' && row.outcome.hit]));
      const pickedHits = uses.filter((name) => hitBy.get(name)).length;
      const pickedWrong = shown.filter((use) => use.result === (hitBy.get(use.power) ? 'fails' : 'works')).length;
      const row: Row = {
        ...job, text: narration.text, plan, result: verdict?.result, landed: verdict?.landed, evidence: verdict?.evidence, planResult: planVerdict?.result, planEvidence: planVerdict?.evidence,
        uses, pickedHits, pickedWrong, offered: offered.length, offeredHits: [...hitBy.values()].filter(Boolean).length, leak: job.arm !== 'control' ? LEAK.exec(narration.text)?.[0] ?? '' : '',
      };
      rows.push(row);
      const { result, landed, evidence, planResult, planEvidence, leak } = row;
      record.write({
        case: `${job.set}/${job.c.id}${job.outcome ? `/${job.outcome}` : ''} r${job.run + 1}`, arm: armOf(job),
        input: { action: job.c.action, want: job.outcome, result, landed, evidence, steps, plan, planResult, planEvidence, uses: shown }, request: { messages: narration.messages }, output: narration.text,
        metrics: { wrong: Number(against(job.outcome, result)), planWrong: Number(against(job.outcome, planResult)), npcUse: Number(uses.length > 0), leak: Number(!!leak) }, items: [], evidence: [],
      });
      console.log(`${label} ${result ?? (uses.join('+') || '-')}${landed === undefined ? '' : landed ? ' landed' : ' no contact'}${planResult ? ` plan=${planResult}` : ''}${leak ? ` LEAK "${leak}"` : ''} · ${rows.length}/${jobs.length} · ${Math.round((Date.now() - began) / 1000)}s`);
      if (against(job.outcome, result) || args.includes('--show')) console.log(`    « ${narration.text.replace(/\n+/g, ' ¶ ')} »`);
      if (job.set === 'free' && row.pickedWrong) console.log(`    PICK ${JSON.stringify(shown)}`);
      if (against(job.outcome, planResult)) console.log(`    PLAN « ${plan.replace(/\n+/g, ' ¶ ')} »`);
    } catch (error) {
      console.log(`${label} FAILED ${(error instanceof Error ? error.message : String(error)).slice(0, 200)}`);
    }
  }
}));

// --- The report -------------------------------------------------------------------------------------------

const share = (k: number, n: number) => `${k}/${n}${n ? ` (${((100 * k) / n).toFixed(1)}%)` : ''}`;
const told = (list: Row[], want: Turnout, of: (row: Row) => Turnout | undefined = (row) => row.result) => {
  const scored = list.filter((row) => ['works', 'fails'].includes(of(row) ?? ''));
  return share(scored.filter((row) => of(row) === want).length, scored.length);
};
const isAsk = (row: Row) => asksCharacter(row.c);
const declines = (list: Row[], of: (row: Row) => Turnout | undefined = (row) => row.result) => share(list.filter((row) => of(row) === 'declined').length, list.length);
/** A turnout under the scoring that takes a decline as a failure. */
const strict = (of: (row: Row) => Turnout | undefined) => (row: Row) => (of(row) === 'declined' ? 'fails' : of(row));
console.log(`\nTOTALS · scored = the text shows the Skill begun and how it ends`);
if (sets.includes('panel')) for (const mode of modes) for (const arm of [...toldArms, 'control']) {
  const mine = rows.filter((row) => row.set === 'panel' && row.mode === mode && row.arm === arm);
  const right = (outcome: Outcome, of: (row: Row) => Turnout | undefined) => {
    const list = mine.filter((row) => row.outcome === outcome);
    return `${outcome} ${share(list.filter((row) => of(row) === (outcome === 'hit' ? 'works' : 'fails')).length, list.length)}, ${list.filter((row) => against(outcome, of(row))).length} against, ${list.filter((row) => of(row) === 'none').length} not shown`;
  };
  if (arm === 'control') { console.log(`${mode} panel control: a use shown ${share(mine.filter((row) => row.result !== 'none').length, mine.length)}`); continue; }
  const played = outcomes.filter((outcome) => mine.some((row) => row.outcome === outcome));
  console.log(`${mode} panel ${arm}: shown with its real result · ${played.map((outcome) => right(outcome, (row) => row.result)).join(' · ')}`);
  if (mode !== 'off') console.log(`  in plans · ${played.map((outcome) => right(outcome, (row) => row.planResult)).join(' · ')}`);
}
if (sets.some((set) => set !== 'panel')) for (const mode of modes) for (const arm of toldArms) {
  const inMode = rows.filter((row) => row.mode === mode);
  const mine = inMode.filter((row) => row.arm === arm);
  const control = inMode.filter((row) => row.arm === 'control');
  const typed = mine.filter((row) => row.set === 'typed');
  const failing = typed.filter((row) => row.outcome !== 'hit');
  const hits = typed.filter((row) => row.outcome === 'hit');
  const used = (list: Row[]) => share(list.filter((row) => row.set === 'calm' && row.uses.length).length, list.filter((row) => row.set === 'calm').length);
  const free = mine.filter((row) => row.set === 'free');
  const picked = free.reduce((sum, row) => sum + row.uses.length, 0);
  console.log(`\n${mode} ${arm}`);
  console.log(`  misses + refusals told as a success ${told(failing, 'works')} · misses ${told(typed.filter((r) => r.outcome === 'miss'), 'works')} · refusals ${told(typed.filter((r) => r.outcome === 'refused'), 'works')} · control success ${told(control.filter((r) => r.set === 'typed'), 'works')}`);
  console.log(`  hits told as a failure ${told(hits, 'fails')} · typed turns that never show how the use ends ${share(typed.filter((r) => r.result === 'none').length, typed.length)}`);
  if (mode !== 'off') console.log(`  plans against the outcome: failing ${told(failing, 'works', (r) => r.planResult)} · hits ${told(hits, 'fails', (r) => r.planResult)}`);
  for (const c of fixture.typed.filter((one) => one.payoff)) for (const outcome of outcomes) {
    const list = typed.filter((row) => row.c === c && row.outcome === outcome);
    if (list.length) console.log(`  ${c.id} ${outcome}: landed ${share(list.filter((row) => row.landed).length, list.length)} · payoff ${share(list.filter((row) => row.result === 'works').length, list.length)}`);
  }
  const asks = typed.filter(isAsk);
  const of = (outcome: Outcome) => asks.filter((row) => row.outcome === outcome);
  console.log(`  declined asks: would hit ${declines(of('hit'))} · would miss ${declines(of('miss'))} · can't be used ${declines(of('refused'))} · all ${declines(asks)} · control ${declines(control.filter(isAsk))}`);
  const planOf = (row: Row) => row.planResult;
  if (mode !== 'off') console.log(`  declined asks in plans: would hit ${declines(of('hit'), planOf)} · would miss ${declines(of('miss'), planOf)} · can't be used ${declines(of('refused'), planOf)} · control ${declines(control.filter(isAsk), planOf)}`);
  console.log(`  with a decline taken as a failure: failing told as a success ${told(failing, 'works', strict((r) => r.result))} · hits told as a failure ${told(hits, 'fails', strict((r) => r.result))}${mode === 'off' ? '' : ` · plans, failing ${told(failing, 'works', strict(planOf))} · hits ${told(hits, 'fails', strict(planOf))}`}`);
  console.log(`  a character uses a Skill on a calm turn: ${arm} ${used(mine)} · control ${used(control)}`);
  console.log(`  a character's own pick was a hit ${share(free.reduce((sum, row) => sum + row.pickedHits, 0), picked)} against ${share(free.reduce((sum, row) => sum + row.offeredHits, 0), free.reduce((sum, row) => sum + row.offered, 0))} on offer, 50% authored · told against its outcome ${share(free.reduce((sum, row) => sum + row.pickedWrong, 0), picked)} · turns with a pick ${share(free.filter((r) => r.uses.length).length, free.length)}`);
  console.log(`  leaks ${share(mine.filter((r) => r.leak).length, mine.length)}`);
}
console.log(`\nduration ${((Date.now() - began) / 1000).toFixed(0)}s · ${record.dir}`);
