/**
 * @vitest-environment node
 * (No DOM needed; node keeps the QuickJS WASM engines loading through their filesystem paths.)
 */
// The prelude diet's coverage over every bundled world: the Test Bench runs each world's Scripts, and each run
// goes twice, with the diet and without, under one seed and one placeholder pick.
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StatCodeResult } from './statCodeExecutor';
import { benchSnapshotOf, checkScripts } from './testBench/scriptCheck';
import type { RuleWorld } from './testBench/rules';
import type { ScriptRunUnit } from './sandboxSnapshot';
import type { RunTiming } from './statCodeTiming';
import { scriptCodes } from './sandboxPreload';
import { hasCode } from './scripts';

const seen = vi.hoisted(() => ({
  runs: [] as { code: string; full: StatCodeResult; diet: StatCodeResult }[],
}));

vi.mock(import('./statCodeExecutor'), async (importOriginal) => {
  const real = await importOriginal();
  const { dietSettings } = await import('./preludeDiet');
  // The host's placeholder rolls draw from Math.random; each run of a pair draws the same sequence.
  const pinRandom = () => {
    let state = 7;
    vi.spyOn(Math, 'random').mockImplementation(() => {
      state = (state * 16807) % 2147483647;
      return state / 2147483647;
    });
  };
  return {
    ...real,
    executeStatCode: async (...[code, stats, stat, options = {}]: Parameters<typeof real.executeStatCode>) => {
      const pinned = { ...options, randomSeed: options.randomSeed ?? [7, 7, 7, 7] };
      // Each run starts its own ledger from the shipped money state, so both runs of a pair start from the same balances.
      const runWith = async (diet: boolean) => {
        Object.assign(dietSettings, { diet, statDiet: diet });
        pinRandom();
        try {
          return await real.executeStatCode(code, stats, stat, pinned);
        } finally {
          vi.mocked(Math.random).mockRestore();
          Object.assign(dietSettings, { diet: true, statDiet: true });
        }
      };
      const full = await runWith(false);
      const diet = await runWith(true);
      seen.runs.push({ code, full, diet });
      return diet;
    },
  };
});

const worlds = Object.entries(import.meta.glob<{ default: RuleWorld }>('../defaultworlds/*.json', { eager: true }));

/** The runs the Test Bench check leaves out: each item and Effect Script at its home, and each Script Tool both as
 *  a World Tool's call and as a read-only user Tool's. */
const homeRuns = (world: RuleWorld): ScriptRunUnit[] => [
  ...(world.items ?? []).flatMap(({ id, name, scripts = [] }) => scripts.filter(hasCode).map((script): ScriptRunUnit => ({
    home: { kind: 'item', item: { id, name }, where: { kind: 'you' } }, timing: script.timing as RunTiming, code: script.code, itemEvent: 'sample',
  }))),
  ...(world.effects ?? []).flatMap(({ id, name, scripts = [] }) => scripts.filter(hasCode).map((script): ScriptRunUnit => ({
    home: { kind: 'effect', effect: { id, name }, holder: { kind: 'you' } }, timing: script.timing as RunTiming, code: script.code,
  }))),
  ...(world.tools ?? []).flatMap(({ handler }) => (handler.kind === 'script' && handler.code.trim() ? [false, true].map((readOnly): ScriptRunUnit => ({
    home: { kind: 'tool' }, timing: 'before', code: handler.code, args: {}, readOnly,
  })) : [])),
];

describe('the prelude diet over the bundled worlds', () => {
  beforeEach(() => {
    seen.runs.length = 0;
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });
  afterAll(() => vi.restoreAllMocks());

  it.each(worlds.map(([path, world]) => [path.replace(/^.*\//, ''), world.default] as const))(
    'gives every Script of %s the full program’s result', async (_name, world) => {
      await checkScripts(world);
      for (const unit of homeRuns(world)) await benchSnapshotOf(world, unit.timing).run(unit);
      const ran = new Set(seen.runs.map(({ code }) => code));
      expect([...scriptCodes(world)].filter((code) => !ran.has(code))).toEqual([]);
      for (const { code, full, diet } of seen.runs) expect(diet, code).toEqual(full);
    },
  );
});
