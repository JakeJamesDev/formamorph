import { screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderGameViewer } from '@/test/gameViewer';
import { playTurn, resetMoveTurnStorage, stubMoveEndpoint } from '@/test/moveTurns';

import { usePresence } from '@/lib/usePresence';
import { mapReach, mapRoster } from '@/lib/mapRoster';
import type { Presence } from '@/lib/presence';
import { HARBOR, LANE, LIGHTS, QUAY, world } from '@/test/routineGatesWorld';
import type { Entity, World } from '@/types';
import { useTestGameplay, type TestGameplay } from '@/test/testGameplay';

/**
 * Routine gates in play. Pell lights the Harbor lanterns while the world holds Lanterns Lit, a setup pick, and
 * otherwise keeps to Lanternlane. With no fallback, no Routine holds, and he reads as Away in every reader (Q24, Q29).
 */

vi.hoisted(() => { vi.stubEnv('VITE_DEFAULT_ENDPOINT', ''); });
vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('react-toastify', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn(), warn: vi.fn(), dismiss: vi.fn(), isActive: vi.fn() }),
  ToastContainer: () => null,
}));

let live: TestGameplay | null = null;
let presence: Presence | null = null;
const Probe = () => { live = useTestGameplay(); presence = usePresence(); return null; };
const gameplay = () => {
  if (!live) throw new Error('no gameplay yet');
  return live;
};
const seen = () => {
  if (!presence) throw new Error('no presence yet');
  return presence;
};
const ids = (list: readonly { entity: Entity }[]) => list.map((p) => p.entity.id);
const pellStat = (id: string) => gameplay().entityStats.pell?.find((s) => s.id === id)?.value;

async function start(on: World, initialTraits?: string[]) {
  renderGameViewer(on, { inGameplay: <Probe />, ...(initialTraits && { initialTraits }) });
  await screen.findByPlaceholderText(/Type your action/);
  await waitFor(() => expect(gameplay().currentLocation).not.toBeNull());
}
/** Every message one turn sent the AI, one text each. */
async function turnMessages(): Promise<string[]> {
  const sent: string[] = [];
  stubMoveEndpoint('The tide turns.', {});
  const answer = vi.mocked(fetch);
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (typeof init?.body === 'string') {
      const body = JSON.parse(init.body) as { messages?: { content?: unknown }[] };
      for (const m of body.messages ?? []) if (typeof m.content === 'string') sent.push(m.content);
    }
    return answer(url, init);
  }));
  await playTurn(gameplay, 'Look around');
  return sent;
}
/** The text under `heading` in every message, up to the next heading. */
const section = (messages: readonly string[], heading: string) =>
  messages.flatMap((m) => m.split(/^## /m).filter((part) => part.startsWith(`${heading}\n`))).join('\n');
/** Pell's Presence lines in the narrator's Entities block. */
const pellPresence = (messages: readonly string[]) =>
  section(messages, 'Entities').split(/^- /m).filter((entry) => entry.startsWith('**Pell**'))
    .map((entry) => entry.match(/\*\*presence:\*\* (.*)/)?.[1]);
/** Where the Map names Pell, by location id. */
const onMap = () => {
  const roster = mapRoster(seen().byId.values(), mapReach(gameplay().currentLocation?.id, [HARBOR, LANE], [QUAY]));
  return Object.keys(roster).filter((id) => roster[id].named.includes('Pell'));
};

beforeEach(async () => {
  await resetMoveTurnStorage();
  live = null;
  presence = null;
});
afterEach(() => { vi.unstubAllGlobals(); });

describe('no Routine holds (Q24)', () => {
  it('leaves every place-based reader, stays in the known-entity readers, and runs his stats and script', async () => {
    await start(world([LIGHTS]));
    const energy = pellStat('energy') ?? 0;
    const messages = await turnMessages();
    expect(gameplay().entityPositions.pell).toBeUndefined();
    expect(gameplay().uniqueStates.pell).toMatchObject({ nowhere: true });
    // Scene and here.
    expect(pellPresence(messages)).toEqual(['Away, cannot appear']);
    expect(ids(seen().lookAround)).not.toContain('pell');
    expect(ids(seen().inScene)).not.toContain('pell');
    // Nearby and the map.
    expect(seen().byId.get('pell')).toMatchObject({ position: [], where: 'elsewhere' });
    expect(onMap()).toEqual([]);
    // Known-entity readers keep him.
    expect(section(messages, 'Entities')).toContain('Pell');
    expect(ids(seen().known)).toContain('pell');
    // Still running: the script globals, his own script and his regen.
    expect(gameplay().globalStats.find((s) => s.name === 'ProbeA')?.value).toBe(1);
    expect(pellStat('count')).toBe(1);
    expect(pellStat('energy')).toBeGreaterThan(energy);
  });

  it('reads him here once the pick holds his Routine', async () => {
    await start(world([LIGHTS]), ['lit']);
    const messages = await turnMessages();
    expect(gameplay().entityPositions.pell).toBe('harbor');
    expect(pellPresence(messages)).toEqual(['Here']);
    expect(ids(seen().lookAround)).toContain('pell');
    expect(onMap()).toEqual(['harbor']);
  });
});
