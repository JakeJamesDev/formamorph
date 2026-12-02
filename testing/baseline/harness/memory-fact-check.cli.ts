// Memory fact check: the stored stories' questions on Formamorph AI, under today's selector and with every memory.
//
// live     Plays the stories in --stories through FormamorphServer's capped run, and SPENDS MONEY. The selector is
//          asked turn by turn on its own kept list; then each question goes once per arm, and once when both
//          arms build the same body. A reply in --reuse stands in where its request hash matches. A rerun continues.
// report   Reads the replies back and prints the result. No calls, no dollars.
// regrade  Grades the replies that free runs stored with this grader, beside the grades they stored. No calls.
//
// The opening is not judged and always rides, in both arms. The questions send temperature 0.
//
// Usage: npx vite-node testing/baseline/harness/memory-fact-check.cli.ts -- live|report --dir <dir> --data <dir>
//        --stories 0-23 --reuse <dir> --server <FormamorphServer> [--wrong]
//        npx vite-node testing/baseline/harness/memory-fact-check.cli.ts -- regrade --data <dir>
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import type { StoredMilestoneSelection } from '@/lib/backgroundPassQueue/backgroundPassQueue';
import { agedMilestoneCandidates, applyIncrementalVerdict, parseIncrementalMilestoneReply, resolveMilestoneDrop } from '@/lib/milestoneMemory';
import type { BandTurn } from '@/lib/turnBanding';
import { passBody, readRows, sendPaid, type Listed, type Row } from './memory-paid-run';
import { FLOOR, bandTurn, factsScript, graded, hit, replayQuestion, storyRequest, systemPromptOf, type Check } from './memory-story';
import { ARMS, DATA, arg, argv, chains, loadWorld, mean, medianWorld, selectorTurn, sum, type Arm, type World } from './memory-turn-model';

const MODE = argv.find((a) => a === 'live' || a === 'report' || a === 'regrade');
const DIR = arg('--dir', '');
if (!MODE || (MODE !== 'regrade' && !DIR)) throw new Error('usage: live|report --dir <dir>, or regrade');
const LIMIT_MICROS = 400_000;
const REPLY_TOKENS = 80;
const SIMILAR = ['owed', 'repaid', 'lantern'];
const { checks, ...script } = factsScript();
const system = systemPromptOf({ ...script, checks });

const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
const points = (x: number) => `${x >= 0 ? '+' : ''}${x.toFixed(1)}`;

// ---- statistics ----

/** Two-sided 95% t quantile for 24 pairs. */
const T23 = 2.0687;

interface Paired { mean: number; low: number; high: number; p: number }

/** Two-sided exact sign-flip p of whole-number differences. */
function signFlip(diffs: number[]): number {
  let ways = new Map([[0, 1]]);
  for (const d of diffs) {
    const next = new Map<number, number>();
    for (const [total, n] of ways) for (const s of [d, -d]) next.set(total + s, (next.get(total + s) ?? 0) + n / 2);
    ways = next;
  }
  const seen = Math.abs(sum(diffs));
  return sum([...ways].filter(([total]) => Math.abs(total) >= seen).map(([, n]) => n));
}

/** Differences in whole answers of `of` questions, as points of 100. */
function paired(diffs: number[], of: number): Paired {
  if (diffs.length !== 24) throw new Error(`the interval is for 24 stories, not ${diffs.length}`);
  const pts = diffs.map((d) => d / of * 100);
  const m = mean(pts);
  const half = T23 * Math.sqrt(sum(pts.map((x) => (x - m) ** 2)) / 23 / 24);
  return { mean: m, low: m - half, high: m + half, p: signFlip(diffs) };
}
const shown = (r: Paired) => `${points(r.mean)} points (95% ${points(r.low)} to ${points(r.high)}), sign-flip p = ${r.p.toFixed(3)}`;

// ---- playback ----

const hashOf = ({ arm, promptType, body }: Listed) => createHash('sha256').update(JSON.stringify([arm, promptType, body])).digest('hex');
const finished = (r: Row) => r.status === 'ok' && r.httpStatus === 200 && r.code === null && !!r.reply;

/** Replies by request hash, from this run and the reused one. */
function replies() {
  const own = existsSync(path.join(DIR, 'rows.jsonl')) ? readRows(DIR) : [];
  const reused = arg('--reuse', '') ? readRows(arg('--reuse', '')) : [];
  const byHash = (rows: Row[]) => new Map(rows.filter(finished).map((r) => [r.hash, r.reply!]));
  const [mine, theirs] = [byHash(own), byHash(reused)];
  return { own, mine, theirs, get: (l: Listed) => mine.get(hashOf(l)) ?? theirs.get(hashOf(l)) };
}

