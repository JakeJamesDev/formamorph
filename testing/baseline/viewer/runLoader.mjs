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
      sections.push({ id: `m${index}`, message: index, role, title: `${role} message ${index}`, text });
      return;
    }
    for (const piece of text.split(/^(?=## )/m)) {
      if (!piece) continue;
      const title = piece.startsWith('## ') ? piece.slice(3).split('\n')[0].trim() : '(preamble)';
      sections.push({ id: `m${index}:${title}`, message: index, role, title, text: piece });
    }
  });
  return sections;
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
    evidence: record.evidence ?? [],
    sections,
    requestTokens: sections.some((s) => s.tokens == null) ? null : sections.reduce((sum, s) => sum + s.tokens, 0),
  };
}

/**
 * The view of one run: cases in first-seen order, each with its arms keyed by arm id. A case keeps whatever arms it
 * has. A repeated case and arm keeps the last record.
 */
export function loadRun({ header, records = '', tokens = null }) {
  const parsed = typeof records === 'string' ? parseRecords(records) : { records, skipped: 0 };
  const tokenOf = tokenLookup(tokens);
  const byCase = new Map();
  for (const record of parsed.records) {
    if (!byCase.has(record.case)) byCase.set(record.case, {});
    byCase.get(record.case)[record.arm] = armView(record, header, tokenOf);
  }
  const declared = header.arms ?? [];
  const seen = [...new Set(parsed.records.map((r) => r.arm))].filter((id) => !declared.some((arm) => arm.id === id));
  return {
    header,
    arms: [...declared, ...seen.map((id) => ({ id, description: NOT_DECLARED }))],
    metrics: (header.metrics ?? []).map((decl) => ({ ...decl, tip: metricTip(decl) })),
    legend: (header.legend ?? []).map((entry) => ({ ...entry, tip: legendTip(entry) })),
    cases: [...byCase.entries()].map(([id, arms]) => ({ id, arms })),
    skipped: parsed.skipped,
  };
}
