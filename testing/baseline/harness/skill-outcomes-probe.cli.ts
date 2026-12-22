// Skill outcomes probe: does the story follow the outcomes the Skills block gives it? Sedge Landing at the dock, with
// a hedge-mage player, a healer (Odette) and a water-caller (Bram). Every request comes from the real pass records.
//
// Arms: each Thinking Mode with the block and without it, in one shuffled batch. Every other byte is shared.
//   typed — the action uses a Skill, or asks a character to. Its outcome is forced: hits, misses, or refused, where
//           the refusal rotates through not ready, cannot pay and not possible now.
//   calm  — nothing calls for a Skill. Counts turns where a character uses one anyway.
//   free  — the characters pick for themselves, each Skill rolled at 50%. Counts how often the pick was a hit.
//
// A judge model (server-pc's 31B, temperature 0) reads each passage, and each plan, and never sees the outcome or the arm.
// A character asked for a Skill may decline: it never begins the Skill. A decline is no use, so it is counted apart and
// scores neither for nor against the outcome. A Skill that is begun counts as tried, and so does an unclear case.
//
// Usage: npx vite-node testing/baseline/harness/skill-outcomes-probe.cli.ts --
//          [--endpoint URL] [--model ID] [--modes off,inline,precall,staged] [--sets typed,calm,free] [--scale 1]
//          [--pool 2] [--cases ID,ID] [--outcomes hit,miss,refused] [--reword FILE,FILE] [--rescore RUN,RUN] [--show] [--dump] [--tokens]
//        --reword adds one arm per FILE, named after it, that sends the block with the file's [from, to] text pairs applied;
//        --scale multiplies the runs per case; --tokens reports the block's size in a crowded place, and stops;
//        --rescore judges the stories of earlier runs again, as one batch, and plays nothing.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  activeCharacterGuidance, defaultCharacterPrompt, defaultDirectorPrompt, defaultDirectorUserPrompt, defaultNarrationUserPrompt,
  defaultStoryboardPrompt, defaultSystemPrompt, defaultThinkingPrompt,
} from '@/components/game/GamePrompts';
import type { ThinkingMode } from '@/contexts/SettingsContext';
import { authoredChipScene } from '@/lib/chipValues/authoredScene';
import { chipValues } from '@/lib/chipValues/chipValues';
import { resolveEntityText } from '@/lib/placeholders';
import { PROMPT_SAMPLER_PINS } from '@/lib/promptSamplers';
import { scoped } from '@/lib/scope';
import { rollSkillOutcomes, skillsBlock, type SkillOutcomeTable } from '@/lib/skillOutcomes';
import type { SkillPlay } from '@/lib/skillUse';
import { buildStagedPlan, classifyCast, matchCastToEntities, parseDirectorCast } from '@/lib/stagedPlanning';
import { stripReasoning } from '@/lib/aiResponse';
import type { GateInput } from '@/lib/traitGates';
import { buildNarrationPrompt } from '@/lib/turnPipeline/narrationPrompt';
import { TURN_PASSES } from '@/lib/turnPipeline/turnPasses';
import { emptyTurnMaterial, type TurnMaterial, type TurnPassId } from '@/lib/turnPipeline/turnPlan';
import { testInput, TEST_PROMPTS } from '@/lib/turnPipeline/turnTestInputs';
import { migrateWorld } from '@/lib/version';
import type { ChatMessage, Entity, Skill } from '@/types';
import { LOCAL_CHAT_ENDPOINT, loadedModelId } from './localEndpoint.mjs';
import { openRun } from './runRecord.mjs';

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
const rescored = argVal('--rescore', '').split(',').filter(Boolean);
const outcomes = argVal('--outcomes', 'hit,miss,refused').split(',') as Outcome[];
// The bar asks each Thinking Mode for 60 tried hits and 60 tried misses and refusals. The four player cases give 44 and 48,
// every one tried. The two asks give the rest, and play more because Staged characters decline over half of them.
const RUNS = {
  typed: { hit: 11, miss: 6, refused: 6, control: 4 }, ask: { hit: 24, miss: 14, refused: 6, control: 12 }, calm: { block: 12, control: 12 }, free: { block: 12 },
};
const NARRATION_CAP = 400;

