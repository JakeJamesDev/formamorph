// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { INTRO_KINDS, pickIntro, recordIntro } from './introPick';

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

/** Each kind that chance can pick. */
const drawn = () => {
  const random = vi.spyOn(Math, 'random');
  return [0, 0.5, 0.99].map((chance) => { random.mockReturnValue(chance); return pickIntro(); });
};

describe('which welcome intro plays', () => {
  it('picks any one on a new device', () => {
    expect(drawn()).toEqual([...INTRO_KINDS]);
  });

  it('then plays them in turn, whatever chance says', () => {
    for (const first of INTRO_KINDS) {
      const seen: string[] = [first];
      recordIntro(first);
      for (let i = 1; i < INTRO_KINDS.length; i++) {
        const [next, ...same] = drawn();
        expect(same).toEqual([next, next]);
        recordIntro(next);
        seen.push(next);
      }
      expect(seen.toSorted()).toEqual([...INTRO_KINDS].toSorted());
      expect(pickIntro()).toBe(first);
    }
  });

  it('picks any one after the blobs stood in', () => {
    recordIntro('blobs');
    expect(drawn()).toEqual([...INTRO_KINDS]);
  });

  it('still picks one when the browser blocks storage', () => {
    const blocked = () => { throw new DOMException('blocked', 'SecurityError'); };
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked);
    expect(() => recordIntro('quill')).not.toThrow();
    expect(INTRO_KINDS).toContain(pickIntro());
  });
});
