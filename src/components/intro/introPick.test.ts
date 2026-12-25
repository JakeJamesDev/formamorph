// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { pickIntro, recordIntro } from './introPick';

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe('which welcome intro plays', () => {
  it('picks either one on a new device', () => {
    const random = vi.spyOn(Math, 'random');
    random.mockReturnValue(0.2);
    expect(pickIntro()).toBe('shapeshifter');
    random.mockReturnValue(0.8);
    expect(pickIntro()).toBe('quill');
  });

  it('then plays the one that did not play last, whatever chance says', () => {
    const random = vi.spyOn(Math, 'random');
    for (const chance of [0.2, 0.8]) {
      random.mockReturnValue(chance);
      recordIntro('quill');
      expect(pickIntro()).toBe('shapeshifter');
      recordIntro('shapeshifter');
      expect(pickIntro()).toBe('quill');
    }
  });

  it('picks either one after the blobs stood in', () => {
    const random = vi.spyOn(Math, 'random');
    recordIntro('blobs');
    random.mockReturnValue(0.2);
    expect(pickIntro()).toBe('shapeshifter');
    random.mockReturnValue(0.8);
    expect(pickIntro()).toBe('quill');
  });

  it('still picks one when the browser blocks storage', () => {
    const blocked = () => { throw new DOMException('blocked', 'SecurityError'); };
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked);
    expect(() => recordIntro('quill')).not.toThrow();
    expect(['shapeshifter', 'quill']).toContain(pickIntro());
  });
});
