// Layout probe — where must the open item's page sit in a help request for the model to answer from it?
//
// Every run of a case builds one request the way the app does, AI Search included. Each arm then puts the same
// parts in its own order, so the arms differ in layout alone. The page holds the case's facts: the item's real
// page plus its missing facts, or a stand-in page of facts alone. The report keeps the two apart, because a page of
// facts alone is easier to answer from. "Not listed", "app" and "other-item" gain no facts.
//
// Usage: npm run probe:world-layout --
//          [--endpoint URL] [--model default] [--token T] [--runs 5] [--parallel 4] [--only id|group,...] [--arms a,b] [--show] [--check]
//          --check builds each page, checks that it holds the case's facts, and asks nothing
import path from 'node:path';
import { worldIndexOf } from '@/lib/formaquestion/worldIndex';
import { focusSource } from '@/lib/formaquestion/helpWorldSource';
import { pct, pool, type ProbeTarget } from './help-probe-shared';
import { openRun } from './runRecord.mjs';
import { POOLED_BAR } from './world-question-bar';
import { sendControl, type AnswerBody } from './world-question-control';
import { factsMissing, LAYOUTS, layoutMessage, partsOf, type LayoutId, type RequestParts } from './world-question-layout';
import { captureAnswerBody, shownAnswer } from './world-question-open-ask';
import { EXTRA_GROUPS, focusOf, OPEN_CASES, openCaseWorld, REPORT_GROUPS, type OpenCase, type OpenGroup } from './world-question-open-cases';
import { plainAnswer, scoreWorldAnswer } from './world-question-score';

const args = process.argv.slice(2);
const argVal = (flag: string, fallback: string) => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : fallback;
};
const target: ProbeTarget = {
  endpoint: argVal('--endpoint', 'https://api.lyonade.net/v1/chat/completions'),
  model: argVal('--model', 'default'),
  token: argVal('--token', process.env.PROBE_TOKEN ?? ''),
};
const runs = Number(argVal('--runs', '5'));
const parallel = Number(argVal('--parallel', '4'));
const only = argVal('--only', '').split(',').filter(Boolean);
const armList = argVal('--arms', '').split(',').filter(Boolean);
const ARMS = (Object.keys(LAYOUTS) as LayoutId[]).filter((arm) => !armList.length || armList.includes(arm));
const cases = OPEN_CASES.filter((c) => !only.length || only.includes(c.id) || only.includes(c.group));

/** The groups the facts-given bar leaves out: each gains no facts, and may only hold its level. */
const SIDE_GROUPS: readonly OpenGroup[] = ['not-listed', ...EXTRA_GROUPS, ...REPORT_GROUPS];
const isSide = (c: OpenCase) => SIDE_GROUPS.includes(c.group);

/** The first part of the open item's page, as the app pins it. */
function pinnedPage(c: OpenCase): string | null {
  const focus = focusOf(c);
  if (!focus || c.editor !== 'worldEditor') return null;
  return worldIndexOf(openCaseWorld(c.world)).sectionsOf(focusSource(focus)).at(0)?.markdown ?? null;
}

async function twice<T>(attempt: () => Promise<T>): Promise<T> {
  try {
    return await attempt();
  } catch {
    return attempt();
  }
}

interface Row {
  c: OpenCase;
  arm: LayoutId;
  real: boolean;
  correct: boolean;
  answer: string | null;
}

const userMessage = (body: AnswerBody): string => String(body.messages.at(-1)!.content);
const withMessage = (body: AnswerBody, content: string): AnswerBody => ({ ...body, messages: [...body.messages.slice(0, -1), { ...body.messages.at(-1)!, content }] });

const capture = async (c: OpenCase): Promise<{ body: AnswerBody; parts: RequestParts }> => {
  const body = await captureAnswerBody(c, target);
  return { body, parts: partsOf(c, userMessage(body), pinnedPage(c)) };
};

if (args.includes('--check')) {
  for (const c of cases) {
    const page = partsOf(c, `${pinnedPage(c) === null ? '' : `<world>\n<section kind="x">\n${pinnedPage(c)}\n</section>\n</world>\n\n`}The player asks from this screen: x\n\nQuestion: x\n\nAnswer the question from x`, pinnedPage(c)).open;
    const missing = isSide(c) ? [] : factsMissing(c, page?.markdown ?? '');
    if (missing.length) console.log(`${c.id}: the page leaves out ${missing.join(', ')}`);
  }
  console.log(`checked ${cases.length} cases`);
  process.exit(0);
}

