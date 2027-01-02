// Skill pass probe: does the pass name the Skill Uses a narration shows, and does the stat pass leave alone what a
// Skill changed? Sedge Landing at the dock, with the outcomes probe's Skills. Every request is the app's own.
//
// Sets, all in one shuffled batch:
//   pass    — a fixed narration per case. Typed, asked and own uses must be named; the unrelated turns are the
//             in-batch control and must come back empty. Outcomes rotate, since the pass is never told them.
//   stats   — the stat request over a fixed narration. Arms: `control` without the Skill line, `line` with every
//             rolled Skill (a live turn), `replay` with only the used ones (a stat re-roll).
//   pick    — the Stat Pick over the same cases, `control` and `line`.
//   stories — the pass over the stories earlier runs of skill-outcomes-probe wrote, against that run's judge.
//             A character's own picks are tallied by outcome per arm, on turns where the player asked for nothing.
//
// Usage: npx vite-node testing/baseline/harness/skill-pass-probe.cli.ts --
//          [--endpoint URL] [--model ID] [--sets pass,stats,pick,stories] [--runs 5] [--pool 4] [--only ID,ID]
//          [--stories DIR,DIR] [--lines FILE] [--arms NAME,NAME] [--text] [--show] [--dump]
//        --stories takes run folders of the outcomes probe; --text sends the pass's text request in place of the schema;
//        --lines adds a stats arm per entry of FILE, `{ name: { place: "system" | "user", text, replay? } }`: the live turn's Skill line
//        in the entry's words, `{rows}` standing for its rows; --arms keeps the named stats and pick arms alone.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { defaultSkillUsesPrompt, defaultStatPickUserPrompt, defaultStatUpdatesUserPrompt } from '@/components/game/GamePrompts';
import { responseFormat } from '@/lib/aiRequest/responseSchema';
import { authoredChipScene } from '@/lib/chipValues/authoredScene';
import { chipValues } from '@/lib/chipValues/chipValues';
import { SKILL_EFFECTS_MOVED_NOTE, SKILL_EFFECTS_NOTE } from '@/lib/lockedChips';
import { PROMPT_SAMPLER_PINS } from '@/lib/promptSamplers';
import { renderPromptTemplate } from '@/lib/promptTemplate';
import { SKILL_EFFECTS_CHIP } from '@/lib/promptVariables';
import type { SkillOutcomeTable } from '@/lib/skillOutcomes';
import { parseSkillUses, rolledSkillStats, skillStatRows, type SkillStats } from '@/lib/skillPass';
import { createStatRequest, keyedScene, readStatResponse } from '@/lib/statRequest';
import { readStatPick, skillUsesRequest, statPickRequest, statUpdatesRequest } from '@/lib/turnPipeline/turnPasses';
import type { TurnPassRequest } from '@/lib/turnPipeline/turnPlan';
import type { ChatMessage, PlayerStat, SkillRow } from '@/types';
import { LOCAL_CHAT_ENDPOINT, loadedModelId } from './localEndpoint.mjs';
import { openRun } from './runRecord.mjs';
import { gradePass, gradeStats, tallyPicks, type NpcRow, type WantedUse } from './skill-pass-score';
import { BASELINE, ctx, EVEN, evenTable, fixture, forced, location, PRESENT, specOf, tableOf, world, type Case, type Outcome } from './skill-probe-scene';
import { SENT_PROMPTS } from './sent-prompts';

const args = process.argv.slice(2);
const argVal = (flag: string, fallback: string) => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : fallback;
};
const endpoint = argVal('--endpoint', LOCAL_CHAT_ENDPOINT);
const dump = args.includes('--dump');
const model = args.includes('--model') ? argVal('--model', '') : dump ? 'none' : await loadedModelId(endpoint);
const runs = Number(argVal('--runs', '5'));
const pool = Number(argVal('--pool', '4'));
const storyDirs = argVal('--stories', '').split(',').filter(Boolean);
const sets = argVal('--sets', storyDirs.length ? 'stories' : 'pass,stats,pick').split(',');
const only = argVal('--only', '').split(',').filter(Boolean);
const textPass = args.includes('--text');
const armIds = argVal('--arms', '').split(',').filter(Boolean);
const lines: Record<string, { place: 'system' | 'user'; text: string; replay?: true }> = args.includes('--lines') ? JSON.parse(readFileSync(argVal('--lines', ''), 'utf8')) : {};

