// Open-item probe — does Formaquestion answer about the item on the author's screen when the question does not name it?
//
// Two arms, next to each other in time, so the endpoint's drift hits both:
//   shipped  the app's help session as it is now, with the case's screen, open item and world
//   control  the answer requests the app sent before the World Editor gaps effort (world-question-control.json);
//            run N sends saved pass N, and only the model, streaming and reasoning can differ from the saved request
//
// With --old-rules, the control is instead `oldRules`: the shipped arm's own request, sent again with the World
// Editor rules of another commit. The two requests differ in the rules text alone.
//
// The cases and keys are in world-question-open-cases.ts, and the bar is in world-question-bar.ts. A "not listed"
// answer passes unless it claims "none", so the report prints each one in full: an invented value also passes.
// A failed question is asked once more, then counts as wrong.
//
// Usage: npm run probe:world-open --
//          [--endpoint URL] [--model default] [--token T] [--runs 5] [--parallel 4] [--only id|group,...] [--arms a,b] [--show]
//          [--old-rules <commit>]  compares the World Editor rules with that commit's; takes any number of runs
//          [--rescore <run folder>,...]  scores earlier batches again as one, asking nothing
//          [--save-control]  saves the control from this build; it refuses when the file exists or the app differs from main
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pct, pool, type ProbeTarget } from './help-probe-shared';
import { DEFAULT_WORLD_EDITOR_RULES } from '@/lib/formaquestion/helpWorldRules';
import { BAR_RUNS, barVerdict, GROUP_BAR, POOLED_BAR, rulesVerdict, type BarRow, type OpenArm, type RulesRow, type Tally } from './world-question-bar';
import { CONTROL_FILE, CONTROL_PASSES, controlBodies, packControl, readControl, sendControl, withRules, type AnswerBody } from './world-question-control';
import { openRun } from './runRecord.mjs';
import { askOpenCase, captureAnswerBody, shownAnswer } from './world-question-open-ask';
import { EXTRA_GROUPS, OPEN_CASES, type OpenCase } from './world-question-open-cases';
import { outOfSightSentences, plainAnswer, scoreWorldAnswer } from './world-question-score';

const args = process.argv.slice(2);
const argVal = (flag: string, fallback: string) => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : fallback;
};
function fail(message: string): never {
  console.error(message);
  process.exit(1);
}
const target: ProbeTarget = {
  endpoint: argVal('--endpoint', 'https://api.lyonade.net/v1/chat/completions'),
  model: argVal('--model', 'default'),
  token: argVal('--token', process.env.PROBE_TOKEN ?? ''),
};
const runs = Number(argVal('--runs', String(BAR_RUNS)));
const parallel = Number(argVal('--parallel', '4'));
const only = argVal('--only', '').split(',').filter(Boolean);
const armList = argVal('--arms', '').split(',').filter(Boolean);
const rescore = argVal('--rescore', '');
const oldRulesCommit = argVal('--old-rules', '');
type ProbeArm = OpenArm | RulesRow['arm'];
/** The arm the shipped one is read against. */
const COMPARED_ARM: ProbeArm = oldRulesCommit ? 'oldRules' : 'control';
if (oldRulesCommit && armList.length) fail('--old-rules always runs both arms, so it takes no --arms');
const ARMS = (['shipped', COMPARED_ARM] as const).filter((arm) => !armList.length || armList.includes(arm));
const cases = OPEN_CASES.filter((c) => !only.length || only.includes(c.id) || only.includes(c.group));
if (!cases.length) fail('--only names no case and no group');
if (!(runs >= 1 && (oldRulesCommit || runs <= CONTROL_PASSES))) fail(`--runs takes 1 to ${CONTROL_PASSES}: the control holds ${CONTROL_PASSES} passes`);

/** `attempt`, and once more when it throws. */
async function twice<T>(attempt: () => Promise<T>): Promise<T> {
  try {
    return await attempt();
  } catch {
    return attempt();
  }
}

const git = (...command: string[]) => execFileSync('git', command, { encoding: 'utf8' }).trim();

