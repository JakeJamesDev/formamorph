import { describe, expect, it } from 'vitest';
import { checkLongScript, KEEP_RATE, LONG_SCRIPTS, loadLongScript, type LongScript, type Verdicts } from './memory-long';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const clone = (s: LongScript): LongScript => JSON.parse(JSON.stringify(s)) as LongScript;
const problemsOf = (s: LongScript) => checkLongScript(s).join('\n');

describe.each(LONG_SCRIPTS)('the %s long story', (name) => {
  const story = loadLongScript(name);

  it('holds every bar of the probe plan', () => {
    expect(checkLongScript(story)).toEqual([]);
  });

  it('has an opener note and a different cast from the other stories', () => {
    expect(story.openerSummary.trim()).not.toBe('');
    const mine = new Set(story.entities.map((e) => e.name));
    for (const other of LONG_SCRIPTS.filter((n) => n !== name)) {
      expect(loadLongScript(other).entities.filter((e) => mine.has(e.name))).toEqual([]);
    }
  });

  it('has real verdicts that reach B3 at checkpoint 260 and B4 at 480, at a keep rate inside production\'s range', () => {
    const v = JSON.parse(readFileSync(path.resolve('testing/baseline/harness', `memory-long-${name}.verdicts.json`), 'utf8')) as Verdicts;
    expect(v.malformed).toBe(0);
    expect([v.snapshots['260'].band, v.snapshots['480'].band]).toEqual(['B3', 'B4']);
    for (const at of ['260', '480']) {
      const snap = v.snapshots[at];
      expect(snap.kept / snap.seen).toBeGreaterThanOrEqual(KEEP_RATE.low);
      expect(snap.kept / snap.seen).toBeLessThanOrEqual(KEEP_RATE.high);
      expect(snap.seen - snap.kept).toBe(snap.letGo.length);
    }
  });
});

describe('the checker', () => {
  const base = loadLongScript(LONG_SCRIPTS[0]);

  it('refuses a story that is too short', () => {
    const s = clone(base);
    s.steps.pop();
    expect(problemsOf(s)).toContain('steps, want 480');
  });

  it('refuses a note that is empty or too long', () => {
    const s = clone(base);
    s.steps[10].summary = '';
    s.steps[11].summary = 'x'.repeat(301);
    expect(problemsOf(s)).toContain('step 11 has no summary');
    expect(problemsOf(s)).toContain('step 12: summary over 300 characters');
  });

  it('refuses a right answer its pattern rejects, and a wrong one it accepts', () => {
    const s = clone(base);
    s.checks[0].examples!.right.push('zzzzzz');
    s.checks[1].examples!.wrong.push(s.checks[1].examples!.right[0]);
    expect(problemsOf(s)).toContain(`${s.checks[0].key}: right answer not accepted: zzzzzz`);
    expect(problemsOf(s)).toContain(`${s.checks[1].key}: wrong answer accepted`);
  });

  it('refuses a fact whose pattern misses its own note', () => {
    const s = clone(base);
    s.steps[s.checks[2].source - 1].summary = 'You wait for the rain to ease off a little.';
    expect(problemsOf(s)).toContain(`${s.checks[2].key}: captured pattern misses turn ${s.checks[2].source}'s summary`);
  });

  it('refuses a source too near a checkpoint, and a cue outside the played stretch', () => {
    const s = clone(base);
    s.checks[3].source = 255;
    s.cues[0].turn = 100;
    expect(problemsOf(s)).toContain(`${s.checks[3].key}: source 255 too close`);
    expect(problemsOf(s)).toContain(`cue ${s.cues[0].key}: turn 100 is outside both played stretches`);
  });

  it('refuses a story whose pairs lose their twin', () => {
    const s = clone(base);
    s.checks = s.checks.filter((c) => c.kind !== 'pair-ended');
    expect(problemsOf(s)).toContain('its pair has no twin');
  });
});