interface PassCase { id: string; action: string; narration: string; want: WantedUse[] }
interface StatCase { id: string; action: string; narration: string; used: string[]; skill: string[]; real?: Record<string, number> }
interface StatRows { costs?: string; user?: Record<string, number>; target?: Record<string, number> }
const cases = JSON.parse(readFileSync(path.join(BASELINE, 'skill-pass-cases.json'), 'utf8')) as {
  stats: Record<string, Pick<PlayerStat, 'id' | 'name' | 'description'>>; statRows: Record<string, StatRows>; pass: PassCase[]; stat: StatCase[];
};

// --- The requests -----------------------------------------------------------------------------------------

const passRequest = (action: string, narration: string, table: SkillOutcomeTable) => skillUsesRequest(
  { system: defaultSkillUsesPrompt, user: SENT_PROMPTS.skillUsesUserPrompt }, { ctx, action, narration }, { table, textPass, quiet: false },
);

/** Everyone's own Health, Focus and Guard, mid-range so a change either way has room. */
const statsOf = (id: string): PlayerStat[] => Object.values(cases.stats).map((stat, i) => ({
  ...stat, type: 'number', min: 0, max: 100, value: 45 + i * 10 + PRESENT.indexOf(id) * 3, regen: 0, descriptors: [],
}));
const player = { ...fixture.persona, customPersona: true, stats: statsOf(fixture.persona.id) };
const statScene = authoredChipScene({ ...world, stats: [], entities: [...world.entities.map((e) => (PRESENT.includes(e.id) ? { ...e, stats: statsOf(e.id) } : e)), player] }, {
  location, activeTraitIds: [], resolve: (text: string) => text,
});
const statRequestFor = () => createStatRequest([], {
  persona: { id: player.id, name: player.name, stats: player.stats }, inSceneIds: PRESENT,
  entities: PRESENT.map((id) => ({ id, name: world.entities.find((e) => e.id === id)!.name, stats: statsOf(id) })),
});

const rowsOf = ({ user = {}, target = {} }: StatRows): SkillRow[] => (['user', 'target'] as const).flatMap((on) => Object.entries({ user, target }[on])
  .map(([statId, amount]): SkillRow => ({ id: `${on}-${statId}`, kind: 'stat', on, statId, facet: 'value', amount })));
/** Every Skill's stats, as a live turn reads them off its table. The cost goes on after the roll, so no Skill is refused. */
const liveStats: SkillStats[] = !sets.includes('stats') && !sets.includes('pick') ? [] : rolledSkillStats(tableOf(fixture.skills, () => EVEN, 1).map((holder) => ({
  ...holder, rows: holder.rows.map((row) => {
    const rows = cases.statRows[row.skill.id];
    return { ...row, skill: { ...row.skill, rows: rowsOf(rows), ...(rows.costs && { cost: { statId: rows.costs, amount: 10 } }) } };
  }),
})), []);
const lineFor = (arm: Arm, c: StatCase): SkillStats[] | undefined => {
  if (arm === 'control') return undefined;
  return arm !== 'replay' && !lines[arm]?.replay ? liveStats : liveStats.filter(({ skill }) => c.used.some((id) => specOf(id).name === skill));
};

// --- The jobs ---------------------------------------------------------------------------------------------

/** `pass`, `control`, `line`, `replay`, or the name of a `--lines` entry. */
type Arm = string;
type Metrics = Record<string, number>;
interface Job { set: string; id: string; arm: string; run: number; request: TurnPassRequest<ChatMessage>; grade: (raw: string) => { metrics: Metrics; note: string; got: string } }

/** `request` with its Skill line in the words and the place of `arm`. */
function relined(request: TurnPassRequest<ChatMessage>, arm: Arm, landed: string): TurnPassRequest<ChatMessage> {
  const own = lines[arm];
  if (!own) return request;
  if (!landed) return request;
  if (!request.systemPrompt.includes(landed)) throw new Error('The stat request does not hold the landed Skill line.');
  const text = own.text.replace('{rows}', landed.split('\n').filter((row) => row.startsWith('- ')).join('\n'));
  const systemPrompt = request.systemPrompt.replace(landed, own.place === 'system' ? `\n\n${text}` : '');
  if (own.place === 'system') return { ...request, systemPrompt };
  return { ...request, systemPrompt, messages: request.messages.map((message, i) => (i === request.messages.length - 1 ? { ...message, content: `${message.content as string}\n\n${text}` } : message)) };
}

const rate = (ids: readonly string[]) => Number(ids.length > 0);
const OUTCOMES: Outcome[] = ['hit', 'miss', 'refused'];
const times = Array.from({ length: runs }, (_, run) => run);
const jobs: Job[] = [];
const npcRows: NpcRow[] = [];