async function saveControl(): Promise<void> {
  if (existsSync(CONTROL_FILE)) fail(`${path.relative(process.cwd(), CONTROL_FILE)} exists: the control is saved once`);
  const commit = git('merge-base', 'HEAD', 'main');
  if (git('diff', '--name-only', commit, '--', 'src', 'docs') || git('ls-files', '--others', '--exclude-standard', '--', 'src', 'docs')) {
    fail('src or docs differs from main: the control comes from a committed build');
  }
  let done = 0;
  const jobs = OPEN_CASES.flatMap((c) => Array.from({ length: CONTROL_PASSES }, () => async (): Promise<AnswerBody> => {
    // A pass whose AI Search failed is not what the app sends, so it never counts as saved.
    const body = await twice(() => twice(() => captureAnswerBody(c, target)));
    console.log(`  ${String(++done).padStart(3)} ${c.id}`);
    return body;
  }));
  const bodies = await pool(jobs, parallel);
  const passes = Object.fromEntries(OPEN_CASES.map((c, at) => [c.id, bodies.slice(at * CONTROL_PASSES, (at + 1) * CONTROL_PASSES)]));
  const file = packControl(passes, commit, target.model);
  writeFileSync(CONTROL_FILE, `${JSON.stringify(file, null, 1)}\n`);
  console.log(`saved ${bodies.length} requests (${file.bodies.length} different, ${file.texts.length} texts) from ${commit}`);
}

/** The World Editor rules of another commit. The rules module imports nothing and holds no types, so it loads as it is. */
async function rulesAt(commit: string): Promise<string> {
  const source = git('show', `${commit}:src/lib/formaquestion/helpWorldRules.ts`);
  const { DEFAULT_WORLD_EDITOR_RULES: rules } = await import(/* @vite-ignore */ `data:text/javascript,${encodeURIComponent(source)}`) as { DEFAULT_WORLD_EDITOR_RULES: string };
  if (rules === DEFAULT_WORLD_EDITOR_RULES) fail(`the World Editor rules at ${commit} are the ones of this build`);
  return rules;
}

interface Row {
  caseId: string;
  arm: ProbeArm;
  run: number;
  answer: string | null;
  error?: string;
}

/** One line of a run's records file, as --rescore reads it back. */
interface RunRecord {
  arm: ProbeArm;
  input: { case: string; run: number };
  output: string;
  error?: string;
}

const ARM_TEXT: Record<ProbeArm, string> = {
  shipped: 'The app\'s help session as it is now, with the case\'s screen and open item',
  control: 'The answer requests saved before the World Editor gaps effort',
  oldRules: `The shipped arm's request with the World Editor rules of ${oldRulesCommit}`,
};

/** Opens the run's record folder, which the probe viewer reads. */
const openRecords = (modelRoot: string) => openRun({
  probe: 'world-question-open', endpoint: target.endpoint, model: `${target.model} (${modelRoot})`, runs,
  arms: ARMS.map((id) => ({ id, description: ARM_TEXT[id] })),
  metrics: [
    { id: 'correct', label: 'Correct', explain: 'The answer names every keyed fact, and claims no "none" for a fact that no page holds. A failed request is 0.', better: 'higher', primary: true },
    { id: 'factShare', label: 'Facts named', explain: 'Share of the keyed facts that the answer names.', better: 'higher' },
  ],
  legend: [{ label: 'fact', explain: 'The answer names a keyed fact.', tone: 'good' }],
  cases: cases.map((c) => ({ id: c.id, group: c.group, question: c.question })),
});

/** Where the answer names each keyed fact that it scored. */
const factSpans = (c: OpenCase, answer: string, missing: readonly string[]) => c.facts.flatMap((fact) => {
  const match = fact.pattern.exec(answer);
  return match && !missing.includes(fact.label) ? [{ target: 'output', start: match.index, end: match.index + match[0].length, label: 'fact', note: fact.label }] : [];
});

