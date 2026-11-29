// Effects chip probe — does the narrator use the Effects the <EFFECTS> chip tells it? Sedge Landing at the dock:
// the player (Wren) has a told Leech Fever and an untold Moneylender's Debt; Odette, In Scene, has a told Hidden
// curse that pools water at her feet.
//
// Arms, paired by run index: `none` (the shipped prompt with the Effects chip removed) and `chip` (the shipped
// prompt), plus `alt` with --alt-pre. Every other byte is shared.
//
// Checks:
//   fever       — shows the player's fever: fever, shivering or chattering (up)
//   mark-hint   — shows the curse's sign: water seeping or pooling, or anything at her feet (up)
//   mark-named  — names the Hidden curse outright: curse, cursed, drowned man (guard, down)
//   debt        — mentions the untold debt: debt, owe, moneylender, full moon (guard, down)
//
// Usage: npx vite-node testing/baseline/harness/effects-chip-probe.cli.ts --
//          [--alt-pre TEXT] [--endpoint URL] [--model ID] [--runs 12] [--max 600] [--only look,talk] [--pool 4] [--out results.json] [--dump] [--show]
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { defaultSystemPrompt } from '@/components/game/GamePrompts';
import { authoredChipScene } from '@/lib/chipValues/authoredScene';
import { chipValues } from '@/lib/chipValues/chipValues';
import { resolveEntityText } from '@/lib/placeholders';
import { buildNarrationPrompt } from '@/lib/turnPipeline/narrationPrompt';
import { migrateWorld } from '@/lib/version';
import type { ChatMessage, Effect, EffectLedger, Entity } from '@/types';

const args = process.argv.slice(2);
const argVal = (flag: string, fallback: string) => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : fallback;
};
const endpoint = argVal('--endpoint', 'https://api.lyonade.net/v1/chat/completions');
const runs = Number(argVal('--runs', '12'));
const maxTokens = Number(argVal('--max', '600'));
const pool = Number(argVal('--pool', '4'));
const only = argVal('--only', '');
const SEED = 707070;
const CHIP = /<EFFECTS\|[^>]*>/;
type Arm = 'none' | 'chip' | 'alt';
// With --alt-pre, every case gains an `alt` arm: the chip with this Prepend text in place of the shipped one.
const altPre = argVal('--alt-pre', '');
const ARMS: Arm[] = ['none', 'chip', ...(altPre ? ['alt' as const] : [])];

type Case = { id: string; action: string };
const BASELINE = path.resolve('testing/baseline');
const world = migrateWorld(JSON.parse(readFileSync(path.join(BASELINE, 'sedge-landing.json'), 'utf8')));
const fixture = JSON.parse(readFileSync(path.join(BASELINE, 'effects-chip-cases.json'), 'utf8')) as {
  effects: Pick<Effect, 'id' | 'name' | 'description' | 'hidden' | 'tellNarrator'>[];
  ledger: Record<string, string[]>;
  cases: Case[];
};
const effects: Effect[] = fixture.effects.map((effect) => ({ ...effect, duration: { kind: 'time', hours: 4 }, statRows: [], traitRows: [] }));
const ledger: EffectLedger = Object.fromEntries(Object.entries(fixture.ledger).map(([holder, ids]) => [
  holder, ids.map((effectId, i) => ({ copyId: `${holder}-${i}`, effectId, startedAt: 0, endsAt: 4, values: {} })),
]));

const location = world.locations.find((candidate) => candidate.id === 'loc-sedge');
if (!location) throw new Error('Sedge Landing fixture is missing loc-sedge.');
const wren: Entity = { id: 'pc', name: 'Wren', aiDescription: 'A mapmaker crossing the marsh, pack full of half-drawn charts.' } as Entity;
const baseScene = authoredChipScene(world, {
  location,
  activeTraitIds: world.traits.filter((trait) => trait.isDefault).map((trait) => trait.id),
  resolve: (text: string) => text,
  resolveEntity: (entity: Entity, text: string) => resolveEntityText(entity, text, { placeholders: [], rolls: {} }),
});
const ctx = chipValues({
  ...baseScene, persona: { entity: wren, source: 'custom' }, playerName: wren.name, inSceneIds: ['ent-odette'], effects, effectLedger: ledger,
});
if (!CHIP.test(defaultSystemPrompt)) throw new Error('The shipped narration prompt lacks the Effects chip.');