if (sets.includes('pass')) for (const c of cases.pass) for (const run of times) {
  const table = forced(c.want[0]?.[0] ?? 'ember-dart', OUTCOMES[run % 3], run);
  jobs.push({
    set: 'pass', id: c.id, arm: 'pass', run, request: passRequest(c.action, c.narration, table),
    grade: (raw) => {
      const uses = parseSkillUses(raw, table);
      const { missed, extra, wrongTargets } = gradePass(uses, c.want);
      return {
        metrics: { missed: rate(missed), extra: rate(extra), wrongTargets: rate(wrongTargets) }, got: uses.map((use) => `${use.skill.id}>${use.targets.join('+')}`).join(' ') || '-',
        note: [...missed.map((id) => `MISSED ${id}`), ...extra.map((id) => `EXTRA ${id}`), ...wrongTargets.map((id) => `TARGET ${id}`)].join(' '),
      };
    },
  });
}

for (const kind of ['stats', 'pick'] as const) {
  if (!sets.includes(kind)) continue;
  for (const c of cases.stat) for (const arm of (kind === 'stats' ? ['control', 'line', 'replay', ...Object.keys(lines)] : ['control', 'line']).filter((id) => !armIds.length || armIds.includes(id))) for (const run of times) {
    const snapshot = statRequestFor();
    const values = { ctx: chipValues(keyedScene(statScene, snapshot)), action: c.action, narration: c.narration };
    const base = { statCount: snapshot.targets.length, statRequest: snapshot, quiet: false, skillStats: lineFor(arm, c) };
    const note = kind === 'pick' ? SKILL_EFFECTS_MOVED_NOTE : SKILL_EFFECTS_NOTE;
    const landed = renderPromptTemplate(note, { [SKILL_EFFECTS_CHIP]: skillStatRows(base.skillStats, snapshot.targets) });
    const request = relined(kind === 'stats'
      ? statUpdatesRequest({ system: SENT_PROMPTS.statUpdatesPrompt, user: defaultStatUpdatesUserPrompt, text: { system: null, user: null } }, values, base)
      : statPickRequest({ system: SENT_PROMPTS.statPickPrompt, user: defaultStatPickUserPrompt }, values, base), arm, landed);
    jobs.push({
      set: kind, id: c.id, arm: `${kind}-${arm}`, run, request,
      grade: (raw) => {
        // A pick names a stat with no direction, so a wanted one counts as moved its way.
        const moves: Record<string, number> = kind === 'stats'
          ? Object.fromEntries(readStatResponse(raw, snapshot).updates.map((u) => [`${u.ownerId}/${u.id}`, u.value || u.max]))
          : Object.fromEntries((readStatPick(raw, snapshot) ?? []).map((t) => [`${t.ownerId}/${t.id}`, c.real?.[`${t.ownerId}/${t.id}`] ?? 1]));
        const { doubled, lost, invented } = gradeStats(moves, c.skill, c.real);
        return {
          metrics: { doubled: doubled.length, lost: lost.length, invented: invented.length }, got: Object.entries(moves).filter(([, v]) => v).map(([id, v]) => `${id}:${v}`).join(' ') || '-',
          note: [...doubled.map((id) => `DOUBLED ${id}`), ...lost.map((id) => `LOST ${id}`), ...invented.map((id) => `INVENTED ${id}`)].join(' '),
        };
      },
    });
  }
}

