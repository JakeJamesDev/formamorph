// Item Pick probe, sampled: does the app's pick let every changed turn through and skip idle ones, and what does the
// gated pipeline cost against today's full Inventory pass in the same batch? Arms: `full` (today's pass; let through =
// any op), `pick` (the app's prompt).
// Usage: npx vite-node testing/baseline/harness/item-pick-probe.cli.ts -- [--endpoint URL] [--model ID] [--runs 3]
//          [--pool 2] [--arms full,pick] [--only id,id] [--cases file] [--root dir] [--out file] [--token T]
// --token sends the hosted route's bearer and each request's prompt type header (`npm run live:hosted-ai -- --serve 0`).
import { writeFileSync } from 'node:fs';
import { responseFormat } from '@/lib/aiRequest/responseSchema';
import { PROMPT_TYPE_HEADER } from '@/lib/hostedAi/hostedUrls';
import { parseInventoryReply } from '@/lib/inventory';
import { PROMPT_SAMPLER_PINS } from '@/lib/promptSamplers';
import { readItemPick } from '@/lib/turnPipeline/turnPasses';
import type { TurnPassRequest } from '@/lib/turnPipeline/turnPlan';
import type { ChatMessage } from '@/types';
import { fullRequestFor, loadCases, pickRequest } from './item-pick-cases';
import { LOCAL_CHAT_ENDPOINT } from './localEndpoint.mjs';
import { scoreArm, type PickRow } from './item-pick-score';

const args = process.argv.slice(2);
const arg = (f: string, d: string) => (args.includes(f) ? args[args.indexOf(f) + 1] : d);
const endpoint = arg('--endpoint', LOCAL_CHAT_ENDPOINT);
const model = arg('--model', 'gemma-4-31b-it-qat');
const runs = Number(arg('--runs', '3'));
const pool = Number(arg('--pool', '2'));
const arms = arg('--arms', 'full,pick').split(',') as Array<'full' | 'pick'>;
const only = arg('--only', '').split(',').filter(Boolean);
const token = arg('--token', process.env.PROBE_TOKEN ?? '');
const outPath = arg('--out', '.scratch/item-pick/latest.json');
const file = loadCases(arg('--cases', '.scratch/inv-split/inventory-gate-cases.json'), arg('--root', '.'));
const cases = file.cases.filter((c) => !only.length || only.includes(c.id));
const fullRequest = fullRequestFor(file);

interface Reply { text: string; prompt: number; completion: number }
async function send(request: TurnPassRequest<ChatMessage>, seed: number): Promise<Reply> {
  const sampler = PROMPT_SAMPLER_PINS[request.type];
  const body = {
    model, seed, stream: false, reasoning_effort: 'none', max_tokens: request.maxTokens,
    temperature: sampler?.temperature, repetition_penalty: sampler?.repetitionPenalty ?? 1,
    ...(request.responseSchema && { response_format: responseFormat(request.responseSchema) }),
    messages: [{ role: 'system', content: request.systemPrompt }, ...request.messages],
  };
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) Object.assign(headers, { Authorization: `Bearer ${token}`, [PROMPT_TYPE_HEADER]: request.type });
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(endpoint, { method: 'POST', headers, body: JSON.stringify(body) });
    if (res.ok) {
      const b = await res.json() as { choices: Array<{ message: { content: string | null } }>; usage?: { prompt_tokens: number; completion_tokens: number } };
      return { text: b.choices[0].message.content ?? '', prompt: b.usage?.prompt_tokens ?? 0, completion: b.usage?.completion_tokens ?? 0 };
    }
    if ((res.status < 500 && res.status !== 429) || attempt >= 3) throw new Error(`${res.status} ${(await res.text()).slice(0, 300)}`);
    await new Promise((resolve) => setTimeout(resolve, 2000 * (attempt + 1)));
  }
}

const rows: Array<PickRow & { names: string[]; text: string }> = [];
const jobs = Array.from({ length: runs }, (_, run) => cases.flatMap((c) => arms.map((arm) => ({ run, c, arm })))).flat();
const t0 = Date.now();
console.log(`model ${model} @ ${endpoint} · ${cases.length} cases · runs ${runs} · ${jobs.length} requests`);
let next = 0; let failed = 0;
await Promise.all(Array.from({ length: pool }, async () => {
  while (next < jobs.length) {
    const { run, c, arm } = jobs[next++];
    try {
      const r = await send(arm === 'full' ? fullRequest(c) : pickRequest(c), 777 + run);
      const base = { arm, id: c.id, run, want: c.want, prompt: r.prompt, completion: r.completion, text: r.text };
      let row: (typeof rows)[number];
      if (arm === 'full') {
        const ops = parseInventoryReply(r.text);
        row = { ...base, through: ops.length > 0, readable: true, names: ops.map((o) => `${o.op}:${'item' in o ? String(o.item) : ''}`) };
      } else {
        const changes = readItemPick(r.text);
        row = { ...base, through: changes === null || changes.length > 0, readable: changes !== null, names: (changes ?? []).map((x) => JSON.stringify(x)) };
      }
      rows.push(row);
      const bad = (c.want === 'yes' && !row.through) || (c.want === 'no' && row.through);
      console.log(`[${arm}] ${c.id} r${run + 1} ${c.want} ${row.through ? 'THROUGH' : 'skip'} ${row.names.join(' ')}${row.readable ? '' : ' UNREADABLE'}${bad ? ' ✗' : ''}`);
    } catch (error) {
      failed++;
      console.log(`FAILED [${arm}] ${c.id} ${(error instanceof Error ? error.message : String(error)).slice(0, 200)}`);
    }
  }
}));
writeFileSync(outPath, JSON.stringify({ endpoint, model, runs, rows }, null, 1));

const pct = (n: number, of: number) => (of ? `${((100 * n) / of).toFixed(1)}% (${n}/${of})` : 'n/a');
console.log(`\n=== ${model} · failed ${failed} · ${((Date.now() - t0) / 1000).toFixed(0)} s`);
for (const arm of arms) {
  const s = scoreArm(arm, rows);
  const mine = rows.filter((r) => r.arm === arm);
  console.log(`\n[${arm}] changed let through ${pct(s.changed.through, s.changed.of)} · idle skipped ${pct(s.idle.skipped, s.idle.of)} · unreadable ${s.unreadable}`);
  console.log(`  tokens per call: prompt ${(mine.reduce((a, r) => a + r.prompt, 0) / (mine.length || 1)).toFixed(0)} · completion ${(mine.reduce((a, r) => a + r.completion, 0) / (mine.length || 1)).toFixed(1)}`);
  const missed = mine.filter((r) => r.want === 'yes' && !r.through).map((r) => `${r.id} r${r.run + 1}`);
  if (missed.length) console.log(`  missed: ${missed.join(', ')}`);
  const idleThrough = mine.filter((r) => r.want === 'no' && r.through).map((r) => `${r.id} r${r.run + 1}`);
  if (idleThrough.length) console.log(`  idle let through: ${idleThrough.join(', ')}`);
  if (s.perTurn) {
    console.log(`  lost vs full: ${s.lost.length ? s.lost.join(', ') : 'none'}`);
    console.log(`  tokens per turn: today ${s.perTurn.today.toFixed(0)} → gated ${s.perTurn.gated.toFixed(0)} (${((100 * s.perTurn.gated) / s.perTurn.today).toFixed(0)}%)`);
  }
}
