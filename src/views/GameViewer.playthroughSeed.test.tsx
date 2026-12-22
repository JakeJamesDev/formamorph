import { cleanup, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { harborWorld, renderGameViewer } from '@/test/gameViewer';
import { useTestGameplay, type TestGameplay } from '@/test/testGameplay';

/** A new game makes its own Playthrough Seed. */

vi.hoisted(() => { vi.stubEnv('VITE_DEFAULT_ENDPOINT', ''); });
vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));

let play: TestGameplay | null = null;
function Probe() {
  play = useTestGameplay();
  return null;
}

beforeEach(() => { localStorage.clear(); });

async function newGame() {
  renderGameViewer(harborWorld(), { inGameplay: <Probe /> });
  await screen.findByPlaceholderText(/Type your action/);
  const { playthroughSeed, skillCooldowns } = play!;
  cleanup();
  return { playthroughSeed, skillCooldowns };
}

describe('a new game', () => {
  it('starts with a seed of its own and no cooldown', async () => {
    const first = await newGame();
    const second = await newGame();
    expect(first).toEqual({ playthroughSeed: expect.stringMatching(/\S/), skillCooldowns: {} });
    expect(second.playthroughSeed).toMatch(/\S/);
    expect(second.playthroughSeed).not.toBe(first.playthroughSeed);
  });
});