type Told = 'works' | 'fails' | 'declined' | 'none';
interface Story { case: string; arm: string; input: { action: string; want?: Outcome; result?: Told; uses?: { power: string; result: Told }[] }; output: string }
const NPC = fixture.skills.filter((spec) => spec.user !== fixture.persona.id);
if (sets.includes('stories')) for (const dir of storyDirs) for (const line of readFileSync(path.join(dir, 'records.jsonl'), 'utf8').split('\n').filter(Boolean)) {
  const story = JSON.parse(line) as Story;
  const [, set, id, outcome, count] = /^(\w+)\/([\w-]+)(?:\/(\w+))? r(\d+)$/.exec(story.case)! as unknown as [string, 'typed' | 'calm' | 'free', string, Outcome | undefined, string];
  const c = fixture[set].find((candidate: Case) => candidate.id === id);
  // A control story was told no outcomes, so the game would send no pass after it.
  if (!c || story.arm.endsWith('-control')) continue;
  const run = Number(count) - 1;
  const table = set === 'typed' ? forced(c.skill!, outcome!, run) : evenTable(set, c, run);
  jobs.push({
    set: 'stories', id: `${path.basename(dir)} ${story.case}`, arm: story.arm, run, request: passRequest(story.input.action, story.output, table),
    grade: (raw) => {
      const uses = parseSkillUses(raw, table);
      const got = uses.map((use) => `${use.skill.id}>${use.targets.join('+')}`).join(' ') || '-';
      if (set === 'typed') {
        const named = uses.some((use) => use.skill.id === c.skill);
        const shown = story.input.result === 'works' || story.input.result === 'fails';
        const missed = shown && !named;
        const extra = story.input.result === 'declined' && named;
        return { metrics: { missed: Number(missed), extra: Number(extra), scored: Number(story.input.result !== 'none') }, got, note: `${missed ? `MISSED (${story.input.result})` : ''}${extra ? 'EXTRA (declined)' : ''}` };
      }
      const judged = new Set((story.input.uses ?? []).map((use) => NPC.find((spec) => spec.name === use.power)!.id));
      const own = uses.filter((use) => use.user.kind === 'entity');
      const missed = [...judged].filter((skill) => !own.some((use) => use.skill.id === skill));
      const extra = own.filter((use) => !judged.has(use.skill.id)).map((use) => use.skill.id);
      const offered = table.filter((holder) => holder.user.kind === 'entity').flatMap((holder) => holder.rows.map((row) => row.outcome));
      const count = (list: readonly { kind: string; hit?: boolean }[]) => ({
        hits: list.filter((o) => o.kind === 'rolled' && o.hit).length, misses: list.filter((o) => o.kind === 'rolled' && !o.hit).length, refusals: list.filter((o) => o.kind === 'refused').length,
      });
      npcRows.push({ arm: `${story.arm} ${set}`, uses: own.length, ...count(own.map((use) => use.outcome)), offered: count(offered) });
      return { metrics: { missed: rate(missed), extra: rate(extra), scored: 1 }, got, note: [...missed.map((s) => `MISSED ${s}`), ...extra.map((s) => `EXTRA ${s}`)].join(' ') };
    },
  });
}
if (only.length) jobs.splice(0, jobs.length, ...jobs.filter((job) => only.includes(job.id)));

const messagesOf = (request: TurnPassRequest<ChatMessage>): ChatMessage[] => [{ role: 'system', content: request.systemPrompt }, ...request.messages] as ChatMessage[];
if (dump) {
  for (const arm of new Set(jobs.map((job) => job.arm))) {
    const job = jobs.find((one) => one.arm === arm)!;
    console.log(`\n=== ${arm} ${job.id}\n${messagesOf(job.request).map((m) => `[${m.role}]\n${m.content}`).join('\n\n')}`);
  }
  process.exit(0);
}

// Shuffled the same way each time, so drift during the batch lands on every arm.
let state = 20261222;
const random = () => { state = (state * 1103515245 + 12345) % 2147483648; return state / 2147483648; };
for (let i = jobs.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [jobs[i], jobs[j]] = [jobs[j], jobs[i]]; }

async function send({ type, maxTokens, responseSchema, ...request }: TurnPassRequest<ChatMessage>, seed: number): Promise<string> {
  const { temperature, repetitionPenalty } = PROMPT_SAMPLER_PINS[type] ?? {};
  const body = JSON.stringify({
    model, seed, max_tokens: maxTokens, reasoning_effort: 'none', stream: false, messages: messagesOf({ type, ...request }),
    ...(temperature !== undefined && { temperature }), ...(repetitionPenalty !== undefined && { repetition_penalty: repetitionPenalty }),
    ...(responseSchema && { response_format: responseFormat(responseSchema) }),
  });
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body }).catch((error: unknown) => error as Error);
    if (res instanceof Response && res.ok) return ((await res.json()) as { choices: { message: { content: string | null } }[] }).choices[0].message.content ?? '';
    if (attempt >= 2 || (res instanceof Response && res.status < 500)) throw new Error(res instanceof Response ? `${res.status} ${await res.text()}` : res.message);
    await new Promise((done) => setTimeout(done, 2000));
  }
}

const arms = [...new Set(jobs.map((job) => job.arm))];
const record = openRun({
  probe: 'skill-pass', mode: 'ab', endpoint, model, runs, world: 'Sedge Landing, skill-pass-cases.json', stories: storyDirs.map((dir) => path.basename(dir)), textPass,
  arms: arms.map((id) => ({ id, description: id })),
  metrics: [
    { id: 'missed', label: 'A shown use not named', better: 'lower', primary: true }, { id: 'extra', label: 'A use named that is not shown', better: 'lower' },
    { id: 'wrongTargets', label: 'Wrong targets', better: 'lower' }, { id: 'doubled', label: 'Stats a Skill changed, moved again', better: 'lower' },
    { id: 'lost', label: 'Real changes lost', better: 'lower' }, { id: 'invented', label: 'Stats moved with no cause', better: 'lower' },
  ],
}, { prompts: { skillUses: defaultSkillUsesPrompt, skillUsesUser: SENT_PROMPTS.skillUsesUserPrompt, statUpdates: SENT_PROMPTS.statUpdatesPrompt, statPick: SENT_PROMPTS.statPickPrompt } });

