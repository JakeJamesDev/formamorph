import { execFileSync } from 'node:child_process';
import { appendFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openRun } from '../harness/runRecord.mjs';
import { exportRun } from './exportRun.mjs';
import { loadRun, packRun, segments, SORTS, sortAvailable, sortCases, unpackRun, visibleCases } from './runLoader.mjs';
import { fillTokens, listRuns, readRun, runFiles, starCase } from './runStore.mjs';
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
    expect(view.legend.map((l) => l.tip)).toEqual([
      'The reply names a needed character.',
      'The reply refers to a needed character by role, not name.',
      'A needed character the reply leaves out; marked where the prompt names them.',
    ]);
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

  it('say how many texts are unmeasured until a fill saves them', async () => {
    const run = writeSampleRun({ root, git: () => GIT });
    const before = runFiles(root, run.id)!;
    expect(before.unmeasured).toBeGreaterThan(0);
    expect(loadRun(before).cases[0].arms.A.sections[0].tokens).toBeNull();
    await fillTokens(root, run.id, { fetchImpl: fakeEndpoint(), log: () => {} });
    expect(runFiles(root, run.id)!.unmeasured).toBe(0);
  });

  it('are measured once when a run is reopened during the fill', async () => {
    const run = writeSampleRun({ root, git: () => GIT });
    const first = fakeEndpoint();
    const second = fakeEndpoint();
    const fills = [fillTokens(root, run.id, { fetchImpl: first, log: () => {} }), fillTokens(root, run.id, { fetchImpl: second, log: () => {} })];
    const [a, b] = await Promise.all(fills);
    expect(second).not.toHaveBeenCalled();
    expect(b).toEqual(a);
  });

  it('make one call when the endpoint is down and the baseline is cached', async () => {
    const run = writeSampleRun({ root, git: () => GIT });
    const fails = vi.fn(async (_url: string, init: { body: string }) => {
      const text: string = JSON.parse(init.body).messages[0].content;
      if (text.includes('Mira')) throw new Error('reset');
      return { ok: true, json: async () => ({ usage: { prompt_tokens: 10 + text.length } }) };
    });
    await readRun(root, run.id, { fetchImpl: fails, log: () => {} });
    const down = offline();
    const log = vi.fn();
    const view = loadRun((await readRun(root, run.id, { fetchImpl: down, log }))!);
    expect(down).toHaveBeenCalledTimes(1);
    expect(view.cases[0].arms.A.outputTokens).toBeNull();
    expect(view.cases[0].arms.A.sections[0].tokens).not.toBeNull();
    expect(log).toHaveBeenCalledTimes(1);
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

type Mark = { start: number; end: number; kind: string };
type Section = { title: string; text: string; changed: boolean; diff: Mark[]; evidence: { start: number; end: number; label: string; tone: string }[] };
/** The words a section's diff marks, with their kind. */
const marks = (s: Section) => s.diff.map((d) => [d.kind, s.text.slice(d.start, d.end)]);
const section = (sections: Section[], title: string) => sections.find((s) => s.title === title)!;

describe('the word diff', () => {
  it('marks removed words in the control and inserted words in the other arm', async () => {
    const run = writeSampleRun({ root, git: () => GIT });
    const { A, B } = (await pageView(run.id)).cases[0].arms;
    expect(marks(section(A.sections, 'Rules'))).toEqual([
      ['del', 'two'],
      ['del', 'paragraphs.'],
    ]);
    expect(marks(section(B.sections, 'Rules'))).toEqual([
      ['ins', 'one'],
      ['ins', 'paragraph.'],
    ]);
    expect(section(A.sections, 'Rules').changed).toBe(true);
  });

  it('reports no change for a section both arms share', async () => {
    const run = writeSampleRun({ root, git: () => GIT });
    const { A, B } = (await pageView(run.id)).cases[0].arms;
    for (const title of ['(preamble)', 'World', 'Characters', 'user message 1']) {
      expect(section(A.sections, title)).toMatchObject({ changed: false, diff: [] });
      expect(section(B.sections, title)).toMatchObject({ changed: false, diff: [] });
    }
  });

  it('marks a section that only one arm has as wholly inserted or removed', async () => {
    const run = openRun(SAMPLE_HEADER, { root, git: () => GIT });
    const system = (extra: string) => ({ messages: [{ role: 'system', content: `Intro.\n## Shared\nsame\n${extra}` }] });
    run.write({ case: 'c', arm: 'A', request: system('## Old\ngone\n') });
    run.write({ case: 'c', arm: 'B', request: system('## New\nadded\n') });
    const { A, B } = (await pageView(run.id)).cases[0].arms;
    expect(marks(section(A.sections, 'Old'))).toEqual([['del', '## Old\ngone\n']]);
    expect(marks(section(B.sections, 'New'))).toEqual([['ins', '## New\nadded\n']]);
    expect(section(A.sections, 'Shared').changed).toBe(false);
  });

  it('pairs a repeated heading with its own occurrence', async () => {
    const run = openRun(SAMPLE_HEADER, { root, git: () => GIT });
    const system = (second: string) => ({ messages: [{ role: 'system', content: `## Note\nsame\n## Note\n${second}\n` }] });
    run.write({ case: 'c', arm: 'A', request: system('old') });
    run.write({ case: 'c', arm: 'B', request: system('new') });
    const { A, B } = (await pageView(run.id)).cases[0].arms;
    expect(A.sections.map((s: Section) => [s.title, marks(s)])).toEqual([
      ['Note', []],
      ['Note', [['del', 'old']]],
    ]);
    expect(B.sections.map((s: Section) => marks(s))).toEqual([[], [['ins', 'new']]]);
  });

  it('merges what every other arm removes into the control, and falls back to the first arm a case has', async () => {
    const header = { ...SAMPLE_HEADER, arms: [...SAMPLE_HEADER.arms, { id: 'C', description: 'Third arm' }] };
    const run = openRun(header, { root, git: () => GIT });
    const user = (content: string) => ({ messages: [{ role: 'user', content }] });
    run.write({ case: 'three', arm: 'A', request: user('red green blue') });
    run.write({ case: 'three', arm: 'B', request: user('red blue') });
    run.write({ case: 'three', arm: 'C', request: user('red green') });
    run.write({ case: 'noControl', arm: 'B', request: user('one two') });
    run.write({ case: 'noControl', arm: 'C', request: user('one three') });
    const [three, noControl] = (await pageView(run.id)).cases;
    expect(marks(three.arms.A.sections[0])).toEqual([['del', 'green blue']]);
    expect(three.arms.B.sections[0].changed).toBe(false);
    expect(marks(noControl.arms.B.sections[0])).toEqual([['del', 'two']]);
    expect(marks(noControl.arms.C.sections[0])).toEqual([['ins', 'three']]);
  });

  it('marks the whole changed middle when a word match would be too large', async () => {
    const run = openRun(SAMPLE_HEADER, { root, git: () => GIT });
    const words = (tag: string) => Array.from({ length: 1100 }, (_, i) => `${tag}${i} shared`).join(' ');
    run.write({ case: 'big', arm: 'A', request: { messages: [{ role: 'user', content: `start ${words('a')} end` }] } });
    run.write({ case: 'big', arm: 'B', request: { messages: [{ role: 'user', content: `start ${words('b')} end` }] } });
    const { A, B } = (await pageView(run.id)).cases[0].arms;
    expect(A.sections[0].diff).toHaveLength(1);
    expect(B.sections[0].diff).toEqual([{ start: 'start '.length, end: B.sections[0].text.length - ' shared end'.length, kind: 'ins' }]);
  });

  it('leaves a case with one arm unmarked', async () => {
    const run = writeSampleRun({ root, git: () => GIT });
    const lone = (await pageView(run.id)).cases.find((c) => c.id === 'ferry#3')!;
    expect(lone.arms.A.sections.every((s: Section) => !s.changed)).toBe(true);
  });
});

/** The text each evidence label covers in a section or output, read back through the page's segments. */
const covered = (text: string, evidence: Section['evidence'], diff: Mark[] = []) =>
  segments(text, diff, evidence)
    .filter((seg: { evidence: unknown[] }) => seg.evidence.length)
    .map((seg: { text: string; evidence: { label: string }[] }) => [seg.evidence.map((e) => e.label).join('+'), seg.text]);

describe('evidence', () => {
  it('lands on the output text by offset, including a role-word match', async () => {
    const run = writeSampleRun({ root, git: () => GIT });
    const view = await pageView(run.id);
    const a1 = view.cases[0].arms.A;
    expect(covered(a1.output, a1.outputEvidence)).toEqual([
      ['named', 'Mira'],
      ['named', 'Old Tam'],
    ]);
    const b2 = view.cases[1].arms.B;
    expect(covered(b2.output, b2.outputEvidence)).toEqual([['role', 'old lamp seller']]);
    expect(b2.outputEvidence[0]).toMatchObject({ tone: 'good', note: 'Role words for Old Tam.' });
  });

  it('lands on the request section its message offset falls in', async () => {
    const run = writeSampleRun({ root, git: () => GIT });
    const b1 = (await pageView(run.id)).cases[0].arms.B;
    const characters = section(b1.sections, 'Characters');
    expect(covered(characters.text, characters.evidence)).toEqual([['absent', 'Old Tam']]);
    expect(characters.evidence[0].tone).toBe('bad');
    expect(b1.sections.filter((s: Section) => s.evidence.length)).toHaveLength(1);
  });

  it('splits a span across sections, lists overlapping labels, and keeps bad offsets out', async () => {
    const run = openRun(SAMPLE_HEADER, { root, git: () => GIT });
    const system = 'Intro.\n## One\nalpha beta\n## Two\ngamma\n';
    const cross = system.indexOf('beta');
    run.write({
      case: 'c',
      arm: 'A',
      request: { messages: [{ role: 'system', content: system }, { role: 'user', content: 'hello there' }] },
      output: 'Mira and Tam',
      evidence: [
        { target: 'request', message: 0, start: cross, end: system.indexOf('gamma') + 5, label: 'named' },
        { target: 'request', message: 1, start: 0, end: 5, label: 'unlisted' },
        { target: 'output', start: 0, end: 8, label: 'named' },
        { target: 'output', start: 5, end: 12, label: 'role' },
        { target: 'output', start: 10, end: 99, label: 'named' },
        { target: 'request', message: 7, start: 0, end: 1, label: 'named' },
      ],
    });
    const a = (await pageView(run.id)).cases[0].arms.A;
    expect(covered(section(a.sections, 'One').text, section(a.sections, 'One').evidence)).toEqual([['named', 'beta\n']]);
    expect(covered(section(a.sections, 'Two').text, section(a.sections, 'Two').evidence)).toEqual([['named', '## Two\ngamma']]);
    const user = section(a.sections, 'user message 1');
    expect(covered(user.text, user.evidence)).toEqual([['unlisted', 'hello']]);
    expect(user.evidence[0].tone).toBe('neutral');
    expect(covered(a.output, a.outputEvidence)).toEqual([
      ['named', 'Mira '],
      ['named+role', 'and'],
      ['role', ' Tam'],
    ]);
    expect(a.unplacedEvidence).toHaveLength(2);
  });
});

const SORT_HEADER = {
  ...SAMPLE_HEADER,
  metrics: [{ id: 'score', label: 'Score', explain: 'Test score.', better: 'higher', primary: true }],
};
/** A run whose cases rank differently under every sort and direction; `lone` has one arm and `blank` a null value. */
async function sortView(better: string) {
  const run = openRun({ ...SORT_HEADER, metrics: [{ ...SORT_HEADER.metrics[0], better }] }, { root, git: () => GIT });
  const values: Record<string, [number | null, number | null]> = { lone: [0.95, null], c1: [0.9, 0.6], blank: [0.2, null], c2: [0.5, 0.1], c3: [0.3, 0.3] };
  for (const [id, [a, b]] of Object.entries(values)) {
    run.write({ case: id, arm: 'A', metrics: { score: a } });
    if (id !== 'lone') run.write({ case: id, arm: 'B', metrics: { score: b } });
  }
  return pageView(run.id);
}
const order = (view: Awaited<ReturnType<typeof pageView>>, by: string) => sortCases(view, by).map((c: { id: string }) => c.id);

describe('sorts on the primary metric', () => {
  it('put the widest gap between arms first, whatever the direction', async () => {
    expect(order(await sortView('higher'), 'gap')).toEqual(['c2', 'c1', 'c3', 'lone', 'blank']);
    expect(order(await sortView('lower'), 'gap')).toEqual(['c2', 'c1', 'c3', 'lone', 'blank']);
  });

  it('rank worst first by the worst arm in the good direction', async () => {
    expect(order(await sortView('higher'), 'worst')).toEqual(['c2', 'c3', 'c1', 'lone', 'blank']);
    expect(order(await sortView('lower'), 'worst')).toEqual(['c1', 'c2', 'c3', 'lone', 'blank']);
  });

  it('rank best first by the best arm in the good direction', async () => {
    expect(order(await sortView('higher'), 'best')).toEqual(['c1', 'c2', 'c3', 'lone', 'blank']);
    expect(order(await sortView('lower'), 'best')).toEqual(['c2', 'c3', 'c1', 'lone', 'blank']);
  });

  it('ignore a declared arm that no case recorded', async () => {
    const header = { ...SORT_HEADER, arms: [...SORT_HEADER.arms, { id: 'C', description: 'Never run' }] };
    const run = openRun(header, { root, git: () => GIT });
    for (const [id, a, b] of [['small', 0.5, 0.4], ['wide', 0.9, 0.1]] as const) {
      run.write({ case: id, arm: 'A', metrics: { score: a } });
      run.write({ case: id, arm: 'B', metrics: { score: b } });
    }
    expect(order(await pageView(run.id), 'gap')).toEqual(['wide', 'small']);
  });

  it('keep record order by case, and turn worst and best off when no direction is better', async () => {
    const view = await sortView('none');
    expect(order(view, 'case')).toEqual(['lone', 'c1', 'blank', 'c2', 'c3']);
    expect(sortAvailable(view, 'worst')).toBe(false);
    expect(sortAvailable(view, 'best')).toBe(false);
    expect(sortAvailable(view, 'gap')).toBe(true);
    expect(order(view, 'worst')).toEqual(['lone', 'c1', 'blank', 'c2', 'c3']);
  });
});

describe('stars', () => {
  const runFiles = (dir: string) => readdirSync(dir).filter((f) => f !== 'stars.json' && f !== 'tokens.json').map((f) => [f, readFileSync(path.join(dir, f), 'utf8')]);

  it('mark every arm for a star with no arm, and only its arm for a star with one', async () => {
    const run = writeSampleRun({ root, git: () => GIT });
    starCase(root, run.id, { case: 'ferry#1', note: 'B drops Old Tam.' });
    starCase(root, run.id, { case: 'ferry#2', arm: 'B', note: 'Role words, not the name.' });
    const view = await pageView(run.id);
    const [c1, c2, c3] = view.cases;
    expect([c1.arms.A.starred, c1.arms.B.starred]).toEqual([true, true]);
    expect([c2.arms.A.starred, c2.arms.B.starred]).toEqual([false, true]);
    expect(c3.arms.A.starred).toBe(false);
    expect(c1.stars).toEqual([{ arm: null, note: 'B drops Old Tam.' }]);
    expect(c2.stars).toEqual([{ arm: 'B', note: 'Role words, not the name.' }]);
  });

  it('filter to every starred case, an arm-only star included, under every sort', async () => {
    const run = writeSampleRun({ root, git: () => GIT });
    starCase(root, run.id, { case: 'ferry#2', arm: 'B', note: 'only B' });
    starCase(root, run.id, { case: 'ferry#3', note: 'lone arm' });
    const view = await pageView(run.id);
    for (const sort of SORTS) {
      expect(visibleCases(view, { sort, starredOnly: true }).map((c) => c.id).sort()).toEqual(['ferry#2', 'ferry#3']);
      expect(visibleCases(view, { sort }).map((c) => c.id)).toEqual(sortCases(view, sort).map((c) => c.id));
    }
  });

  it('leave the run header and records untouched', async () => {
    const run = writeSampleRun({ root, git: () => GIT });
    const before = runFiles(run.dir);
    starCase(root, run.id, { case: 'ferry#1', note: 'look here' });
    starCase(root, run.id, { case: 'ferry#1', arm: 'A', note: 'and here' });
    expect(runFiles(run.dir)).toEqual(before);
    expect(JSON.parse(readFileSync(path.join(run.dir, 'stars.json'), 'utf8'))).toHaveLength(2);
  });

  it('refuse an unknown case or arm, and a star without a reason', () => {
    const run = writeSampleRun({ root, git: () => GIT });
    expect(() => starCase(root, run.id, { case: 'nope', note: 'x' })).toThrow(/no case nope/);
    expect(() => starCase(root, run.id, { case: 'ferry#1', arm: 'C', note: 'x' })).toThrow(/no arm C/);
    expect(() => starCase(root, run.id, { case: 'ferry#1', note: ' ' })).toThrow(/needs a note/);
    expect(() => starCase(root, '../x', { case: 'ferry#1', note: 'x' })).toThrow(/No run/);
  });

  it('count a hand-written star whose case or arm the run lacks as unplaced', async () => {
    const run = writeSampleRun({ root, git: () => GIT });
    writeFileSync(path.join(run.dir, 'stars.json'), JSON.stringify([{ case: 'gone', note: 'x' }, { case: 'ferry#1', arm: 'Z', note: 'y' }, { case: 'ferry#1', note: 'z' }]));
    const view = await pageView(run.id);
    expect(view.unplacedStars).toHaveLength(2);
    expect(view.cases[0].stars).toEqual([{ arm: null, note: 'z' }]);
  });
});

describe('the export', () => {
  it('shows the same cases, metrics, sections and stars as the served run', async () => {
    const run = writeSampleRun({ root, git: () => GIT });
    starCase(root, run.id, { case: 'ferry#2', arm: 'B', note: 'only B' });
    const data = await readRun(root, run.id, { fetchImpl: fakeEndpoint(), log: () => {} });
    if (!data) throw new Error('no run');
    const exported = loadRun(unpackRun(JSON.parse(JSON.stringify(packRun(data)))));
    expect(exported).toEqual(loadRun(data));
    expect(exported.cases[1].stars).toEqual([{ arm: 'B', note: 'only B' }]);
  });

  it('stores each repeated request text once, so it holds less request text than the records', async () => {
    const run = writeSampleRun({ root, git: () => GIT });
    const data = await readRun(root, run.id, { fetchImpl: fakeEndpoint(), log: () => {} });
    if (!data) throw new Error('no run');
    const records = data.records.trim().split('\n').map((line: string) => JSON.parse(line));
    const requestText = records.reduce((n: number, r: { request: { messages: { content: string }[] } }) => n + r.request.messages.reduce((m, msg) => m + msg.content.length, 0), 0);
    const packed = packRun(data);
    const requestIds = new Set(packed.records.flatMap((r: { request: { messages: { content: number[] }[] } }) => r.request.messages.flatMap((m) => m.content)));
    const stored = [...requestIds].reduce((n, i) => n + packed.texts[i].length, 0);
    expect(stored).toBeLessThan(requestText / 2);
    const html = readFileSync(await exportRun(root, run.id, { fetchImpl: fakeEndpoint(), log: () => {} }), 'utf8');
    expect(html.split('A river town on stilts').length - 1).toBe(1);
  });

  it('writes one HTML file with no external script or style', async () => {
    const run = writeSampleRun({ root, git: () => GIT });
    const out = path.join(root, 'out.html');
    expect(await exportRun(root, run.id, { out, fetchImpl: offline(), log: () => {} })).toBe(out);
    const html = readFileSync(out, 'utf8');
    expect(html).not.toMatch(/<script[^>]*\ssrc=|<link[^>]*stylesheet|\bimport\s*\{/);
    expect(html).toContain('window.PROBE_EXPORT');
  });

  it('inlines a page script that parses as one module', async () => {
    const run = writeSampleRun({ root, git: () => GIT });
    const html = readFileSync(await exportRun(root, run.id, { fetchImpl: offline(), log: () => {} }), 'utf8');
    const script = html.match(/<script type="module">\n([\s\S]*)<\/script>/)?.[1];
    if (!script) throw new Error('no module script');
    const file = path.join(root, 'inline.mjs');
    writeFileSync(file, script);
    expect(() => execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' })).not.toThrow();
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