interface Tally { drops: string[]; forgets: number; malformed: number; judged: number; reused: number }
interface Played extends Tally { n: number; turns: BandTurn[]; selection: StoredMilestoneSelection }
type Fetch = (list: Listed[]) => string[];

/** Replies to `list`; sends the missing ones when live. */
function fetchReplies(list: Listed[], cap: string | null): string[] {
  const known = replies();
  const missing = list.filter((l) => known.get(l) === undefined);
  if (missing.length) {
    if (cap === null) throw new Error(`${missing.length} requests have no reply, the first is ${missing[0].id}`);
    if (!sendPaid(missing, DIR, cap)) throw new Error('the paid run stopped');
  }
  const now = missing.length ? replies() : known;
  return list.map((l) => {
    const reply = now.get(l);
    if (reply === undefined) throw new Error(`${l.id} has no finished reply`);
    return reply;
  });
}

/** Plays the selector through each story, a turn of every story at a time. */
function select(world: World, stories: number[], fetch: Fetch): Played[] {
  const played = stories.map((n): Played => {
    const turns = chains[n].turns.map((t, i) => bandTurn(i, t.action, t.narration, t.summary));
    const opening = turns[0].turnId!;
    return { n, turns, selection: { seen: [opening], selected: [opening] }, drops: [], forgets: 0, malformed: 0, judged: 0, reused: 0 };
  });
  const theirs = replies().theirs;
  for (let t = 1; t < played[0].turns.length; t++) {
    const asked = played.map((p) => {
      const { plan, request } = selectorTurn(world, p.turns.slice(0, t + 1), p.selection);
      const listed: Listed = { id: `s${String(p.n).padStart(2, '0')}-t${String(t).padStart(2, '0')}-select`, arm: 'today', promptType: request.type, waitMs: 0, body: passBody(request) };
      return { p, plan, listed };
    });
    fetch(asked.map((a) => a.listed)).forEach((reply, i) => {
      const { p, plan, listed } = asked[i];
      const verdict = parseIncrementalMilestoneReply(reply, plan.kept.length, 1);
      p.judged++;
      if (theirs.has(hashOf(listed))) p.reused++;
      if (!verdict) p.malformed++;
      else if (!verdict.keepFresh.has(0)) p.drops.push(`t${t}`);
      p.forgets += verdict?.forgetOld.size ?? 0;
      p.selection = applyIncrementalVerdict(plan.selection, plan.kept.map((k) => k.turnId!), plan.fresh.map((f) => f.turnId!), verdict);
    });
  }
  return played;
}

interface Answer { arm: Arm; key: string; reply: string; right: boolean; captured: boolean; rides: boolean; shared: boolean }
/** Why a wrong answer had no fact to give: `misread` had it. */
const missOf = (a: Answer) => (!a.captured ? 'not captured' : a.rides ? 'misread' : 'absent');
interface Result extends Played { answers: Answer[]; aged: number; dropped: number }

/** Asks each story's questions in both arms. */
function ask(played: Played[], fetch: Fetch): Result[] {
  const open = played.map((p) => {
    const aged = agedMilestoneCandidates(p.turns, FLOOR);
    const view = { seen: new Set(p.selection.seen), selected: new Set(p.selection.selected) };
    const drop: Record<Arm, Set<string> | null> = { today: resolveMilestoneDrop(aged, view, {}), keep: null };
    const asked = checks.flatMap((check, q) => {
      const requests = ARMS.map((arm) => {
        const { messages, bandIds } = storyRequest(system, p.turns, drop[arm], replayQuestion(check));
        if (bandIds.length !== aged.length - (drop[arm]?.size ?? 0)) throw new Error(`story ${p.n}: the band trimmed memories`);
        const body = passBody({
          type: 'narration', systemPrompt: messages[0].content, maxTokens: REPLY_TOKENS,
          messages: messages.slice(1).map((m) => ({ role: m.role as 'user' | 'assistant', content: m.content })),
        }, 0);
        if (JSON.stringify(body.messages.map((m) => [m.role, m.content])) !== JSON.stringify(messages.map((m) => [m.role, m.content]))) throw new Error('the body changed the request');
        return { arm, body, bandIds };
      });
      const shared = JSON.stringify(requests[0].body) === JSON.stringify(requests[1].body);
      const order = (p.n + q) % 2 ? requests : [...requests].reverse();
      return order.map(({ arm, body, bandIds }) => ({
        check, arm, shared, bandIds,
        listed: { id: `s${String(p.n).padStart(2, '0')}-q-${check.key}-${shared ? 'both' : arm}`, arm: shared ? 'both' : arm, promptType: 'narration', waitMs: 0, body } satisfies Listed,
      }));
    });
    return { p, aged: aged.length, dropped: drop.today!.size, asked };
  });
  const list = new Map(open.flatMap((o) => o.asked.map((a) => [a.listed.id, a.listed])));
  const got = fetch([...list.values()]);
  const byId = new Map([...list.keys()].map((id, i) => [id, got[i]]));
  return open.map(({ p, aged, dropped, asked }) => ({
    ...p, aged, dropped,
    answers: asked.map(({ check, arm, shared, bandIds, listed }): Answer => {
      const reply = byId.get(listed.id)!;
      return {
        arm, key: check.key, reply, shared, right: graded(check, reply), rides: bandIds.includes(`t${check.source}`),
        captured: hit(check.captured, p.turns[check.source].summary!),
      };
    }),
  }));
}

