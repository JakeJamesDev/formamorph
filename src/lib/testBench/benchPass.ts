/**
 * The Bench's background pass over the edited world: the rule findings with their seen-record keys, and the
 * world's publish size. Pure, so it runs the same in the Bench worker and in-thread where no worker exists.
 */
import { worldPublishPayload } from '@/lib/publishPayload';
import { APP_VERSION } from '@/lib/version';
import { findingKeys, type FindingKeys } from './findingKeys';
import { runRules, type Finding, type RuleWorld } from './rules';

export interface BenchPassResult {
  findings: Finding[];
  /** Each finding's keys, in the same order, so the receiver skips hashing them again. */
  keys: FindingKeys[];
  /** The UTF-8 length of the content a publish of this world would send. */
  bytes: number;
}

const encoder = new TextEncoder();
const utf8 = (text: string) => encoder.encode(text).length;

/** The JSON length of each field of a record whose whole JSON overflowed the engine's string limit. */
function fieldLengths(record: object): string {
  return Object.entries(record).map(([key, field]) => {
    // eslint-disable-next-line i18next/no-literal-string -- developer error detail, not text
    try { return `${key}=${JSON.stringify(field)?.length ?? 0}`; } catch { return `${key}=overflow`; }
  }).join(' ');
}

/** The record's JSON, or an error naming the record and its field sizes when the JSON cannot exist. */
function stringifyRecord(item: object, path: string): string {
  try {
    return JSON.stringify(item);
  } catch (error: unknown) {
    const id = 'id' in item && typeof item.id === 'string' ? item.id : '?';
    throw new Error(`World record ${path} ${id} is too large to measure: ${fieldLengths(item)}`, { cause: error });
  }
}

/**
 * The UTF-8 length of `JSON.stringify(value)`, with each array element that is an object measured once per
 * object: the records an edit didn't replace keep their figure.
 */
export function createJsonByteCounter(): (value: unknown) => number {
  const cache = new WeakMap<object, number>();
  const element = (item: unknown, path: string): number => {
    if (item === undefined || typeof item === 'function' || typeof item === 'symbol') return 4; // null
    if (!item || typeof item !== 'object') return utf8(JSON.stringify(item));
    let found = cache.get(item);
    if (found === undefined) cache.set(item, found = utf8(stringifyRecord(item, path)));
    return found;
  };
  const measure = (value: unknown, depth: number, path: string): number => {
    if (depth > 1 || !value || typeof value !== 'object' || 'toJSON' in value) return utf8(JSON.stringify(value) ?? '');
    if (Array.isArray(value)) {
      return value.length ? value.reduce((sum: number, item) => sum + element(item, path), 2) + value.length - 1 : 2;
    }
    let sum = 2;
    let fields = 0;
    for (const [key, field] of Object.entries(value)) {
      if (field === undefined || typeof field === 'function' || typeof field === 'symbol') continue;
      sum += utf8(JSON.stringify(key)) + 1 + measure(field, depth + 1, key);
      fields += 1;
    }
    return sum + Math.max(0, fields - 1);
  };
  // eslint-disable-next-line i18next/no-literal-string -- measure path, not text
  return (value) => measure(value, 0, 'world');
}

/* eslint-disable no-restricted-syntax -- worker phase names, not text */
/** The progress values the Bench worker posts as each phase starts. */
export const BENCH_PHASE = {
  /** Message arrival, and again once the UI Language catalog has loaded. */
  received: 'received',
  rulePrefix: 'rule:',
  rule: (ruleId: string) => `rule:${ruleId}`,
  bytes: 'bytes',
} as const;
/* eslint-enable no-restricted-syntax */

/** What one pass is told: the rules to skip, and where to report each phase as it starts. */
export interface BenchPassOptions {
  skip?: ReadonlySet<string>;
  /** Hears `rule:<id>` before each rule runs, then `bytes` before the byte count. */
  onPhase?: (phase: string) => void;
}

/** A pass's answer as the worker sends it: the findings only when they differ from its last answer. */
export type BenchReply = Pick<BenchPassResult, 'bytes'> & Partial<Pick<BenchPassResult, 'findings' | 'keys'>>;

/** Passes over a mirrored world, replying without findings while they stay as last sent, so an edit that
 *  changes no finding costs the editor no transfer and no re-render of the list. */
export function createBenchReplier(): (world: RuleWorld, options?: BenchPassOptions) => BenchReply {
  const pass = createBenchPass();
  let lastSaid: string | null = null;
  return (world, options) => {
    const result = pass(world, options);
    const said = JSON.stringify(result.findings);
    if (said === lastSaid) return { bytes: result.bytes };
    lastSaid = said;
    return result;
  };
}

// eslint-disable-next-line no-restricted-syntax -- dev-only world name marker, not text
const FORCED_PASS_FAILURE = '__benchFail';

/** A pass that remembers the byte figure of every record it has measured. */
export function createBenchPass(): (world: RuleWorld, options?: BenchPassOptions) => BenchPassResult {
  const count = createJsonByteCounter();
  return (world, { skip, onPhase } = {}) => {
    // DEV only: a world with this name fails the whole pass, so the failed state can be seen.
    if (import.meta.env.DEV && import.meta.env.MODE !== 'test' && world.worldOverview?.name === FORCED_PASS_FAILURE) {
      throw new Error('Forced Test Bench pass failure');
    }
    const findings = runRules(world, skip, onPhase && ((ruleId) => onPhase(BENCH_PHASE.rule(ruleId))));
    onPhase?.(BENCH_PHASE.bytes);
    // Publish sends the stored copy, which carries the version stamp `saveWorld` puts on it.
    const bytes = count(worldPublishPayload({ version: APP_VERSION, ...world }).contentData);
    return { findings, keys: findings.map(findingKeys), bytes };
  };
}
