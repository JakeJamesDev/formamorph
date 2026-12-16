import { describe, expect, it } from 'vitest';
import { latestPort } from './latestPort';

describe('a latest port', () => {
  it('calls the member the ref holds at each call, not at creation', () => {
    const ref: { current: { say: () => string } | null } = { current: { say: () => 'first' } };
    const port = latestPort(ref);
    expect(port.say()).toBe('first');
    ref.current = { say: () => 'second' };
    expect(port.say()).toBe('second');
    expect('say' in port).toBe(true);
  });

  it('throws when read before the ref holds a port', () => {
    const port = latestPort<{ say: () => string }>({ current: null });
    expect(() => port.say).toThrow('before its first render');
    expect('say' in port).toBe(false);
  });
});
