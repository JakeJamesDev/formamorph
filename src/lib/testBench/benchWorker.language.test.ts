import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { build, type Rolldown } from 'vite';
import { beforeAll, describe, expect, it } from 'vitest';
import { i18n } from '@/i18n/instance';
import { STACK_FRAME_RE, withoutStackFrames } from '@/test/stackFrames';
import { TEST_LANGUAGE } from '@/test/testLanguage';
import type { WorldOverview } from '@/types';
import appConfig from '../../../vite.config.js';
import { createBenchPass, type BenchReply } from './benchPass';
import { RULES, TRAIT_GATE_REPORT, type Finding, type RuleWorld } from './rules';
import { createWorldPatcher } from './worldMirror';

// No starting location, so the pass raises one finding whose sentence the test can read.
const world: RuleWorld = {
  worldOverview: { name: 'Sedge Landing', description: '', systemPrompt: 'Narrate the fen.', readme: 'A fen primer.' } as WorldOverview,
  stats: [], locations: [{ id: 'harbor', name: 'Harbor Steps' }], entities: [], traits: [], statUpdates: [],
  dictionaries: [], placeholders: [],
};

const message = (findings: Finding[] | undefined) =>
  findings?.find((f) => f.ruleId === 'no-starting-location')?.message;

/** The Bench worker's dev bundle, run in a scope with no document: `ask` posts one message and awaits its reply. */
let ask: (uiLanguage: string, asked?: RuleWorld, skip?: string[]) => Promise<BenchReply>;
/** Each request's progress values, in the order the worker posted them. */
const progress = new Map<string, unknown[]>();

beforeAll(async () => {
  const entry = fileURLToPath(new URL('./benchWorker.ts', import.meta.url));
  const result = await build({
    configFile: false,
    logLevel: 'silent',
    // A dev build, so the generated test language is there to switch to.
    define: { ...appConfig.define, 'import.meta.env.DEV': 'true', 'process.env.NODE_ENV': '"development"' },
    resolve: appConfig.resolve,
    build: { write: false, minify: false, lib: { entry, formats: ['iife'], name: 'worker' } },
  });
  const output = (Array.isArray(result) ? result[0] : result) as Rolldown.RolldownOutput;
  const pending = new Map<string, (reply: BenchReply) => void>();
  let onMessage: (event: { data: unknown }) => void = () => {};
  const self = {
    addEventListener: (_type: string, fn: typeof onMessage) => { onMessage = fn; },
    // Phase progress comes before the answer; only the answer settles a request.
    postMessage: ({ type, id, result: reply, progress: step }: { type: string; id: string; result: BenchReply; progress?: unknown }) => {
      if (type === 'progress') progress.set(id, [...(progress.get(id) ?? []), step]);
      else pending.get(id)?.(reply);
    },
  };
  runInNewContext(output.output[0].code, {
    self, console, TextEncoder, TextDecoder, URL, setTimeout, clearTimeout, queueMicrotask, structuredClone, Intl, performance,
  });
  const patcher = createWorldPatcher();
  let next = 0;
  ask = (uiLanguage, asked = world, skip) => new Promise((resolve) => {
    const id = String(next += 1);
    pending.set(id, resolve);
    onMessage({ data: { id, patch: patcher.patch(asked), formatLocale: 'en-US', uiLanguage, skip } });
  });
}, 60_000);

describe('the Bench worker', () => {
  it('reports each phase before it runs, and skips the rules it is told to', async () => {
    const skipped = RULES[1].id;
    // The gate report runs as its own check just before the first rule that reads it.
    const firstGateRule = RULES.find((rule) => rule.reads === TRAIT_GATE_REPORT);
    const before = new Set(progress.keys());
    const reply = await ask('en', world, [skipped]);
    const [id] = [...progress.keys()].filter((key) => !before.has(key));
    const phases = progress.get(id)!;
    const reportPhase = `rule:${TRAIT_GATE_REPORT.id}`;
    expect(phases.filter((phase) => phase !== reportPhase)).toEqual([
      'received', 'received',
      ...RULES.filter((rule) => rule.id !== skipped).map((rule) => `rule:${rule.id}`),
      'bytes',
    ]);
    expect(phases[phases.indexOf(reportPhase) + 1]).toBe(`rule:${firstGateRule!.id}`);
    expect(reply.findings?.find((f) => f.failedRuleId === skipped)?.failureKind).toBe('timed-out');
  });

  it('words its findings in the UI Language the page sends', async () => {
    const english = message((await ask('en')).findings);
    expect(english).toBe('No location is a starting location, so a new game picks any location at random');

    const generated = message((await ask(TEST_LANGUAGE)).findings);
    await i18n.changeLanguage(TEST_LANGUAGE);
    expect(generated).toBe(i18n.t(($) => $.editor.bench.rules.noStartingLocation.message));
    expect(generated).not.toBe(english);
  });

  it('answers in English, never in keys, for a language it has no catalog for', async () => {
    await ask(TEST_LANGUAGE);
    expect(message((await ask('xx')).findings)).toBe('No location is a starting location, so a new game picks any location at random');
  });

  it('gives the same failure finding for a rule that throws as the in-thread pass', async () => {
    const throwing = { ...world, worldOverview: { ...world.worldOverview, name: '__benchThrow:no-starting-location' } };
    // Frames name the thread that ran the pass, so only they may differ.
    const shape = (findings: Finding[] | undefined) => (findings ?? [])
      .map(({ details, ...rest }) => ({ ...rest, details: details && withoutStackFrames(details) }));

    const inWorker = (await ask('en', throwing)).findings;
    const inThread = createBenchPass()(throwing).findings;

    expect(inWorker?.find((f) => f.failedRuleId === 'no-starting-location')?.details).toMatch(STACK_FRAME_RE);
    expect(message(inWorker)).toBeUndefined();
    expect(shape(inWorker)).toEqual(shape(inThread));
  });
});
