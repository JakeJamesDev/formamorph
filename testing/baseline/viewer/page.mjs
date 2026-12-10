// Probe Viewer page: the run list at `/`, one run at `/run/<probe>/<start time>`, the open case in `?case=`.
import { loadRun } from './runLoader.mjs';

const app = document.getElementById('app');
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const when = (iso) => (iso ? new Date(iso).toLocaleString() : '?');
const num = (value) => (value == null ? '—' : typeof value === 'number' ? String(Math.round(value * 1000) / 1000) : String(value));
const TOKENS_TIP = 'Prompt tokens on the cloud default model, measured.';
const UNMEASURED_TIP = 'Not measured: the token endpoint was unreachable. Reopen the run to retry.';
const size = (tokens, tip = TOKENS_TIP) =>
  tokens == null ? `<span class="size" title="${esc(UNMEASURED_TIP)}">? tok</span>` : `<span class="size" title="${esc(tip)}">${tokens} tok</span>`;
const inputText = (input) =>
  input == null ? '' : typeof input === 'string' ? input : Object.entries(input).map(([k, v]) => `${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`).join('\n');
const DIRTY_TIP = 'Run started from a working tree with uncommitted changes to tracked files.';
const toneClass = (tone) => (tone === 'good' ? 'good' : tone === 'bad' ? 'bad' : '');

async function showHome() {
  document.title = 'Probe Viewer';
  const runs = await (await fetch('/api/runs')).json();
  app.innerHTML = `<div class="home"><h1>Probe runs</h1>${
    runs.length === 0
      ? '<p class="empty">No runs yet. A probe writes one through testing/baseline/harness/runRecord.mjs, or start the viewer with --sample.</p>'
      : `<table class="runs"><thead><tr><th>Probe</th><th>Started</th><th>Commit</th><th>Model</th><th>Arms</th><th>Cases</th></tr></thead><tbody>${runs
          .map(
            (run) => `<tr class="run-row"><td><a href="/run/${esc(run.id)}">${esc(run.probe)}</a></td><td title="${esc(run.date)}">${esc(when(run.date))}</td>
            <td class="mono">${esc(String(run.commit ?? '').slice(0, 9))}${run.dirty ? ' <span class="dirty" title="${DIRTY_TIP}">dirty</span>' : ''}</td>
            <td>${esc(run.model)}</td><td>${esc(run.arms.join(', '))}</td><td title="${run.records} records">${run.cases}</td></tr>`,
          )
          .join('')}</tbody></table>`
  }</div>`;
}

function provenance(view, id) {
  const h = view.header;
  const dirty = h.dirty
    ? `<details class="dirty"><summary title="${DIRTY_TIP}">dirty (${(h.dirtyFiles ?? []).length} files)</summary><ul>${(h.dirtyFiles ?? []).map((f) => `<li class="mono">${esc(f)}</li>`).join('')}</ul></details>`
    : '<span title="No tracked file differed from the commit.">clean</span>';
  const prompts = Object.entries(h.prompts ?? {}).map(([name, hash]) => `<span title="Content hash of the prompt text">${esc(name)} <code>${esc(hash)}</code></span>`);
  const samplers = Object.entries(h.samplers ?? {}).map(([k, v]) => `${esc(k)} ${esc(v)}`).join(', ');
  return `<header class="prov">
    <h1><a href="/" title="All runs">← Runs</a> ${esc(h.probe)} <span class="mono" title="Run folder">${esc(id)}</span></h1>
    <div class="facts">
      <span>Started <b title="${esc(h.date)}">${esc(when(h.date))}</b></span>
      <span>Commit <b class="mono">${esc(String(h.commit ?? '').slice(0, 9))}</b> ${dirty}</span>
      <span>Model <b>${esc(h.model)}</b></span>
      <span title="${esc(h.endpoint)}">Endpoint <b>${esc(String(h.endpoint ?? '').replace(/^https?:\/\//, '').split('/')[0])}</b></span>
      ${samplers ? `<span>Samplers <b>${samplers}</b></span>` : ''}
      ${h.labels ? `<span>Labels <b class="mono">${esc(h.labels)}</b></span>` : ''}
      ${prompts.length ? `<span>Prompts ${prompts.join(' · ')}</span>` : ''}
    </div>
    <div class="facts legend">
      ${view.arms.map((arm) => `<span title="${esc(arm.description)}">Arm <b>${esc(arm.id)}</b></span>`).join('')}
      ${view.metrics.map((m) => `<span class="pill" data-metric="${esc(m.id)}" title="${esc(m.primary ? `${m.tip} Primary metric for sorting.` : m.tip)}">${esc(m.label)}${m.primary ? ' ★' : ''}</span>`).join('')}
      ${view.legend.map((entry) => `<span class="pill ${toneClass(entry.tone)}" data-legend="${esc(entry.label)}" title="${esc(entry.tip)}">${esc(entry.label)}</span>`).join('')}
      ${view.skipped ? `<span class="dirty" title="Lines in records.jsonl that did not parse, usually from a crash mid-write.">${view.skipped} unreadable records</span>` : ''}
    </div>
  </header>`;
}