const modelRoot = await fetch(new URL('/v1/models', target.endpoint))
  .then(async (res) => ((await res.json()) as { data?: { id: string; root?: string }[] }).data?.find((m) => m.id === target.model)?.root ?? '?')
  .catch(() => '?');
const records = openRun({
  probe: 'world-question-layout', endpoint: target.endpoint, model: `${target.model} (${modelRoot})`, runs,
  arms: ARMS.map((id) => ({ id, description: `The ${id} layout` })),
  metrics: [{ id: 'correct', label: 'Correct', explain: 'The answer names every keyed fact. A failed request is 0.', better: 'higher', primary: true }],
  cases: cases.map((c) => ({ id: c.id, group: c.group, question: c.question })),
});
console.log(`${records.id} · model ${target.model} (root ${modelRoot}) · ${cases.length} cases · arms ${ARMS.join(',')} · ${runs} runs`);
const started = Date.now();

const jobs = Array.from({ length: runs }, (_, at) => at + 1).flatMap((run) => cases.map((c) => async (): Promise<Row[]> => {
  let built: Awaited<ReturnType<typeof capture>> | null = null;
  try {
    built = await twice(() => capture(c));
  } catch (error) {
    console.log(`  ${run} ${c.id} NOT BUILT ${String(error).slice(0, 120)}`);
  }
  const rows: Row[] = [];
  for (const arm of ARMS) {
    const message = built && (layoutMessage(built.parts, arm) ?? userMessage(built.body));
    let answer: string | null = null;
    let failure = built ? '' : 'The request was not built';
    if (built && message) {
      try {
        answer = await twice(async () => shownAnswer(await sendControl(target, withMessage(built.body, message))));
      } catch (error) {
        failure = error instanceof Error ? error.message : String(error);
      }
    }
    const score = answer === null ? null : scoreWorldAnswer(plainAnswer(answer), c);
    rows.push({ c, arm, real: built?.parts.open?.real ?? false, correct: score?.correct ?? false, answer });
    records.write({
      case: `${c.id} r${run}`, arm, input: { case: c.id, group: c.group, question: c.question, run, page: built?.parts.open ? (built.parts.open.real ? 'real' : 'stand-in') : 'none' },
      request: { messages: built && message ? withMessage(built.body, message).messages : [] }, output: answer ?? '', ...(failure && { error: failure }),
      metrics: { correct: score?.correct ? 1 : 0 },
    });
  }
  console.log(`  ${run} ${c.id.padEnd(18)} ${rows.map((row) => `${row.arm}:${row.answer === null ? 'FAILED' : row.correct ? 'ok' : 'miss'}`).join(' ')}`);
  return rows;
}));
const rows = (await pool(jobs, parallel)).flat();

const cell = (set: readonly Row[]): string => (set.length ? `${pct(set.filter((row) => row.correct).length, set.length)} ${`${set.filter((row) => row.correct).length}/${set.length}`}` : '–').padStart(16);
const line = (label: string, keep: (row: Row) => boolean) => console.log(`${label.padEnd(20)} ${ARMS.map((arm) => cell(rows.filter((row) => row.arm === arm && keep(row)))).join('')}`);
console.log(`\n${rows.length} answers in ${((Date.now() - started) / 1000).toFixed(0)}s\n\n${''.padEnd(20)} ${ARMS.map((arm) => arm.padStart(16)).join('')}`);
for (const c of cases) line(c.id, (row) => row.c === c);
console.log();
line(`POOLED (bar ${POOLED_BAR}%)`, (row) => !isSide(row.c));
line('  real page', (row) => !isSide(row.c) && row.real);
line('  stand-in page', (row) => !isSide(row.c) && !row.real);
for (const group of SIDE_GROUPS) line(group, (row) => row.c.group === group);
console.log(`failed ${rows.filter((row) => row.answer === null).length}`);
if (args.includes('--show')) for (const row of rows.filter((one) => !one.correct)) console.log(`\n--- ${row.c.id} · ${row.arm} · ${row.c.question}\n${row.answer ?? 'FAILED'}`);
console.log(`\nrun: ${path.relative(process.cwd(), records.dir)} (npm run probe-viewer)`);
