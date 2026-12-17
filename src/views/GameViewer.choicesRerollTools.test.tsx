import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { harborWorld, renderGameViewer } from '@/test/gameViewer';
import { sseResponse, sseReply } from '@/test/aiTextFixtures';
import { callingTool, offerToolsToNarration, resetMoveTurnStorage } from '@/test/moveTurns';
import { scriptWorldTool } from '@/test/worldToolFixtures';

import { closedTurns } from '@/lib/memoryView';
import type { PlayerStat, Script, World } from '@/types';
import { useTestGameplay, type TestGameplay } from '@/test/testGameplay';

/** Re-Roll Choices in a world whose After Tool call sets what an After the AI script reads to edit the choices (Q15). */

vi.hoisted(() => { vi.stubEnv('VITE_DEFAULT_ENDPOINT', ''); });
vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('react-toastify', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn(), warn: vi.fn(), dismiss: vi.fn(), isActive: vi.fn() }),
  ToastContainer: () => null,
}));

const AI = ['Ring the bell', 'Wait at the dock'];
const REDRAWN = ['Swim across', 'Turn back'];
const stat = (id: string): PlayerStat => ({ id, name: id, type: 'number', description: '', min: -1, max: 100, value: -1, regen: 0, descriptors: [] });
const after = (id: string, code: string): Script => ({ id, timing: 'after', code });
// The Tool writes the stat; the script reads it, so the edit exists only when the Tool fired before the script.
const FOLLOW = after('follow', 'if (stats.seen.value === 1) turn.choices.push("Follow the tracks");');

const worldWith = (toolCode: string, scripts: Script[]): World => ({
  ...harborWorld({ stats: [stat('seen')] }),
  scripts,
  tools: [{ ...scriptWorldTool('look', 'look', toolCode), offeredTo: ['narration'] }],
} as unknown as World);

let play: TestGameplay | null = null;
function Probe() {
  play = useTestGameplay();
  return null;
}
const live = () => {
  if (!play) throw new Error('gameplay not mounted');
  return play;
};

let choiceCalls = 0;
function stubEndpoint() {
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
    if (!init?.body) return new Response(JSON.stringify({ data: [{ id: 'm' }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    const { messages } = JSON.parse(init.body as string) as { messages: { role: string; content: string }[] };
    const system = messages.find((m) => m.role === 'system')?.content ?? '';
    if (system.includes('player choice writer')) {
      choiceCalls += 1;
      return sseResponse(sseReply((choiceCalls === 1 ? AI : REDRAWN).map((choice, i) => `${i + 1}. ${choice}`).join('\n')));
    }
    if (system.includes('stat tracker')) return sseResponse(sseReply('No changes.'));
    return sseResponse(sseReply('The ferry bell rings twice across the water.'));
  }));
}

beforeEach(async () => {
  await resetMoveTurnStorage();
  choiceCalls = 0;
  offerToolsToNarration();
});

async function playToolTurn(world: World) {
  renderGameViewer(world, { inGameplay: <Probe /> });
  await screen.findByPlaceholderText(/Type your action/);
  stubEndpoint();
  callingTool('look');
  fireEvent.change(screen.getByPlaceholderText(/Type your action/), { target: { value: 'I walk the pier.' } });
  fireEvent.click(screen.getByRole('button', { name: 'Send' }));
  await waitFor(() => expect(closedTurns(live().fullMessageHistory)).toBe(1));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Regenerate Stats' })).toBeEnabled());
}

async function rerollChoices() {
  fireEvent.click(await screen.findByRole('button', { name: 'Regenerate Choices' }));
  await waitFor(() => expect(choiceCalls).toBe(2));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Regenerate Stats' })).toBeEnabled());
}

describe('Re-Roll Choices after a turn with a Tool call', () => {
  it('fires the After Tool call again, so a script that reads its write edits the new list as it did the old', async () => {
    await playToolTurn(worldWith('stats.seen.value = 1;', [FOLLOW]));
    await waitFor(() => expect(live().choices).toEqual([...AI, 'Follow the tracks']));
    await rerollChoices();
    await waitFor(() => expect(live().choices).toEqual([...REDRAWN, 'Follow the tracks']));
  });

  it('writes nothing of the Tool into the game', async () => {
    await playToolTurn(worldWith('stats.seen.value = 1;', [FOLLOW]));
    const seen = () => live().globalStats.find((s) => s.id === 'seen')?.value;
    const afterTurn = seen();
    await rerollChoices();
    await waitFor(() => expect(live().choices).toEqual([...REDRAWN, 'Follow the tracks']));
    expect(seen()).toBe(afterTurn);
  });

  it('leaves a Tool’s own choices write out of the turn and the new list (Turn Reply Q21)', async () => {
    await playToolTurn(worldWith('turn.choices.push("From the Tool");', []));
    await waitFor(() => expect(live().choices).toEqual(AI));
    await rerollChoices();
    await waitFor(() => expect(live().choices).toEqual(REDRAWN));
  });
});