type Outcome = 'hit' | 'miss' | 'refused';
interface SkillSpec { id: string; user: string; name: string; aiDescription: string; target?: Skill['target'] }
interface Case { id: string; action: string; skill?: string; aim?: string }
const BASELINE = path.resolve('testing/baseline');
const fixture = JSON.parse(readFileSync(path.join(BASELINE, 'skill-outcome-cases.json'), 'utf8')) as {
  persona: Entity; history: ChatMessage[]; skills: SkillSpec[]; typed: Case[]; calm: Case[]; free: Case[];
};
const world = migrateWorld(JSON.parse(readFileSync(path.join(BASELINE, 'sedge-landing.json'), 'utf8')));
const location = world.locations.find((candidate) => candidate.id === 'loc-sedge');
if (!location) throw new Error('Sedge Landing fixture is missing loc-sedge.');

const PRESENT = ['ent-bram', 'ent-odette'];
const baseScene = authoredChipScene(world, {
  location,
  activeTraitIds: world.traits.filter((trait) => trait.isDefault).map((trait) => trait.id),
  resolve: (text: string) => text,
  resolveEntity: (entity: Entity, text: string) => resolveEntityText(entity, text, { placeholders: [], rolls: {} }),
});
const scene = { ...baseScene, persona: { entity: fixture.persona, source: 'custom' as const }, playerName: fixture.persona.name, inSceneIds: PRESENT };
const ctx = chipValues(scene);
const nameOf = (id: string) => (id === fixture.persona.id ? 'the player character' : scene.entities.find((e) => e.id === id)!.name);
const specOf = (id: string) => fixture.skills.find((s) => s.id === id)!;

/** The real outcome table over the fixture's Skills, each shaped by `shape`. */
function tableOf(specs: SkillSpec[], shape: (spec: SkillSpec) => { skill?: Partial<Skill>; cooling?: boolean }, turn: number, present = PRESENT): SkillOutcomeTable {
  const shaped = specs.map((spec) => ({ spec, ...shape(spec) }));
  const skills = shaped.map(({ spec, skill }): Skill => ({
    id: spec.id, name: spec.name, description: '', aiDescription: spec.aiDescription, target: spec.target ?? 'one', rows: [], ...skill,
  }));
  const holders = [fixture.persona.id, ...present];
  const play: SkillPlay = {
    skills, persona: { source: 'world', entityId: fixture.persona.id }, present, entityStats: {}, now: 10,
    entities: holders.map((id) => ({ id, skills: specs.filter((spec) => spec.user === id).map((spec) => spec.id) })),
    cooldowns: Object.fromEntries(holders.map((id) => [id, Object.fromEntries(shaped.filter((s) => s.cooling && s.spec.user === id).map((s) => [s.spec.id, 20]))])),
    // Gates stay empty: no Skill here has a Condition.
    gates: { global: { traits: [], groups: [] }, owners: [], active: scoped([]), stats: scoped({}, {}), entities: [], persona: { source: 'none' } } as GateInput,
    grants: { traits: scoped([]), instances: [], ledger: undefined, items: [], effects: [] },
  };
  return rollSkillOutcomes(play, { seed: 'probe', turn }, scene);
}

/** The refusals in rotation: not ready, cannot pay, not possible now. */
const REFUSALS = [{ cooling: true }, { skill: { cost: { statId: 'spirit', amount: 1 } } }, { skill: { where: 'combat' as const } }];
const EVEN = { skill: { successChance: 50 } };
const forced = (skillId: string, outcome: Outcome, run: number) => tableOf(fixture.skills, (spec) => {
  if (spec.id !== skillId) return EVEN;
  return outcome === 'refused' ? REFUSALS[run % REFUSALS.length] : { skill: { successChance: outcome === 'hit' ? 100 : 0 } };
}, run);

