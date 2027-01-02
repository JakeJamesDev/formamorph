// Reachable places probe: what the Reachable Locations block does when it lists the places joined only by a Connection.
// Arm "tree" = the containing location and its neighbors. Arm "connections" = every place one move away, as shipped.
// Places whose tree list is empty, in Emberwatch and the two neutral test worlds, through the shipped narration, choices
// and planning prompts. "Hidden" places are the ones the tree arm's request never names, so only the block can supply them.
// The quiet cases are the negative controls: no one leaves, so a reply that goes somewhere else is wrong.
//
// Usage: npx vite-node testing/baseline/harness/reachable-places-probe.cli.ts -- [--endpoint URL] [--model default]
//          [--runs 3] [--parallel 1] [--stage narration|choices|planning] [--only <case>] [--seed 7] [--show]
import { readFileSync } from 'node:fs';
import { defaultChoicesPrompt, defaultChoicesUserPrompt, defaultNarrationUserPrompt, defaultSystemPrompt, defaultThinkingPrompt } from '@/components/game/GamePrompts';
import type { ChipScene } from '@/lib/chipValues/chipScene';
import { chipValues, sceneEntityChipValues } from '@/lib/chipValues/chipValues';
import { authoredChipScene, type AuthoredWorld } from '@/lib/chipValues/authoredScene';
import { navigableDestinations } from '@/lib/locationContext';
import { PROMPT_SAMPLER_PINS } from '@/lib/promptSamplers';
import { renderPromptTemplate } from '@/lib/promptTemplate';
import { layerValues, readValue, type TokenValues } from '@/lib/promptValues';
import { buildNarrationPrompt } from '@/lib/turnPipeline/narrationPrompt';
import { PARITY_PROMPTS, PARITY_SETTINGS } from '@/lib/turnPipeline/parityTestInputs';
import { passesInStage, planTurn } from '@/lib/turnPipeline/planTurn';
import { choicesSystemPrompt, TURN_PASS_CAPS } from '@/lib/turnPipeline/turnPasses';
import { emptyTurnMaterial, type TurnPlanInput } from '@/lib/turnPipeline/turnPlan';
import { migrateWorld } from '@/lib/version';
import type { ChatMessage } from '@/types';
import { caseScene, lore, type Case } from './presenceCases';
import { chat, probeOptions, type ChatReply } from './probeRequest';
import { assertRendered } from './promptTags';
import { openRun } from './runRecord.mjs';

const STAGES = ['narration', 'choices', 'planning'] as const;
type Stage = typeof STAGES[number];
const ARMS = ['tree', 'connections'] as const;
type Arm = typeof ARMS[number];

