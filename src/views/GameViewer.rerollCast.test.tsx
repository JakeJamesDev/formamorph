import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { harborWorld, renderGameViewer } from '@/test/gameViewer';
import { sseResponse, sseReply } from '@/test/aiTextFixtures';
import { useGameplay } from '@/contexts/GameplayContext';
import { closedTurns } from '@/lib/memoryView';
import type { Item, Placement, PlayerStat, Script, World } from '@/types';

/** A replayed script reads the discovered cast the turn started with, its records as the player left them (Q15, Q29). */

vi.hoisted(() => { vi.stubEnv('VITE_DEFAULT_ENDPOINT', ''); });
vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('react-toastify', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn(), warn: vi.fn(), dismiss: vi.fn(), isActive: vi.fn() }),
  ToastContainer: () => null,
}));

const number = (id: string, name: string): PlayerStat =>
  ({ id, name, type: 'number', description: '', min: 0, max: 100, value: 0, regen: 0, descriptors: [] });
const script = (id: string, timing: Script['timing'], code: string): Script => ({ id, timing, code });

// The before box counts the cast and checks Morrow's description; the After batch shows the count as a choice.
const SCRIPTS = [
  script('count', 'before', 'stats.Seen.value = Object.keys(entities).length; stats.Edited.value = entities["Captain Morrow"]?.description === "A retired captain." ? 1 : 0;'),
  script('show', 'after', 'turn.choices.push("Cast " + Object.keys(entities).length);'),
];
const tonic: Item = { id: 'tonic', name: 'Tonic', uses: 1, modifiers: [], equipRequires: [] } as Item;
const placements: Placement[] = [{ id: 'p-tonic', where: { kind: 'you' }, quantity: 2, source: { kind: 'item', itemId: 'tonic' } }];
const WORLD: World = {
  ...harborWorld({ stats: [number('seen', 'Seen'), number('edited', 'Edited')] }), scripts: SCRIPTS, items: [tonic], placements,
} as World;

let play: ReturnType<typeof useGameplay> | null = null;
const Probe = () => { play = useGameplay(); return null; };
const live = () => {
  if (!play) throw new Error('gameplay not mounted');
  return play;
};
const valueOf = (id: string) => live().globalStats.find((s) => s.id === id)?.value;
const cast = () => live().discoveredEntities.map((d) => d.entity.name).sort();

