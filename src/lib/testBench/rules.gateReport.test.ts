import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Entity, Trait, WorldOverview } from '@/types';
import { BENCH_CHECK_FAILED, RULES, TRAIT_GATE_REPORT, runRules, type Finding, type RuleWorld } from './rules';

// An alias with a leading article, and two traits that only require each other.
const world = (name = 'Sedge Landing'): RuleWorld => ({
  worldOverview: { name, description: '', systemPrompt: 'Narrate the fen.', readme: 'A fen primer.' } as WorldOverview,
  stats: [],
  locations: [{ id: 'harbor', name: 'Harbor Steps', isStarting: true }],
  entities: [{
    id: 'e1', name: 'Maren', aliases: ['the visitor'], locations: ['harbor'],
    playerDescription: 'Seen around.', aiDescription: 'A fen regular.',
  } as Entity],
  traits: [
    { id: 'a', name: 'A', modifiers: [], requires: [{ all: [{ kind: 'trait', id: 'b' }] }] } as Trait,
    { id: 'b', name: 'B', modifiers: [], requires: [{ all: [{ kind: 'trait', id: 'a' }] }] } as Trait,
  ],
  statUpdates: [], dictionaries: [], placeholders: [],
});

const gateRules = RULES.filter((rule) => rule.reads === TRAIT_GATE_REPORT);
const gateIds = new Set(gateRules.map((rule) => rule.id));
const failures = (findings: Finding[]) => findings.filter((f) => f.ruleId === BENCH_CHECK_FAILED.id);
const spyGateChecks = () => gateRules.map((rule) => vi.spyOn(rule, 'check'));

afterEach(() => { vi.restoreAllMocks(); });

describe('the trait gate report as its own check', () => {
  const baseline = runRules(world());
  const nonGate = baseline.filter((f) => !gateIds.has(f.ruleId));

  it('the fixture raises gate and non-gate findings, and nine rules read the report', () => {
    expect(gateRules).toHaveLength(9);
    expect(baseline.some((f) => gateIds.has(f.ruleId))).toBe(true);
    expect(nonGate.length).toBeGreaterThan(0);
  });

  it('posts the report phase once, just before the first gate rule', () => {
    const phases: string[] = [];
    runRules(world(), undefined, (id) => phases.push(id));

    const report = phases.indexOf(TRAIT_GATE_REPORT.id);
    expect(phases.filter((id) => id === TRAIT_GATE_REPORT.id)).toHaveLength(1);
    expect(phases[report + 1]).toBe(gateRules[0].id);
    expect(phases.findIndex((id) => gateIds.has(id))).toBe(report + 1);
  });

  it('gives one failed row with Copy Details for a report that throws, and runs no gate rule', () => {
    vi.spyOn(TRAIT_GATE_REPORT, 'build').mockImplementation(() => { throw new TypeError('boom'); });
    const checks = spyGateChecks();

    const findings = runRules(world());

    expect(failures(findings)).toEqual([expect.objectContaining({
      failedRuleId: TRAIT_GATE_REPORT.id, failureKind: 'failed', items: [],
    })]);
    expect(failures(findings)[0].message).toContain(TRAIT_GATE_REPORT.summary(1));
    expect(failures(findings)[0].details).toContain(`Check: ${TRAIT_GATE_REPORT.id}`);
    for (const check of checks) expect(check).not.toHaveBeenCalled();
    expect(findings.filter((f) => f.ruleId !== BENCH_CHECK_FAILED.id)).toEqual(nonGate);
  });

  it('gives exactly one timed-out row for the nine gate rules when the report is skipped', () => {
    const build = vi.spyOn(TRAIT_GATE_REPORT, 'build');
    const checks = spyGateChecks();

    const findings = runRules(world(), new Set([TRAIT_GATE_REPORT.id]));

    expect(failures(findings)).toEqual([expect.objectContaining({ failedRuleId: TRAIT_GATE_REPORT.id, failureKind: 'timed-out' })]);
    expect(build).not.toHaveBeenCalled();
    for (const check of checks) expect(check).not.toHaveBeenCalled();
    expect(findings.filter((f) => f.ruleId !== BENCH_CHECK_FAILED.id)).toEqual(nonGate);
  });

  it('fails a gate rule that throws after the report is built on its own', () => {
    const [broken] = baseline.filter((f) => gateIds.has(f.ruleId)).map((f) => f.ruleId);
    vi.spyOn(gateRules.find((rule) => rule.id === broken)!, 'check').mockImplementation(() => { throw new Error('boom'); });

    const findings = runRules(world());

    expect(failures(findings)).toEqual([expect.objectContaining({ failedRuleId: broken, failureKind: 'failed' })]);
    expect(findings.filter((f) => f.ruleId !== BENCH_CHECK_FAILED.id)).toEqual(baseline.filter((f) => f.ruleId !== broken));
  });

  it('forces the report to throw from the world name in DEV', () => {
    const findings = runRules(world(`__benchThrow:${TRAIT_GATE_REPORT.id}`));
    expect(failures(findings)).toEqual([expect.objectContaining({ failedRuleId: TRAIT_GATE_REPORT.id, failureKind: 'failed' })]);
    expect(findings.some((f) => gateIds.has(f.ruleId))).toBe(false);
  });

  it('forces the report to hold its thread past the heartbeat from the world name in DEV', () => {
    // Each clock read moves 40 s, so the hold ends after a few reads.
    let clock = 0;
    const now = vi.spyOn(performance, 'now').mockImplementation(() => (clock += 40_000));
    // Clock reads between the report's phase and the next check's phase.
    const readsDuringReport = (name: string) => {
      let start = -1;
      let reads = -1;
      runRules(world(name), undefined, (id) => {
        if (start >= 0 && reads < 0) reads = now.mock.calls.length - start;
        if (id === TRAIT_GATE_REPORT.id) start = now.mock.calls.length;
      });
      return reads;
    };

    expect(readsDuringReport(`__benchHang:${TRAIT_GATE_REPORT.id}`)).toBeGreaterThanOrEqual(2);
    expect(readsDuringReport(`__benchHang:${gateRules[0].id}`)).toBe(0);
    expect(failures(runRules(world(`__benchHang:${TRAIT_GATE_REPORT.id}`)))).toEqual([]);
  });
});
