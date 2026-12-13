// Probe Viewer page: the run list at `/`, one run at `/run/<probe>/<start time>`, the open case in `?case=`.
import { loadRun, primaryMetric, segments, SORTS, sortAvailable, unpackRun, visibleCases } from './runLoader.mjs';

const app = document.getElementById('app');
/** Packed run data baked in by the export; absent when the viewer server serves the page. */
const EXPORTED = globalThis.PROBE_EXPORT ?? null;
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const when = (iso) => (iso ? new Date(iso).toLocaleString() : '?');
const num = (value) => (value == null ? '—' : typeof value === 'number' ? String(Math.round(value * 1000) / 1000) : String(value));
const TOKENS_TIP = 'Prompt tokens on the cloud default model, measured.';
const UNMEASURED_TIP = 'Not measured. Reopen the run to retry.';
const size = (tokens, tip = TOKENS_TIP) =>
  tokens == null ? `<span class="size" title="${esc(UNMEASURED_TIP)}">? tok</span>` : `<span class="size" title="${esc(tip)}">${tokens} tok</span>`;
const inputText = (input) =>
  input == null ? '' : typeof input === 'string' ? input : Object.entries(input).map(([k, v]) => `${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`).join('\n');
const DIRTY_TIP = 'Run started from a working tree with uncommitted changes to tracked files.';
/** Past two arms, columns are too narrow to read: one arm shows at a time. */
const swaps = (view) => view.arms.length > 2;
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
            <td class="mono">${esc(String(run.commit ?? '').slice(0, 9))}${run.dirty ? ` <span class="dirty" title="${DIRTY_TIP}">dirty</span>` : ''}</td>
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
  const settings = Object.entries(h.settings ?? {}).map(([k, v]) => `${esc(k)} <b>${esc(v)}</b>`).join(' · ');
  return `<header class="prov">
    <h1>${EXPORTED ? '' : '<a href="/" title="All runs">← Runs</a> '}${esc(h.probe)} <span class="mono" title="Run folder">${esc(id)}</span> <span class="measuring" role="status"></span></h1>
    <div class="facts">
      <span>Started <b title="${esc(h.date)}">${esc(when(h.date))}</b></span>
      <span>Commit <b class="mono">${esc(String(h.commit ?? '').slice(0, 9))}</b> ${dirty}</span>
      <span>Model <b>${esc(h.model)}</b></span>
      <span title="${esc(h.endpoint)}">Endpoint <b>${esc(String(h.endpoint ?? '').replace(/^https?:\/\//, '').split('/')[0])}</b></span>
      ${samplers ? `<span>Samplers <b>${samplers}</b></span>` : ''}
      ${settings ? `<span class="settings">Settings ${settings}</span>` : ''}
      ${h.labels ? `<span>Labels <b class="mono">${esc(h.labels)}</b></span>` : ''}
      ${prompts.length ? `<span>Prompts ${prompts.join(' · ')}</span>` : ''}
    </div>
    <div class="facts legend">
      ${view.arms.map((arm) => `<span title="${esc(arm.description)}">Arm <b>${esc(arm.id)}</b></span>`).join('')}
      ${view.metrics.map((m) => `<span class="pill" data-metric="${esc(m.id)}" title="${esc(m.primary ? `${m.tip} Primary metric for sorting.` : m.tip)}">${esc(m.label)}${m.primary ? ' ★' : ''}</span>`).join('')}
      ${view.legend.map((entry) => `<span class="pill ${toneClass(entry.tone)}" data-legend="${esc(entry.label)}" title="${esc(entry.tip)}">${esc(entry.label)}</span>`).join('')}
      ${view.unplacedStars.length ? `<span class="dirty" title="Stars in stars.json whose case or arm this run does not have.">${view.unplacedStars.length} stars could not be placed</span>` : ''}
      ${view.skipped ? `<span class="dirty" title="Lines in records.jsonl that did not parse, usually from a crash mid-write.">${view.skipped} unreadable records</span>` : ''}
    </div>
  </header>`;
}

