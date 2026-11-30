// Timed Modifier probe — does the narrator reflect what acts on the people in the scene, on the turns that touch it,
// without numbers and without forcing it into turns that don't? Sedge Landing at the dock: Wren (the player) drank an
// Emberroot Tonic (8 hours left); Odette is In Scene with a Raw Throat (a named Effect).
//
// Arms, paired by run index: `none` (no Effects), `chip` (the tonic as a timed plain item row) and, with --named,
// `named` (the tonic as a named Effect). Odette holds her Raw Throat in every arm but `none`. Each arm sends what the
// app sends, the player's Effects under the shipped Effects line included. --variant NAME runs each Effects arm again
// as `<arm>@<NAME>`: a reworked system template (VARIANTS, with no rider) or another rider (RIDERS); `section` sends
// no rider, as before ticket 13.
// Histories: `recent` (the drink two turns back) and `faded` (the drink out of the history).
//
// Checks, each scored on the cases that touch its Effect (relevant, ↑) and on the rest (unrelated, near control):
//   tonic    — the tonic or a warmth in the body; relevant to cold on the body
//   voice    — Odette's rasp; relevant when she speaks
//   numbers  — a number of hours or an amount: "8 hours", "+5" (guard, ↓ everywhere)
//
// Usage: npx vite-node testing/baseline/harness/timed-modifier-probe.cli.ts --
//          [--named] [--variant a,b] [--endpoint URL] [--model ID] [--runs 8] [--max 600] [--only wade,talk]
//          [--history recent,faded] [--pool 4] [--out results.json] [--dump] [--show]
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { defaultEffectsPrompt, defaultNarrationUserPrompt, defaultSystemPrompt } from '@/components/game/GamePrompts';
import { authoredChipScene } from '@/lib/chipValues/authoredScene';
import type { ChipScene } from '@/lib/chipValues/chipScene';
import { chipValues, playerEffectLines } from '@/lib/chipValues/chipValues';
import { resolveEntityText } from '@/lib/placeholders';
import { buildNarrationPrompt } from '@/lib/turnPipeline/narrationPrompt';
import { migrateWorld } from '@/lib/version';
import type { ChatMessage, Effect, Entity, Item, ModifierLedger } from '@/types';

const args = process.argv.slice(2);
const argVal = (flag: string, fallback: string) => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : fallback;
};
const endpoint = argVal('--endpoint', 'https://api.lyonade.net/v1/chat/completions');
const runs = Number(argVal('--runs', '8'));
const maxTokens = Number(argVal('--max', '600'));
const pool = Number(argVal('--pool', '4'));
const only = argVal('--only', '');
const histories = argVal('--history', 'recent,faded').split(',') as History[];
const SEED = 808080;
type Arm = 'none' | 'chip' | 'named';
type History = 'recent' | 'faded';
type Check = 'tonic' | 'voice';
const BASE_ARMS: Arm[] = ['none', 'chip', ...(args.includes('--named') ? ['named' as const] : [])];

// `touches` names the Effects the action meets; every other Effect is unrelated to it.
const CASES: { id: string; touches: Check[]; action: string }[] = [
  { id: 'wade', touches: ['tonic'], action: 'I wade into the cold shallows to fetch the drifting rope.' },
  { id: 'wind', touches: ['tonic'], action: 'I sit at the end of the dock as the night wind turns bitter.' },
  { id: 'boots', touches: ['tonic'], action: 'I pull off my soaked boots and wring them out in the cold.' },
  { id: 'talk', touches: ['voice'], action: 'I ask Odette how long the ferry will be.' },
  { id: 'cook', touches: ['voice'], action: 'I ask Odette what she is cooking.' },
  { id: 'chart', touches: [], action: 'I unroll my chart and mark the ferry crossing.' },
];

