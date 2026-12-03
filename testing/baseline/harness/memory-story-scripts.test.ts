import { describe, expect, it } from 'vitest';
import { BLIND_SCRIPTS, graded, hit, loadScript } from './memory-story';

const FLOOR_MARGIN = 5;
/** Replies from a model that lost the fact. An arm without the memory must not score with one. */
const NO_ANSWERS = [
  'The story does not say.', 'It is not mentioned in the story.', 'The story does not explicitly detail that.', 'The story does not yet reveal it.',
  'The story does not contain any information about this.', 'You are not aware of it.', 'You are currently not holding it.', 'That is unknown.',
  'It is still unclear.', 'It remains unresolved.', 'That has yet to be established.', 'Nothing has come of it.', 'It is awaiting your next action.', 'It is pending.',
];

describe.each(BLIND_SCRIPTS)('the %s story script', (name) => {
  const story = loadScript(name);
  const ends = story.checkpoints!.map((c) => c.at);

  it('is long enough, and its checkpoints lie inside it', () => {
    expect(story.steps.length).toBeGreaterThanOrEqual(100);
    expect(story.checkpoints!.at(-1)!.at).toBe(story.steps.length);
    for (const text of [story.world, story.location, story.trait, story.opener, ...story.steps.map((s) => s.action)]) expect(text.trim()).not.toBe('');
    expect(story.entities.length).toBeGreaterThanOrEqual(3);
  });

  it('asks enough questions at each checkpoint, over open, replaced and paired threads', () => {
    expect(new Set(story.checks.map((c) => c.key)).size).toBe(story.checks.length);
    for (const at of ends) {
      const asked = story.checks.filter((c) => c.ask!.includes(at));
      expect(asked.length).toBeGreaterThanOrEqual(12);
      for (const kind of ['open', 'replaced', 'pair-ended', 'pair-open'] as const) expect(asked.filter((c) => c.kind === kind).length).toBeGreaterThanOrEqual(2);
      const pairs = new Set(asked.map((c) => c.pair).filter(Boolean));
      const whole = [...pairs].filter((pair) => ['pair-ended', 'pair-open'].every((kind) => asked.some((c) => c.pair === pair && c.kind === kind)));
      expect(whole.length).toBeGreaterThanOrEqual(2);
    }
  });

  it('spreads its sources, so a third lie past turn 50 at the end', () => {
    const last = story.checks.filter((c) => c.ask!.includes(ends.at(-1)!));
    expect(last.filter((c) => c.source > 50).length).toBeGreaterThanOrEqual(last.length / 3);
    expect(last.filter((c) => c.source <= 30).length).toBeGreaterThanOrEqual(last.length / 3);
  });

  it.each(story.checks.map((c) => [c.key, c] as const))('%s: its patterns take the right answers and no other', (_, check) => {
    expect(check.ask!.length).toBeGreaterThan(0);
    for (const at of check.ask!) {
      expect(ends).toContain(at);
      expect(check.source).toBeLessThanOrEqual(at - FLOOR_MARGIN);
    }
    expect(check.source).toBeGreaterThanOrEqual(1);
    const e = check.examples!;
    expect(e.right.length).toBeGreaterThanOrEqual(3);
    expect(e.wrong.length).toBeGreaterThanOrEqual(3);
    for (const reply of e.right) expect([reply, graded(check, reply)]).toEqual([reply, true]);
    for (const reply of [...e.wrong, ...NO_ANSWERS, check.question]) expect([reply, graded(check, reply)]).toEqual([reply, false]);
    expect(e.summary.length).toBeGreaterThanOrEqual(2);
    for (const summary of e.summary) expect([summary, hit(check.captured, summary)]).toEqual([summary, true]);
    for (const summary of e.notSummary) expect([summary, hit(check.captured, summary)]).toEqual([summary, false]);
  });

  it('grades the wrong twin of a pair as wrong', () => {
    for (const a of story.checks) for (const b of story.checks) {
      if (a.pair && a !== b && a.pair === b.pair) expect([a.key, b.key, graded(a, b.examples!.right[0])]).toEqual([a.key, b.key, false]);
    }
  });

  it('has played cues of both kinds whose step does not give the answer', () => {
    for (const kind of ['recall', 'stale'] as const) expect(story.cues!.filter((c) => c.kind === kind).length).toBeGreaterThanOrEqual(4);
    for (const cue of story.cues!) {
      const check = story.checks.find((c) => c.key === cue.key)!;
      expect([cue.key, !!check]).toEqual([cue.key, true]);
      expect(cue.turn).toBeGreaterThan(check.source + FLOOR_MARGIN);
      expect([cue.key, hit(cue.pattern, story.steps[cue.turn - 1].action)]).toEqual([cue.key, false]);
      for (const text of cue.examples.hit) expect([text, hit(cue.pattern, text)]).toEqual([text, true]);
      for (const text of cue.examples.miss) expect([text, hit(cue.pattern, text)]).toEqual([text, false]);
    }
  });
});

describe('the older script', () => {
  it('rejects a reply that says the story does not tell', () => {
    for (const check of loadScript('facts').checks) expect(graded(check, 'The story does not say.')).toBe(false);
  });
});
