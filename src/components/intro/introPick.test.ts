// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { INTRO_SEEN_KEY, pickIntro, recordIntro } from './introPick';

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe('which welcome intro plays', () => {
  it('picks either one on a new device', () => {
    const random = vi.spyOn(Math, 'random');
    random.mockReturnValue(0.2);
    expect(pickIntro()).toBe('blobs');
    random.mockReturnValue(0.8);
    expect(pickIntro()).toBe('quill');
  });

  it('then plays the one that did not play last, whatever chance says', () => {
    const random = vi.spyOn(Math, 'random');
    for (const chance of [0.2, 0.8]) {
      random.mockReturnValue(chance);
      recordIntro('quill');
      expect(pickIntro()).toBe('blobs');
      recordIntro('blobs');
      expect(pickIntro()).toBe('quill');
    }
  });

  it('shows the quill first to a player who saw the intro before there were two', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.2);
    localStorage.setItem(INTRO_SEEN_KEY, '1');
    expect(pickIntro()).toBe('quill');
  });

  it('still picks one when the browser blocks storage', () => {
    const blocked = () => { throw new DOMException('blocked', 'SecurityError'); };
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked);
    expect(() => recordIntro('blobs')).not.toThrow();
    expect(['blobs', 'quill']).toContain(pickIntro());
  });
});
