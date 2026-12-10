import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Entity, WorldOverview } from '@/types';
import { APP_VERSION } from '@/lib/appVersion';
import { STACK_FRAME_RE } from '@/test/stackFrames';
import {
  BENCH_CHECK_FAILED, RULES, groupFindings, isAdvancedRule, isRuleFixable, runRules, type Finding, type Rule, type RuleWorld,
} from './rules';
import { findingIdentity } from './findingKeys';
import { EMPTY_BENCH_STATE, partitionFindings, withDismissed } from './seenState';

// Two defects from two rules: an alias with a leading article, and no readme.
const world = (name = 'Sedge Landing'): RuleWorld => ({
  worldOverview: { name, description: '', systemPrompt: 'Narrate the fen.', readme: '' } as WorldOverview,
  stats: [],
  locations: [{ id: 'harbor', name: 'Harbor Steps', isStarting: true }],
  entities: [{
    id: 'e1', name: 'Maren', aliases: ['the visitor'], locations: ['harbor'],
    playerDescription: 'Seen around.', aiDescription: 'A fen regular.',
  } as Entity],
  traits: [], statUpdates: [], dictionaries: [], placeholders: [],
});

const ruleOf = (id: string): Rule => RULES.find((rule) => rule.id === id)!;
const failures = (findings: Finding[]) => findings.filter((f) => f.ruleId === BENCH_CHECK_FAILED.id);

afterEach(() => { vi.restoreAllMocks(); });

describe('rule isolation', () => {
  const baseline = runRules(world());
  const firing = [...new Set(baseline.map((f) => f.ruleId))];

  it('the fixture raises findings from more than one rule', () => {
    expect(firing.length).toBeGreaterThanOrEqual(2);
  });

  it('turns a rule that throws into one failure finding and keeps every other finding', () => {
    const [broken, ...others] = firing;
    vi.spyOn(ruleOf(broken), 'check').mockImplementation(() => { throw new TypeError('boom'); });

    const findings = runRules(world());

    expect(failures(findings)).toEqual([expect.objectContaining({
      ruleId: BENCH_CHECK_FAILED.id, severity: 'error', failedRuleId: broken, failureKind: 'failed', items: [],
    })]);
    expect(findings.filter((f) => f.ruleId !== BENCH_CHECK_FAILED.id))
      .toEqual(baseline.filter((f) => others.includes(f.ruleId)));
  });

  it('never runs a skipped rule, and reports it as timed out', () => {
    const skipped = firing[0];
    const check = vi.spyOn(ruleOf(skipped), 'check');

    const findings = runRules(world(), new Set([skipped]));

    expect(check).not.toHaveBeenCalled();
    expect(failures(findings)).toEqual([expect.objectContaining({ failedRuleId: skipped, failureKind: 'timed-out' })]);
    expect(failures(findings)[0].details).toContain('Error: timed out');
    expect(findings.filter((f) => f.ruleId !== BENCH_CHECK_FAILED.id))
      .toEqual(baseline.filter((f) => f.ruleId !== skipped));
  });

  it('names the check by its summary, and drops the name when the summary itself throws', () => {
    const rule = ruleOf(firing[0]);
    vi.spyOn(rule, 'check').mockImplementation(() => { throw new Error('boom'); });
    const named = failures(runRules(world()))[0].message;
    expect(named).toContain(rule.summary(1));

    vi.spyOn(rule, 'summary').mockImplementation(() => { throw new Error('summary broke'); });
    const unnamed = failures(runRules(world()))[0];
    expect(unnamed.failedRuleId).toBe(rule.id);
    expect(unnamed.message).not.toBe(named);
    expect(unnamed.message.length).toBeGreaterThan(0);
  });

  it('has no Fix and stays in Simple mode even when the failed rule is Advanced', () => {
    const advanced = RULES.find((rule) => rule.advanced)!;
    vi.spyOn(advanced, 'check').mockImplementation(() => { throw new Error('boom'); });

    const [failure] = failures(runRules(world()));

    expect(failure.failedRuleId).toBe(advanced.id);
    expect(isAdvancedRule(advanced.id)).toBe(true);
    expect(isAdvancedRule(failure.ruleId)).toBe(false);
    expect(isRuleFixable(failure.ruleId)).toBe(false);
    expect(groupFindings([failure])[0].fixable).toBe(false);
  });

  it('copies the rule id, error name, frames and version, but never the message', () => {
    const quoted = 'Stat “Moonwell secret” has no descriptor\n    at notAFrame (world text)';
    const rule = ruleOf(firing[0]);
    vi.spyOn(rule, 'check').mockImplementation(() => { throw new RangeError(quoted); });

    const { details } = failures(runRules(world()))[0];

    expect(details).toContain(`Check: ${rule.id}`);
    expect(details).toContain('Error: RangeError');
    expect(details).toMatch(STACK_FRAME_RE);
    expect(details).toContain(APP_VERSION);
    expect(details).not.toContain('Moonwell');
    expect(details).not.toContain('notAFrame');
  });

  it('copies nothing of a thrown value that is not an Error', () => {
    vi.spyOn(ruleOf(firing[0]), 'check').mockImplementation(() => { throw 'Moonwell secret'; });

    const { details } = failures(runRules(world()))[0];

    expect(details).toContain('Error: string');
    expect(details).not.toContain('Moonwell');
  });

  it('a dismissed failure does not hide a different rule failing', () => {
    const [a, b] = firing;
    vi.spyOn(ruleOf(a), 'check').mockImplementation(() => { throw new Error('boom'); });
    const dismissed = withDismissed(EMPTY_BENCH_STATE, failures(runRules(world())));

    vi.restoreAllMocks();
    vi.spyOn(ruleOf(b), 'check').mockImplementation(() => { throw new Error('boom'); });
    const next = failures(runRules(world()));

    expect(findingIdentity(next[0])).not.toBe(dismissed.dismissed[0]);
    expect(partitionFindings(next, dismissed).live).toHaveLength(1);
  });

  it('forces a named rule to throw from the world name in DEV', () => {
    const target = firing[0];
    const name = `__benchThrow:${target}`;

    const [failure] = failures(runRules(world(name)));

    expect(failure).toEqual(expect.objectContaining({ failedRuleId: target, failureKind: 'failed' }));
    expect(failure.details).not.toContain(name);
  });
});
