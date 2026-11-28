// Narration layout probe — does moving the changing scene blocks after history cost narration quality? Replays
// captured narration requests from AI-context dumps in two layouts, through FormamorphServer's live hosted run
// (testing key), with paired seeds across arms.
//
//   Arm A = as captured.
//   Arm C = Arm B, plus history as the spec lays it: digest stamps keep only their absolute time, and the now-line
//           leaves the recap reply for the tail.
//   Arm B = the changing `## ` blocks (persona, location, items, entities, lore, notes, weather, stats) cut from
//           the system prompt and placed at the start of the final user message, ahead of the action.
//
// Gate 1 (no model): the shared prefix between consecutive requests per arm, and where it breaks.
// Gate 2: objective metrics per reply, plus a blind pairs file (A/B shuffled per pair) and its key, for judging.
//
// Usage: node testing/baseline/harness/narration-layout-probe.mjs <dump.json> [...more]
//          [--runs 3] [--concurrency 4] [--max-tokens 600] [--tier supporter_top] [--server ../FormamorphServer]
//          [--out DIR] [--rescore DIR] [--prefix-only]
import { readFile, writeFile, mkdir, mkdtemp } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { FREEZE_RE, QUOTE_RE } from './planner-probe-lib.mjs';

const args = process.argv.slice(2);
const option = (name, fallback = null) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const valued = new Set(['--arms', '--runs', '--concurrency', '--max-tokens', '--tier', '--server', '--out', '--rescore']);
const dumps = args.filter((a, i) => !a.startsWith('--') && !valued.has(args[i - 1]));
const runs = Number(option('--runs', '3'));
const concurrency = Number(option('--concurrency', '4'));
const maxTokens = Number(option('--max-tokens', '600'));
const tier = option('--tier', 'supporter_top');
const server = path.resolve(option('--server', path.resolve(process.cwd(), '../FormamorphServer')));
const out = path.resolve(option('--out', `.scratch/narration-layout/run-${new Date().toISOString().replace(/[:.]/g, '-')}`));
const rescore = option('--rescore');
const ARMS = option('--arms', 'A,B,C').split(',').map((s) => s.trim());

/** Blocks whose value stays the same for a playthrough; every other `## ` block moves in arm B. */
const STABLE = new Set(['Guidelines', 'Formatting', 'Game World', 'Global Traits', 'Output']);

/** A system prompt split into its head (text before the first block) and `## ` blocks. */
function blocksOf(system) {
  const first = system.indexOf('\n## ');
  if (first < 0) return { head: system, blocks: [] };
  const blocks = system.slice(first + 1).split(/\n(?=## )/).map((text) => ({ title: text.match(/^## (.+)/)?.[1]?.trim() ?? '', text: text.replace(/\n+$/, '') }));
  return { head: system.slice(0, first), blocks };
}

const NOW_LINE = /\n\n(Now you are [^\n]*)$/;

/** The request's messages laid out for one arm. */
export function messagesFor(messages, arm) {
  if (arm === 'A') return messages;
  const { head, blocks } = blocksOf(messages[0].content);
  const moved = blocks.filter((b) => !STABLE.has(b.title));
  const system = [head, ...blocks.filter((b) => STABLE.has(b.title)).map((b) => b.text)].join('\n');
  let history = messages.slice(1, -1);
  const tailParts = moved.map((b) => b.text);
  if (arm === 'C') {
    let nowLine = null;
    history = history.map((m) => {
      if (m.role !== 'assistant') return m;
      let content = m.content.replace(/\[([^\]\n]{3,60}) — [^\]\n]{2,40}\]/g, '[$1]');
      const now = content.match(NOW_LINE);
      if (now) { nowLine = now[1]; content = content.replace(NOW_LINE, ''); }
      return { ...m, content };
    });
    if (nowLine) tailParts.push(nowLine);
  }
  const last = messages.at(-1);
  const tail = tailParts.length ? `${tailParts.join('\n\n')}\n\n${last.content}` : last.content;
  return [{ ...messages[0], content: system }, ...history, { ...last, content: tail }];
}

