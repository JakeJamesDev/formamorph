import { describe, expect, it } from 'vitest';
import { checkFailureDetails } from '@/lib/testBench/checkFailure';
import { STACK_FRAME_RE, withoutStackFrames } from './stackFrames';

// Reference form: lets a frame's leading whitespace span lines, which makes it quadratic on runs of newlines.
// eslint-disable-next-line regexp/no-super-linear-move -- reference form for the same-matches check
const REFERENCE_FRAME_LINES = /\n\s+at\s.*$/gm;

const failure = (error: unknown) => checkFailureDetails('no-starting-location', 'failed', error);

describe('withoutStackFrames', () => {
  it.each([
    ['a RangeError', new RangeError('boom')],
    ['a SyntaxError from real code', (() => { try { return JSON.parse('{'); } catch (error) { return error; } })()],
    ['an error with a quoted frame in its message', new Error('Stat has no descriptor\n    at notAFrame (world text)')],
  ])('strips the same frames as the reference form from %s', (_kind, error) => {
    const details = failure(error);
    expect(details).toMatch(STACK_FRAME_RE);
    expect(withoutStackFrames(details)).toBe(details.replace(REFERENCE_FRAME_LINES, ''));
    expect(withoutStackFrames(details)).not.toMatch(STACK_FRAME_RE);
  });

  it('keeps a blank line before a frame, where the reference form took it too', () => {
    expect(withoutStackFrames('Error\n\n    at f (a.js:1:1)')).toBe('Error\n');
    expect('Error\n\n    at f (a.js:1:1)'.replace(REFERENCE_FRAME_LINES, '')).toBe('Error');
  });
});
