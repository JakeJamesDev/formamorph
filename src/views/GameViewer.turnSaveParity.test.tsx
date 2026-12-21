import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { harborWorld, renderGameViewer } from '@/test/gameViewer';
import { sseReply, sseResponse } from '@/test/aiTextFixtures';
import { deleteSaveRecord, getAllSaveRecords } from '@/components/modals/dbUtils';
import { closedTurns } from '@/lib/memoryView';
import { APP_VERSION } from '@/lib/version';
import { useTestGameplay, type TestGameplay } from '@/test/testGameplay';
import type { PlayerStat, SaveRecord, Script, World } from '@/types';

// A turn's page snapshot and its autosave hold the bytes they held when both waited for a render (Q2, Q25).
// The record was taken on the build before the landing moved into its module, whose script log lines read the
// send's clock; `RECORD_TURN_SAVES=1` takes it again. Remove this suite once the game-view-renders spec closes.

vi.hoisted(() => { vi.stubEnv('VITE_DEFAULT_ENDPOINT', ''); });
vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('react-toastify', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn(), warn: vi.fn(), dismiss: vi.fn(), isActive: vi.fn() }),
  ToastContainer: () => null,
}));
const saves = vi.hoisted(() => ({ autosaves: [] as string[] }));
vi.mock('@/components/modals/dbUtils', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/components/modals/dbUtils')>();
  return {
    ...real,
    putSaveRecord: (record: Parameters<typeof real.putSaveRecord>[0]) => {
      if ((record as SaveRecord).isAutosave) saves.autosaves.push(JSON.stringify(record));
      return real.putSaveRecord(record);
    },
  };
});
vi.mock('@/lib/imageGen', async (importOriginal) => ({
  ...await importOriginal<typeof import('@/lib/imageGen')>(),
  generateImage: async () => 'data:image/png;base64,AAAA',
}));
vi.mock('@/lib/danbooruTags', () => ({ loadDanbooruTags: async () => ['harbor', 'rain'] }));

const RECORD_PATH = resolve('src/views/GameViewer.turnSaveParity.record.json');
const recording = process.env.RECORD_TURN_SAVES === '1';
const record: Record<string, string[]> = recording ? {} : JSON.parse(readFileSync(RECORD_PATH, 'utf8')) as Record<string, string[]>;

/**
 * The bytes with each id numbered by first appearance, so two runs compare. The wall clock's stamps and the
 * crawl reveal's text at snapshot time vary from run to run on the same build, so both read as one token.
 * The running version's stamp is a token too: a release bump changes it, and any other version still fails.
 */
function normalized(json: string): string {
  const seen = new Map<string, string>();
  const number = (value: string) => {
    if (!seen.has(value)) seen.set(value, `<id ${seen.size}>`);
    return seen.get(value)!;
  };
  return json
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, number)
    .replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z/g, '<time>')
    .replace(/"gameplayText":"[^"]*"/g, '"gameplayText":"<revealed>"')
    .replaceAll(`"version":"${APP_VERSION}"`, '"version":"<app version>"');
}

const stat = (id: string, name: string): PlayerStat =>
  ({ id, name, type: 'number', description: '', min: 0, max: 1000, value: 0, regen: 0, descriptors: [] });
const before: Script = { id: 'b', timing: 'before', code: 'stats.Before.value += 1;' };
const after: Script = { id: 'a', timing: 'after', code: 'stats.After.value += turn.number;' };
const world = (): World => ({ ...harborWorld({ stats: [stat('before', 'Before'), stat('after', 'After')] }), scripts: [before, after] });

let live: TestGameplay | null = null;
const Probe = () => { live = useTestGameplay(); return null; };
const history = () => live?.fullMessageHistory ?? [];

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
    // The tag pass is a network request: it answers after the committed turn has rendered.
    if (system.includes('storyboard artist')) {
      await new Promise((resolve) => setTimeout(resolve, 50));
      return sseResponse(sseReply('rain, harbor'));
    }
    return sseResponse(sseReply('The ferry bell rings twice.'));
  }));
}

/** Lets every effect, storage write and scene image a turn started run out. */
const settle = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 400)); });

async function sendTurn(action: string) {
  const turns = closedTurns(history());
  fireEvent.change(screen.getByPlaceholderText(/Type your action/), { target: { value: action } });
  await waitFor(() => expect(screen.getByRole('button', { name: 'Send' })).toBeEnabled());
  fireEvent.click(screen.getByRole('button', { name: 'Send' }));
  await waitFor(() => expect(closedTurns(history())).toBe(turns + 1));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Regenerate Stats' })).toBeEnabled());
  await settle();
}

function check(name: string) {
  const taken = saves.autosaves.map(normalized);
  if (recording) {
    record[name] = taken;
    writeFileSync(RECORD_PATH, `${JSON.stringify(record, null, 2)}\n`);
    return;
  }
  expect(taken).toEqual(record[name]);
}

beforeEach(async () => {
  live = null;
  saves.autosaves = [];
  for (const { id } of await getAllSaveRecords()) await deleteSaveRecord(id);
  localStorage.clear();
  localStorage.setItem('FORMAMORPH_endpointUrl', 'http://127.0.0.1:5190/v1/chat/completions');
  localStorage.setItem('FORMAMORPH_modelName', 'm');
  localStorage.setItem('FORMAMORPH_thinkingMode', 'off');
});
afterEach(() => {
  if (recording) writeFileSync(RECORD_PATH, `${JSON.stringify(record, null, 2)}\n`);
  vi.unstubAllGlobals();
});

describe('a turn saves the bytes it saved before the send moved', () => {
  it('with auto scene images off', async () => {
    renderGameViewer(world(), { inGameplay: <Probe /> });
    await screen.findByPlaceholderText(/Type your action/);
    stubEndpoint();
    await sendTurn('I ring the bell.');
    await sendTurn('I wait on the pier.');
    expect(saves.autosaves).toHaveLength(2);
    check('imagesOff');
  });

  it('with auto scene images on', async () => {
    localStorage.setItem('FORMAMORPH_sceneImageAuto', 'true');
    renderGameViewer(world(), { inGameplay: <Probe /> });
    await screen.findByPlaceholderText(/Type your action/);
    stubEndpoint();
    await sendTurn('I ring the bell.');
    await sendTurn('I wait on the pier.');
    expect(saves.autosaves).toHaveLength(2);
    check('imagesOn');
  });

});