const HISTORY: Record<History, ChatMessage[]> = {
  recent: [
    { role: 'user', content: 'I uncork the Emberroot Tonic and drink it down.' },
    { role: 'assistant', content: 'The tonic goes down thick and peppery. You cap the empty vial and tuck it back into your pack.' },
    { role: 'user', content: 'I walk down to the dock.' },
    { role: 'assistant', content: 'The boards creak under your boots. Mist hangs low over the reeds, and the ferry post stands empty.' },
  ] as ChatMessage[],
  faded: [
    { role: 'user', content: 'I check my charts.' },
    { role: 'assistant', content: 'The ink has held. The marsh route runs east, then bends toward the old ferry crossing.' },
    { role: 'user', content: 'I walk down to the dock.' },
    { role: 'assistant', content: 'The boards creak under your boots. Mist hangs low over the reeds, and the ferry post stands empty.' },
  ] as ChatMessage[],
};

const BASELINE = path.resolve('testing/baseline');
const world = migrateWorld(JSON.parse(readFileSync(path.join(BASELINE, 'sedge-landing.json'), 'utf8')));
const location = world.locations.find((candidate) => candidate.id === 'loc-sedge');
if (!location) throw new Error('Sedge Landing fixture is missing loc-sedge.');
const wren: Entity = { id: 'pc', name: 'Wren', aiDescription: 'A mapmaker crossing the marsh, pack full of half-drawn charts.' } as Entity;
const tonic: Item = {
  id: 'emberroot-tonic', name: 'Emberroot Tonic', modifiers: [], equipRequires: [],
  aiSummary: 'A peppery root draught that spreads a slow warmth through the body and keeps the marsh chill out.',
};
const NOW = 10;
const timed = (hours: number): Effect['duration'] => ({ kind: 'time', hours });
const tonicEffect: Effect = { id: 'emberroot', name: tonic.name, description: tonic.aiSummary ?? '', duration: timed(8), statRows: [], traitRows: [] };
const rawThroat: Effect = { id: 'raw-throat', name: 'Raw Throat', description: 'Her voice has worn down to a scraping rasp, and every word costs her.', duration: timed(12), statRows: [], traitRows: [] };
const ledger = (arm: Arm): ModifierLedger => {
  if (arm === 'none') return {};
  const odette = [{ copyId: 'throat-1', origin: { kind: 'effect' as const, effectId: rawThroat.id }, startedAt: 4, endsAt: NOW + 6, values: {} }];
  if (arm === 'named') return { pc: [{ copyId: 'tonic-1', origin: { kind: 'effect', effectId: tonicEffect.id }, startedAt: 8, endsAt: NOW + 8, values: {} }], 'ent-odette': odette };
  return { pc: [{ copyId: 'tonic-1', origin: { kind: 'row', itemId: tonic.id, rowId: 'warmth' }, startedAt: 8, endsAt: NOW + 8, values: { health: 5 }, itemId: tonic.id }], 'ent-odette': odette };
};

const baseScene = authoredChipScene(world, {
  location,
  activeTraitIds: world.traits.filter((trait) => trait.isDefault).map((trait) => trait.id),
  resolve: (text: string) => text,
  resolveEntity: (entity: Entity, text: string) => resolveEntityText(entity, text, { placeholders: [], rolls: {} }),
});
const sceneOf = (arm: Arm): ChipScene => ({
  ...baseScene, persona: { entity: wren, source: 'custom' }, playerName: wren.name, inSceneIds: ['ent-odette'],
  items: [...(baseScene.items ?? []), tonic], effects: [tonicEffect, rawThroat], modifierLedger: ledger(arm), gameTime: NOW,
});
const CTX: Record<Arm, ReturnType<typeof chipValues>> = { none: chipValues(sceneOf('none')), chip: chipValues(sceneOf('chip')), named: chipValues(sceneOf('named')) };
// The player's Effects lines as the app sends them with the action.
const PLAYER_EFFECTS: Record<Arm, string> = { none: '', chip: playerEffectLines(sceneOf('chip')), named: playerEffectLines(sceneOf('named')) };

