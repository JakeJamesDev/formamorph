// The model list's Resume, Discard and Delete while the player waits for a model on the Demo AI.
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SettingsProvider, useSettings } from '@/contexts/SettingsContext';
import { resetAiSetup } from '@/lib/aiSetup/aiSetupStore';
import { endModelReturn, getModelReturn, type ModelReturnStage } from '@/lib/aiSetup/modelReturn';
import { LOCAL_MODELS, type LocalModelInfo } from '@/lib/localModels';
import { LocalModelModal } from './LocalModelModal';

// Two models with no second file, so one partial or one file is the whole model.
const [MODEL, OTHER] = LOCAL_MODELS.filter((m) => !m.projector && m.tier === 'tier8');

const downloads: { fileName: string; autoLoad?: boolean }[] = [];
const engineCalls: string[] = [];
let finishDownload: () => void = () => {};
let listReads = 0;
const onDisk = { partials: [] as LocalModelInfo[], installed: [] as LocalModelInfo[] };

function stubDesktop() {
  window.formamorphDesktop = {
    fetch: () => Promise.resolve({ ok: true, status: 200, body: '' }),
    vramStats: () => Promise.resolve({ gpus: [{ name: 'GPU', totalMB: 8192, usedMB: 0 }], processes: [], selfPid: null }),
    llm: {
      status: () => new Promise(() => {}),
      onStatus: () => () => {},
      listInstalled: () => (listReads += 1, Promise.resolve(onDisk.installed.map((m) => ({ id: m.fileName, fileName: m.fileName, subpath: '', size: 1000, path: `D:/models/${m.fileName}`, source: 'root', projector: null })))),
      listPartials: () => Promise.resolve(onDisk.partials.map((m) => ({ fileName: m.fileName, size: 500, received: 500 }))),
      getLocations: () => Promise.resolve({ modelsDir: 'D:/models', downloadDir: null, defaultDir: 'D:/models', externalDir: null, searchSubfolders: true, lmStudioDir: null }),
      freeSpace: () => Promise.resolve(null),
      download: (o: { fileName: string; autoLoad?: boolean }) => { downloads.push(o); return new Promise<void>((resolve) => { finishDownload = resolve; }); },
      setDownloadLoads: async (fileName: string, loads: boolean) => { engineCalls.push(`${fileName} loads ${loads}`); },
      load: async (id: string) => { engineCalls.push(`load ${id}`); },
      discardPartial: () => Promise.resolve(true),
      deleteModel: () => Promise.resolve(true),
      onDownloadProgress: () => () => {},
      onMoveProgress: () => () => {},
    },
    // Only the bridge members the manager reads; the full bridge type has dozens more.
  } as unknown as Window['formamorphDesktop'];
}

let settings!: ReturnType<typeof useSettings>;
function Probe() { settings = useSettings(); return null; }

async function openCatalog(stage: ModelReturnStage) {
  render(<SettingsProvider><LocalModelModal open onOpenChange={() => {}} /><Probe /></SettingsProvider>);
  await act(async () => { settings.playOnDemoAI(MODEL, stage); });
  await userEvent.click(await screen.findByRole('radio', { name: 'Recommended' }));
}
const row = async (m: LocalModelInfo) => (await screen.findByText(m.name)).closest('div.rounded-md') as HTMLElement;

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('FORMAMORPH_localAutoLoad', 'false');
  downloads.length = 0;
  engineCalls.length = 0;
  onDisk.partials = [];
  onDisk.installed = [];
  resetAiSetup();
  vi.stubGlobal('fetch', () => Promise.reject(new Error('offline')));
  stubDesktop();
});
afterEach(() => {
  endModelReturn();
  vi.unstubAllGlobals();
  delete (window as { formamorphDesktop?: unknown }).formamorphDesktop;
});

describe('the awaited model in the model list', () => {
  it('resumes and loads on finish, even with Auto-Load off', async () => {
    onDisk.partials = [MODEL, OTHER];
    await openCatalog('paused');
    await userEvent.click(within(await row(MODEL)).getByRole('button', { name: /^Resume/ }));
    await waitFor(() => expect(downloads).toHaveLength(1));
    expect(downloads[0]).toMatchObject({ fileName: MODEL.fileName, autoLoad: true });
    expect(getModelReturn()?.stage).toBe('fetch');
  });

  it('ends the wait when its download is discarded, and not when another one is', async () => {
    onDisk.partials = [MODEL, OTHER];
    await openCatalog('paused');
    await userEvent.click(within(await row(OTHER)).getByRole('button', { name: 'Discard' }));
    expect(getModelReturn()).not.toBeNull();
    await userEvent.click(within(await row(MODEL)).getByRole('button', { name: 'Discard' }));
    expect(getModelReturn()).toBeNull();
  });

  it('stays unloaded when the player loads another model during its download', async () => {
    onDisk.partials = [MODEL];
    onDisk.installed = [OTHER];
    await openCatalog('paused');
    await userEvent.click(within(await row(MODEL)).getByRole('button', { name: /^Resume/ }));
    await waitFor(() => expect(downloads).toHaveLength(1));
    await userEvent.click(within(await row(OTHER)).getByRole('button', { name: 'Load' }));
    await waitFor(() => expect(engineCalls).toEqual([`${MODEL.fileName} loads false`, `load ${OTHER.fileName}`]));
  });

  it('reads nothing more when its download ends after the list is gone', async () => {
    onDisk.partials = [MODEL];
    await openCatalog('paused');
    await userEvent.click(within(await row(MODEL)).getByRole('button', { name: /^Resume/ }));
    await waitFor(() => expect(downloads).toHaveLength(1));
    cleanup();
    const before = listReads;
    await act(async () => finishDownload());
    expect(listReads).toBe(before);
  });

  it('ends the wait when its file is deleted', async () => {
    onDisk.installed = [MODEL];
    await openCatalog('loadFailed');
    await userEvent.click(within(await row(MODEL)).getByRole('button', { name: 'Delete' }));
    expect(getModelReturn()).not.toBeNull();
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Confirm' }));
    expect(getModelReturn()).toBeNull();
  });
});
