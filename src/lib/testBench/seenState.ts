/**
 * What the Bench remembers about a world's findings between sessions: which ones the author has already been
 * shown, and which ones they muted. Bench-local like every other piece of Bench state — one localStorage
 * record keyed by world id, never a byte of it in the world itself.
 *
 * A finding's identity is its rule plus the items it names, so the same problem about the same items stays
 * the same finding across recomputes. The seen record also holds what the finding *said*: editing a named
 * item changes its wording, which raises it as new again, so a stale mark can never hide a fresh defect.
 */
import { ENGLISH } from '@/i18n/instance';
import { createKeyedRecordStore } from '@/lib/keyedStorage';
import { findingKeys } from './findingKeys';
import type { Finding } from './rules';

// eslint-disable-next-line i18next/no-literal-string -- storage key, not text
const store = createKeyedRecordStore('local', 'FORMAMORPH_benchFindingState');

export interface BenchWorldState {
  /** The source version the seen-set was recorded against. A downloaded world updating clears the set. */
  source?: string;
  /** Identity → the finding's wording when it was last marked seen. */
  seen: Record<string, string>;
  /** The identities the author muted. */
  dismissed: string[];
  /** The UI Language the seen wordings were recorded in; absent reads as English. */
  language?: string;
  /** Seen identities whose wording is still from an earlier language: absent at the switch, re-baselined when
   *  they next appear. */
  relearn?: string[];
}

/** A finding placed against the seen record: what it is, and whether the author has been shown it. */
export interface MarkedFinding extends Finding {
  identity: string;
  isNew: boolean;
}

export const EMPTY_BENCH_STATE: BenchWorldState = { seen: {}, dismissed: [] };

/** Whether the record's wordings were recorded in `language`, so a different wording is a real change. */
const wordedIn = (state: BenchWorldState, language: string) => (state.language ?? ENGLISH) === language;

const mark = (finding: Finding, state: BenchWorldState, sameLanguage: boolean, relearn: ReadonlySet<string>): MarkedFinding => {
  const keys = findingKeys(finding);
  const seen = state.seen[keys.identity];
  const reworded = sameLanguage && !relearn.has(keys.identity) && seen !== keys.wording;
  return { ...finding, identity: keys.identity, isNew: seen === undefined || reworded };
};

/**
 * The findings the Issues list shows, and the ones the author muted, each marked new-or-known. Until the record
 * is re-baselined in `language`, a known finding is not new: its wording changed with the language.
 */
export function partitionFindings(findings: Finding[], state: BenchWorldState, language = ENGLISH): {
  live: MarkedFinding[];
  dismissed: MarkedFinding[];
} {
  const muted = new Set(state.dismissed);
  const live: MarkedFinding[] = [];
  const dismissed: MarkedFinding[] = [];
  const sameLanguage = wordedIn(state, language);
  const relearn = new Set(state.relearn);
  for (const finding of findings) {
    const marked = mark(finding, state, sameLanguage, relearn);
    (muted.has(marked.identity) ? dismissed : live).push(marked);
  }
  return { live, dismissed };
}

/**
 * `state` with every one of `findings` recorded as shown, or `state` itself when they all already were.
 * Merges rather than replaces: a finding that disappears mid-edit and comes back is still known.
 */
export function withSeen(state: BenchWorldState, findings: Finding[]): BenchWorldState {
  const seen = { ...state.seen };
  let changed = false;
  for (const finding of findings) {
    const { identity, wording } = findingKeys(finding);
    if (seen[identity] === wording) continue;
    seen[identity] = wording;
    changed = true;
  }
  return changed ? { ...state, seen } : state;
}

/**
 * `state` re-baselined in `language`, or `state` itself when it was recorded in it. Each known finding takes
 * its wording in `language` with no new mark; a finding the record does not know stays new.
 */
export function withLanguage(state: BenchWorldState, findings: Finding[], language: string): BenchWorldState {
  const switched = !wordedIn(state, language);
  const relearn = new Set(state.relearn);
  if (!switched && relearn.size === 0) return state;
  const seen = { ...state.seen };
  const present = new Set<string>();
  let changed = switched;
  for (const finding of findings) {
    const { identity, wording } = findingKeys(finding);
    present.add(identity);
    if (!Object.hasOwn(seen, identity) || (!switched && !relearn.has(identity))) continue;
    seen[identity] = wording;
    relearn.delete(identity);
    changed = true;
  }
  if (!changed) return state;
  // A known finding the switch did not see keeps its old wording until it next appears.
  if (switched) for (const identity of Object.keys(seen)) if (!present.has(identity)) relearn.add(identity);
  const { relearn: _old, ...rest } = state;
  return { ...rest, seen, language, ...(relearn.size ? { relearn: [...relearn] } : {}) };
}

/** `state` with `findings` muted. Dismissals key on identity alone, so a rename doesn't un-mute them. */
export function withDismissed(state: BenchWorldState, findings: Finding[]): BenchWorldState {
  const dismissed = new Set(state.dismissed);
  const before = dismissed.size;
  for (const finding of findings) dismissed.add(findingKeys(finding).identity);
  return dismissed.size === before ? state : { ...state, dismissed: [...dismissed] };
}

/** `state` with `findings` audible again. */
export function withRestored(state: BenchWorldState, findings: Finding[]): BenchWorldState {
  const lifted = new Set(findings.map((finding) => findingKeys(finding).identity));
  const dismissed = state.dismissed.filter((identity) => !lifted.has(identity));
  return dismissed.length === state.dismissed.length ? state : { ...state, dismissed };
}

/**
 * `state` carrying `source` as the version its marks belong to. A *different* known version means the
 * world's content changed underneath the marks, so the seen-set goes — an update's own defects have to read
 * as new. Dismissals are the author's own judgment and survive.
 *
 * An unknown version leaves the record untouched: the world's metadata arrives asynchronously, and reading
 * "no source" as "the source changed" would wipe a downloaded world's marks every time the editor opened
 * ahead of it. Learning a version for the first time only records it — the marks were made against the
 * content that is already there.
 */
export function withSource(state: BenchWorldState, source: string | undefined): BenchWorldState {
  if (source === undefined || state.source === source) return state;
  if (state.source === undefined) return { ...state, source };
  const { relearn: _gone, ...rest } = state;
  return { ...rest, source, seen: {} };
}

/** The stored state for one world, sanitized — a hand-edited or half-written record reads as no marks. */
export function readBenchState(worldId: string): BenchWorldState {
  const stored = store.read(worldId);
  if (!stored || typeof stored !== 'object') return EMPTY_BENCH_STATE;
  const { source, seen, dismissed, language, relearn } = stored as Partial<BenchWorldState>;
  const relearnIds = Array.isArray(relearn) ? relearn.filter((id): id is string => typeof id === 'string') : [];
  return {
    ...(typeof source === 'string' ? { source } : {}),
    ...(typeof language === 'string' ? { language } : {}),
    ...(relearnIds.length ? { relearn: relearnIds } : {}),
    seen: seen && typeof seen === 'object' && !Array.isArray(seen) ? seen : {},
    dismissed: Array.isArray(dismissed) ? dismissed.filter((id): id is string => typeof id === 'string') : [],
  };
}

export function writeBenchState(worldId: string, state: BenchWorldState): void {
  store.write(worldId, state);
}