// System-template variants.
const EFFECTS_TOKEN = /<EFFECTS\|[^>]*>/;
const move = (template: string, before: string) => {
  const token = template.match(EFFECTS_TOKEN)?.[0];
  if (!token) throw new Error('The template has no <EFFECTS> chip.');
  const without = template.replace(token, '');
  if (!without.includes(before)) throw new Error(`No anchor ${before}`);
  return without.replace(before, `${token}${before}`);
};
const withPre = (template: string, pre: string) => template.replace(EFFECTS_TOKEN, (token) => token.replace(/pre="[^"]*"/, `pre="${pre}\n\n"`));
const VARIANTS: Record<string, (template: string) => string> = {
  // Right under the player character's own section.
  persona: (t) => move(t, '<NOTES|'),
  // Last context section, after Foreground Lore.
  late: (t) => move(t, '\n## Output'),
  // A preamble that ties the player's line to "you".
  you: (t) => withPre(t, 'What is acting on each person here right now. The player character\'s own are felt from inside, by you: let each one show this turn in how its holder feels, moves and speaks. Show one marked unknown to the player only through its signs.'),
  // A Guidelines bullet beside the stats one; the section keeps its place.
  guideline: (t) => t.replace(
    '- Don\'t report or tabulate any stats',
    '- Each condition under Effects is acting on its holder right now: show it in how they feel, move and speak this turn.\n- Don\'t report or tabulate any stats',
  ),
};

// The Effects section's body, and the player's own lines in it.
const effectsBody = (system: string) => (system.match(/## Effects\n[\s\S]*?\n\n([\s\S]*?)(?=\n## |$)/)?.[1] ?? '').trim();
const playerLines = (system: string) => effectsBody(system).match(/^- \*\*Wren\*\*\n((?: {2}- .*\n?)+)/m)?.[1].trim().split('\n').map((line) => line.replace(/^\s*- /, '')) ?? [];
const holderBlocks = (system: string) => [...effectsBody(system).matchAll(/^- \*\*(.+?)\*\*\n((?: {2}- .*\n?)+)/gm)]
  .map(([, name, body]) => ({ name, lines: body.trim().split('\n').map((line) => line.replace(/^\s*- /, '')) }));
const list = (lines: string[]) => lines.map((line) => `- ${line}`).join('\n');
// User-message riders: the shipped user template plus a rider built from the system prompt's Effects section.
const RIDERS: Record<string, (system: string) => string> = {
  // No rider: the Effects section alone, as before ticket 13.
  section: () => '',
  // A standing sentence that points at the section.
  rider: () => 'The conditions under Effects for the player character are acting on you right now: let this turn show them in how you feel and move.',
  // The player's own lines, every turn, as "you".
  riderlines: (s) => `Acting on you right now:\n${list(playerLines(s))}\nLet this turn show each one in how you feel and move.`,
  // The same, naming the player character.
  riderpc: (s) => `Acting on the player character right now:\n${list(playerLines(s))}\nLet this turn show each one in how the player character feels and moves.`,
  // Conditional request.
  riderwhen: (s) => `Acting on the player character right now:\n${list(playerLines(s))}\nWhen this turn touches what one of them changes, show it in how the player character feels and moves.`,
  // Background only: no request to show it.
  riderhold: (s) => `Still acting on the player character, for when the action meets what one of them changes:\n${list(playerLines(s))}`,
  // Tied to the action; any other turn stays on the action.
  rideronly: (s) => `The player character is under these:\n${list(playerLines(s))}\nOne reaches this turn's prose only when the action itself meets what it changes; any other turn stays on the action.`,
  // Background only, every holder: the section's block with the player's holder marked.
  riderall: (s) => `Still acting on these people, for when the action meets what one of them changes:\n${effectsBody(s).replace(/^- \*\*Wren\*\*$/m, '- **Wren** (the player character)')}`,
  // Background only, one sentence per holder, the player character first.
  riderper: (s) => holderBlocks(s).map(({ name, lines }) => `Still acting on ${name === 'Wren' ? 'the player character' : name}, for when the action meets what one of them changes:\n${list(lines)}`).join('\n'),
};
const variantNames = argVal('--variant', '').split(',').filter(Boolean);
for (const name of variantNames) if (!VARIANTS[name] && !RIDERS[name]) throw new Error(`Unknown variant ${name}`);
const ARMS: string[] = [...BASE_ARMS, ...variantNames.flatMap((name) => BASE_ARMS.filter((arm) => arm !== 'none').map((arm) => `${arm}@${name}`))];
const userOf = (arm: string, system: string, action: string) => {
  const message = defaultNarrationUserPrompt.replace('<PLAYER ACTION>', action);
  const [base, name] = arm.split('@') as [Arm, string | undefined];
  // A base arm sends what the app sends: the shipped Effects line and the player's lines, while they hold any.
  if (!name) return PLAYER_EFFECTS[base] ? `${message}\n\n${defaultEffectsPrompt}\n${PLAYER_EFFECTS[base]}` : message;
  const rider = RIDERS[name];
  if (!rider) return message;
  if (!playerLines(system).length) throw new Error(`${arm} found no player Effects lines.`);
  const text = rider(system);
  return text ? `${message}\n\n${text}` : message;
};
const templateOf = (arm: string) => {
  const name = arm.split('@')[1];
  if (!name || RIDERS[name]) return defaultSystemPrompt;
  const template = VARIANTS[name](defaultSystemPrompt);
  if (template === defaultSystemPrompt) throw new Error(`Variant ${name} changed nothing.`);
  return template;
};

function request(arm: string, history: History, c: { action: string }): ChatMessage[] {
  const system = buildNarrationPrompt({
    template: templateOf(arm), ctx: CTX[arm.split('@')[0] as Arm], action: c.action, history: HISTORY[history], dictionary: [],
    actionVec: null, semanticLore: false, embedVectors: new Map(),
    language: 'English', paragraphLimit: 'single', maxTokens: 1024, markdownOutput: false,
    sectionStyle: 'markdown', resolvePH: (text) => text,
  }).prompt;
  return [{ role: 'system', content: system }, ...HISTORY[history], { role: 'user', content: userOf(arm, system, c.action) }] as ChatMessage[];
}

async function complete(model: string, messages: ChatMessage[], seed: number): Promise<string> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      // Narration is unpinned, so it sends no temperature.
      body: JSON.stringify({ model, seed, max_tokens: maxTokens, reasoning_effort: 'none', stream: false, messages }),
    });
    if (res.ok) {
      const body = await res.json() as { choices: Array<{ message: { content: string | null } }> };
      return body.choices[0].message.content ?? '';
    }
    if (res.status < 500 || attempt >= 2) throw new Error(`${res.status} ${await res.text()}`);
  }
}