function storyList(): number[] {
  const [from, to] = arg('--stories', '0-23').split('-').map(Number);
  return Array.from({ length: (to ?? from) - from + 1 }, (_, i) => from + i);
}

// ---- live ----

/** The ceiling on the saved total, fixed at this run's first start. */
function ceiling(): string {
  const file = path.join(DIR, 'cap.json');
  if (!existsSync(file)) {
    const server = path.resolve(arg('--server', '../FormamorphServer'));
    const { openLedger, defaultLedgerFile } = createRequire(path.join(server, 'package.json'))('./src/utils/spendLedger') as {
      openLedger: (file: string) => { totals: () => { totalMicros: number }; close: () => void }; defaultLedgerFile: (root: string) => string;
    };
    const ledger = openLedger(defaultLedgerFile(server));
    try {
      mkdirSync(DIR, { recursive: true });
      writeFileSync(file, JSON.stringify({ startMicros: ledger.totals().totalMicros }));
    } finally { ledger.close(); }
  }
  const { startMicros } = JSON.parse(readFileSync(file, 'utf8')) as { startMicros: number };
  return ((startMicros + LIMIT_MICROS) / 1_000_000).toFixed(6);
}

function live(): void {
  const cap = ceiling();
  const fetch: Fetch = (list) => fetchReplies(list, cap);
  ask(select(loadWorld(medianWorld().name), storyList(), fetch), fetch);
}

// ---- report ----

function report(): void {
  const fetch: Fetch = (list) => fetchReplies(list, null);
  const results = ask(select(loadWorld(medianWorld().name), storyList(), fetch), fetch);
  writeFileSync(path.join(DIR, 'results.json'), JSON.stringify(results.map(({ turns: _, ...r }) => r)));
  const rows = replies().own;
  const classes = new Map<string, number>();
  for (const r of rows) classes.set(r.costClass ?? 'refused', (classes.get(r.costClass ?? 'refused') ?? 0) + 1);
  const spent = sum(rows.map((r) => r.countedMicros));
  const of = (kind: string) => sum(rows.filter((r) => r.id.includes(kind)).map((r) => r.countedMicros));
  console.log(`Rows ${rows.length}: ${[...classes].map(([k, n]) => `${k} ${n}`).join(', ')}; retries ${rows.filter((r) => r.retry).length}; with thinking ${rows.filter((r) => (r.thinkingChars ?? 0) > 0).length}.`);
  console.log(`Counted: ${pct(spent / LIMIT_MICROS)} of the $0.40 limit (selector ${pct(of('-select') / LIMIT_MICROS)}, questions ${pct(of('-q-') / LIMIT_MICROS)}) over ${results.length} stories.`);

  console.log('\n| Story | Judged (reused) | Dropped on arrival | Honored forgets | Malformed | Out of the final request | Captured source facts dropped | Right, today / keep | Shared requests |');
  console.log('|---|---|---|---|---|---|---|---|---|');
  const right = (r: Result, arm: Arm, keys = checks.map((c) => c.key)) => r.answers.filter((a) => a.arm === arm && keys.includes(a.key) && a.right).length;
  for (const r of results) {
    const lost = r.answers.filter((a) => a.arm === 'today' && a.captured && !a.rides).map((a) => a.key);
    console.log(`| ${r.n} | ${r.judged} (${r.reused}) | ${r.drops.length} | ${r.forgets} | ${r.malformed} | ${r.dropped}/${r.aged} | ${lost.join(', ') || 'none'} | ${right(r, 'today')} / ${right(r, 'keep')} | ${r.answers.filter((a) => a.shared).length / 2} |`);
  }
  const total = (f: (r: Result) => number) => sum(results.map(f));
  console.log(`| all | ${total((r) => r.judged)} (${total((r) => r.reused)}) | ${total((r) => r.drops.length)} (${pct(total((r) => r.drops.length) / total((r) => r.judged))}) | ${total((r) => r.forgets)} | ${total((r) => r.malformed)} | ${total((r) => r.dropped)}/${total((r) => r.aged)} | | ${total((r) => right(r, 'today'))} / ${total((r) => right(r, 'keep'))} | |`);

  console.log('\n| Question | Arm | Right | Captured | Captured and rides | Wrong: not captured | Wrong: absent | Wrong: misread |');
  console.log('|---|---|---|---|---|---|---|---|');
  const line = (label: string, keys: string[]) => {
    for (const arm of ARMS) {
      const as = results.flatMap((r) => r.answers.filter((a) => a.arm === arm && keys.includes(a.key)));
      const n = (f: (a: Answer) => boolean) => as.filter(f).length;
      console.log(`| ${label} | ${arm} | ${n((a) => a.right)}/${as.length} | ${n((a) => a.captured)} | ${n((a) => a.captured && a.rides)} | ${(['not captured', 'absent', 'misread'] as const).map((miss) => n((a) => !a.right && missOf(a) === miss)).join(' | ')} |`);
    }
  };
  for (const c of checks) line(c.key, [c.key]);
  const keys = checks.map((c) => c.key);
  const plain = keys.filter((k) => !SIMILAR.includes(k));
  line('similar threads', SIMILAR);
  line('plain facts', plain);
  line('all', keys);

  if (argv.includes('--wrong')) {
    console.log('\nGraded wrong:');
    for (const r of results) for (const a of r.answers) if (!a.right) console.log(`- ${r.n} ${a.key} ${a.arm}${a.shared ? ' (shared)' : ''} [${missOf(a)}] ${a.reply.replace(/\s+/g, ' ')}`);
    console.log('\nGraded right, each wording once:');
    for (const c of checks) for (const reply of new Set(results.flatMap((r) => r.answers.filter((a) => a.key === c.key && a.right).map((a) => a.reply.replace(/\s+/g, ' '))))) console.log(`- ${c.key}: ${reply}`);
  }
  if (results.length !== 24) return;
  const diffs = (ks: string[]) => results.map((r) => right(r, 'keep', ks) - right(r, 'today', ks));
  const all = paired(diffs(keys), keys.length);
  console.log(`\nKeep minus today, by story: ${shown(all)}. A loss over 3 points is ${all.low > -3 ? 'ruled out' : 'not ruled out'}.`);
  console.log(`Similar threads: ${shown(paired(diffs(SIMILAR), SIMILAR.length))}. Plain facts: ${shown(paired(diffs(plain), plain.length))}.`);
  for (const key of keys) console.log(`Without ${key}: ${shown(paired(diffs(keys.filter((k) => k !== key)), keys.length - 1))}`);
  const sure = all.p < 0.05;
  const word = all.low > 0 && sure ? 'continue' : all.high < 0 && sure ? 'stop' : 'ask';
  console.log(`Result: ${word}.`);
}