function caseRow(c, view, selected) {
  const primary = view.metrics.find((m) => m.primary) ?? view.metrics[0];
  const first = Object.values(c.arms)[0];
  const pills = view.arms
    .map((arm) => {
      const record = c.arms[arm.id];
      if (!record) return `<span class="pill" title="No record for arm ${esc(arm.id)} in this case.">${esc(arm.id)} —</span>`;
      const metric = primary && record.metrics.find((m) => m.id === primary.id);
      return metric
        ? `<span class="pill" title="${esc(`${arm.id}: ${metric.label} ${num(metric.value)}. ${metric.tip}`)}">${esc(arm.id)} ${esc(num(metric.value))}</span>`
        : `<span class="pill">${esc(arm.id)}</span>`;
    })
    .join('');
  return `<div class="case-row${c.id === selected ? ' sel' : ''}" data-case="${esc(c.id)}"><span class="cid">${esc(c.id)}</span><span class="pills">${pills}</span><span class="input">${esc(inputText(first?.input))}</span></div>`;
}

function armColumn(arm, record) {
  const head = `<h2>${esc(arm.id)} <span class="desc">${esc(arm.description)}</span></h2>`;
  if (!record) return `<div class="col" data-arm="${esc(arm.id)}">${head}<p class="no-arm">No record for this arm in this case.</p></div>`;
  return `<div class="col" data-arm="${esc(arm.id)}">${head}
    <div class="input-box" title="Probe input">${esc(inputText(record.input))}</div>
    <div class="pills-row">${record.metrics.map((m) => `<span class="pill metric" data-metric="${esc(m.id)}" title="${esc(m.tip)}">${esc(m.label)} ${esc(num(m.value))}</span>`).join('')}</div>
    <h3>Output ${size(record.outputTokens, 'Output text measured as prompt tokens on the cloud default model.')}</h3>
    <pre class="output">${esc(record.output || '(no output)')}</pre>
    <h3>Request · ${record.sections.length} sections ${size(record.requestTokens, 'Sum of the section token counts.')}</h3>
    ${record.sections
      .map(
        (s) => `<details class="section" data-section="${esc(s.id)}"><summary><span>${esc(s.title)}</span><span class="role">${esc(s.role)}</span>${size(s.tokens)}</summary><pre>${esc(s.text)}</pre></details>`,
      )
      .join('')}
  </div>`;
}

function renderCase(view, caseId) {
  const main = app.querySelector('.main');
  const c = view.cases.find((x) => x.id === caseId);
  if (!c) {
    main.innerHTML = '<p class="empty">Pick a case.</p>';
    return;
  }
  main.innerHTML = `<div class="cols" style="grid-template-columns:repeat(${view.arms.length},minmax(0,1fr))">${view.arms.map((arm) => armColumn(arm, c.arms[arm.id])).join('')}</div>`;
}

async function showRun(id) {
  document.title = `${id} · Probe Viewer`;
  app.innerHTML = '<p class="empty">Loading the run and measuring token counts…</p>';
  const response = await fetch(`/api/run/${id}`);
  if (!response.ok) {
    app.innerHTML = `<p class="empty">No run ${esc(id)}. <a href="/">All runs</a></p>`;
    return;
  }
  const data = await response.json();
  const view = loadRun(data);
  const params = new URLSearchParams(location.search);
  const selected = params.get('case') ?? view.cases[0]?.id ?? null;
  app.innerHTML = `<div class="run">${provenance(view, id)}<div class="body"><nav class="cases">${
    view.cases.map((c) => caseRow(c, view, selected)).join('') || '<p class="empty">No records yet.</p>'
  }</nav><main class="main"></main></div></div>`;
  renderCase(view, selected);
  app.querySelector('.cases').addEventListener('click', (event) => {
    const row = event.target instanceof Element ? event.target.closest('.case-row') : null;
    if (!row) return;
    for (const other of app.querySelectorAll('.case-row')) other.classList.toggle('sel', other === row);
    const url = new URL(location.href);
    url.searchParams.set('case', row.dataset.case ?? '');
    history.replaceState(null, '', url);
    renderCase(view, row.dataset.case);
  });
}

const route = location.pathname.match(/^\/run\/(.+)$/);
(route ? showRun(decodeURIComponent(route[1])) : showHome()).catch((error) => {
  app.innerHTML = `<p class="empty">Could not load: ${esc(error instanceof Error ? error.message : error)}</p>`;
});