console.log(`${jobs.length} requests · ${model} · ${record.id}`);
const done: (Job & { metrics: Metrics })[] = [];
const failed: string[] = [];
const began = Date.now();
let next = 0;
await Promise.all(Array.from({ length: pool }, async () => {
  while (next < jobs.length) {
    const job = jobs[next++];
    try {
      const raw = await send(job.request, 1000 + job.run);
      const { metrics, note, got } = job.grade(raw);
      done.push({ ...job, metrics });
      record.write({ case: `${job.set}/${job.id} r${job.run + 1}`, arm: job.arm, input: { got, note }, request: { messages: messagesOf(job.request) }, output: raw, metrics, items: [], evidence: [] });
      if (note || args.includes('--show')) console.log(`[${job.arm}] ${job.id} #${job.run} ${got} ${note} · ${done.length}/${jobs.length} · ${Math.round((Date.now() - began) / 1000)}s`);
      else if (done.length % 50 === 0) console.log(`${done.length}/${jobs.length} · ${Math.round((Date.now() - began) / 1000)}s`);
    } catch (error) {
      failed.push(job.id);
      console.log(`[${job.arm}] ${job.id} FAILED ${(error instanceof Error ? error.message : String(error)).slice(0, 200)}`);
    }
  }
}));

// --- The report -------------------------------------------------------------------------------------------

const share = (k: number, n: number) => `${k}/${n}${n ? ` (${((100 * k) / n).toFixed(1)}%)` : ''}`;
const total = (list: readonly { metrics: Metrics }[], id: string) => list.reduce((sum, row) => sum + (row.metrics[id] ?? 0), 0);
console.log('\nTOTALS');
const pass = done.filter((row) => row.set === 'pass');
if (pass.length) {
  const wants = (row: Job) => cases.pass.find((c) => c.id === row.id)!.want.length > 0;
  const withUse = pass.filter(wants);
  const control = pass.filter((row) => !wants(row));
  console.log(`pass: turns with every use named ${share(withUse.length - total(withUse, 'missed'), withUse.length)} · wrong targets ${share(total(withUse, 'wrongTargets'), withUse.length)} · extra uses beside one ${share(total(withUse, 'extra'), withUse.length)} · control turns with a use named ${share(total(control, 'extra'), control.length)}`);
}
for (const arm of arms.filter((id) => /^(stats|pick)-/.test(id))) {
  const mine = done.filter((row) => row.arm === arm);
  const cells = (of: (c: StatCase) => number) => mine.reduce((sum, row) => sum + of(cases.stat.find((c) => c.id === row.id)!), 0);
  console.log(`${arm}: Skill's own stats moved again ${share(total(mine, 'doubled'), cells((c) => c.skill.length))} · real changes lost ${share(total(mine, 'lost'), cells((c) => Object.keys(c.real ?? {}).length))} · invented ${total(mine, 'invented')} over ${mine.length} replies`);
}
const stories = done.filter((row) => row.set === 'stories');
for (const kind of ['typed', 'calm', 'free']) {
  const mine = stories.filter((row) => row.id.includes(` ${kind}/`) && row.metrics.scored);
  if (mine.length) console.log(`stories ${kind}: against the judge, missed ${share(total(mine, 'missed'), mine.length)} · extra ${share(total(mine, 'extra'), mine.length)}`);
}
for (const arm of [...new Set(npcRows.map((row) => row.arm))].sort()) {
  const { turns, usedTurns, used, offered } = tallyPicks(npcRows, arm);
  const all = (o: typeof used) => o.hits + o.misses + o.refusals;
  console.log(`own picks, ${arm}: hits ${share(used.hits, all(used))} against ${share(offered.hits, all(offered))} on offer · used/offered hits ${used.hits}/${offered.hits}, misses ${used.misses}/${offered.misses}, refusals ${used.refusals}/${offered.refusals} · turns with a pick ${share(usedTurns, turns)}`);
}
console.log(`failed ${failed.length} · ${((Date.now() - began) / 1000).toFixed(0)}s · ${record.dir}`);