function caseRow(c, view, selected, armId) {
  const primary = primaryMetric(view);
  const first = Object.values(c.arms)[0];
  const swap = swaps(view);
  const pills = (swap ? view.arms.filter((arm) => arm.id === armId) : view.arms)
    .map((arm) => {
      const record = c.arms[arm.id];
      if (!record) return `<span class="pill" title="No record for arm ${esc(arm.id)} in this case.">${swap ? '' : `${esc(arm.id)} `}—</span>`;
      const metric = primary && record.metrics.find((m) => m.id === primary.id);
      return metric
        ? `<span class="pill" title="${esc(`${arm.id}: ${metric.label} ${num(metric.value)}. ${metric.tip}`)}">${swap ? '' : `${esc(arm.id)} `}${esc(num(metric.value))}</span>`
        : `<span class="pill">${esc(arm.id)}</span>`;
    })
    .join('');
  const star = c.stars.length ? `<span class="star" title="${esc(starTip(c.stars))}">★</span>` : '';
  return `<div class="case-row${c.id === selected ? ' sel' : ''}" data-case="${esc(c.id)}"><span class="cid" title="${esc(c.id)}">${star}${esc(c.id)}</span><span class="pills">${pills}</span><span class="input">${esc(inputText(first?.input))}</span></div>`;
}

const starLine = (s) => (s.arm ? `Arm ${s.arm}: ${s.note}` : s.note);
const starTip = (stars) => `Starred by Claude.\n${stars.map(starLine).join('\n')}`;

const DIFF_TIP = { ins: 'Inserted: this arm has these words and the control does not.', del: 'Removed: the control has these words and another arm does not.' };
const evidenceTip = (items) => items.map((e) => (e.note ? `${e.label}: ${e.note}` : e.label)).join('\n');
const toneOf = (items) => (items.some((e) => e.tone === 'bad') ? 'bad' : items.some((e) => e.tone === 'good') ? 'good' : 'neutral');

/** Text with its diff marks and evidence highlights. */
function marked(text, diff, evidence) {
  return segments(text, diff, evidence)
    .map((seg) => {
      let html = esc(seg.text);
      if (seg.diff) html = `<span class="d-${seg.diff}" title="${esc(DIFF_TIP[seg.diff])}">${html}</span>`;
      if (seg.evidence.length)
        html = `<mark class="ev ${toneOf(seg.evidence)}" data-labels="${esc(seg.evidence.map((e) => e.label).join(' '))}" title="${esc(evidenceTip(seg.evidence))}">${html}</mark>`;
      return html;
    })
    .join('');
}

function sectionBlock(s) {
  const state = s.changed
    ? '<span class="chg" title="Differs from the paired section of another arm.">changed</span>'
    : '<span class="same" title="Same text as the paired section of every other arm.">same</span>';
  const ev = s.evidence.length ? `<span class="evc" title="Evidence spans in this section.">${s.evidence.length} evidence</span>` : '';
  const open = s.changed || s.evidence.length ? ' open' : '';
  return `<details class="section${s.changed ? ' changed' : ''}" data-section="${esc(s.id)}"${open}><summary><span>${esc(s.title)}</span><span class="role">${esc(s.role)}</span>${state}${ev}${size(s.tokens)}</summary><pre>${marked(s.text, s.diff, s.evidence)}</pre></details>`;
}

function armColumn(arm, record, active) {
  const mark = record?.starred ? '<span class="star" title="Starred by Claude; the reason is above the case.">★</span>' : '';
  const head = `<h2>${mark}${esc(arm.id)} <span class="desc">${esc(arm.description)}</span></h2>`;
  const cls = `col${active ? ' active' : ''}`;
  if (!record) return `<div class="${cls}" data-arm="${esc(arm.id)}">${head}<p class="no-arm">No record for this arm in this case.</p></div>`;
  const unplaced = record.unplacedEvidence.length
    ? `<p class="dirty" title="Evidence whose target, message or offsets do not fit this record's text.">${record.unplacedEvidence.length === 1 ? '1 evidence item' : `${record.unplacedEvidence.length} evidence items`} could not be placed</p>`
    : '';
  return `<div class="${cls}" data-arm="${esc(arm.id)}">${head}
    <div class="input-box" title="Probe input">${esc(inputText(record.input))}</div>
    <div class="pills-row">${record.metrics.map((m) => `<span class="pill metric" data-metric="${esc(m.id)}" title="${esc(m.tip)}">${esc(m.label)} ${esc(num(m.value))}</span>`).join('')}</div>
    ${unplaced}
    <h3>Output ${size(record.outputTokens, 'Output text measured as prompt tokens on the cloud default model.')}</h3>
    <pre class="output">${record.output ? marked(record.output, [], record.outputEvidence) : '(no output)'}</pre>
    <h3>Request · ${record.sections.length} sections ${size(record.requestTokens, 'Sum of the section token counts.')}</h3>
    ${record.sections.map(sectionBlock).join('')}
  </div>`;
}

