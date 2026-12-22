// Item Pick gold likelihood: P(skip) = P(the changes array closes empty), from one greedy decode with n_probs plus one
// forced step after "[". Deterministic, llama-server only. Ranks wordings on the 31B; confirm the winner sampled.
// Usage: npx vite-node testing/baseline/harness/item-pick-lik.cli.ts -- [--base URL] [--model ID]
//          [--only ids] [--cases file] [--root dir] [--out file] [--show]
import { writeFileSync } from 'node:fs';
import { loadCases, pickRequest, type PickCase } from './item-pick-cases';
import { LOCAL_BASE } from './localEndpoint.mjs';

const args = process.argv.slice(2);
const arg = (f: string, d: string) => (args.includes(f) ? args[args.indexOf(f) + 1] : d);
const base = arg('--base', LOCAL_BASE);
const model = arg('--model', 'gemma-4-31b-it-qat');
const only = arg('--only', '').split(',').filter(Boolean);
const outPath = arg('--out', '.scratch/item-pick/lik.json');
const cases = loadCases(arg('--cases', '.scratch/inv-split/inventory-gate-cases.json'), arg('--root', '.')).cases
  .filter((c) => !only.length || only.includes(c.id));

interface Top { token: string; logprob: number }
interface Step { token: string; top_logprobs: Top[] }
async function post<T>(path: string, body: object): Promise<T> {
  const res = await fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model, ...body }) });
  if (!res.ok) throw new Error(`${res.status} ${(await res.text()).slice(0, 200)}`);
  return res.json() as Promise<T>;
}
const mass = (tops: Top[], test: (t: string) => boolean) => tops.filter((t) => test(t.token)).reduce((a, t) => a + Math.exp(t.logprob), 0);
const opens = (t: string) => t.trimStart().startsWith('[');
const emptyOpen = (t: string) => /^\s*\[\s*\]/.test(t);
const closes = (t: string) => t.trimStart().startsWith(']');
const continues = (t: string) => t.trimStart().startsWith('{');

async function pSkip(c: PickCase): Promise<{ p: number; detail: string }> {
  const request = pickRequest(c);
  const messages = [{ role: 'system', content: request.systemPrompt }, ...request.messages];
  const { prompt } = await post<{ prompt: string }>('/apply-template', { messages, reasoning_effort: 'none' });
  const g = await post<{ content: string; completion_probabilities: Step[] }>('/completion', {
    prompt, n_predict: 24, temperature: -1, n_probs: 30, json_schema: request.responseSchema?.schema, cache_prompt: true,
  });
  // The step that opens the array: its "[" alone, or "[]" merged into one token.
  let text = ''; let k = -1;
  for (let i = 0; i < g.completion_probabilities.length; i++) {
    const s = g.completion_probabilities[i];
    if (/"changes"\s*:\s*$/.test(text) || (/"changes"\s*:\s*$/.test(text + s.token.split('[')[0]) && s.token.includes('['))) { k = i; break; }
    text += s.token;
  }
  if (k < 0) return { p: NaN, detail: g.content };
  const tops = g.completion_probabilities[k].top_logprobs.filter((t) => opens(t.token));
  const pEmpty = mass(tops, emptyOpen); const pOpen = mass(tops, (t) => opens(t) && !emptyOpen(t));
  // P(] | [): follow the model's own whitespace after "[" to the step that picks "]" or "{".
  let forced = text + g.completion_probabilities[k].token.replace(/\[.*$/s, '[');
  let pc = 0; let pn = 0;
  for (let hop = 0; hop < 4; hop++) {
    const f = await post<{ completion_probabilities: Step[] }>('/completion', { prompt: prompt + forced, n_predict: 1, temperature: -1, n_probs: 30, cache_prompt: true });
    const ft = f.completion_probabilities[0].top_logprobs;
    pc = mass(ft, closes); pn = mass(ft, continues);
    if (pc + pn > 0.5 || !/^\s+$/.test(ft[0].token)) break;
    forced += ft[0].token;
  }
  const pAfter = pc + pn > 0 ? pc / (pc + pn) : NaN;
  const total = pEmpty + pOpen;
  return { p: total > 0 ? (pEmpty + pOpen * pAfter) / total : NaN, detail: g.content };
}

const t0 = Date.now();
const rows: Array<{ id: string; want: PickCase['want']; p: number }> = [];
for (const c of cases) {
  const r = await pSkip(c);
  rows.push({ id: c.id, want: c.want, p: r.p });
  if (args.includes('--show')) console.log(`${c.id} ${c.want} P(skip)=${r.p.toFixed(3)} ${r.detail.replace(/\s+/g, ' ').slice(0, 120)}`);
}
writeFileSync(outPath, JSON.stringify(rows, null, 1));
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const yes = rows.filter((r) => r.want === 'yes'); const no = rows.filter((r) => r.want === 'no');
console.log(`E[changed let through] ${sum(yes.map((r) => 1 - r.p)).toFixed(1)}/${yes.length} · E[idle skipped] ${sum(no.map((r) => r.p)).toFixed(1)}/${no.length} · NaN ${rows.filter((r) => Number.isNaN(r.p)).length}`);
const risky = yes.filter((r) => r.p > 0.05).map((r) => `${r.id} ${r.p.toFixed(2)}`);
if (risky.length) console.log(`  changed with P(skip)>0.05: ${risky.join(', ')}`);
console.log(`  idle near-flip (0.2<P<0.8): ${no.filter((r) => r.p > 0.2 && r.p < 0.8).map((r) => `${r.id} ${r.p.toFixed(2)}`).join(', ') || 'none'}`);
console.log(`${((Date.now() - t0) / 1000).toFixed(0)} s`);