// ---- regrade ----

interface ReplayRow { arm: string; chain: number; key: string; right: number; replies: string[] }
interface StoryRun { arm: string; checks: Array<{ key: string; right: boolean; reply: string }> }

function regrade(): void {
  const check = (key: string): Check => checks.find((c) => c.key === key)!;
  const rows = JSON.parse(readFileSync(path.join(DATA, 'replay.json'), 'utf8')) as ReplayRow[];
  const grade = (r: ReplayRow) => r.replies.filter((reply) => graded(check(r.key), reply)).length;
  console.log('Replay, 1200 asks an arm: stored grades, then this grader');
  for (const arm of new Set(rows.map((r) => r.arm))) {
    const rs = rows.filter((r) => r.arm === arm);
    const changed = checks.map((c) => [c.key, sum(rs.filter((r) => r.key === c.key).map((r) => grade(r) - r.right))] as const).filter(([, d]) => d !== 0);
    console.log(`${arm}: ${sum(rs.map((r) => r.right))} -> ${sum(rs.map(grade))}${changed.map(([k, d]) => `, ${k} ${d > 0 ? '+' : ''}${d}`).join('')}`);
  }
  for (const other of ['s1', 's4', 'big']) {
    const diff = (f: (r: ReplayRow) => number) => Array.from({ length: 24 }, (_, n) =>
      sum(rows.filter((r) => r.chain === n && r.arm === 'keep').map(f)) - sum(rows.filter((r) => r.chain === n && r.arm === other).map(f)));
    console.log(`keep minus ${other}: ${shown(paired(diff((r) => r.right), 50))} -> ${shown(paired(diff(grade), 50))}`);
  }
  const runs = JSON.parse(readFileSync(path.join(DATA, 'facts.json'), 'utf8')) as StoryRun[];
  console.log('Story test: stored grades, then this grader');
  for (const arm of new Set(runs.map((r) => r.arm))) {
    const cs = runs.filter((r) => r.arm === arm).flatMap((r) => r.checks);
    console.log(`${arm}: ${cs.filter((c) => c.right).length} -> ${cs.filter((c) => graded(check(c.key), c.reply)).length} of ${cs.length}`);
  }
}

if (MODE === 'live') live(); else if (MODE === 'report') report(); else regrade();
process.exit(0);
