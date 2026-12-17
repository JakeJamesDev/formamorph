import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { harborWorld, renderGameViewer } from '@/test/gameViewer';
import { sseReply, sseResponse } from '@/test/aiTextFixtures';

import { deleteSaveRecord, getAllSaveRecords } from '@/components/modals/dbUtils';
import type { Entity, PlayerStat, Script, Trait, World } from '@/types';
import { useTestGameplay, type TestGameplay } from '@/test/testGameplay';

// Autosave fires when a completed turn's page snapshot is placed, and on no other store write (Q15).

vi.hoisted(() => { vi.stubEnv('VITE_DEFAULT_ENDPOINT', ''); });
vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('react-toastify', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn(), warn: vi.fn(), dismiss: vi.fn(), isActive: vi.fn() }),
  ToastContainer: () => null,
}));
// Counts autosave writes: an autosave of the same turn replaces its record, so the stored count can't tell.
const writes = vi.hoisted(() => ({ autosaves: 0 }));
vi.mock('@/components/modals/dbUtils', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/components/modals/dbUtils')>();
  return {
    ...real,
    putSaveRecord: (record: Parameters<typeof real.putSaveRecord>[0]) => {
      if (record.isAutosave) writes.autosaves += 1;
      return real.putSaveRecord(record);
    },
  };
});

const stat = (id: string, name: string): PlayerStat =>
  ({ id, name, type: 'number', description: '', min: 0, max: 1000, value: 0, regen: 0, descriptors: [] });
const script = (id: string, timing: Script['timing'], code: string): Script => ({ id, timing, code });
const lever: Trait = { id: 'lever', name: 'Lever', modifiers: [], playerToggle: true };
const ash: Entity = { id: 'ash', name: 'Ash', persona: true, personaOnly: true };

// A Before the AI run inside the turn, and a run between turns from a panel toggle.
const world: World = {
  ...harborWorld({ stats: [stat('before', 'Before'), stat('switches', 'Switches')], entities: [ash] }),
  traits: [lever],
  scripts: [script('b', 'before', 'stats.Before.value += 1;'), script('s', 'switch', 'stats.Switches.value += 1;')],
};

let live: TestGameplay | null = null;
const Probe = () => { live = useTestGameplay(); return null; };
const gameplay = () => {
  if (!live) throw new Error('no gameplay yet');
  return live;
};
const statNow = (id: string) => gameplay().globalStats.find((s) => s.id === id)?.value ?? 0;

function stubEndpoint() {
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
    if (!init?.body) return new Response(JSON.stringify({ data: [{ id: 'm' }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    const { messages } = JSON.parse(init.body as string) as { messages: { role: string; content: string }[] };
    const system = messages.find((m) => m.role === 'system')?.content ?? '';
    if (system.includes('location router')) return sseResponse(sseReply('NONE'));
    if (system.includes('You track where the characters in an interactive story go')) return sseResponse(sseReply('{}'));
    if (system.includes('inventory keeper')) return sseResponse(sseReply('{"operations": []}'));
    if (system.includes('stat tracker')) return sseResponse(sseReply('{}'));
    if (system.includes('player choice writer')) return sseResponse(sseReply('1. Walk on\n2. Wait'));
    return sseResponse(sseReply('The ferry bell rings twice.'));
  }));
}

/** Lets every effect and storage write a commit started run out. */
const settle = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 300)); });

beforeEach(async () => {
  live = null;
  writes.autosaves = 0;
  for (const { id } of await getAllSaveRecords()) await deleteSaveRecord(id);
  localStorage.clear();
  localStorage.setItem('FORMAMORPH_endpointUrl', 'http://127.0.0.1:5190/v1/chat/completions');
  localStorage.setItem('FORMAMORPH_modelName', 'm');
  localStorage.setItem('FORMAMORPH_thinkingMode', 'off');
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('autosave', () => {
  it('fires once for a completed turn, and not for a run between turns', async () => {
    renderGameViewer(world, { inGameplay: <Probe />, initialPersona: { ref: { source: 'world', entityId: 'ash' } } });
    const box = await screen.findByPlaceholderText(/Type your action/);
    stubEndpoint();
    const before = writes.autosaves;

    fireEvent.change(box, { target: { value: 'I ring the bell.' } });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Send' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Regenerate Stats' })).toBeEnabled());
    expect(statNow('before')).toBe(1);
    await settle();
    expect(writes.autosaves).toBe(before + 1);

    gameplay().setActiveTab('traits');
    const global = await screen.findByRole('group', { name: 'Global' });
    const header = within(global).getByRole('button', { name: /^Global,/ });
    if (header.getAttribute('aria-expanded') !== 'true') fireEvent.click(header);
    const disabled = within(global).queryByRole('button', { name: /^Disabled/ });
    if (disabled?.getAttribute('aria-expanded') === 'false') fireEvent.click(disabled);
    fireEvent.click(await within(global).findByRole('checkbox', { name: /Lever/ }));
    await waitFor(() => expect(statNow('switches')).toBe(1));
    await settle();
    expect(writes.autosaves).toBe(before + 1);
  });
});