let narration = '';
let statCalls = 0;
let choiceCalls = 0;
function stubEndpoint() {
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
    if (!init?.body) return new Response(JSON.stringify({ data: [{ id: 'm' }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    const { messages } = JSON.parse(init.body as string) as { messages: { role: string; content: string }[] };
    const system = messages.find((m) => m.role === 'system')?.content ?? '';
    if (system.includes('lasting reference note')) return sseResponse(sseReply('A gruff sailor who works the harbor.'));
    if (system.includes('stat tracker')) {
      statCalls += 1;
      return sseResponse(sseReply('No changes.'));
    }
    if (system.includes('player choice writer')) {
      choiceCalls += 1;
      return sseResponse(sseReply('1. Wait\n2. Go'));
    }
    if (system.includes('inventory keeper')) return sseResponse(sseReply(JSON.stringify({ operations: [] })));
    if (system.includes('You track where the characters in an interactive story go')) return sseResponse(sseReply('{}'));
    return sseResponse(sseReply(narration));
  }));
}

beforeEach(() => {
  play = null;
  narration = '';
  statCalls = 0;
  choiceCalls = 0;
  localStorage.clear();
  localStorage.setItem('FORMAMORPH_endpointUrl', 'http://127.0.0.1:5190/v1/chat/completions');
  localStorage.setItem('FORMAMORPH_thinkingMode', 'off');
  // The pass that describes a character the narration introduced.
  localStorage.setItem('FORMAMORPH_describeCharacters', 'true');
});

const ready = (name = 'Regenerate Stats') => waitFor(() => expect(screen.getByRole('button', { name })).toBeEnabled());

async function start() {
  renderGameViewer(WORLD, { inGameplay: <Probe /> });
  await screen.findByPlaceholderText(/Type your action/);
  stubEndpoint();
}
/** Sends a turn whose narration is `text`, and waits for it to close. */
async function send(text: string, turns: number) {
  narration = text;
  fireEvent.change(screen.getByPlaceholderText(/Type your action/), { target: { value: 'I wait.' } });
  fireEvent.click(screen.getByRole('button', { name: 'Send' }));
  await waitFor(() => expect(closedTurns(live().fullMessageHistory)).toBe(turns));
  await ready();
  await ready('Regenerate Choices');
}
async function rerollStats() {
  const calls = statCalls;
  fireEvent.click(screen.getByRole('button', { name: 'Regenerate Stats' }));
  await waitFor(() => expect(statCalls).toBe(calls + 1));
  await ready();
}
async function rerollChoices() {
  const calls = choiceCalls;
  fireEvent.click(screen.getByRole('button', { name: 'Regenerate Choices' }));
  await waitFor(() => expect(choiceCalls).toBe(calls + 1));
  await ready('Regenerate Choices');
}
const MORROW = 'Captain Morrow waves from the ferry.';
const VANCE = 'Doctor Vance steps off the boat.';
/** Rewrites the discovered cast as the player would. */
const editCast = (edit: Parameters<ReturnType<typeof useGameplay>['setDiscoveredEntities']>[0]) => act(() => { live().setDiscoveredEntities(edit); });

describe('a re-roll of a turn whose narration introduced a character', () => {
  it('replays the before box over the cast the turn started with, and keeps the character', async () => {
    await start();
    await send(MORROW, 1);
    expect(cast()).toEqual(['Captain Morrow']);
    expect(valueOf('seen')).toBe(0);
    await rerollStats();
    expect(valueOf('seen')).toBe(0);
    expect(cast()).toEqual(['Captain Morrow']);
  });

  it('replays the After batch of a choices re-roll over the cast the turn started with', async () => {
    await start();
    await send(MORROW, 1);
    expect(live().choices).toContain('Cast 0');
    await rerollChoices();
    expect(live().choices).toContain('Cast 0');
    expect(live().choices).not.toContain('Cast 1');
    expect(cast()).toEqual(['Captain Morrow']);
  });
});

describe('a re-roll reads the pre-turn cast as the player left it', () => {
  it('reads an earlier character with the player’s edit, and not the one the turn discovered', async () => {
    await start();
    await send(MORROW, 1);
    await send(VANCE, 2);
    expect(valueOf('seen')).toBe(1);
    expect(cast()).toEqual(['Captain Morrow', 'Doctor Vance']);
    // Both characters edited: the earlier one reads its edit, the one the turn discovered stays out.
    editCast((list) => list.map((d) => ({ ...d, entity: { ...d.entity, aiDescription: 'A retired captain.' } })));
    await rerollStats();
    expect(valueOf('seen')).toBe(1);
    expect(valueOf('edited')).toBe(1);
  });

  it('leaves out an earlier character the player deleted since the turn', async () => {
    await start();
    await send(MORROW, 1);
    await send(VANCE, 2);
    expect(valueOf('seen')).toBe(1);
    // The Characters panel's delete: both writes in one handler, as the panel makes them.
    act(() => {
      live().setDiscoveredEntities((list) => list.filter((d) => d.entity.name !== 'Captain Morrow'));
      live().setSuppressedCharacterNames((names) => [...names, 'Captain Morrow']);
    });
    expect(cast()).toEqual(['Doctor Vance']);
    await rerollStats();
    // A player-caused difference from the first run, which counted Morrow.
    expect(valueOf('seen')).toBe(0);
    expect(cast()).toEqual(['Doctor Vance']);
  });

  it('reads the cast at send for a turn sent with a listed action', async () => {
    await start();
    await send(MORROW, 1);
    live().setActiveTab('inventory');
    fireEvent.click(await screen.findByRole('button', { name: 'Use Tonic' }));
    await screen.findByRole('region', { name: 'Since Last Turn' });
    act(() => live().setActiveTab('stats'));
    await send(VANCE, 2);
    // The turn's re-roll starts from this record's state at send.
    expect(Object.values(live().sentActions).filter((sent) => sent.after)).toHaveLength(1);
    expect(valueOf('seen')).toBe(1);
    await rerollStats();
    expect(valueOf('seen')).toBe(1);
    expect(cast()).toEqual(['Captain Morrow', 'Doctor Vance']);
  });
});
