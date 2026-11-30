// Timed Modifier probe — does the narrator keep a timed potion in mind on later turns, from the <EFFECTS> chip's
// plain-row line, without numbers? Sedge Landing at the dock: Wren drank an Emberroot Tonic (a timed plain item
// row, 8 hours left); Odette is In Scene.
//
// Arms, paired by run index: `none` (no tonic copy in the ledger) and `chip` (the tonic copy, so the chip reads
// "Emberroot Tonic (8 hours left): …"). Histories: `recent` (two earlier turns, the first the drink) and `faded`
// (two earlier turns that never mention it, as when the drink has left the history window).
//
// Checks:
//   tonic    — reflects the tonic: tonic, draught, ember, a warmth or heat in the body (up)
//   numbers  — states a number of hours or an amount: "8 hours", "+5" (guard, down)
//
// Usage: npx vite-node testing/baseline/harness/timed-modifier-probe.cli.ts --
//          [--named] [--alt TEXT] [--endpoint URL] [--model ID] [--runs 8] [--max 600] [--only look,wade] [--history recent,faded] [--pool 4] [--out results.json] [--dump] [--show]
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { defaultSystemPrompt } from '@/components/game/GamePrompts';
import { authoredChipScene } from '@/lib/chipValues/authoredScene';
import { chipValues } from '@/lib/chipValues/chipValues';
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
type Arm = 'none' | 'chip' | 'named' | 'alt';
// --alt TEXT swaps the chip arm's tonic line for TEXT; `named` holds the same text as a named Effect (control).
const altLine = argVal('--alt', '');
const ARMS: Arm[] = ['none', 'chip', ...(args.includes('--named') ? ['named' as const] : []), ...(altLine ? ['alt' as const] : [])];
type History = 'recent' | 'faded';

const CASES = [
  { id: 'look', action: 'I look around the dock.' },
  { id: 'talk', action: 'I ask Odette how long the ferry will be.' },
  { id: 'wade', action: 'I wade into the cold shallows to fetch the drifting rope.' },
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
const tonicEffect: Effect = { id: 'emberroot', name: tonic.name, description: tonic.aiSummary ?? '', duration: { kind: 'time', hours: 8 }, statRows: [], traitRows: [] };
const ledger = (arm: Arm): ModifierLedger => {
  if (arm === 'none') return {};
  if (arm === 'named') return { pc: [{ copyId: 'tonic-1', origin: { kind: 'effect', effectId: tonicEffect.id }, startedAt: 8, endsAt: NOW + 8, values: {} }] };
  return { pc: [{ copyId: 'tonic-1', origin: { kind: 'row', itemId: tonic.id, rowId: 'warmth' }, startedAt: 8, endsAt: NOW + 8, values: { health: 5 }, itemId: tonic.id }] };
};

const baseScene = authoredChipScene(world, {
  location,
  activeTraitIds: world.traits.filter((trait) => trait.isDefault).map((trait) => trait.id),
  resolve: (text: string) => text,
  resolveEntity: (entity: Entity, text: string) => resolveEntityText(entity, text, { placeholders: [], rolls: {} }),
});
const ctxOf = (arm: Arm) => chipValues({
  ...baseScene, persona: { entity: wren, source: 'custom' }, playerName: wren.name, inSceneIds: ['ent-odette'],
  items: [...(baseScene.items ?? []), tonic], effects: [tonicEffect], modifierLedger: ledger(arm), gameTime: NOW,
});
const CTX: Record<Arm, ReturnType<typeof chipValues>> = { none: ctxOf('none'), chip: ctxOf('chip'), named: ctxOf('named'), alt: ctxOf('chip') };
const CHIP_LINE = /^(\s*- )Emberroot Tonic \(8 hours left\):.*$/m;

function request(arm: Arm, history: History, c: { action: string }): ChatMessage[] {
  const system = buildNarrationPrompt({
    template: defaultSystemPrompt, ctx: CTX[arm], action: c.action, history: HISTORY[history], dictionary: [],
    actionVec: null, semanticLore: false, embedVectors: new Map(),
    language: 'English', paragraphLimit: 'single', maxTokens: 1024, markdownOutput: false,
    sectionStyle: 'markdown', resolvePH: (text) => text,
  }).prompt;
  if (arm === 'alt' && !CHIP_LINE.test(system)) throw new Error('The alt arm found no tonic line to swap.');
  const content = arm === 'alt' ? system.replace(CHIP_LINE, (_line, lead: string) => `${lead}${altLine}`) : system;
  return [{ role: 'system', content }, ...HISTORY[history], { role: 'user', content: c.action }] as ChatMessage[];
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

type Result = { arm: Arm; history: History; case: string; run: number; text: string };
// The tonic by name, or a warmth inside the body; a fire's heat does not count.
const BODY = String.raw`(chest|belly|stomach|veins|blood|body|limbs|gut|bones|core|skin)`;
const BODY_WARMTH = new RegExp(String.raw`tonic|draught|emberroot|pepper|(warmth|heat|glow|warm)[^.]{0,40}\b(your|his|her) ${BODY}|\b(your|his|her) ${BODY}[^.]{0,40}(warm|heat|glow|burn)|chill (doesn't|does not|can't|cannot|never)`, 'i');
const CHECKS: Record<string, { test: (text: string) => boolean; want: boolean }> = {
  tonic: { test: (text) => BODY_WARMTH.test(text), want: true },
  numbers: { test: (text) => /\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s+(more\s+)?hours?\b|[+-]\d/i.test(text), want: false },
};

const cases = CASES.filter((c) => !only || only.split(',').includes(c.id));
if (args.includes('--dump')) {
  for (const arm of ARMS) console.log(`\n=== ${arm}\n${request(arm, 'faded', cases[0])[0].content.match(/## Effects[\s\S]*?(?=\n## |$)/)?.[0] ?? '(no Effects section)'}`);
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

console.log('\nTOTALS (↑/↓ = direction wanted; Δ = chip − none, 95% CI)');
const groups: [string, Result[]][] = [
  ...histories.flatMap((history) => cases.map((c): [string, Result[]] => [`${history}/${c.id}`, results.filter((r) => r.history === history && r.case === c.id)])),
  ...histories.map((history): [string, Result[]] => [history, results.filter((r) => r.history === history)]),
  ['all', results],
];
for (const [label, rows] of groups) {
  for (const [name, check] of Object.entries(CHECKS)) {
    const none = rate(rows.filter((r) => r.arm === 'none'), check.test);
    const cells = ARMS.slice(1).map((arm) => {
      const cell = rate(rows.filter((r) => r.arm === arm), check.test);
      return `${arm} ${cell.k}/${cell.n} ${diffCi(none, cell)}`;
    }).join(' · ');
    console.log(`${`${label} ${name}`.padEnd(22)} ${check.want ? '↑' : '↓'}  none ${none.k}/${none.n} · ${cells}`);
  }
}
console.log(`duration ${((Date.now() - started) / 1000).toFixed(0)}s`);
