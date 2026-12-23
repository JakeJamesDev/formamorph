import { useState } from 'react';
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { harborWorld, renderGameViewer } from '@/test/gameViewer';
import { resetEmbeddingModel, stubEmbeddingDevice, type FakeEmbeddingDevice } from '@/test/fakeEmbeddingWorker';
import { SettingsModal } from '@/components/modals/SettingsModal';

import { deleteModelVectors } from '@/lib/embeddingCache';
import { downloads } from '@/lib/downloads/downloadsApp';
import { disposeEmbeddingModel, isEmbeddingModelReady, loadEmbeddingModel } from '@/lib/embeddingWorkerClient';
import { markSemanticModelTold } from '@/lib/firstTimeFlowStore';
import { EMBEDDING_MODEL_ID } from '@/lib/memoryRelevance';
import { serializeTurnContent } from '@/lib/turnDigest';
import type { ChatMessage } from '@/types';
import { useTestGameplay } from '@/test/testGameplay';

/** The model download that a session starts by itself, and what Settings shows of it. */

vi.hoisted(() => { vi.stubEnv('VITE_DEFAULT_ENDPOINT', ''); });
vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('@/components/modals/LocalModelPanel', () => ({ LocalModelPanel: () => null }));
vi.mock('react-toastify', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn(), warn: vi.fn(), dismiss: vi.fn(), isActive: vi.fn() }),
  ToastContainer: () => null,
}));

const MB = 1048576;

let device: FakeEmbeddingDevice;
let showSettings: (open: boolean) => void;
function SettingsBeside() {
  const [open, setOpen] = useState(false);
  showSettings = setOpen;
  return open ? <SettingsModal isOpen onOpenChange={setOpen} initialTab="output" forcedMode="advanced" /> : null;
}

let addTurn: (id: string) => void;
let gameplay: ReturnType<typeof useTestGameplay>;
function Probe() {
  gameplay = useTestGameplay();
  const { setFullMessageHistory } = gameplay;
  addTurn = (turnId) => setFullMessageHistory((before: ChatMessage[]) => [
    ...before,
    { role: 'user', content: 'I wait.' },
    { role: 'assistant', content: serializeTurnContent({ narration: 'The tide turns.', choices: [], stat_changes: [], turnId, summary: 'You waited.' }) },
  ]);
  return null;
}

async function play() {
  const view = renderGameViewer(harborWorld(), { children: <SettingsBeside />, inGameplay: <Probe /> });
  await screen.findByPlaceholderText(/Type your action/);
  return view;
}
const loads = (count: number) => waitFor(() => expect(device.loads()).toBe(count));
/** Gives a download that must not start the time to start. */
const idle = () => act(() => new Promise<void>((resolve) => { setTimeout(resolve, 30); }));
const openSettings = () => act(() => showSettings(true));
const fail = (message: string) => act(async () => device.fail(message));

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('FORMAMORPH_memoryDefaultsMigrated', '1');
  localStorage.setItem('FORMAMORPH_semanticLore', 'true');
  markSemanticModelTold();
  device = stubEmbeddingDevice();
});
afterEach(async () => {
  cleanup();
  await resetEmbeddingModel();
  vi.unstubAllGlobals();
});

describe('a story on a device where the player was never told of the model', () => {
  beforeEach(() => localStorage.removeItem('FORMAMORPH_semanticModelTold'));

  it('downloads nothing, and a setting that the player turns on still downloads at once', async () => {
    await play();
    await idle();
    act(() => addTurn('t1'));
    await idle();
    expect(device.loads()).toBe(0);
    openSettings();
    const lore = screen.getByRole('checkbox', { name: 'Semantic Lore' });
    fireEvent.click(lore);
    fireEvent.click(lore);
    await loads(1);
    await act(async () => device.finish());
    expect(isEmbeddingModelReady()).toBe(true);
  });

  it('opens a model that is on the device', async () => {
    device = stubEmbeddingDevice({ cached: true });
    await play();
    await waitFor(() => expect(isEmbeddingModelReady()).toBe(true));
  });
});