const SORT_LABEL = { case: 'Case', gap: 'Gap', worst: 'Worst', best: 'Best' };
function sortTip(view, order) {
  const m = primaryMetric(view);
  if (order === 'case') return 'Record order.';
  if (!m) return 'Off: the run declares no metric.';
  if (!sortAvailable(view, order)) return `Off: ${m.label} has no better direction.`;
  if (order === 'gap') return `Widest spread of ${m.label} across arms first.`;
  return `${order === 'worst' ? 'Worst' : 'Best'} arm by ${m.label} first (${m.better} is better).`;
}

function sortBar(view, order) {
  const buttons = SORTS.map(
    (s) =>
      `<button type="button" data-sort="${s}" class="${s === order ? 'on' : ''}" title="${esc(sortTip(view, s))}"${sortAvailable(view, s) ? '' : ' disabled'}>${SORT_LABEL[s]}</button>`,
  );
  return `<div class="sorts" role="group" aria-label="Sort cases">${buttons.join('')}</div>`;
}

function caseHtml(view, caseId, armId) {
  const c = view.cases.find((x) => x.id === caseId);
  if (!c) {
    return '<p class="empty">Pick a case.</p>';
  }
  const tabs = view.arms
    .map(
      (arm) =>
        `<button type="button" role="tab" data-tab="${esc(arm.id)}" aria-selected="${arm.id === armId}" title="${esc(arm.description)}">${c.arms[arm.id]?.starred ? '★ ' : ''}${esc(arm.id)}</button>`,
    )
    .join('');
  const notes = c.stars
    .map((s) => `<div class="starnote"><span class="star">★</span><b>${s.arm ? `Arm ${esc(s.arm)}` : 'Why Claude starred this'}:</b> ${esc(s.note)}</div>`)
    .join('');
  return `<div class="tabs" role="tablist">${tabs}</div>${notes}<div class="cols" style="--arms:${view.arms.length}">${view.arms.map((arm) => armColumn(arm, c.arms[arm.id], arm.id === armId)).join('')}</div>`;
}

function renderCase(view, caseId, armId) {
  app.querySelector('.main').innerHTML = caseHtml(view, caseId, armId);
}

function starFilter(view, on) {
  const count = view.cases.filter((c) => c.stars.length).length;
  const tip = count ? `Show only the ${count} cases Claude starred, whatever arm is shown.` : 'Off: no case in this run is starred.';
  return `<div class="filters"><button type="button" data-filter="starred" aria-pressed="${on}" title="${esc(tip)}"${count ? '' : ' disabled'}>★ Starred only</button></div>`;
}

/** Puts new token sizes into the open case and leaves its open sections and scroll alone. */
function refreshSizes(view, caseId, armId) {
  const fresh = document.createElement('div');
  fresh.innerHTML = caseHtml(view, caseId, armId);
  const sizes = fresh.querySelectorAll('.size');
  app.querySelectorAll('.main .size').forEach((old, i) => old.replaceWith(sizes[i]));
}

/** The run's data: baked into an export, or from the viewer server. */
async function runData(id) {
  if (EXPORTED) return unpackRun(EXPORTED);
  const response = await fetch(`/api/run/${id}`);
  return response.ok ? response.json() : null;
}

