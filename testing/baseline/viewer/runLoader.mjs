// Turns a run folder's files into what the viewer shows; pure and dependency-free, so the page and Node both load it.

/** Stable synchronous key for a text (53-bit hash plus length); token counts are cached under it. */
export function textKey(text) {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${(4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36)}-${text.length}`;
}

/** Records from JSON Lines text. A line that does not parse (a crash mid-write) is skipped and counted. */
export function parseRecords(text) {
  const records = [];
  let skipped = 0;
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    try {
      const record = JSON.parse(line);
      if (record && typeof record.case === 'string' && typeof record.arm === 'string') records.push(record);
      else skipped++;
    } catch {
      skipped++;
    }
  }
  return { records, skipped };
}

/** Plain text of a chat message's content: a string, or the text parts of a content array. */
export function messageText(content) {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) return content.map((part) => (typeof part === 'string' ? part : (part?.text ?? JSON.stringify(part)))).join('');
  return content == null ? '' : JSON.stringify(content);
}

/**
 * Request sections: a system prompt splits at its `##` headings (the text before the first one is the preamble),
 * every other message is one section. Joining a message's sections gives back its text exactly.
 */
export function splitSections(messages = []) {
  const sections = [];
  messages.forEach((message, index) => {
    const role = message?.role ?? 'unknown';
    const text = messageText(message?.content);
    if (role !== 'system') {
      sections.push({ id: `m${index}`, message: index, offset: 0, role, title: `${role} message ${index}`, text });
      return;
    }
    const seen = new Map();
    let offset = 0;
    for (const piece of text.split(/^(?=## )/m)) {
      if (!piece) continue;
      const title = piece.startsWith('## ') ? piece.slice(3).split('\n')[0].trim() : '(preamble)';
      const nth = (seen.get(title) ?? 0) + 1;
      seen.set(title, nth);
      sections.push({ id: `m${index}:${title}${nth > 1 ? `#${nth}` : ''}`, message: index, offset, role, title, text: piece });
      offset += piece.length;
    }
  });
  return sections;
}

const tokenize = (text) => text.match(/\s+|[^\s]+/g) ?? [];
/** Cells above which the diff gives up on word matching and marks the whole changed middle. */
const DIFF_CELLS = 4_000_000;

/**
 * Word diff of `a` against `b`: the character ranges of `a` that `b` lacks (`removed`) and of `b` that `a` lacks
 * (`added`). Words and the whitespace between them are the units; the common prefix and suffix are trimmed first.
 */
export function wordDiff(a, b) {
  const ta = tokenize(a);
  const tb = tokenize(b);
  let head = 0;
  while (head < ta.length && head < tb.length && ta[head] === tb[head]) head++;
  let tail = 0;
  while (tail < ta.length - head && tail < tb.length - head && ta[ta.length - 1 - tail] === tb[tb.length - 1 - tail]) tail++;
  const ma = ta.slice(head, ta.length - tail);
  const mb = tb.slice(head, tb.length - tail);
  const keepA = new Array(ma.length).fill(false);
  const keepB = new Array(mb.length).fill(false);
  if (ma.length && mb.length && ma.length * mb.length <= DIFF_CELLS) {
    const w = mb.length + 1;
    const lcs = new Uint32Array((ma.length + 1) * w);
    for (let i = ma.length - 1; i >= 0; i--)
      for (let j = mb.length - 1; j >= 0; j--)
        lcs[i * w + j] = ma[i] === mb[j] ? lcs[(i + 1) * w + j + 1] + 1 : Math.max(lcs[(i + 1) * w + j], lcs[i * w + j + 1]);
    for (let i = 0, j = 0; i < ma.length && j < mb.length; ) {
      if (ma[i] === mb[j]) {
        keepA[i++] = true;
        keepB[j++] = true;
      } else if (lcs[(i + 1) * w + j] >= lcs[i * w + j + 1]) i++;
      else j++;
    }
  }
  const ranges = (tokens, keep) => {
    const out = [];
    let pos = tokens.slice(0, head).reduce((n, t) => n + t.length, 0);
    keep.forEach((kept, k) => {
      const end = pos + tokens[head + k].length;
      if (!kept) {
        const last = out[out.length - 1];
        if (last && last.end === pos) last.end = end;
        else out.push({ start: pos, end });
      }
      pos = end;
    });
    return out;
  };
  return { removed: ranges(ta, keepA), added: ranges(tb, keepB) };
}

/** Marks sections against the case's control (its first declared arm): removed words there, inserted words elsewhere. */
function diffCase(arms, armOrder) {
  const ids = armOrder.filter((id) => arms[id]);
  const control = arms[ids[0]];
  if (!control) return;
  const controlById = new Map(control.sections.map((s) => [s.id, s]));
  for (const section of control.sections) section.diff = [];
  for (const id of ids.slice(1)) {
    const paired = new Set();
    for (const section of arms[id].sections) {
      paired.add(section.id);
      const partner = controlById.get(section.id);
      if (!partner) {
        section.diff = section.text ? [{ start: 0, end: section.text.length, kind: 'ins' }] : [];
        continue;
      }
      const { removed, added } = wordDiff(partner.text, section.text);
      section.diff = added.map((r) => ({ ...r, kind: 'ins' }));
      partner.diff.push(...removed.map((r) => ({ ...r, kind: 'del' })));
    }
    for (const section of control.sections)
      if (!paired.has(section.id) && section.text) section.diff.push({ start: 0, end: section.text.length, kind: 'del' });
  }
  for (const section of control.sections) section.diff = mergeRanges(section.diff);
  for (const id of ids) for (const section of arms[id].sections) section.changed = section.diff.length > 0;
}

/** Sorted, overlap-free ranges of one kind. */
function mergeRanges(ranges) {
  const out = [];
  for (const r of [...ranges].sort((x, y) => x.start - y.start)) {
    const last = out[out.length - 1];
    if (last && r.start <= last.end) last.end = Math.max(last.end, r.end);
    else out.push({ ...r });
  }
  return out;
}

/**
 * A text cut at every diff and evidence boundary. Each segment carries its diff kind (`ins`, `del` or null) and the
 * evidence items that cover it, so the page renders highlights without offset math.
 */
export function segments(text, diff = [], evidence = []) {
  const cuts = new Set([0, text.length]);
  for (const r of [...diff, ...evidence]) {
    cuts.add(r.start);
    cuts.add(r.end);
  }
  const points = [...cuts].sort((x, y) => x - y);
  const out = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [start, end] = [points[i], points[i + 1]];
    if (start === end) continue;
    out.push({
      text: text.slice(start, end),
      diff: diff.find((r) => r.start <= start && r.end >= end)?.kind ?? null,
      evidence: evidence.filter((e) => e.start <= start && e.end >= end),
    });
  }
  return out;
}

const validSpan = (e, length) => Number.isInteger(e?.start) && Number.isInteger(e?.end) && e.start >= 0 && e.start < e.end && e.end <= length;

/** Places a record's evidence on the output and on the request sections its offsets fall in; the rest is unplaced. */
function placeEvidence(view, legend) {
  const tones = new Map(legend.map((entry) => [entry.label, entry.tone]));
  const item = (e, start, end) => ({ start, end, label: String(e.label ?? ''), note: e.note ?? null, tone: tones.get(e.label) ?? 'neutral' });
  view.outputEvidence = [];
  view.unplacedEvidence = [];
  for (const section of view.sections) section.evidence = [];
  for (const e of view.rawEvidence) {
    if (e?.target === 'output') {
      if (validSpan(e, view.output.length)) view.outputEvidence.push(item(e, e.start, e.end));
      else view.unplacedEvidence.push(e);
      continue;
    }
    const parts = view.sections.filter((s) => s.message === e?.message);
    const length = parts.reduce((n, s) => n + s.text.length, 0);
    if (e?.target !== 'request' || parts.length === 0 || !validSpan(e, length)) {
      view.unplacedEvidence.push(e);
      continue;
    }
    for (const s of parts) {
      const start = Math.max(e.start, s.offset) - s.offset;
      const end = Math.min(e.end, s.offset + s.text.length) - s.offset;
      if (start < end) s.evidence.push(item(e, start, end));
    }
  }
  delete view.rawEvidence;
}

const NOT_DECLARED = 'Not declared in the run header.';
const DIRECTION = { higher: 'Higher is better.', lower: 'Lower is better.', none: 'Neither higher nor lower is better.' };

/** Tooltip for a declared metric: what it measures, then its good direction. */
export function metricTip(decl) {
  return [decl.explain, DIRECTION[decl.better] ?? DIRECTION.none].filter(Boolean).join(' ');
}

/** Tooltip for a legend entry. */
export const legendTip = (entry) => entry.explain ?? '';

const tokenLookup = (tokens) => (text) => (text ? (tokens?.counts?.[textKey(text)] ?? null) : 0);

/** Every distinct section and output text of a run that needs a token count. */
export function distinctTexts(records) {
  const texts = new Set();
  for (const record of records) {
    for (const section of splitSections(record.request?.messages)) if (section.text) texts.add(section.text);
    if (typeof record.output === 'string' && record.output) texts.add(record.output);
  }
  return [...texts];
}

function armView(record, header, tokenOf) {
  const declared = header.metrics ?? [];
  const values = record.metrics ?? {};
  const metrics = [
    ...declared.map((decl) => ({ ...decl, value: values[decl.id] ?? null, tip: metricTip(decl) })),
    ...Object.keys(values)
      .filter((id) => !declared.some((decl) => decl.id === id))
      .map((id) => ({ id, label: id, explain: '', better: 'none', value: values[id], tip: NOT_DECLARED })),
  ];
  const sections = splitSections(record.request?.messages).map((section) => ({ ...section, tokens: tokenOf(section.text) }));
  const output = typeof record.output === 'string' ? record.output : messageText(record.output);
  return {
    case: record.case,
    arm: record.arm,
    input: record.input ?? null,
    output,
    outputTokens: tokenOf(output),
    metrics,
    rawEvidence: Array.isArray(record.evidence) ? record.evidence : [],
    sections,
    requestTokens: sections.some((s) => s.tokens == null) ? null : sections.reduce((sum, s) => sum + s.tokens, 0),
  };
}

/**
 * The view of one run: cases in first-seen order, each with its arms keyed by arm id. A case keeps whatever arms it
 * has. A repeated case and arm keeps the last record.
 */
export function loadRun({ header, records = '', tokens = null, stars = [] }) {
  const parsed = typeof records === 'string' ? parseRecords(records) : { records, skipped: 0 };
  const tokenOf = tokenLookup(tokens);
  const byCase = new Map();
  for (const record of parsed.records) {
    if (!byCase.has(record.case)) byCase.set(record.case, {});
    byCase.get(record.case)[record.arm] = armView(record, header, tokenOf);
  }
  const declared = header.arms ?? [];
  const seen = [...new Set(parsed.records.map((r) => r.arm))].filter((id) => !declared.some((arm) => arm.id === id));
  const arms = [...declared, ...seen.map((id) => ({ id, description: NOT_DECLARED }))];
  const legend = (header.legend ?? []).map((entry) => ({ ...entry, tip: legendTip(entry) }));
  for (const caseArms of byCase.values()) {
    for (const view of Object.values(caseArms)) placeEvidence(view, legend);
    diffCase(caseArms, arms.map((arm) => arm.id));
  }
  const cases = [...byCase.entries()].map(([id, caseArms]) => ({ id, arms: caseArms, stars: [] }));
  return {
    header,
    arms,
    metrics: (header.metrics ?? []).map((decl) => ({ ...decl, tip: metricTip(decl) })),
    legend,
    cases,
    skipped: parsed.skipped,
    unplacedStars: placeStars(cases, arms, stars),
  };
}

/** Puts each star on its case (no arm marks every arm) and returns the stars naming an unknown case or arm. */
function placeStars(cases, arms, stars) {
  const byId = new Map(cases.map((c) => [c.id, c]));
  const unplaced = [];
  for (const star of Array.isArray(stars) ? stars : []) {
    const target = byId.get(star?.case);
    const arm = star?.arm ?? null;
    if (!target || (arm !== null && !arms.some((a) => a.id === arm))) {
      unplaced.push(star);
      continue;
    }
    target.stars.push({ arm, note: String(star.note ?? '') });
  }
  for (const c of cases)
    for (const [armId, view] of Object.entries(c.arms)) view.starred = c.stars.some((s) => s.arm === null || s.arm === armId);
  return unplaced;
}

/** The case list the page shows: sorted, then, when `starredOnly`, only cases with a star on any arm. */
export function visibleCases(view, { sort = 'case', starredOnly = false } = {}) {
  const sorted = sortCases(view, sort);
  return starredOnly ? sorted.filter((c) => c.stars.length > 0) : sorted;
}

/** A run's data with each request section and output text stored once in `texts` and referenced by index. */
export function packRun({ records = '', ...rest }) {
  const list = typeof records === 'string' ? parseRecords(records).records : records;
  const texts = [];
  const index = new Map();
  const ref = (text) => {
    if (!index.has(text)) {
      index.set(text, texts.length);
      texts.push(text);
    }
    return index.get(text);
  };
  const packed = list.map((record) => {
    const messages = record.request?.messages ?? [];
    const sections = splitSections(messages);
    return {
      ...record,
      request: {
        ...record.request,
        messages: messages.map((message, i) => ({ ...message, content: sections.filter((s) => s.message === i).map((s) => ref(s.text)) })),
      },
      output: [ref(typeof record.output === 'string' ? record.output : messageText(record.output))],
    };
  });
  return { ...rest, texts, records: packed };
}

/** Records with their texts restored from a `packRun` result. */
export function unpackRun({ texts, records, ...rest }) {
  const join = (ids) => ids.map((i) => texts[i]).join('');
  return {
    ...rest,
    records: records.map((record) => ({
      ...record,
      request: { ...record.request, messages: (record.request?.messages ?? []).map((m) => ({ ...m, content: join(m.content) })) },
      output: join(record.output),
    })),
  };
}

/** The metric the sorts use: the one declared primary, else the first declared. */
export const primaryMetric = (view) => view.metrics.find((m) => m.primary) ?? view.metrics[0] ?? null;

export const SORTS = ['case', 'gap', 'worst', 'best'];

/** Whether a sort can rank this run: worst and best need a primary metric with a good direction. */
export function sortAvailable(view, order) {
  if (order === 'case') return true;
  const metric = primaryMetric(view);
  if (!metric) return false;
  return order === 'gap' || metric.better === 'higher' || metric.better === 'lower';
}

/** Cases by the primary metric; a case missing a recorded arm or a value sorts last, and ties keep record order. */
export function sortCases(view, order) {
  if (!sortAvailable(view, order) || order === 'case') return [...view.cases];
  const metric = primaryMetric(view);
  const sign = metric.better === 'lower' ? -1 : 1;
  const recorded = view.arms.filter((arm) => view.cases.some((c) => c.arms[arm.id]));
  const score = (c) => {
    const values = recorded.map((arm) => c.arms[arm.id]?.metrics.find((m) => m.id === metric.id)?.value);
    if (values.some((v) => typeof v !== 'number' || !Number.isFinite(v))) return null;
    if (order === 'gap') return Math.max(...values) - Math.min(...values);
    const good = values.map((v) => v * sign);
    return order === 'worst' ? -Math.min(...good) : Math.max(...good);
  };
  return view.cases
    .map((c, index) => ({ c, index, score: score(c) }))
    .sort((x, y) => (x.score == null) - (y.score == null) || (y.score ?? 0) - (x.score ?? 0) || x.index - y.index)
    .map((entry) => entry.c);
}
