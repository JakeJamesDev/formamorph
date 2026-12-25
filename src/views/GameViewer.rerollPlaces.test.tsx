import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { harborWorld, renderGameViewer } from '@/test/gameViewer';
import { playTurn as playOneTurn, resetMoveTurnStorage, stubMoveEndpoint } from '@/test/moveTurns';
import { phValues } from '@/test/placeholderValues';
import { encodePlaceholderToken } from '@/lib/placeholders';

import { migrateEntityRoutine } from '@/lib/version';
import type { AITurnResult, Entity, GameLocation, PlayerStat, World } from '@/types';
import { useTestGameplay, type TestGameplay } from '@/test/testGameplay';

/** A re-roll's scripts read the places and the cast the turn's scripts read (Q13). */

vi.hoisted(() => { vi.stubEnv('VITE_DEFAULT_ENDPOINT', ''); });
vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('react-toastify', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn(), warn: vi.fn(), dismiss: vi.fn(), isActive: vi.fn() }),
  ToastContainer: () => null,
}));

const number = (id: string, value = 0, name = id): PlayerStat =>
  ({ id, name, type: 'number', description: '', min: 0, max: 1000, value, regen: 0, descriptors: [] });

// Each place pins Need to another value, so a Need chip in a stat name reads Hunger at the Village alone.
const NEED = { id: 'ph-need', name: 'Need', values: phValues(['Hunger', 'Thirst']) };
const pinned = (value: string) => [{ placeholderId: NEED.id, value }];
const PLACES = [
  { id: 'village', name: 'Village', isStarting: true, placeholderPins: pinned('Hunger') },
  { id: 'hut', name: 'Hut', parentId: 'village', placeholderPins: pinned('Thirst') },
  { id: 'well', name: 'Well', parentId: 'village', placeholderPins: pinned('Thirst') },
] as unknown as GameLocation[];
const PLACE_NUMBER = '({ Village: 1, Hut: 2, Well: 3 })[location.name]';

/** The narration moves the player to the Hut; an After the AI script then moves them to the Well. */
const world = {
  ...harborWorld({
    stats: [
      number('beforeAt'), number('beforeHunger'), number('afterAt'), number('runs'),
      number('health', 500, 'Health'), number('hunger', 10, encodePlaceholderToken({ id: NEED.id, mode: 'world', placementId: 'p1' })),
    ],
  }),
  locations: PLACES,
  placeholders: [NEED],
  scripts: [
    { id: 'before', timing: 'before', code: `stats.beforeAt.value = ${PLACE_NUMBER}; stats.beforeHunger.value = placeholders.Need.value === "Hunger" ? 1 : 2;` },
    {
      id: 'after', timing: 'after',
      code: `stats.afterAt.value = ${PLACE_NUMBER}; turn.choices.push(stats.beforeAt.value + ">" + location.name); if (turn.number === 2) location.move("Well");`,
    },
  ],
} as unknown as World;

let play: TestGameplay;
function Probe() {
  play = useTestGameplay();
  return null;
}

beforeEach(resetMoveTurnStorage);

const value = (id: string) => play.globalStats.find((s) => s.id === id)?.value;
const reads = () => [value('beforeAt'), value('beforeHunger'), value('afterAt'), value('health')];
const lastTurn = () => JSON.parse(play.fullMessageHistory.at(-1)?.content ?? '{}') as AITurnResult;

async function playTheMove() {
  renderGameViewer(world, { inGameplay: <Probe /> });
  await screen.findByPlaceholderText(/Type your action/);
  stubMoveEndpoint('The square is quiet.', { narrated: 'Village' });
  await playOneTurn(() => play, 'Begin.');
  stubMoveEndpoint('You step into the hut.', { narrated: 'Hut' });
  await playOneTurn(() => play, 'I go in.');
  await waitFor(() => expect(play.currentLocation?.id).toBe('well'));
}

async function reroll(button: 'Regenerate Stats' | 'Regenerate Choices') {
  const snapshot = play.gameStates.at(-1);
  fireEvent.click(await screen.findByRole('button', { name: button }));
  // The re-roll ends by arming the page's snapshot.
  await waitFor(() => expect(play.gameStates.at(-1)).not.toBe(snapshot));
  await waitFor(() => expect(screen.getByRole('button', { name: button })).toBeEnabled());
}

const entity = (id: string, name: string, movement?: string): Entity =>
  migrateEntityRoutine({ id, name, locations: ['village'], ...(movement ? { movement } : {}) } as unknown as Entity);
const READS = '[location.name, entities.Asha.location, entities.Cora.location, entities.Cora.inScene ? "Cora here" : "Cora not here", entities.Asha.inScene ? "Asha here" : "Asha not here"].join(" ")';