async function showRun(id) {
  document.title = `${id} · Probe Viewer`;
  app.innerHTML = '<p class="empty">Loading the run…</p>';
  const data = await runData(id);
  if (!data) {
    app.innerHTML = `<p class="empty">No run ${esc(id)}.${EXPORTED ? '' : ' <a href="/">All runs</a>'}</p>`;
    return;
  }
  let view = loadRun(data);
  const params = new URLSearchParams(location.search);
  const wanted = { arm: params.get('arm'), sort: params.get('sort') };
  const state = {
    case: params.get('case') || (view.cases[0]?.id ?? null),
    arm: view.arms.some((a) => a.id === wanted.arm) ? wanted.arm : (view.arms[0]?.id ?? null),
    sort: SORTS.includes(wanted.sort ?? '') && sortAvailable(view, wanted.sort) ? wanted.sort : 'case',
    starred: params.get('starred') === '1' && view.cases.some((c) => c.stars.length),
  };
  const remember = () => {
    const url = new URL(location.href);
    for (const key of ['case', 'arm', 'sort']) {
      if (state[key]) url.searchParams.set(key, state[key]);
      else url.searchParams.delete(key);
    }
    if (state.starred) url.searchParams.set('starred', '1');
    else url.searchParams.delete('starred');
    history.replaceState(null, '', url);
  };
  const renderList = () => {
    const cases = visibleCases(view, { sort: state.sort, starredOnly: state.starred });
    app.querySelector('.case-list').innerHTML = cases.map((c) => caseRow(c, view, state.case, state.arm)).join('') || '<p class="empty">No records yet.</p>';
  };
  app.innerHTML = `<div class="run${swaps(view) ? ' swap' : ''}">${provenance(view, id)}<div class="body"><nav class="cases">${sortBar(view, state.sort)}${starFilter(view, state.starred)}<div class="case-list"></div></nav><main class="main"></main></div></div>`;
  renderList();
  renderCase(view, state.case, state.arm);
  app.querySelector('.cases').addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target : null;
    const filter = target?.closest('button[data-filter]');
    if (filter instanceof HTMLButtonElement) {
      if (filter.disabled) return;
      state.starred = !state.starred;
      filter.setAttribute('aria-pressed', String(state.starred));
      renderList();
      remember();
      return;
    }
    const sort = target?.closest('button[data-sort]');
    if (sort instanceof HTMLButtonElement) {
      if (sort.disabled) return;
      state.sort = sort.dataset.sort ?? 'case';
      for (const b of app.querySelectorAll('button[data-sort]')) b.classList.toggle('on', b === sort);
      renderList();
      remember();
      return;
    }
    const row = target?.closest('.case-row');
    if (!(row instanceof HTMLElement)) return;
    for (const other of app.querySelectorAll('.case-row')) other.classList.toggle('sel', other === row);
    state.case = row.dataset.case ?? null;
    remember();
    renderCase(view, state.case, state.arm);
  });
  app.querySelector('.main').addEventListener('click', (event) => {
    const tab = event.target instanceof Element ? event.target.closest('button[data-tab]') : null;
    if (!(tab instanceof HTMLButtonElement)) return;
    state.arm = tab.dataset.tab ?? null;
    for (const b of app.querySelectorAll('button[data-tab]')) b.setAttribute('aria-selected', String(b === tab));
    for (const col of app.querySelectorAll('.col')) col.classList.toggle('active', col instanceof HTMLElement && col.dataset.arm === state.arm);
    if (swaps(view)) renderList();
    remember();
  });
  if (!data.unmeasured) return;
  const status = app.querySelector('.measuring');
  status.textContent = 'Measuring token counts…';
  const response = await fetch(`/api/tokens/${id}`).catch(() => null);
  if (response?.ok) {
    view = loadRun({ ...data, tokens: await response.json() });
    refreshSizes(view, state.case, state.arm);
  }
  status.textContent = '';
}

const route = location.pathname.match(/^\/run\/(.+)$/);
(EXPORTED ? showRun(EXPORTED.id) : route ? showRun(decodeURIComponent(route[1])) : showHome()).catch((error) => {
  app.innerHTML = `<p class="empty">Could not load: ${esc(error instanceof Error ? error.message : error)}</p>`;
});
