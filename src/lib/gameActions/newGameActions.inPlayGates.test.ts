import { describe, expect, it, vi } from 'vitest';
import { cellarStart } from '@/test/inPlayFixture';
import { forceOff } from '@/test/inPlayOverride';
import { newGameHost } from '@/test/newGameStart/harness';

vi.mock('@/lib/inPlayGates', async (original) => (await import('@/test/inPlayOverride')).withForcedOff(original));

const startedIn = () => {
  const host = newGameHost(cellarStart);
  host.newGame.start({});
  return host.playStore.get('currentLocation')?.id;
};

describe('the new-game start pick', () => {
  it('never starts in a location the resolver turns off', () => {
    forceOff({ locations: ['cellar'] });
    expect(startedIn()).toBe('harbor');
  });

  it('starts there while it is on', () => {
    expect(startedIn()).toBe('cellar');
  });
});