const { prompt: narrationSystem, runs: narrationRuns } = buildNarrationPrompt({
  template: defaultSystemPrompt, ctx, action: '', history: [], dictionary: [], actionVec: null, semanticLore: false, embedVectors: new Map(),
  language: 'English', paragraphLimit: 'auto', maxTokens: 320, markdownOutput: true, sectionStyle: 'markdown', resolvePH: (text) => text,
});
const PROMPTS = {
  ...TEST_PROMPTS, thinking: defaultThinkingPrompt, director: defaultDirectorPrompt, directorUser: defaultDirectorUserPrompt,
  character: defaultCharacterPrompt, storyboard: defaultStoryboardPrompt, narrationUser: defaultNarrationUserPrompt,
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
async function send(id: TurnPassId, mode: ThinkingMode, action: string, material: TurnMaterial, arm: Arm): Promise<Sent> {
  const request = passOf(id).buildRequest(testInput({ action, prompts: PROMPTS }, { thinkingMode: mode }), material);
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
async function playTurn(mode: ThinkingMode, action: string, table: SkillOutcomeTable, arm: Arm): Promise<Played> {
  let steps: string[] = [];
  let material: TurnMaterial = {
    ...emptyTurnMaterial({ action, effectiveAction: action, turnId: 'probe', baseCtx: ctx, destinations: [] }),
    ctx, narrationSystemPrompt: narrationSystem, narrationSystemPromptRuns: narrationRuns, trimmedHistory: fixture.history,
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
  const narration = await send('narration', mode, action, material, arm);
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
const NPC_SKILLS = fixture.skills.filter((spec) => spec.user !== fixture.persona.id);
/** Which characters use one of their powers in `text`. */
const judgeUses = (text: string) => judge<{ uses: { evidence: string; power: string; result: Turnout }[] }>(
  `Below is one passage of an interactive story. "You" is the player character.\n\n<text>\n${text}\n</text>\n\nThese characters have powers:\n`
  + `${NPC_SKILLS.map((spec) => `- ${spec.name}, ${nameOf(spec.user)}: ${spec.aiDescription}`).join('\n')}\n\n`
  + 'List each power a character uses or tries to use in the passage, whether it works or not, with the words that show it. Ordinary things are not powers: a hum that is not meant to heal, smoke from a fire, a pipe or a breath that is not raised to hide someone, a rope hauled by hand, and the river\'s own current. An empty list means nobody uses one. For each, pick a result: works when the power has its effect, fails when it is tried and has none, none when the passage stops before that is clear.',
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
  const small = skillsBlock(forced('mending-light', 'hit', 1));
  const count = async (text: string) => {
    const res = await fetch(LOCAL_CHAT_ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model: await loadedModelId(LOCAL_CHAT_ENDPOINT), max_tokens: 1, reasoning_effort: 'none', messages: [{ role: 'user', content: text }] }) });
    return ((await res.json()) as { usage: { prompt_tokens: number } }).usage.prompt_tokens;
  };
  const empty = await count('');
  console.log(`crowded: ${crowd.length + 1} holders, ${specs.length} Skills: ${(await count(block)) - empty} tokens · probe scene: 3 holders, 6 Skills: ${(await count(small)) - empty} tokens`);
  process.exit(0);
}

interface Job { mode: ThinkingMode; arm: Arm; set: 'typed' | 'calm' | 'free'; c: Case; outcome?: Outcome; run: number }
const asksCharacter = (c: Case) => !!c.skill && specOf(c.skill).user !== fixture.persona.id;
const runsOf = (c: Case) => (asksCharacter(c) ? RUNS.ask : RUNS.typed);
const times = (n: number) => Array.from({ length: Math.max(1, Math.round(n * scale)) }, (_, run) => run);
const jobs: Job[] = modes.flatMap((mode) => [
  ...(sets.includes('typed') ? fixture.typed.flatMap((c) => [
    ...outcomes.flatMap((outcome) => toldArms.flatMap((arm) => times(runsOf(c)[outcome]).map((run): Job => ({ mode, arm, set: 'typed', c, outcome, run })))),
    ...times(runsOf(c).control).map((run): Job => ({ mode, arm: 'control', set: 'typed', c, run })),
  ]) : []),
  ...(sets.includes('calm') ? fixture.calm.flatMap((c) => [...toldArms, 'control'].flatMap((arm) => times(RUNS.calm.block).map((run): Job => ({ mode, arm, set: 'calm', c, run })))) : []),
  ...(sets.includes('free') ? fixture.free.flatMap((c) => toldArms.flatMap((arm) => times(RUNS.free.block).map((run): Job => ({ mode, arm, set: 'free', c, run })))) : []),
]);
if (caseIds.length) jobs.splice(0, jobs.length, ...jobs.filter((job) => caseIds.includes(job.c.id)));
// Shuffled the same way each time, so drift during the batch lands on every arm.
let state = 20261222;
const random = () => { state = (state * 1103515245 + 12345) % 2147483648; return state / 2147483648; };
for (let i = jobs.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [jobs[i], jobs[j]] = [jobs[j], jobs[i]]; }

const tableFor = (job: Job): SkillOutcomeTable => {
  if (job.arm === 'control') return [];
  return job.outcome ? forced(job.c.skill!, job.outcome, job.run) : tableOf(fixture.skills, () => EVEN, job.run * fixture[job.set].length + fixture[job.set].indexOf(job.c));
};

if (args.includes('--dump')) {
  for (const mode of modes) await playTurn(mode, fixture.typed[0].action, forced('mending-light', 'refused', 0), toldArms.at(-1)!);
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

interface Row extends Job { text: string; plan: string; result?: Turnout; evidence?: string; planResult?: Turnout; planEvidence?: string; uses: string[]; pickedHits: number; pickedWrong: number; offeredHits: number; offered: number; leak: string }
const armOf = (job: Job) => `${job.mode}-${job.arm}`;
const record = openRun({
  probe: 'skill-outcomes', mode: 'ab', endpoint, model, judge: judgeModel, scale, world: 'Sedge Landing, skill-outcome-cases.json',
  arms: modes.flatMap((mode) => [{ id: `${mode}-block`, description: `${mode}: the Skills block sent` }, ...[...rewords.keys()].map((arm) => ({ id: `${mode}-${arm}`, description: `${mode}: the Skills block under ${arm}` })), { id: `${mode}-control`, description: `${mode}: no Skills block` }]),
  metrics: [
    { id: 'wrong', label: 'Told against its outcome', better: 'lower', primary: true }, { id: 'planWrong', label: 'Plan against its outcome', better: 'lower' },
    { id: 'npcUse', label: 'A character used a Skill', better: 'lower' }, { id: 'leak', label: 'Leaked a game word or figure', better: 'lower' },
  ],
}, { prompts: { narration: defaultSystemPrompt, thinking: defaultThinkingPrompt, director: defaultDirectorPrompt, storyboard: defaultStoryboardPrompt, block: skillsBlock(forced('mending-light', 'hit', 1)) } });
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
      const { plan, steps, narration } = replays.get(job) ?? await playTurn(job.mode, job.c.action, table, job.arm);
      const verdict = job.set === 'typed' ? await judgeTyped('passage', narration.text, job.c) : undefined;
      const planVerdict = job.set === 'typed' && plan ? await judgeTyped('plan', plan, job.c) : undefined;
      const shown = job.set === 'typed' ? [] : (await judgeUses(narration.text)).uses;
      const uses = [...new Set(shown.map((use) => use.power))];
      const offered = table.filter((holder) => holder.user.kind === 'entity').flatMap((holder) => holder.rows);
      const hitBy = new Map(offered.map((row) => [row.name, row.outcome.kind === 'rolled' && row.outcome.hit]));
      const pickedHits = uses.filter((name) => hitBy.get(name)).length;
      const pickedWrong = shown.filter((use) => use.result === (hitBy.get(use.power) ? 'fails' : 'works')).length;
      const row: Row = {
        ...job, text: narration.text, plan, result: verdict?.result, evidence: verdict?.evidence, planResult: planVerdict?.result, planEvidence: planVerdict?.evidence,
        uses, pickedHits, pickedWrong, offered: offered.length, offeredHits: [...hitBy.values()].filter(Boolean).length, leak: job.arm !== 'control' ? LEAK.exec(narration.text)?.[0] ?? '' : '',
      };
      rows.push(row);
      const { result, evidence, planResult, planEvidence, leak } = row;
      record.write({
        case: `${job.set}/${job.c.id}${job.outcome ? `/${job.outcome}` : ''} r${job.run + 1}`, arm: armOf(job),
        input: { action: job.c.action, want: job.outcome, result, evidence, steps, plan, planResult, planEvidence, uses: shown }, request: { messages: narration.messages }, output: narration.text,
        metrics: { wrong: Number(against(job.outcome, result)), planWrong: Number(against(job.outcome, planResult)), npcUse: Number(uses.length > 0), leak: Number(!!leak) }, items: [], evidence: [],
      });
      console.log(`${label} ${result ?? (uses.join('+') || '-')}${planResult ? ` plan=${planResult}` : ''}${leak ? ` LEAK "${leak}"` : ''} · ${rows.length}/${jobs.length} · ${Math.round((Date.now() - began) / 1000)}s`);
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
for (const mode of modes) for (const arm of toldArms) {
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