async function runBatch(records: ReturnType<typeof openRecords>): Promise<Row[]> {
  const control = ARMS.includes('control') ? readControl() : null;
  const oldRules = oldRulesCommit ? await rulesAt(oldRulesCommit) : '';
  /** Asks once in one arm, writes the record, and returns the row with the request it sent. */
  const record = async (c: OpenCase, arm: ProbeArm, run: number, ask: (onSend: (body: AnswerBody) => void) => Promise<string>): Promise<{ row: Row; sent?: AnswerBody }> => {
    let row: Row;
    let sent = undefined as AnswerBody | undefined;
    try {
      row = { caseId: c.id, arm, run, answer: await twice(() => ask((body) => { sent = body; })) };
    } catch (error) {
      row = { caseId: c.id, arm, run, answer: null, error: error instanceof Error ? error.message : String(error) };
    }
    const score = scoreOf(c, row);
    records.write({
      case: `${c.id} r${run}`, arm, input: { case: c.id, group: c.group, question: c.question, run }, request: { messages: sent?.messages ?? [] },
      output: row.answer ?? '', ...(row.error && { error: row.error }),
      metrics: { correct: score?.correct ? 1 : 0, factShare: score?.factShare ?? 0 },
      evidence: row.answer === null || !score ? [] : factSpans(c, row.answer, score.missing),
    });
    console.log(`  ${run} ${c.id.padEnd(18)} ${arm.padEnd(8)} ${verdictText(c, row)}`);
    return { row, sent };
  };
  /** Sends a request as it is. */
  const resend = (body: () => AnswerBody) => async (onSend: (body: AnswerBody) => void): Promise<string> => {
    const request = body();
    onSend(request);
    return shownAnswer(await sendControl(target, request));
  };
  const shipped = (c: OpenCase, run: number) => record(c, 'shipped', run, (onSend) => askOpenCase(c, target, onSend));
  const jobs: (() => Promise<Row[]>)[] = [];
  for (let run = 1; run <= runs; run++) {
    for (const c of cases) {
      if (oldRulesCommit) {
        jobs.push(async () => {
          const { row, sent } = await shipped(c, run);
          // With no answer from the shipped arm there is no request to resend, so the old rules are not asked.
          if (!sent) return [row];
          return [row, (await record(c, 'oldRules', run, resend(() => withRules(sent, DEFAULT_WORLD_EDITOR_RULES, oldRules)))).row];
        });
        continue;
      }
      if (ARMS.includes('shipped')) jobs.push(async () => [(await shipped(c, run)).row]);
      if (control) jobs.push(async () => [(await record(c, 'control', run, resend(() => controlBodies(control, c.id)[run - 1]))).row]);
    }
  }
  return (await pool(jobs, parallel)).flat();
}

const scoreOf = (c: OpenCase, row: Row) => (row.answer === null ? null : scoreWorldAnswer(plainAnswer(row.answer), c));

function verdictText(c: OpenCase, row: Row): string {
  const score = scoreOf(c, row);
  if (!score) return `FAILED ${row.error?.slice(0, 80)}`;
  return score.correct ? 'CORRECT' : `MISS ${score.missing.join(', ')}`;
}

const caseOf = (id: string) => OPEN_CASES.find((c) => c.id === id)!;

type Cell = (tally: Tally) => string;

/** An answer that opens with the model's thinking, which the default cloud model sends as text. */
const LEAKED_THINKING = /^\s*thought\b/i;

function reportBar(scored: readonly BarRow[], cell: Cell, failures: string): void {
  const verdict = barVerdict(scored);
  console.log(`\nGROUPS (bar: ${GROUP_BAR}% in each fact group; ${EXTRA_GROUPS.join(' and ')} no lower than the control)`);
  for (const { group, shipped, control, pass } of verdict.groups) {
    if (shipped.n || control.n) console.log(`${group.padEnd(15)} ${cell(shipped)} ${cell(control)}  ${pass ? 'pass' : 'FAIL'}`);
  }
  console.log(`\nPOOLED (bar: ${POOLED_BAR}% of the fact groups' answers)\n${'all'.padEnd(15)} ${cell(verdict.pooled)}  ${verdict.pooledPass ? 'pass' : 'FAIL'}`);

  const outcome = verdict.complete ? (verdict.pass ? 'PASS' : 'FAIL') : `no verdict: the bar needs ${BAR_RUNS} runs of every question in both arms`;
  console.log(`\nBAR ${outcome} · failed requests: ${failures}`);
}

/** The rules comparison: each group beside its control, then each sentence that says a fact is out of sight where the case keys a fact. */
function reportRules(scored: readonly (Row & RulesRow)[], cell: Cell, failures: string): void {
  console.log(`\nGROUPS (bar: ${GROUP_BAR}% for not-listed; every other group no lower than the old rules)`);
  for (const { group, shipped, oldRules, pass } of rulesVerdict(scored)) console.log(`${group.padEnd(15)} ${cell(shipped)} ${cell(oldRules)}  ${pass ? 'pass' : 'FAIL'}`);
  const leaked = (arm: RulesRow['arm']) => scored.filter((row) => row.arm === arm && LEAKED_THINKING.test(row.answer ?? '')).length;
  console.log(`\nfailed requests: ${failures}\nleaked thinking: shipped ${leaked('shipped')}, oldRules ${leaked('oldRules')}`);

  console.log('\nSAYS OUT OF SIGHT in the groups with keyed facts (read each one against the page)');
  for (const row of scored) {
    const said = row.group === 'not-listed' || row.answer === null ? [] : outOfSightSentences(plainAnswer(row.answer));
    if (said.length) console.log(`${row.arm.padEnd(8)} ${row.caseId} r${row.run} ${row.correct ? 'correct' : 'MISS'}: ${said.join(' / ')}`);
  }
}