/** Asha and Cora stand at the Village; `write` runs after the batch recorded its reads. */
const castWorldWith = (write: string) => ({
  ...harborWorld({ stats: [number('asked'), number('same')], entities: [entity('asha', 'Asha', 'follow'), entity('cora', 'Cora')] }),
  locations: PLACES,
  placeholders: [{ id: 'ph-box', name: 'Box', values: phValues(['-']) }, { id: 'ph-batch', name: 'Batch', values: phValues(['-']) }, NEED],
  scripts: [
    { id: 'before', timing: 'before', code: `placeholders.Box.pin(${READS});` },
    {
      id: 'after', timing: 'after',
      code: `placeholders.Batch.pin(${READS}); turn.choices.push(placeholders.Box.text + " > " + ${READS}); ${write}`,
    },
  ],
}) as unknown as World;
const castWorld = castWorldWith('if (turn.number === 2) entities.Asha.move("Well");');
const castReads = () => ['ph-box', 'ph-batch'].map((id) => (play.codePins as Record<string, unknown>)[id]);

describe('a re-roll of a turn after which a script moved a character', () => {
  // The After the AI batch reads the player in the Hut, so Cora at the Village is not in scene.
  const READ = ['Village Village Village Cora here Asha not here', 'Hut Village Village Cora not here Asha not here'];

  it('reads the cast as the before box and the After the AI batch read it', async () => {
    renderGameViewer(castWorld, { inGameplay: <Probe /> });
    await screen.findByPlaceholderText(/Type your action/);
    stubMoveEndpoint('Cora waves across the square.', { narrated: 'Village' });
    await playOneTurn(() => play, 'Begin.');
    stubMoveEndpoint('You step into the hut.', { narrated: 'Hut' });
    await playOneTurn(() => play, 'I go in.');
    await waitFor(() => expect(play.entityPositions.asha).toBe('well'));
    expect(castReads()).toEqual(READ);
    expect(play.choices).toContain(READ.join(' > '));

    // Asha and Cora move on before the re-rolls, whose own snapshots then hold them there.
    act(() => play.applyFollowerState({ ...play.currentBook(), positions: { ...play.currentBook().positions, asha: 'hut', cora: 'hut' } }));
    await reroll('Regenerate Choices');
    expect(play.choices).toContain(READ.join(' > '));
    await reroll('Regenerate Stats');
    expect(castReads()).toEqual(READ);
    expect(play.entityPositions.asha).toBe('hut');
  });
});

describe('a re-roll of a turn the player reached by a Go', () => {
  it('has the followers beside the player in the before box', async () => {
    localStorage.setItem('FORMAMORPH_locationAutoApply', 'false');
    renderGameViewer(castWorldWith('if (turn.number === 1) entities.Asha.follow();'), { inGameplay: <Probe /> });
    await screen.findByPlaceholderText(/Type your action/);
    stubMoveEndpoint('The square is quiet.', { narrated: 'Village' });
    await playOneTurn(() => play, 'Begin.');
    stubMoveEndpoint('Asha points at the hut door.', { narrated: 'Hut', entities: { Asha: 'Keep following' } });
    await playOneTurn(() => play, 'I look at the hut.');
    fireEvent.click(await screen.findByRole('button', { name: 'Go' }));
    await waitFor(() => expect(play.entityPositions.asha).toBe('hut'));
    stubMoveEndpoint('The hut is warm.', { narrated: 'Hut', entities: { Asha: 'Keep following' } });
    await playOneTurn(() => play, 'I sit down.');
    const read = castReads();
    expect(read[0]).toBe('Hut Hut Village Cora not here Asha here');

    await reroll('Regenerate Stats');
    expect(castReads()).toEqual(read);
  });
});

describe('a re-roll of a turn that moved the player', () => {
  it('reads the place the turn began at, then the place its After the AI batch stood at', async () => {
    await playTheMove();
    // The two starving turns cost 5 Health each, while Need reads Hunger at the turn's start.
    expect(reads()).toEqual([1, 1, 2, 490]);
    expect(lastTurn()).toMatchObject({ locationId: 'well', startLocationId: 'village', scriptLocationId: 'hut' });

    await reroll('Regenerate Stats');
    expect(reads()).toEqual([1, 1, 2, 490]);
    expect(play.currentLocation?.id).toBe('well');
  });

  it('gives a choice script the same places in a choices re-roll', async () => {
    await playTheMove();
    expect(play.choices).toContain('1>Hut');

    await reroll('Regenerate Choices');
    expect(play.choices).toContain('1>Hut');
  });
});