const serialized = (messages) => messages.map((m) => `<${m.role}>${m.content}`).join('');
function breakAt(text, at) {
  const firstUser = text.indexOf('<user>');
  if (firstUser >= 0 && at >= firstUser) return `message ${(text.slice(0, at).match(/<(?:user|assistant)>/g) || []).length}`;
  return [...text.slice(0, at).matchAll(/\n## ([^\n]+)/g)].at(-1)?.[1] ?? 'head';
}

function gateOne(cases) {
  console.log('\n| arm | mean shared prefix | breaks in |');
  console.log('|---|---|---|');
  for (const arm of ARMS) {
    const shares = [];
    const where = new Map();
    for (let i = 1; i < cases.length; i++) {
      if (cases[i].dump !== cases[i - 1].dump) continue;
      const a = serialized(messagesFor(cases[i - 1].messages, arm));
      const b = serialized(messagesFor(cases[i].messages, arm));
      let k = 0;
      while (k < a.length && k < b.length && a[k] === b[k]) k++;
      shares.push(k / b.length);
      const w = breakAt(b, k);
      where.set(w, (where.get(w) || 0) + 1);
    }
    const top = [...where].sort((x, y) => y[1] - x[1]).slice(0, 4).map(([w, n]) => `${w} ×${n}`).join(', ');
    console.log(`| ${arm} | ${Math.round(100 * mean(shares))}% | ${top} |`);
  }
}

/** Every narration request with a reply, in turn order. */
function casesOf(dump, name) {
  const cases = [];
  dump.forEach((turn, i) => {
    const request = turn.requests?.find((r) => r.type === 'narration' && r.response);
    if (request) cases.push({ id: `${name}#${i}`, dump: name, action: String(turn.action ?? ''), messages: request.messages });
  });
  return cases;
}

const words = (text) => text.split(/\s+/).filter(Boolean);
const ROSTER = /^## Entities in the Current Location\n([\s\S]*?)(?=\n## |(?![\s\S]))/m;

/** First names in the current-location roster. */
function rosterNames(system) {
  const block = system.match(ROSTER)?.[1] ?? '';
  return [...block.matchAll(/^- \*\*([^*]+)\*\*/gm)].map((m) => m[1].trim().split(/\s+/)[0]).filter((n) => n.length > 2);
}

/** Share of the reply's 8-word runs that appear verbatim in the moved blocks: state recited, not narrated. */
function recited(reply, source) {
  const norm = (s) => s.toLowerCase().replace(/[^a-z0-9' ]+/g, ' ').split(/\s+/).filter(Boolean);
  const src = norm(source).join(' ');
  const w = norm(reply);
  if (w.length < 8) return 0;
  let hit = 0;
  for (let i = 0; i + 8 <= w.length; i++) if (src.includes(w.slice(i, i + 8).join(' '))) hit++;
  return hit / (w.length - 7);
}

function scoreReply(reply, kase) {
  const { blocks } = blocksOf(kase.messages[0].content);
  const movedText = blocks.filter((b) => !STABLE.has(b.title)).map((b) => b.text).join('\n');
  const names = rosterNames(kase.messages[0].content);
  return {
    empty: !reply.trim(),
    words: words(reply).length,
    dialogue: (reply.match(QUOTE_RE) || []).length > 0,
    freeze: (reply.match(FREEZE_RE) || []).length,
    markup: /^\s*(?:#{1,6} |[-*] \*\*|\*\*[^*\n]{1,40}:\*\*)/m.test(reply),
    recited: recited(reply, movedText),
    named: names.length ? names.some((n) => reply.includes(n)) : null,
  };
}

/** One live call through the server's runner; the reply and usage, or the failure. */
function send(messages, seed, dir, tag) {
  return new Promise(async (resolve) => {
    const file = path.join(dir, `${tag}.json`);
    await writeFile(file, JSON.stringify({ messages, max_tokens: maxTokens, seed }));
    execFile(process.execPath, ['src/utils/runHostedLive.js', '--body', file, '--mode', 'whole', '--format', 'json', '--tier', tier], { cwd: server, encoding: 'utf8', maxBuffer: 1 << 24 }, (error, stdout) => {
      try {
        const report = JSON.parse(stdout.trim().split('\n').pop());
        const call = report.calls[0];
        const row = call.rows.at(-1);
        resolve(report.ok ? { reply: call.reply, prompt: row?.prompt_tokens ?? 0, cached: row?.cached_tokens ?? 0 } : { failure: row?.failure ?? call.code ?? 'failed' });
      } catch {
        resolve({ failure: error?.message?.split('\n')[0] ?? 'no report' });
      }
    });
  });
}

async function pool(jobs, size) {
  const results = new Array(jobs.length);
  let next = 0;
  let done = 0;
  await Promise.all(Array.from({ length: size }, async () => {
    while (next < jobs.length) {
      const i = next++;
      results[i] = await jobs[i]();
      done++;
      const r = results[i];
      process.stderr.write(`  ${done}/${jobs.length} ${r.case} ${r.arm} ${r.reply == null ? `FAILED ${r.failure}` : `${words(r.reply).length}w`}\n`);
    }
  }));
  return results;
}

function mean(xs) { return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN; }
const pct = (x) => (Number.isNaN(x) ? '-' : `${Math.round(100 * x)}%`);

function summarize(results, cases) {
  const byCase = new Map(cases.map((c) => [c.id, c]));
  console.log('\n| arm | replies | fails | empty | words | dialogue | freeze/reply | markup | recited 8-grams | names cast |');
  console.log('|---|---|---|---|---|---|---|---|---|---|');
  for (const arm of ARMS) {
    const mine = results.filter((r) => r.arm === arm);
    const ok = mine.filter((r) => r.reply != null).map((r) => scoreReply(r.reply, byCase.get(r.case)));
    const s = (f) => ok.map(f).filter((v) => v != null);
    console.log(`| ${arm} | ${ok.length} | ${mine.length - ok.length} | ${pct(mean(s((x) => +x.empty)))} | ${mean(s((x) => x.words)).toFixed(0)} | ${pct(mean(s((x) => +x.dialogue)))} | ${mean(s((x) => x.freeze)).toFixed(2)} | ${pct(mean(s((x) => +x.markup)))} | ${pct(mean(s((x) => x.recited)))} | ${pct(mean(s((x) => (x.named == null ? null : +x.named))))} |`);
  }
}

/** The scene a judge needs: the moved blocks as the model read them, trimmed. */
function sceneOf(kase) {
  const { blocks } = blocksOf(kase.messages[0].content);
  return blocks.filter((b) => !STABLE.has(b.title)).map((b) => b.text).join('\n\n').slice(0, 3000);
}

/** Pairs for a blind judge: arm A against each other arm per case and seed, shuffled labels, the key apart. */
async function writeBlind(results, cases, dir) {
  for (const other of ARMS.filter((a) => a !== 'A')) {
    const key = {};
    const lines = ['# Blind narration pairs', '', 'Each pair answers the same request. Judge which reply is the better next turn of the story.', ''];
    let n = 0;
    for (const c of cases) {
      const lastStory = [...c.messages].reverse().find((m) => m.role === 'assistant')?.content ?? '';
      for (let run = 0; run < runs; run++) {
        const a = results.find((r) => r.case === c.id && r.arm === 'A' && r.run === run);
        const b = results.find((r) => r.case === c.id && r.arm === other && r.run === run);
        if (a?.reply == null || b?.reply == null) continue;
        n++;
        const flip = ((n * 2654435761) >>> 0) % 2 === 1;
        key[n] = flip ? { X: other, Y: 'A', case: c.id } : { X: 'A', Y: other, case: c.id };
        const [x, y] = flip ? [b.reply, a.reply] : [a.reply, b.reply];
        lines.push(`## Pair ${n}`, '', '**Scene state the narrator had:**', '', sceneOf(c), '', `**Previous narration (end):** ${lastStory.slice(-600)}`, '', `**Player action:** ${c.action}`, '', '### X', '', x, '', '### Y', '', y, '');
      }
    }
    await writeFile(path.join(dir, `blind-A-${other}.md`), lines.join('\n'));
    await writeFile(path.join(dir, `key-A-${other}.json`), JSON.stringify(key, null, 1));
    console.log(`Blind pairs A vs ${other}: ${path.join(dir, `blind-A-${other}.md`)} (${n} pairs)`);
  }
}

const isMain = import.meta.url === pathToFileURL(process.argv[1] ?? '').href;

if (!isMain) {
  // Imported for its layout functions.
} else if (rescore) {
  const stored = JSON.parse(await readFile(path.join(rescore, 'results.json'), 'utf8'));
  summarize(stored.results, stored.cases);
} else {
  if (!dumps.length) {
    console.error('Pass one or more AI-context dump files.');
    process.exit(1);
  }
  const cases = [];
  for (const file of dumps) cases.push(...casesOf(JSON.parse(await readFile(file, 'utf8')), path.basename(file, '.json').replace(/^ai-context-/, '')));
  console.log(`${cases.length} narration cases from ${dumps.length} dump(s)`);
  gateOne(cases);
  if (!args.includes('--prefix-only')) {
    const tmp = await mkdtemp(path.join(os.tmpdir(), 'narration-layout-'));
    const jobs = [];
    cases.forEach((c, ci) => {
      for (let run = 0; run < runs; run++) {
        for (const arm of ARMS) {
          const seed = 1000 + run;
          jobs.push(async () => ({ case: c.id, arm, run, seed, ...(await send(messagesFor(c.messages, arm), seed, tmp, `${ci}-${run}-${arm}`)) }));
        }
      }
    });
    console.log(`\n${runs} runs, arms ${ARMS.join(',')}: ${jobs.length} calls on ${tier}`);
    const results = await pool(jobs, concurrency);
    await mkdir(out, { recursive: true });
    await writeFile(path.join(out, 'results.json'), JSON.stringify({ runs, cases, results }, null, 1));
    summarize(results, cases);
    await writeBlind(results, cases, out);
  }
}