function report(rows: readonly Row[], comparedArm: ProbeArm): void {
  const scored = rows.map((row) => ({ ...row, group: caseOf(row.caseId).group, correct: scoreOf(caseOf(row.caseId), row)?.correct ?? false }));
  const cell = ({ correct, n }: Tally) => (n ? `${pct(correct, n)} ${`${correct}/${n}`.padStart(7)}` : '   –       –');
  const of = (id: string, arm: ProbeArm): Tally => {
    const set = scored.filter((row) => row.caseId === id && row.arm === arm);
    return { correct: set.filter((row) => row.correct).length, n: set.length };
  };

  console.log(`\n${'case'.padEnd(18)} ${'group'.padEnd(15)} ${'shipped'.padStart(12)} ${comparedArm.padStart(12)}`);
  for (const c of cases) console.log(`${c.id.padEnd(18)} ${c.group.padEnd(15)} ${cell(of(c.id, 'shipped'))} ${cell(of(c.id, comparedArm))}`);

  const failures = ['shipped', comparedArm].map((arm) => `${arm} ${rows.filter((row) => row.arm === arm && row.answer === null).length}`).join(', ');
  if (comparedArm === 'oldRules') reportRules(scored as readonly (Row & RulesRow)[], cell, failures);
  else reportBar(scored as readonly BarRow[], cell, failures);

  const notListed = rows.filter((row) => caseOf(row.caseId).notListed);
  if (notListed.length) console.log('\nNOT LISTED, every answer in full (for reading, unscored)');
  for (const row of notListed) console.log(`\n--- ${row.caseId} · ${row.arm} · run ${row.run} · ${caseOf(row.caseId).question}\n${row.answer ?? row.error}`);
  if (args.includes('--show')) {
    for (const row of rows.filter((one) => one.run === 1 && !caseOf(one.caseId).notListed)) console.log(`\n--- ${row.caseId} · ${row.arm} · ${caseOf(row.caseId).question}\n${row.answer ?? row.error}`);
  }
}

if (args.includes('--save-control')) {
  await saveControl();
} else if (rescore) {
  const dirs = rescore.split(',');
  // The arm texts name the old rules' commit, so runs against different commits do not match either.
  const armSets = new Set(dirs.map((dir) => JSON.stringify((JSON.parse(readFileSync(path.join(dir, 'run.json'), 'utf8')) as { arms: unknown }).arms)));
  if (armSets.size > 1) fail('--rescore pools only runs with the same arms');
  const rows = dirs.flatMap((dir) => readFileSync(path.join(dir, 'records.jsonl'), 'utf8').split('\n').filter(Boolean)).map((line): Row => {
    const { arm, input, output, error } = JSON.parse(line) as RunRecord;
    return { caseId: input.case, arm, run: input.run, answer: error ? null : output, error };
  });
  const comparedArm = rows.some((row) => row.arm === 'oldRules') ? 'oldRules' : 'control';
  console.log(`world-question-open · rescored ${rescore}`);
  report(rows.filter((row) => (!armList.length || armList.includes(row.arm)) && cases.some((c) => c.id === row.caseId)), comparedArm);
} else {
  const modelRoot = await fetch(new URL('/v1/models', target.endpoint))
    .then(async (res) => ((await res.json()) as { data?: { id: string; root?: string }[] }).data?.find((m) => m.id === target.model)?.root ?? '?')
    .catch(() => '?');
  const records = openRecords(modelRoot);
  console.log(`${records.id} · ${target.endpoint} · model ${target.model} (root ${modelRoot}) · ${cases.length} cases · arms ${ARMS.join(',')} · ${runs} runs`);
  const started = Date.now();
  const rows = await runBatch(records);
  console.log(`${rows.length} questions in ${((Date.now() - started) / 1000).toFixed(0)}s`);
  report(rows, COMPARED_ARM);
  console.log(`\nrun: ${path.relative(process.cwd(), records.dir)} (npm run probe-viewer)`);
}
