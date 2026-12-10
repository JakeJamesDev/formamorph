import { appendFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openRun } from '../harness/runRecord.mjs';
import { loadRun } from './runLoader.mjs';
import { listRuns, readRun } from './runStore.mjs';
import { SAMPLE_HEADER, writeSampleRun } from './sampleRun.mjs';

const GIT = { commit: 'a'.repeat(40), dirty: true, dirtyFiles: ['src/components/game/GamePrompts.ts'] };
/** Counts one token per character over a 10-token baseline, and records every call. */
const fakeEndpoint = () =>
  vi.fn(async (_url: string, init: { body: string }) => {
    const text: string = JSON.parse(init.body).messages[0].content;
    return { ok: true, json: async () => ({ usage: { prompt_tokens: 10 + text.length } }) };
  });
const offline = () => vi.fn(async () => Promise.reject(new Error('offline')));

let root: string;
beforeEach(() => {
  root = mkdtempSync(path.join(os.tmpdir(), 'probe-runs-'));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

/** Loads a run the way the page does: through the server's run store, then the loader. */
async function pageView(id: string, fetchImpl = fakeEndpoint()) {
  const data = await readRun(root, id, { fetchImpl, log: () => {} });
  if (!data) throw new Error(`no run ${id}`);
  return loadRun(data);
}

describe('a run written by the writer', () => {
  it('loads every case, arm, section and metric', async () => {
    const run = writeSampleRun({ root, git: () => GIT });
    const view = await pageView(run.id);
    expect(view.cases.map((c) => c.id)).toEqual(['ferry#1', 'ferry#2', 'ferry#3']);
    expect(view.arms.map((a) => a.id)).toEqual(['A', 'B']);
    const a1 = view.cases[0].arms.A;
    expect(a1.input).toEqual({ action: 'I ask Mira when the ferry leaves.' });
    expect(a1.output).toContain('Mira squints');
    expect(a1.sections.map((s) => s.title)).toEqual(['(preamble)', 'World', 'Characters', 'Rules', 'user message 1']);
    expect(a1.metrics.map((m) => [m.id, m.value])).toEqual([
      ['covered', 1],
      ['missing', 0],
      ['words', 23],
    ]);
  });

  it('round-trips the provenance, including the dirty flag and its files', async () => {
    const run = writeSampleRun({ root, git: () => GIT, now: new Date('2026-12-10T12:00:00.000Z') });
    const { header } = await pageView(run.id);
    expect(header).toMatchObject({ ...GIT, probe: 'sample', date: '2026-12-10T12:00:00.000Z', model: 'default', samplers: SAMPLE_HEADER.samplers });
    expect(Object.keys(header.prompts)).toEqual(['narration A', 'narration B']);
    expect(header.prompts['narration A']).toMatch(/^[0-9a-f]{12}$/);
    expect(header.prompts['narration A']).not.toBe(header.prompts['narration B']);
    const clean = writeSampleRun({ root, git: () => ({ commit: GIT.commit, dirty: false, dirtyFiles: [] }) });
    expect((await pageView(clean.id)).header.dirty).toBe(false);
  });

  it('records the real git commit when the probe passes no git state', async () => {
    const run = writeSampleRun({ root });
    const { header } = await pageView(run.id);
    expect(header.commit).toMatch(/^[0-9a-f]{40}$/);
    expect(header.dirty).toBe(header.dirtyFiles.length > 0);
  });

  it('names two runs started in the same millisecond apart', () => {
    const now = new Date('2026-12-10T12:00:00.000Z');
    const first = writeSampleRun({ root, git: () => GIT, now });
    const second = writeSampleRun({ root, git: () => GIT, now });
    expect(first.id).toBe('sample/2026-12-10T12-00-00-000Z');
    expect(second.id).not.toBe(first.id);
  });

  it('refuses a record for an arm the header does not declare', () => {
    const run = openRun(SAMPLE_HEADER, { root, git: () => GIT });
    expect(() => run.write({ case: 'x', arm: 'C' })).toThrow(/not declared/);
  });
});

describe('a partial run', () => {
  it('keeps the records written before a crash mid-write', async () => {
    const run = openRun(SAMPLE_HEADER, { root, git: () => GIT });
    run.write({ case: 'one', arm: 'A', output: 'first' });
    run.write({ case: 'one', arm: 'B', output: 'second' });
    appendFileSync(path.join(run.dir, 'records.jsonl'), '{"case":"two","arm":"A","outp');
    const view = await pageView(run.id);
    expect(view.cases.map((c) => c.id)).toEqual(['one']);
    expect(view.skipped).toBe(1);
  });

  it('shows the arm a case has when it misses the other', async () => {
    const run = writeSampleRun({ root, git: () => GIT });
    const lone = (await pageView(run.id)).cases.find((c) => c.id === 'ferry#3');
    expect(lone?.arms.A?.output).toContain('At dawn');
    expect(lone?.arms.B).toBeUndefined();
  });
});

describe('request sections', () => {
  it('split a system prompt at its headings and keep other messages whole, losing no text', async () => {
    const run = openRun(SAMPLE_HEADER, { root, git: () => GIT });
    const system = 'Intro line.\n## One\nfirst\n## Two\nsecond ## not a heading\n';
    run.write({ case: 'c', arm: 'A', request: { messages: [{ role: 'system', content: system }, { role: 'user', content: '## stays whole' }, { role: 'assistant', content: [{ type: 'text', text: 'parts' }] }] } });
    const { sections } = (await pageView(run.id)).cases[0].arms.A;
    expect(sections.map((s) => [s.role, s.title])).toEqual([
      ['system', '(preamble)'],
      ['system', 'One'],
      ['system', 'Two'],
      ['user', 'user message 1'],
      ['assistant', 'assistant message 2'],
    ]);
    expect(sections.filter((s) => s.role === 'system').map((s) => s.text).join('')).toBe(system);
    expect(sections[4].text).toBe('parts');
  });
});

describe('metric tooltips', () => {
  it('carry the declared explanation and the good direction', async () => {
    const run = writeSampleRun({ root, git: () => GIT });
    const view = await pageView(run.id);
    const tips = Object.fromEntries(view.cases[0].arms.A.metrics.map((m) => [m.id, m.tip]));
    expect(tips.covered).toBe('Share of the needed characters that the reply names. Higher is better.');
    expect(tips.missing).toBe('Needed characters that the reply never names. Lower is better.');
    expect(tips.words).toBe('Word count of the reply. Neither higher nor lower is better.');
    expect(view.legend.map((l) => l.tip)).toEqual(['The reply names a needed character.', 'A needed character the reply leaves out.']);
  });
});

describe('token counts', () => {
  it('are measured on the first open and come from the cache on the second', async () => {
    const run = writeSampleRun({ root, git: () => GIT });
    const first = fakeEndpoint();
    const view = await pageView(run.id, first);
    expect(first).toHaveBeenCalled();
    const section = view.cases[0].arms.A.sections[1];
    expect(section.tokens).toBe(section.text.length);
    expect(view.cases[0].arms.A.outputTokens).toBe(view.cases[0].arms.A.output.length);

    const second = fakeEndpoint();
    const again = await pageView(run.id, second);
    expect(second).not.toHaveBeenCalled();
    expect(again.cases[0].arms.A.sections[1].tokens).toBe(section.tokens);
  });

  it('show as unknown when the endpoint is unreachable, and the run still opens', async () => {
    const run = writeSampleRun({ root, git: () => GIT });
    const log = vi.fn();
    const data = await readRun(root, run.id, { fetchImpl: offline(), log });
    const view = loadRun(data!);
    expect(view.cases).toHaveLength(3);
    expect(view.cases[0].arms.A.sections[0].tokens).toBeNull();
    expect(view.cases[0].arms.A.requestTokens).toBeNull();
    expect(log).toHaveBeenCalledTimes(1);
    const retry = fakeEndpoint();
    expect((await pageView(run.id, retry)).cases[0].arms.A.sections[0].tokens).not.toBeNull();
    expect(retry).toHaveBeenCalled();
  });

  it('log the texts that fail after the baseline was measured', async () => {
    const run = writeSampleRun({ root, git: () => GIT });
    const fails = vi.fn(async (_url: string, init: { body: string }) => {
      const text: string = JSON.parse(init.body).messages[0].content;
      if (text.includes('Mira')) throw new Error('reset');
      return { ok: true, json: async () => ({ usage: { prompt_tokens: 10 + text.length } }) };
    });
    const log = vi.fn();
    const view = loadRun((await readRun(root, run.id, { fetchImpl: fails, log }))!);
    expect(view.cases[0].arms.A.outputTokens).toBeNull();
    expect(view.cases[0].arms.A.sections[0].tokens).not.toBeNull();
    expect(log).toHaveBeenCalledTimes(1);
  });
});

describe('the run list', () => {
  it('lists runs newest first and refuses an id outside the runs folder', async () => {
    writeSampleRun({ root, git: () => GIT, now: new Date('2026-12-01T00:00:00.000Z') });
    writeSampleRun({ root, git: () => GIT, now: new Date('2026-12-09T00:00:00.000Z') });
    expect(listRuns(root).map((r) => r.date)).toEqual(['2026-12-09T00:00:00.000Z', '2026-12-01T00:00:00.000Z']);
    expect(listRuns(root)[0]).toMatchObject({ probe: 'sample', cases: 3, records: 5, dirty: true });
    expect(await readRun(root, '../sample', { fetchImpl: fakeEndpoint(), log: () => {} })).toBeNull();
  });

  it('skips a run whose header does not parse', async () => {
    writeSampleRun({ root, git: () => GIT });
    mkdirSync(path.join(root, 'sample', 'broken'));
    writeFileSync(path.join(root, 'sample', 'broken', 'run.json'), '{"probe":');
    expect(listRuns(root)).toHaveLength(1);
    expect(await readRun(root, 'sample/broken', { fetchImpl: fakeEndpoint(), log: () => {} })).toBeNull();
  });
});