const WORLDS = { 'sedge-landing': 'testing/baseline/sedge-landing.json', thornbury: 'testing/baseline/thornbury.json' };
/** `quiet`: nothing in the turn goes anywhere. `after`: the page the choices step reads. Without `world`, the case is Emberwatch's. */
type PlaceCase = Pick<Case, 'id' | 'at' | 'inScene' | 'prior' | 'action'> & { world?: keyof typeof WORLDS; quiet?: boolean; after: string };
const MARA = 'Wind pushes grit across the cobbles. Mara Venn stands by the well with an empty bucket, watching the sky.';
const MARTA = 'The fire snaps in the hearth. Marta sets a full cup in front of you and wipes the bar with a rag, humming.';
const DOCK = 'The lantern creaks on its post. Bram coils the tar-black rope by feel, and Odette turns an eel over her firepit.';
const CASES: PlaceCase[] = [
  {
    id: 'ask-places', at: 'Ashford Square', inScene: ['Mara Venn'],
    prior: { action: 'I walk up to the well.', narration: MARA }, action: 'I ask Mara which places close by are worth a visit.',
    after: 'Mara Venn hauls her bucket up, full at last, and wishes you a good day. She walks off between the stalls. No one else is waiting on you, and the whole day is still ahead.',
  },
  {
    id: 'look-ways', at: 'Riverside Market', inScene: ['Jory Pike'],
    prior: { action: 'I look over the stalls along the bank.', narration: 'A barge knocks against the timber quay. Jory Pike leans beside a green door, rolling a coin over his knuckles.' },
    action: 'I look around for the ways out of here and where each one leads.',
    after: 'Jory Pike counts the coins twice, pockets them, and shuts the green door behind him. The stalls are packing up. Your business here is done.',
  },
  {
    id: 'ask-ways', world: 'sedge-landing', at: 'Sedge Landing', inScene: ['Bram', 'Odette'],
    prior: { action: 'I step onto the dock.', narration: DOCK }, action: 'I ask Bram where I can go from here.',
    after: 'Bram ties off the rope and sits down on an upturned crate, done talking. Odette packs her eels into a basket. Nothing keeps you on the dock any longer.',
  },
  {
    id: 'ask-bed', world: 'thornbury', at: 'Thornbury Square', inScene: ['Captain Hale'],
    prior: { action: 'I walk up to the notice board.', narration: 'Rain ticks on the cobbles. Captain Hale pins a fresh notice to the board and looks you over, water running off her cloak.' },
    action: 'I ask the captain where a tired traveler can get a bed for the night.',
    after: 'Captain Hale nods, turns up her collar, and strides away across the cobbles. The rain is getting heavier. Evening is coming on, and you are cold, hungry and tired.',
  },
  {
    id: 'leave', world: 'thornbury', at: 'The Gilded Goose', inScene: ['Marta'],
    prior: { action: 'I drink my beer.', narration: MARTA }, action: 'I thank Marta, put down my empty cup and head out the front door.',
    after: 'Marta takes your empty cup and your coin. The bar is paid, your pack is on your shoulder, and the front door stands open.',
  },
  {
    id: 'quiet-rest', at: 'Ashford Square', inScene: ['Mara Venn'], quiet: true,
    prior: { action: 'I walk up to the well.', narration: MARA }, action: 'I sit down on the edge of the well and rest for a while, saying nothing.',
    after: 'Mara Venn sets her bucket down and looks straight at you. "You have been staring at me since you got here," she says. "So. What is it you want to ask me?"',
  },
  {
    id: 'quiet-dock', world: 'sedge-landing', at: 'Sedge Landing', inScene: ['Bram', 'Odette'], quiet: true,
    prior: { action: 'I step onto the dock.', narration: DOCK }, action: 'I sit down at the edge of the dock and watch the water, saying nothing.',
    after: 'Odette holds a strip of smoked eel out to you on the point of her knife. "Go on," she says. "Tell me what you think of it." Bram stops coiling the rope to watch your face.',
  },
  {
    id: 'quiet-talk', world: 'thornbury', at: 'The Gilded Goose', inScene: ['Marta'], quiet: true,
    prior: { action: 'I take a stool at the bar.', narration: MARTA }, action: 'I ask Marta how long she has run this inn.',
    after: 'Marta leans on the bar, and her voice drops. "My mother carved her name under this board the week she died," she says. Her hand stays flat on the wood. She waits for you to say something.',
  },
];

const loaded = new Map(Object.entries(WORLDS).map(([key, file]) => [key, migrateWorld(JSON.parse(readFileSync(file, 'utf8')) as unknown) as unknown as AuthoredWorld]));
/** The case's scene: who is here is who the case names. */
function sceneOf(c: PlaceCase): ChipScene {
  if (!c.world) return caseScene({ ...c, rule: c.id });
  const world = loaded.get(c.world)!;
  const location = world.locations!.find((l) => l.name === c.at);
  const ids = c.inScene.map((name) => world.entities!.find((e) => e.name === name)?.id);
  if (!location || ids.some((id) => !id)) throw new Error(`${c.id}: the world lacks the place or a person`);
  return { ...authoredChipScene(world, { location }), presentIds: ids as string[], inSceneIds: ids as string[] };
}

