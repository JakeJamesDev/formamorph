import { screen, waitFor, fireEvent } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { harborWorld, renderGameViewer } from '@/test/gameViewer';
import { playTurn, resetMoveTurnStorage, stubMoveEndpoint } from '@/test/moveTurns';

import { migrateEntityRoutine } from '@/lib/version';
import type { Entity, GameLocation, World } from '@/types';
import { useTestGameplay, type TestGameplay } from '@/test/testGameplay';

/** Whom the Choices request lists, and where it says they are, on a turn that moved the player. */

vi.hoisted(() => { vi.stubEnv('VITE_DEFAULT_ENDPOINT', ''); });
vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('react-toastify', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn(), warn: vi.fn(), dismiss: vi.fn(), isActive: vi.fn() }),
  ToastContainer: () => null,
}));

const entity = (id: string, name: string, locations: string[]): Entity =>
  migrateEntityRoutine({ id, name, locations, aiDescription: `${name} waits.` } as unknown as Entity);

// Asha follows the player. Dain stays at the Village and Cora in the Hut; no one has a relationship.
const world = {
  ...harborWorld({ entities: [entity('asha', 'Asha', ['village']), entity('dain', 'Dain', ['village']), entity('cora', 'Cora', ['hut']), entity('bex', 'Bex', ['village'])] }),
  locations: [{ id: 'village', name: 'Village', isStarting: true }, { id: 'hut', name: 'Hut', parentId: 'village' }] as unknown as GameLocation[],
  scripts: [{ id: 'after', timing: 'after', code: 'if (turn.number === 1) entities.Asha.follow();' }],
} as unknown as World;

let play: TestGameplay;
function Probe() {
  play = useTestGameplay();
  return null;
}

beforeEach(resetMoveTurnStorage);

/** Each listed entity's name and presence line. */
const peopleIn = (system: string) =>
  [...system.matchAll(/^- \*\*(.+?)\*\*(?:(?!\n- \*\*)[^])*?\n {2}- \*\*presence:\*\* (.+)$/gm)].map((m) => `${m[1]}: ${m[2]}`);

it('lists who came along and who the new passage names, at their place, on the turn and on its re-roll', async () => {
  renderGameViewer(world, { inGameplay: <Probe /> });
  await screen.findByPlaceholderText(/Type your action/);
  stubMoveEndpoint('The square is quiet.', { narrated: 'Village' });
  await playTurn(() => play, 'Begin.');
  const { after } = stubMoveEndpoint('Asha follows you into the hut. She says Dain will be angry.', { router: 'Hut' });
  await playTurn(() => play, 'I go into the hut.');
  expect(play.currentLocation?.id).toBe('hut');
  const live = peopleIn(after.choices);
  expect(live).toEqual(['Asha: Here, following the player', 'Dain: Nearby (Village)']);

  after.choices = '';
  fireEvent.click(screen.getByRole('button', { name: 'Regenerate Choices' }));
  await waitFor(() => expect(after.choices).not.toBe(''));
  expect(peopleIn(after.choices)).toEqual(live);
});
