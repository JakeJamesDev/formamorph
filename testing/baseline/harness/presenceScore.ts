// Presence layout probe scoring (ticket 08): joins the blind presence-error labels and reports them per arm,
// case and kind against the in-batch control (Q43 bar: fewer errors, tokens at most 10% over control).

/** The four presence errors a blind labeler marks. */
export const PRESENCE_ERROR_KINDS = ['arrives', 'misplaced', 'strictMoves', 'whereIs'] as const;
export type PresenceErrorKind = typeof PRESENCE_ERROR_KINDS[number];

export type PresenceError = { kind: PresenceErrorKind; person: string; quote: string; note?: string };
export type PresenceLabel = { id: string; errors: PresenceError[] };

/** Presence errors per blind id; an id labeled twice or never, or an unknown kind, is an error. */
export function joinPresenceLabels(ids: readonly string[], labels: readonly PresenceLabel[]): Map<string, PresenceError[]> {
  const out = new Map<string, PresenceError[]>();
  for (const label of labels) {
    if (out.has(label.id)) throw new Error(`blind id ${label.id} is labeled twice`);
    const bad = label.errors.find((e) => !(PRESENCE_ERROR_KINDS as readonly string[]).includes(e.kind));
    if (bad) throw new Error(`blind id ${label.id} has an unknown error kind "${bad.kind}"`);
    out.set(label.id, label.errors);
  }
  const missing = ids.filter((id) => !out.has(id));
  if (missing.length) throw new Error(`${missing.length} blind ids have no label: ${missing.slice(0, 5).join(', ')}`);
  return out;
}

export type ScoredRow = { case: string; arm: string; run: number; errors: readonly PresenceError[]; promptTokens: number | null };

const CONTROL = 'control';
/** Most a layout's mean prompt tokens may exceed control's, as a fraction. */
export const TOKEN_ALLOWANCE = 0.1;

/** Errors and tokens per arm, errors per case and per kind, and the bar per layout arm against control. */
export function presenceTable(rows: readonly ScoredRow[]) {
  const arms = [...new Set(rows.map((r) => r.arm))];
  const cases = [...new Set(rows.map((r) => r.case))];
  const errorsIn = (rs: readonly ScoredRow[]) => rs.reduce((n, r) => n + r.errors.length, 0);
  const meanTokens = (rs: readonly ScoredRow[]) => {
    const xs = rs.flatMap((r) => (r.promptTokens == null ? [] : [r.promptTokens]));
    return xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null;
  };
  const armRows = arms.map((arm) => {
    const rs = rows.filter((r) => r.arm === arm);
    return { arm, records: rs.length, errors: errorsIn(rs), recordsWithErrors: rs.filter((r) => r.errors.length).length, meanPromptTokens: meanTokens(rs) };
  });
  const control = armRows.find((a) => a.arm === CONTROL);
  const byCase = cases.map((c) => ({ case: c, ...Object.fromEntries(arms.map((arm) => [arm, errorsIn(rows.filter((r) => r.case === c && r.arm === arm))])) }));
  const byKind = PRESENCE_ERROR_KINDS.map((kind) => ({
    kind, ...Object.fromEntries(arms.map((arm) => [arm, rows.filter((r) => r.arm === arm).reduce((n, r) => n + r.errors.filter((e) => e.kind === kind).length, 0)])),
  }));
  const bar = control ? armRows.filter((a) => a.arm !== CONTROL).map((a) => {
    const ratio = a.meanPromptTokens != null && control.meanPromptTokens ? a.meanPromptTokens / control.meanPromptTokens - 1 : null;
    return {
      arm: a.arm,
      fewerErrors: a.errors < control.errors,
      tokensOverControl: ratio == null ? null : `${(ratio * 100).toFixed(1)}%`,
      // Compared in tokens, so exactly 10% over passes despite float error in the ratio.
      tokensWithinAllowance: ratio != null && a.meanPromptTokens! <= control.meanPromptTokens! * (1 + TOKEN_ALLOWANCE),
    };
  }) : [];
  return { arms: armRows, byCase, byKind, bar };
}

/** One starred example per case and arm: the run with the most presence errors, the earliest run on a tie. */
export function starExamples(rows: readonly { case: string; record: string; arm: string; run: number; errors: readonly PresenceError[] }[]) {
  const best = new Map<string, (typeof rows)[number]>();
  for (const r of rows) {
    const slot = `${r.case}|${r.arm}`;
    const held = best.get(slot);
    if (!held || r.errors.length > held.errors.length || (r.errors.length === held.errors.length && r.run < held.run)) best.set(slot, r);
  }
  return [...best.values()].map((r) => ({
    case: r.record, arm: r.arm,
    note: r.errors.length ? `${r.errors.length} presence errors: ${r.errors.map((e) => `${e.kind} (${e.person})`).join(', ')}` : 'no presence errors',
  }));
}