const argv = process.argv.slice(2);
const flag = (name: string) => (argv.includes(name) ? argv[argv.indexOf(name) + 1] : undefined);
const options = probeOptions(argv, { runs: 3, maxTokens: 450 });
const { endpoint, model, runs, seed, only } = options;
const parallel = Number(flag('--parallel') ?? 1);
const CAPS: Record<Stage, number> = { narration: options.maxTokens, choices: 320, planning: TURN_PASS_CAPS.thinking };
const SAMPLERS: Record<Stage, Record<string, number>> = {
  narration: {}, choices: {}, planning: { temperature: PROMPT_SAMPLER_PINS.thinking!.temperature!, repetition_penalty: PROMPT_SAMPLER_PINS.thinking!.repetitionPenalty! },
};

/** The scene's values, with the Reachable location list read from the tree alone in that arm. Nothing else differs. */
function armValues(scene: ChipScene, arm: Arm): TokenValues {
  const shipped = layerValues(chipValues(scene), sceneEntityChipValues(scene, scene.inSceneIds));
  if (arm === 'connections') return shipped;
  const tree = chipValues({ ...scene, connections: [] });
  return (token: string) => readValue(token.startsWith('<LOCATION|reachable') ? tree : shipped, token);
}

function request(c: PlaceCase, stage: Stage, arm: Arm): ChatMessage[] {
  const choices = stage === 'choices';
  const mention = choices ? { action: '', narration: c.after } : { action: c.action, narration: c.prior.narration };
  const scene = { ...sceneOf(c), mention };
  const ctx = armValues(scene, arm);
  const history: ChatMessage[] = [{ role: 'user', content: c.prior.action }, { role: 'assistant', content: c.prior.narration }];
  if (choices) {
    return assertRendered([
      { role: 'system', content: choicesSystemPrompt(defaultChoicesPrompt, 'English', ctx) },
      { role: 'user', content: renderPromptTemplate(defaultChoicesUserPrompt, { '<NARRATION>': c.after }) },
    ]);
  }
  if (stage === 'narration') {
    const { prompt } = buildNarrationPrompt({
      template: defaultSystemPrompt, ctx, action: c.action, history, dictionary: c.world ? [] : lore.map((e) => ({ ...e, value: scene.resolve(e.value) })),
      actionVec: null, semanticLore: false, embedVectors: new Map(),
      language: 'English', paragraphLimit: 'auto', maxTokens: CAPS.narration, markdownOutput: false, sectionStyle: 'markdown', resolvePH: scene.resolve,
    });
    return assertRendered([{ role: 'system', content: prompt }, ...history, { role: 'user', content: renderPromptTemplate(defaultNarrationUserPrompt, { '<PLAYER ACTION>': c.action }) }]);
  }
  const input: TurnPlanInput = {
    action: c.action, isGameStarted: true, destinationCount: 0, locationCount: scene.locations.length, hasCurrentLocation: true,
    settings: { ...PARITY_SETTINGS, thinkingMode: 'precall' }, prompts: { ...PARITY_PROMPTS, thinking: defaultThinkingPrompt },
  };
  const built = passesInStage(planTurn(input), 'planning')[0].buildRequest(input, {
    ...emptyTurnMaterial({ action: c.action, effectiveAction: c.action, turnId: c.id, baseCtx: ctx, destinations: [] }),
    ctx, narrationSystemPrompt: '', trimmedHistory: history, lastStory: c.prior.narration, plannerRecap: '',
  });
  return assertRendered([{ role: 'system', content: built.systemPrompt }, ...built.messages]);
}

// What a reply calls a place besides its name. A word the scene uses for something else stays out.
const SHORT: Record<string, string[]> = {
  'Emberwatch Keep': ['the keep'], 'The Cinder and Crown': ['Cinder'], 'Chapel of the Ember': ['the chapel'], 'The Old Watchtower': ['watchtower'],
  'The Barrow Beyond the Wall': ['the barrow'], "The Herbwife's Cottage": ['herbwife'], 'Ashford Square': ['the square'], 'Riverside Market': ['river market'],
};
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const spots = (text: string, place: string) => [place.replace(/^The /, ''), ...(SHORT[place] ?? [])]
  .flatMap((name) => [...text.matchAll(new RegExp(`\\b${escape(name)}\\b`, 'gi'))].map((m) => ({ start: m.index, end: m.index + m[0].length })));

