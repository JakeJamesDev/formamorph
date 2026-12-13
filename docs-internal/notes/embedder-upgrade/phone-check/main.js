import fixture from '../../../../testing/baseline/semantic-oblique-cases.json';
import { MODELS } from './models.js';
import { LIMITS, summarize } from './verdict.js';

// Holds the model in progress and the finished runs, so a page that the phone closed can show both when it opens again.
const PROGRESS_KEY = 'phone-check-progress';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
// `?actionMs=1` and the like move a limit, to prove that a missed limit shows as a fail.
const limits = Object.fromEntries(Object.entries(LIMITS).map(([key, value]) => [key, Number(params.get(key) ?? value)]));
const changedLimits = Object.keys(LIMITS).some((key) => limits[key] !== LIMITS[key]);

let timesHidden = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) timesHidden++;
});

function runModel(model) {
  return new Promise((resolve) => {
    const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    const finish = (result) => {
      worker.terminate();
      resolve({ name: model.name, ...result });
    };
    worker.onmessage = ({ data }) => {
      if (data.type === 'result') return finish(data.result);
      $('step').textContent = `${model.name}: ${data.step} (${data.done} of ${data.total})`;
      $('bar').max = data.total;
      $('bar').value = data.done;
    };
    worker.onerror = (event) => finish({ error: event.message || 'The worker stopped without a message.' });
    worker.postMessage({ model, stories: fixture.stories, cases: fixture.cases });
  });
}

function reportLines(summaries, leaf) {
  const lines = [
    `LEAF: ${leaf ? (leaf.pass ? 'PASS' : 'FAIL') : 'NOT RUN'}`,
    ...(changedLimits ? [`Changed limits, not a real result: ${JSON.stringify(limits)}`] : []),
    `Phone: ${$('phone').value.trim() || 'not given'}`,
    `Browser: ${navigator.userAgent}`,
    `Processor cores: ${navigator.hardwareConcurrency}. Times the page was hidden: ${timesHidden}`,
  ];
  for (const summary of summaries) {
    lines.push('', summary.name);
    if (summary.error) {
      lines.push(`  Error: ${summary.error}`);
      continue;
    }
    lines.push(
      `  Load: ${summary.loadMs} ms (files from the PC, download included)`,
      `  One action: first ${summary.firstActionMs} ms, median ${summary.actionMedianMs} ms, slowest ${summary.actionSlowestMs} ms`,
      `  Actions over ${limits.actionMs} ms: ${summary.actionsOverLimit} of ${summary.actions}`,
      `  Eight memories: median ${summary.batchMedianMs} ms, slowest ${summary.batchSlowestMs} ms`,
      `  Calls over ${limits.batchMs} ms: ${summary.batchesOverLimit} of ${summary.batches}`,
      `  Right memory in the top 12: ${summary.top12}% (top 2: ${summary.top2}%)`,
      `  Top 12 with memories read eight at a time: ${summary.top12CallsOfEight}%`,
      `  Runtime memory: ${summary.heapMB} MB`,
    );
  }
  if (leaf) lines.push('', 'LEAF checks', ...leaf.checks.map((check) => `  ${check.pass ? 'Pass' : 'FAIL'}: ${check.label}`));
  return lines.join('\n');
}

function show(runs) {
  const summaries = runs.map((run) => summarize(run, limits));
  const leaf = summaries.find((summary) => summary.name === 'LEAF');
  const text = reportLines(summaries, leaf);
  if (leaf) {
    $('verdict').textContent = leaf.pass ? 'LEAF passes' : 'LEAF fails';
    $('verdict').className = leaf.pass ? 'pass' : 'fail';
  }
  $('report').value = text;
  $('done').hidden = false;
  // The PC that serves the page keeps a copy, so a failed copy on the phone loses nothing.
  fetch('/result', { method: 'POST', body: JSON.stringify({ text, summaries, runs }) })
    .then((response) => response.ok, () => false)
    .then((saved) => { $('saved').textContent = saved ? 'The PC has saved this result.' : 'The PC did not save this result. Copy it.'; });
}

$('start').addEventListener('click', async () => {
  $('start').disabled = true;
  $('phone').disabled = true;
  $('done').hidden = true;
  $('running').hidden = false;
  timesHidden = 0;
  const runs = [];
  for (const model of MODELS) {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify({ running: model.name, runs }));
    runs.push(await runModel(model));
  }
  localStorage.removeItem(PROGRESS_KEY);
  $('running').hidden = true;
  $('start').disabled = false;
  $('phone').disabled = false;
  show(runs);
});

// The clipboard API is missing on a page served over plain HTTP, so this copies the selected text.
$('copy').addEventListener('click', () => {
  $('report').select();
  $('copied').textContent = document.execCommand('copy') ? 'Copied.' : 'Copying failed. Select the text and copy it.';
});

const interrupted = JSON.parse(localStorage.getItem(PROGRESS_KEY));
if (interrupted) {
  localStorage.removeItem(PROGRESS_KEY);
  const { running, runs } = interrupted;
  show([...runs, { name: running, error: `The page closed or reloaded while ${running} was running.` }]);
}