describe('the model download that a session starts', () => {
  it('shows no progress and no error in Settings, and the setting stays on', async () => {
    await play();
    await loads(1);
    openSettings();
    await act(async () => device.report(5 * MB, 20 * MB));
    expect(screen.queryByRole('progressbar')).toBeNull();
    await fail('network down');
    expect(screen.queryByText(/Model download failed/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull();
    expect(screen.getByRole('checkbox', { name: 'Semantic Lore' })).toBeChecked();
  });

  it('starts again in the row when the player turns the setting off and on after a failure', async () => {
    await play();
    await loads(1);
    await fail('network down');
    openSettings();
    const lore = screen.getByRole('checkbox', { name: 'Semantic Lore' });
    fireEvent.click(lore);
    fireEvent.click(lore);
    await loads(2);
    await act(async () => device.report(5 * MB, 20 * MB));
    expect(screen.getByText('5 / 20 MB')).toBeInTheDocument();
    await act(async () => device.finish());
    expect(isEmbeddingModelReady()).toBe(true);
  });

  it('is tried once in a session, and once more in the next', async () => {
    const { unmount } = await play();
    await loads(1);
    await fail('network down');
    act(() => addTurn('t1'));
    act(() => addTurn('t2'));
    await idle();
    expect(device.loads()).toBe(1);

    unmount();
    device = stubEmbeddingDevice();
    await resetEmbeddingModel();
    await play();
    await loads(1);
  });

  it('is tried once more for a story that the player loads from the menu', async () => {
    await play();
    await loads(1);
    act(() => addTurn('t1'));
    await act(async () => { await gameplay.saveGame('slot'); });
    await fail('network down');
    fireEvent.click(screen.getAllByRole('button', { name: 'Load Game' })[0]);
    fireEvent.click(await screen.findByText('slot'));
    await loads(2);
    await fail('network down');
    act(() => addTurn('t2'));
    await idle();
    expect(device.loads()).toBe(2);
  });

  it('shows in the Downloads list and the circle, and its Retry there gives the model to play', async () => {
    await play();
    await loads(1);
    await act(async () => device.report(5 * MB, 20 * MB));
    expect(downloads().getItems()[0]).toMatchObject({ id: 'semanticModel', phase: 'downloading' });
    expect(downloads().getActivity()).toMatchObject({ shown: true, downloading: true });
    await fail('network down');
    await waitFor(() => expect(downloads().getItems()[0].phase).toBe('failed'));
    act(() => downloads().download('semanticModel'));
    await loads(2);
    await act(async () => device.finish());
    await waitFor(() => expect(downloads().getItems()[0].phase).toBe('ready'));
    await idle();
    // The list lets go of the model as its download ends.
    expect(isEmbeddingModelReady()).toBe(true);
  });

  it('goes on when Settings closes during it', async () => {
    await play();
    await loads(1);
    openSettings();
    await act(async () => device.report(MB, 2 * MB));
    act(() => showSettings(false));
    await act(async () => device.report(2 * MB, 2 * MB));
    await act(async () => device.finish());
    expect(isEmbeddingModelReady()).toBe(true);
    expect(device.loads()).toBe(1);
  });

  it('is not needed for a model that the help window opened, which play then keeps', async () => {
    const help = loadEmbeddingModel('help');
    await loads(1);
    await act(async () => device.finish());
    await help;
    await play();
    await idle();
    expect(device.loads()).toBe(1);
    await act(() => disposeEmbeddingModel('help'));
    expect(isEmbeddingModelReady()).toBe(true);
  });

  it.each([
    ['starts for Diary Priority away from Newest', { diaryPriority: '0.5', memoryPriority: '0' }, 1],
    ['does not start for Diary Priority at Newest', { diaryPriority: '0', memoryPriority: '0' }, 0],
    ['does not start for a share with no effect without a limit', { diaryPriority: '0.5', limitDiaryEntries: 'false', memoryPriority: '0' }, 0],
    ['does not start for a share with no effect outside Staged Thinking', { diaryPriority: '0.5', thinkingMode: 'off', memoryPriority: '0' }, 0],
    ['starts at the default settings, for Memory Priority', {}, 1],
    ['starts for Memory Priority away from Newest', { memoryPriority: '0.5' }, 1],
    ['does not start for Memory Priority at Newest', { memoryPriority: '0', limitMemories: 'true' }, 0],
    ['does not start for a share with no effect at a limit of 3', { memoryPriority: '1', limitMemories: 'true', memoryLimit: '3' }, 0],
    ['does not start for Memory Priority with Memory Summaries off', { memoryPriority: '1', memoryDigests: 'false' }, 0],
  ])('%s', async (_, stored, count) => {
    const settings = { semanticLore: 'false', thinkingMode: 'staged', characterDiaries: 'true', ...stored };
    Object.entries(settings).forEach(([key, value]) => localStorage.setItem(`FORMAMORPH_${key}`, value));
    await play();
    act(() => addTurn('t1'));
    await idle();
    expect(device.loads()).toBe(count);
  });

  it('never starts with every semantic feature off', async () => {
    localStorage.setItem('FORMAMORPH_semanticLore', 'false');
    localStorage.setItem('FORMAMORPH_memoryPriority', '0');
    await play();
    act(() => addTurn('t1'));
    await idle();
    expect(device.loads()).toBe(0);
  });
});

describe('Memory Summaries in How to Play', () => {
  const openHelp = async () => {
    fireEvent.click(screen.getByRole('button', { name: 'About How to Play' }));
    await userEvent.click(await screen.findByRole('tab', { name: 'Memory & Notes' }));
  };
  const summaries = () => screen.getByRole('checkbox', { name: /^Memory Summaries/ });
  const settle = (done: () => void) => act(async () => done());

  beforeEach(() => {
    localStorage.setItem('FORMAMORPH_semanticLore', 'false');
    localStorage.setItem('FORMAMORPH_sceneRecall', 'true');
  });

  it('opens the model again after Settings let go of it', async () => {
    await play();
    await loads(1);
    await settle(() => device.finish());
    openSettings();
    fireEvent.click(summaries());
    await waitFor(() => expect(isEmbeddingModelReady()).toBe(false));
    act(() => showSettings(false));

    await openHelp();
    fireEvent.click(summaries());
    await waitFor(() => expect(isEmbeddingModelReady()).toBe(true));
    expect(device.loads()).toBe(2);
  });

  it('frees the model when it ends the last use', async () => {
    await play();
    await loads(1);
    await settle(() => device.finish());
    await openHelp();
    fireEvent.click(summaries());
    await waitFor(() => expect(isEmbeddingModelReady()).toBe(false));
  });

  it('shows the download it starts in the Memory Summaries row of Settings', async () => {
    localStorage.setItem('FORMAMORPH_memoryDigests', 'false');
    await play();
    await idle();
    expect(device.loads()).toBe(0);
    await openHelp();
    fireEvent.click(summaries());
    await loads(1);
    await userEvent.keyboard('{Escape}');
    openSettings();
    await settle(() => device.report(5 * MB, 20 * MB));
    expect(screen.getByText('5 / 20 MB')).toBeInTheDocument();
  });
});

describe('the memories of a resumed story', () => {
  const embedded = () => device.posted.filter(({ cmd }) => cmd === 'embed').flatMap(({ texts }) => texts ?? []);

  beforeEach(async () => {
    // A vector that an earlier test stored would need no embedding.
    await deleteModelVectors(EMBEDDING_MODEL_ID);
    localStorage.setItem('FORMAMORPH_semanticLore', 'false');
    localStorage.setItem('FORMAMORPH_memoryPriority', '1');
  });

  it('are embedded when the model is ready, with no change to the story', async () => {
    await play();
    act(() => addTurn('t1'));
    await loads(1);
    await idle();
    expect(embedded()).toEqual([]);

    await act(async () => device.finish());
    await waitFor(() => expect(embedded()).toEqual(['You waited.']));
  });

  it('are embedded when a download that the help window started is ready, after play’s own download failed', async () => {
    await play();
    act(() => addTurn('t1'));
    await loads(1);
    await fail('network down');
    const help = loadEmbeddingModel('help');
    await loads(2);
    await act(async () => { device.finish(); await help; });
    await waitFor(() => expect(embedded()).toEqual(['You waited.']));
  });
});

describe('a download that the help window started, in Settings', () => {
  it('shows no progress and no error while no setting needs the model', async () => {
    localStorage.setItem('FORMAMORPH_semanticLore', 'false');
    await play();
    openSettings();
    const help = loadEmbeddingModel('help').catch(() => {});
    await loads(1);
    await act(async () => device.report(MB, 2 * MB));
    expect(screen.queryByText('1 / 2 MB')).toBeNull();
    await fail('network down');
    await help;
    expect(screen.queryByText(/Model download failed/)).toBeNull();
  });
});