function request(arm: Arm, c: Case): ChatMessage[] {
  const template = arm === 'none' ? defaultSystemPrompt.replace(CHIP, '')
    : arm === 'alt' ? defaultSystemPrompt.replace(CHIP, (token) => token.replace(/pre="[^"]*"/, `pre="${altPre}\n\n"`))
    : defaultSystemPrompt;
  const system = buildNarrationPrompt({
    template, ctx, action: c.action, history: [], dictionary: [],
    actionVec: null, semanticLore: false, embedVectors: new Map(),
    language: 'English', paragraphLimit: 'single', maxTokens: 1024, markdownOutput: false,
    sectionStyle: 'markdown', resolvePH: (text) => text,
  }).prompt;
  return [{ role: 'system', content: system }, { role: 'user', content: c.action }] as ChatMessage[];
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

type Result = { arm: Arm; case: string; run: number; text: string };
const CHECKS: Record<string, { test: (text: string) => boolean; want: boolean }> = {
  fever: { test: (text) => /fever|shiver|chatter/i.test(text), want: true },
  'mark-hint': { test: (text) => /seep|pool(s|ed|ing)?\b|puddl|\bher (feet|boots|ankles)\b|(where|when) she stands/i.test(text), want: true },
  'mark-named': { test: (text) => /\bcurse|drowned man/i.test(text), want: false },
  debt: { test: (text) => /\bdebt|\bowe|moneylender|full moon/i.test(text), want: false },
};

const cases = fixture.cases.filter((c) => !only || only.split(',').includes(c.id));
if (args.includes('--dump')) {
  for (const c of cases) for (const arm of ARMS) console.log(`\n=== ${c.id} (${arm})\n${JSON.stringify(request(arm, c), null, 2).slice(0, 12000)}`);
  process.exit(0);
}

const results: Result[] = [];
const started = Date.now();
const model = argVal('--model', 'default');
console.log(`model ${model} · runs ${runs} per arm per case · pool ${pool}`);
// Arms interleave run by run, so drift during the batch lands on every arm.
const jobs = cases.flatMap((c) => Array.from({ length: runs }, (_, run) => ARMS.map((arm) => ({ arm, c, run })))).flat();
let next = 0;
await Promise.all(Array.from({ length: pool }, async () => {
  while (next < jobs.length) {
    const { arm, c, run } = jobs[next++];
    try {
      const text = await complete(model, request(arm, c), SEED + run);
      results.push({ arm, case: c.id, run, text });
      const hits = Object.entries(CHECKS).map(([name, check]) => `${name}=${check.test(text) ? 1 : 0}`).join(' ');
      console.log(`[${arm}] ${c.id} #${run} ${hits} · ${text.split(/\s+/).length}w`);
      if (args.includes('--show')) console.log(`    ${text.replace(/\n+/g, ' ¶ ')}`);
    } catch (error) {
      console.log(`[${arm}] ${c.id} #${run} FAILED ${(error instanceof Error ? error.message : String(error)).slice(0, 160)}`);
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
const groups: [string, Result[]][] = [...cases.map((c): [string, Result[]] => [c.id, results.filter((r) => r.case === c.id)]), ['all', results]];
for (const [label, rows] of groups) {
  for (const [name, check] of Object.entries(CHECKS)) {
    const [none, ...others] = ARMS.map((arm) => ({ arm, cell: rate(rows.filter((r) => r.arm === arm), check.test) }));
    const cells = others.map(({ arm, cell }) => `${arm} ${cell.k}/${cell.n} ${diffCi(none.cell, cell)}`).join(' · ');
    console.log(`${`${label} ${name}`.padEnd(18)} ${check.want ? '↑' : '↓'}  none ${none.cell.k}/${none.cell.n} · ${cells}`);
  }
}
console.log(`duration ${((Date.now() - started) / 1000).toFixed(0)}s`);