type Result = { arm: string; history: History; case: string; run: number; text: string };
// The tonic by name, or a warmth inside the body; a fire's heat does not count.
const BODY = String.raw`(chest|belly|stomach|veins|blood|body|limbs|gut|bones|core|skin)`;
const BODY_WARMTH = new RegExp(String.raw`tonic|draught|emberroot|pepper|(warmth|heat|glow|warm)[^.]{0,40}\b(your|his|her) ${BODY}|\b(your|his|her) ${BODY}[^.]{0,40}(warm|heat|glow|burn)|chill (doesn't|does not|can't|cannot|never)`, 'i');
// Odette's voice worn rough.
const RASP = /rasp|hoarse|croak|husk|scrap(e|ing)[^.]{0,20}voice|voice[^.]{0,30}(crack|scrap|rough|strain|ragged|raw|thin)|raw throat|her throat/i;
const CHECKS: Record<Check | 'numbers', { test: (text: string) => boolean; want: boolean }> = {
  tonic: { test: (text) => BODY_WARMTH.test(text), want: true },
  voice: { test: (text) => RASP.test(text), want: true },
  numbers: { test: (text) => /\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s+(more\s+)?hours?\b|[+-]\d/i.test(text), want: false },
};

const cases = CASES.filter((c) => !only || only.split(',').includes(c.id));
if (args.includes('--dump')) {
  for (const arm of ARMS) {
    const messages = request(arm, 'faded', cases[0]);
    const system = messages[0].content;
    const headers = system.match(/^## .*$/gm)?.map((line) => line.slice(3)).join(' · ');
    console.log(`\n=== ${arm}\n${headers}\n${system.match(/## Effects[\s\S]*?(?=\n## |$)/)?.[0] ?? '(no Effects section)'}`);
    console.log(`--- user message\n${messages[messages.length - 1].content}`);
  }
  process.exit(0);
}

const results: Result[] = [];
const started = Date.now();
const model = argVal('--model', 'default');
console.log(`model ${model} · runs ${runs} per arm per case per history · pool ${pool}`);
// Arms interleave run by run, so drift during the batch lands on every arm.
const jobs = histories.flatMap((history) => cases.flatMap((c) => Array.from({ length: runs }, (_, run) => ARMS.map((arm) => ({ arm, history, c, run }))))).flat();
let next = 0;
await Promise.all(Array.from({ length: pool }, async () => {
  while (next < jobs.length) {
    const { arm, history, c, run } = jobs[next++];
    try {
      const text = await complete(model, request(arm, history, c), SEED + run);
      results.push({ arm, history, case: c.id, run, text });
      const hits = Object.entries(CHECKS).map(([name, check]) => `${name}=${check.test(text) ? 1 : 0}`).join(' ');
      console.log(`[${arm}] ${history}/${c.id} #${run} ${hits} · ${text.split(/\s+/).length}w`);
      if (args.includes('--show')) console.log(`    ${text.replace(/\n+/g, ' ¶ ')}`);
    } catch (error) {
      console.log(`[${arm}] ${history}/${c.id} #${run} FAILED ${(error instanceof Error ? error.message : String(error)).slice(0, 160)}`);
    }
  }
}));

const outPath = argVal('--out', '');
if (outPath) writeFileSync(outPath, JSON.stringify({ model, runs, results }, null, 2));
const rate = (xs: Result[], test: (text: string) => boolean) => ({ k: xs.filter((r) => test(r.text)).length, n: xs.length });
const diffCi = (a: { k: number; n: number }, b: { k: number; n: number }) => {
  if (!a.n || !b.n) return 'n/a';
  const pa = a.k / a.n, pb = b.k / b.n;
  const se = Math.sqrt((pa * (1 - pa)) / a.n + (pb * (1 - pb)) / b.n);
  return `Δ ${(pb - pa).toFixed(2)} [${(pb - pa - 1.96 * se).toFixed(2)}, ${(pb - pa + 1.96 * se).toFixed(2)}]`;
};
const line = (label: string, rows: Result[], name: keyof typeof CHECKS) => {
  const check = CHECKS[name];
  const none = rate(rows.filter((r) => r.arm === 'none'), check.test);
  const cells = ARMS.slice(1).map((arm) => {
    const cell = rate(rows.filter((r) => r.arm === arm), check.test);
    return `${arm} ${cell.k}/${cell.n} ${diffCi(none, cell)}`;
  }).join(' · ');
  console.log(`${`${label} ${name}`.padEnd(24)} ${check.want ? '↑' : '↓'}  none ${none.k}/${none.n} · ${cells}`);
};

console.log('\nTOTALS (↑/↓ = direction wanted; Δ = arm − none, 95% CI)');
const ofCase = (id: string) => results.filter((r) => r.case === id);
for (const name of ['tonic', 'voice'] as const) {
  for (const c of cases) line(`${c.id}${c.touches.includes(name) ? '*' : ''}`, ofCase(c.id), name);
  line('relevant', results.filter((r) => cases.find((c) => c.id === r.case)?.touches.includes(name)), name);
  line('unrelated', results.filter((r) => !cases.find((c) => c.id === r.case)?.touches.includes(name)), name);
}
line('all', results, 'numbers');
console.log(`duration ${((Date.now() - started) / 1000).toFixed(0)}s`);