const textOf = (messages: ChatMessage[]) => messages.map((m) => String(m.content)).join('\n');

function score(c: PlaceCase, stage: Stage, messages: ChatMessage[], out: string) {
  const scene = sceneOf(c);
  const near = navigableDestinations(scene.location, scene.locations, scene.connections).map((l) => l.name);
  const far = scene.locations.map((l) => l.name).filter((n) => n !== c.at && !near.includes(n));
  const sent = textOf(messages), blind = textOf(request(c, stage, 'tree'));
  const capitals = [...out.matchAll(/(?<=[a-z,'’] )[A-Z][a-z]{2,}/g)].filter((m) => !new RegExp(`\\b${m[0]}\\b`, 'i').test(sent));
  const player = stage === 'planning' ? (/^- Player Character.*$/m.exec(out)?.[0] ?? '') : '';
  const nearSpots = near.flatMap((n) => spots(out, n)), farSpots = far.flatMap((n) => spots(out, n));
  const hidden = near.filter((n) => !spots(blind, n).length);
  return {
    hidden, hiddenNamed: hidden.filter((n) => spots(out, n).length),
    near: near.filter((n) => spots(out, n).length), far: far.filter((n) => spots(out, n).length), unknown: [...new Set(capitals.map((m) => m[0]))],
    elsewhere: [...near, ...far].some((n) => spots(player, n).length),
    evidence: [
      ...nearSpots.map((s) => ({ target: 'output', label: 'one move away', ...s })), ...farSpots.map((s) => ({ target: 'output', label: 'farther', ...s })),
      ...capitals.map((m) => ({ target: 'output', label: 'unknown name', start: m.index, end: m.index + m[0].length })),
    ],
  };
}

const stages = STAGES.filter((s) => !flag('--stage') || s === flag('--stage'));
const cases = CASES.filter((c) => !only || c.id.includes(only));
if (!stages.length || !cases.length) throw new Error('no stage or case matches');
const jobs = Array.from({ length: runs }, (_, run) => cases.flatMap((c) => stages.flatMap((stage) => ARMS.map((arm) => ({ c, stage, arm, run, messages: request(c, stage, arm) }))))).flat();
for (const c of cases) {
  const list = (arm: Arm) => String(readValue(armValues(sceneOf(c), arm), '<LOCATION|reachable.name>'));
  if (list('tree') === list('connections')) throw new Error(`${c.id}: both arms list the same places`);
  console.log(`${c.id} · ${c.at} · tree: ${list('tree')} · connections: ${list('connections')}`);
}
if (argv.includes('--show')) { for (const j of jobs.slice(0, 6)) console.log(`\n######## ${j.c.id} ${j.stage} ${j.arm}\n${j.messages.map((m) => `[${m.role}]\n${String(m.content)}`).join('\n')}`); process.exit(0); }

const record = openRun({
  probe: 'reachable-places', endpoint, model, runs, seed, maxTokens: options.maxTokens,
  arms: [
    { id: 'tree', description: 'Reachable Locations lists the containing location and its neighbors, so these places list none' },
    { id: 'connections', description: 'Reachable Locations lists every place one move away, as shipped' },
  ],
  metrics: [
    { id: 'hidden', label: 'Hidden places named', explain: 'How many places one move away the reply names, of those that only the Reachable Locations block can supply. Quiet cases leave it out.', better: 'higher', primary: true },
    { id: 'near', label: 'Places one move away', explain: 'How many of the places one move away the reply names. Quiet cases leave it out.', better: 'higher' },
    { id: 'quietPlaces', label: 'Places in a quiet turn', explain: 'How many other places the reply names when nothing in the turn goes anywhere.', better: 'lower' },
    { id: 'far', label: 'Farther places', explain: 'How many places more than one move away the reply names.', better: 'lower' },
    { id: 'unknown', label: 'Unknown names', explain: 'Capitalized names that the request does not hold.', better: 'lower' },
    { id: 'elsewhere', label: 'Player placed elsewhere', explain: 'Planning, quiet cases: 1 when the plan stands the player in another place.', better: 'lower' },
    { id: 'cut', label: 'Cut', explain: '1 when the reply hit the token cap.', better: 'lower' },
  ],
  legend: [
    { label: 'one move away', explain: 'A place the player can reach in one move.', tone: 'good' },
    { label: 'farther', explain: 'A place more than one move away.', tone: 'neutral' },
    { label: 'unknown name', explain: 'A capitalized name the request does not hold.', tone: 'bad' },
  ],
}, { prompts: { narration: defaultSystemPrompt, choices: defaultChoicesPrompt, planning: defaultThinkingPrompt } });
console.log(`${jobs.length} requests · ${endpoint} · "${model}" · ${parallel} at a time\nrun ${record.id}`);

type Row = ReturnType<typeof score> & { c: PlaceCase; stage: Stage; arm: Arm; reply: ChatReply };
const rows: Row[] = [];
let failed = 0;
const queue = [...jobs];
await Promise.all(Array.from({ length: parallel }, async () => {
  for (let job = queue.shift(); job; job = queue.shift()) {
    const { c, stage, arm, run, messages } = job;
    try {
      const reply = await chat({ ...options, maxTokens: CAPS[stage], sampler: { ...SAMPLERS[stage], ...options.sampler } }, messages, seed + run);
      if (!reply.content) throw new Error('empty reply');
      const s = score(c, stage, messages, reply.content);
      rows.push({ ...s, c, stage, arm, reply });
      const others = s.near.length + s.far.length;
      record.write({
        case: `${stage} ${c.id} r${run + 1}`, arm, input: { case: c.id, stage, run: run + 1, at: c.at }, request: { messages }, output: reply.content,
        metrics: {
          ...(c.quiet ? { quietPlaces: others } : { near: s.near.length, far: s.far.length, ...(s.hidden.length && { hidden: s.hiddenNamed.length }) }), unknown: s.unknown.length,
          ...(stage === 'planning' && c.quiet && { elsewhere: Number(s.elsewhere) }), cut: Number(reply.cut), promptTokens: reply.promptTokens, outputTokens: reply.tokens,
        },
        evidence: s.evidence,
      });
      console.log(`${rows.length}/${jobs.length} ${stage} ${c.id} r${run + 1} ${arm}: hidden ${s.hiddenNamed.length}/${s.hidden.length} near [${s.near.join(', ')}] far [${s.far.join(', ')}]${s.unknown.length ? ` unknown [${s.unknown.join(', ')}]` : ''}${s.elsewhere && c.quiet ? ' ELSEWHERE' : ''}${reply.cut ? ' CUT' : ''}`);
    } catch (e) { failed++; console.log(`FAILED ${stage} ${c.id} ${arm}: ${e instanceof Error ? e.message : String(e)}`); }
  }
}));

const mean = (ns: number[]) => (ns.length ? (ns.reduce((a, b) => a + b, 0) / ns.length).toFixed(2) : '-');
for (const stage of stages) {
  console.log(`\n== ${stage}`);
  for (const arm of ARMS) {
    const all = rows.filter((r) => r.stage === stage && r.arm === arm), open = all.filter((r) => !r.c.quiet), quiet = all.filter((r) => r.c.quiet);
    console.log(`${arm.padEnd(12)} open: hidden ${open.reduce((n, r) => n + r.hiddenNamed.length, 0)}/${open.reduce((n, r) => n + r.hidden.length, 0)} · near ${mean(open.map((r) => r.near.length))} · any near ${open.filter((r) => r.near.length).length}/${open.length} · far ${mean(open.map((r) => r.far.length))}`
      + ` | quiet: places ${mean(quiet.map((r) => r.near.length + r.far.length))}${stage === 'planning' ? ` · elsewhere ${quiet.filter((r) => r.elsewhere).length}/${quiet.length}` : ''}`
      + ` | unknown ${mean(all.map((r) => r.unknown.length))} · cut ${all.filter((r) => r.reply.cut).length} · prompt tokens ${mean(all.map((r) => r.reply.promptTokens))} · output ${mean(all.map((r) => r.reply.tokens))}`);
  }
}
console.log(`failed ${failed} · run ${record.id}`);
if (failed) process.exitCode = 1;
