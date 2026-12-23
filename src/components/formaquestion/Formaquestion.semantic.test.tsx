import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDocsIndex } from '@/lib/docs/docsIndex';
import { surfaceRegistry } from '@/lib/surface/surfaceRegistry';
import { sseReply } from '@/test/aiTextFixtures';
import { helpAi } from '@/test/helpAiFixture';
import { openHelpSettings, stubHelpStream } from '@/test/helpFixtures';
import { renderReporting } from '@/test/surfaceReporter';
import { resetEmbeddingModel, stubEmbeddingDevice, type FakeEmbeddingDevice } from '@/test/fakeEmbeddingWorker';
import { downloads } from '@/lib/downloads/downloadsApp';
import { EMBEDDING_MODEL_FILES, embeddingFileUrl } from '@/lib/embeddingModelFiles';
import { disposeEmbeddingModel, isEmbeddingModelReady, loadEmbeddingModel } from '@/lib/embeddingWorkerClient';
import type { HelpAi } from './useHelpAi';

const ai = vi.hoisted(() => ({ current: null as unknown as HelpAi }));
vi.mock('./useHelpAi', () => ({ useHelpAi: () => ai.current }));

import { Formaquestion } from './Formaquestion';

const PAGES = { Traits: '# 🧬 Traits\n\nA trait changes a stat.\n\n## How to Add a Trait\n\n1. Open the **Traits** tab.\n2. Select **Add Trait**.\n' };
const loadFixture = () => Promise.resolve(createDocsIndex({ pages: PAGES, sidebar: '- [Traits](Traits)\n' }));
const STORAGE_KEY = 'FORMAMORPH_helpSettings';

const storedSemantic = () => (JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{"sources":{}}') as { sources: { semantic?: boolean } }).sources.semantic;
const semanticBox = (dialog: HTMLElement) => within(dialog).getByRole('checkbox', { name: 'Semantic Search' });

async function openSettings() {
  const view = renderReporting(<Formaquestion loadIndex={loadFixture} />);
  fireEvent.click(screen.getByRole('button', { name: 'Help' }));
  const field = await screen.findByRole('textbox', { name: 'Ask a Question' });
  await openHelpSettings();
  return { view, field, dialog: screen.getByRole('dialog', { name: 'Formaquestion Settings' }) };
}

const MB = 1048576;

/** The device's model cache and worker. A download waits for the test to settle it. */
let model: FakeEmbeddingDevice;
const cacheModel = () => { model = stubEmbeddingDevice({ cached: true }); };
const report = (loaded: number, total: number) => act(() => model.report(loaded, total));
const finish = () => act(async () => model.finish());
const fail = (message: string) => act(async () => model.fail(message));
/** Every file arrives, but no load succeeds by itself, as when a file cannot be opened. */
const cacheFiles = () => { model.cached = EMBEDDING_MODEL_FILES.map(embeddingFileUrl); model.holdLoads = true; };
const embeds = () => model.posted.filter(({ cmd }) => cmd === 'embed').length;
const loads = (count: number) => waitFor(() => expect(model.loads()).toBe(count));

beforeEach(() => {
  localStorage.clear();
  model = stubEmbeddingDevice();
  ai.current = helpAi({ revalidate: vi.fn(async () => true) });
});
afterEach(async () => {
  surfaceRegistry.clear(1_000_000);
  cleanup();
  await resetEmbeddingModel();
  vi.unstubAllGlobals();
});

describe('the Semantic Search switch', () => {
  it('is off by default', async () => {
    const { dialog } = await openSettings();
    expect(semanticBox(dialog)).toHaveAttribute('aria-checked', 'false');
  });

  it('starts one download and shows progress, then turns the source on when the model is ready', async () => {
    const { dialog } = await openSettings();
    await userEvent.click(semanticBox(dialog));

    await loads(1);
    expect(semanticBox(dialog)).toHaveAttribute('aria-checked', 'true');
    await report(5 * MB, 20 * MB);
    expect(within(dialog).getByText('5 / 20 MB')).toBeInTheDocument();
    expect(storedSemantic()).not.toBe(true);

    await finish();
    await waitFor(() => expect(within(dialog).queryByText('5 / 20 MB')).toBeNull());
    expect(semanticBox(dialog)).toHaveAttribute('aria-checked', 'true');
    expect(storedSemantic()).toBe(true);
    expect(model.loads()).toBe(1);
  });

  it('goes on at once, with no download, when the model is on the device', async () => {
    cacheModel();
    // An undecided player's switch already went on at the open, so this player has answered.
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ semanticOffer: 'decided' }));
    const { dialog } = await openSettings();
    await userEvent.click(semanticBox(dialog));

    await waitFor(() => expect(storedSemantic()).toBe(true));
    expect(model.loads()).toBe(0);
    expect(within(dialog).queryByRole('progressbar')).toBeNull();
  });

  it('shows the failed state, leaves the source off, and starts a new download on Retry', async () => {
    const { dialog } = await openSettings();
    await userEvent.click(semanticBox(dialog));
    await loads(1);
    await fail('network down');

    expect(await within(dialog).findByText('Model download failed: network down')).toBeInTheDocument();
    expect(semanticBox(dialog)).toHaveAttribute('aria-checked', 'false');
    expect(storedSemantic()).not.toBe(true);

    await userEvent.click(within(dialog).getByRole('button', { name: 'Retry' }));
    await loads(2);
    expect(within(dialog).queryByText(/download failed/)).toBeNull();
    await finish();
    await waitFor(() => expect(storedSemantic()).toBe(true));
  });

  it('joins the download in flight when the switch goes off and on again', async () => {
    const { dialog } = await openSettings();
    await userEvent.click(semanticBox(dialog));
    await loads(1);
    await userEvent.click(semanticBox(dialog));
    expect(semanticBox(dialog)).toHaveAttribute('aria-checked', 'false');
    await userEvent.click(semanticBox(dialog));
    await finish();

    await waitFor(() => expect(storedSemantic()).toBe(true));
    expect(model.loads()).toBe(1);
  });

  it('frees the model when it goes off as the last to hold it, and not before', async () => {
    const { dialog } = await openSettings();
    await userEvent.click(semanticBox(dialog));
    await loads(1);
    await act(async () => { void loadEmbeddingModel('game'); });
    await finish();
    await act(() => disposeEmbeddingModel('game'));
    expect(isEmbeddingModelReady()).toBe(true);
    await userEvent.click(semanticBox(dialog));
    await waitFor(() => expect(isEmbeddingModelReady()).toBe(false));
  });

  it('starts no download when it goes off again before the device has answered', async () => {
    const { dialog } = await openSettings();
    fireEvent.click(semanticBox(dialog));
    fireEvent.click(semanticBox(dialog));
    await act(() => new Promise<void>((resolve) => { setTimeout(resolve, 30); }));
    expect(semanticBox(dialog)).toHaveAttribute('aria-checked', 'false');
    expect(model.loads()).toBe(0);
  });

  it('goes off with nothing to retry when the Downloads list cancels its download, and a later one from the list leaves it off', async () => {
    const { dialog } = await openSettings();
    await userEvent.click(semanticBox(dialog));
    await loads(1);
    await report(5 * MB, 20 * MB);
    await act(async () => downloads().cancel('semanticModel'));
    await waitFor(() => expect(semanticBox(dialog)).toHaveAttribute('aria-checked', 'false'));
    expect(within(dialog).queryByRole('progressbar')).toBeNull();
    expect(within(dialog).queryByRole('button', { name: 'Retry' })).toBeNull();

    await act(async () => downloads().download('semanticModel'));
    await loads(2);
    // The switch does not wait for this one, so its failure is not shown here.
    await fail('network down');
    expect(within(dialog).queryByRole('button', { name: 'Retry' })).toBeNull();
    act(() => downloads().download('semanticModel'));
    await loads(3);
    await finish();
    await waitFor(() => expect(isEmbeddingModelReady()).toBe(false));
    expect(storedSemantic()).not.toBe(true);
    expect(semanticBox(dialog)).toHaveAttribute('aria-checked', 'false');
  });

  it('is named and turned off by Delete in the Downloads list', async () => {
    const { dialog } = await openSettings();
    await userEvent.click(semanticBox(dialog));
    await loads(1);
    await finish();
    await waitFor(() => expect(storedSemantic()).toBe(true));
    expect(downloads().getItems()[0].usedBy).toEqual(['Semantic Search']);
    await act(() => downloads().remove('semanticModel'));
    expect(storedSemantic()).toBe(false);
    expect(semanticBox(dialog)).toHaveAttribute('aria-checked', 'false');
    expect(model.cached).toEqual([]);
    expect(model.loads()).toBe(1);
  });

  it('answers a question sent during the download from the other sources', async () => {
    const fetchSpy = stubHelpStream(sseReply('Select **Add Trait**.'));
    const { dialog, field } = await openSettings();
    await userEvent.click(semanticBox(dialog));
    await loads(1);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Formaquestion Settings' })).toBeNull());

    await userEvent.type(field, 'How do I add a trait?');
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    // Its sources show under either chrome: a toggle under Minimal, a button in the strip under Bubble.
    await screen.findByRole('button', { name: /^Sources/ });

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(embeds()).toBe(0);
  });

  it('leaves no state update behind when the window unmounts during the download', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { view, dialog } = await openSettings();
    await userEvent.click(semanticBox(dialog));
    await loads(1);
    view.unmount();

    await report(1, 2);
    await finish();
    expect(storedSemantic()).not.toBe(true);
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
  });
});

const storedAnswer = () => (JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as { semanticOffer?: string }).semanticOffer;

async function openHelp() {
  const view = renderReporting(<Formaquestion loadIndex={loadFixture} />);
  fireEvent.click(screen.getByRole('button', { name: 'Help' }));
  await screen.findByRole('textbox', { name: 'Ask a Question' });
  return view;
}

describe('Semantic Search at the open of the help window', () => {
  it('turns on with no download when the model is on the device', async () => {
    cacheModel();
    await openHelp();
    await waitFor(() => expect(storedSemantic()).toBe(true));
    expect(storedAnswer()).toBe('decided');
    expect(model.loads()).toBe(0);
  });

  it('stays off and unanswered without the model, and turns on at a later open once the model is there', async () => {
    await openHelp();
    await idle();
    expect(model.loads()).toBe(0);
    expect(storedSemantic()).not.toBe(true);
    expect(storedAnswer()).toBeUndefined();

    await closeHelp();
    cacheModel();
    await reopenHelp();
    await waitFor(() => expect(storedSemantic()).toBe(true));
  });

  it('keeps the stored answer of a player who said no', async () => {
    cacheModel();
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ sources: { semantic: false }, semanticOffer: 'decided' }));
    await openHelp();
    await idle();
    expect(storedSemantic()).toBe(false);
    expect(storedAnswer()).toBe('decided');
  });

  it('stays off at the next open after the player turns it off in Settings', async () => {
    cacheModel();
    const { dialog } = await openSettings();
    await waitFor(() => expect(storedSemantic()).toBe(true));
    await userEvent.click(semanticBox(dialog));
    await userEvent.keyboard('{Escape}');
    await screen.findByRole('textbox', { name: 'Ask a Question' });
    await closeHelp();
    await reopenHelp();
    await idle();
    expect(storedSemantic()).toBe(false);
  });
});

/** The player turned Semantic Search on in an earlier session. */
const storeSwitchOn = () => localStorage.setItem(STORAGE_KEY, JSON.stringify({ sources: { semantic: true }, semanticOffer: 'decided' }));
const closeHelp = async () => {
  fireEvent.click(screen.getByRole('button', { name: 'Close Formaquestion' }));
  await waitFor(() => expect(screen.queryByRole('textbox', { name: 'Ask a Question' })).toBeNull());
};
const reopenHelp = async () => {
  fireEvent.click(screen.getByRole('button', { name: 'Help' }));
  await screen.findByRole('textbox', { name: 'Ask a Question' });
};
/** Gives a download that must not start the time to start. */
const idle = () => act(() => new Promise<void>((resolve) => { setTimeout(resolve, 30); }));
const settingsDialog = () => screen.getByRole('dialog', { name: 'Formaquestion Settings' });

describe('the download of a Semantic Search that is on with its model missing', () => {
  it('starts when the window opens, and shows its progress on the row', async () => {
    storeSwitchOn();
    await openHelp();
    await loads(1);
    await openHelpSettings();
    await report(5 * MB, 20 * MB);
    expect(semanticBox(settingsDialog())).toHaveAttribute('aria-checked', 'true');
    expect(within(settingsDialog()).getByText('5 / 20 MB')).toBeInTheDocument();
    await finish();
    expect(within(settingsDialog()).queryByRole('progressbar')).toBeNull();
    expect(storedSemantic()).toBe(true);
    expect(model.loads()).toBe(1);
  });

  it('does not start before the window opens', async () => {
    storeSwitchOn();
    renderReporting(<Formaquestion loadIndex={loadFixture} />);
    await idle();
    expect(model.loads()).toBe(0);
  });

  it('does not start with the switch off', async () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ semanticOffer: 'decided' }));
    await openHelp();
    await idle();
    expect(model.loads()).toBe(0);
  });

  it('does not start when the switch goes off before the device has answered', async () => {
    let answer = () => {};
    const asked = new Promise<void>((resolve) => { answer = resolve; });
    model.openCache.mockImplementationOnce(async () => { await asked; return { match: async () => undefined }; });
    storeSwitchOn();
    const { dialog } = await openSettings();
    await userEvent.click(semanticBox(dialog));
    expect(semanticBox(dialog)).toHaveAttribute('aria-checked', 'false');
    await act(async () => answer());
    await idle();
    expect(model.loads()).toBe(0);
  });

  it('does not start when the model is on the device', async () => {
    cacheModel();
    storeSwitchOn();
    await openHelp();
    await idle();
    expect(model.loads()).toBe(0);
  });

  it('leaves the switch on after a failure, and a Retry that fails leaves it on too', async () => {
    storeSwitchOn();
    await openHelp();
    await loads(1);
    await fail('network down');
    await openHelpSettings();
    expect(semanticBox(settingsDialog())).toHaveAttribute('aria-checked', 'true');
    expect(within(settingsDialog()).getByText('Model download failed: network down')).toBeInTheDocument();

    await userEvent.click(within(settingsDialog()).getByRole('button', { name: 'Retry' }));
    await loads(2);
    await fail('still down');
    expect(within(settingsDialog()).getByText('Model download failed: still down')).toBeInTheDocument();
    expect(semanticBox(settingsDialog())).toHaveAttribute('aria-checked', 'true');
    expect(storedSemantic()).toBe(true);
  });

  it('tries again once at the next open, and not when the window comes back from its settings', async () => {
    storeSwitchOn();
    await openHelp();
    await loads(1);
    await fail('network down');
    await openHelpSettings();
    await userEvent.keyboard('{Escape}');
    await screen.findByRole('textbox', { name: 'Ask a Question' });
    await idle();
    expect(model.loads()).toBe(1);

    await closeHelp();
    await reopenHelp();
    await loads(2);
    await fail('network down');
    await idle();
    expect(model.loads()).toBe(2);
  });

  it('goes on while the window is closed, and the next open joins it', async () => {
    storeSwitchOn();
    await openHelp();
    await loads(1);
    await closeHelp();
    await reopenHelp();
    await idle();
    await openHelpSettings();
    await report(MB, 2 * MB);
    expect(within(settingsDialog()).getByText('1 / 2 MB')).toBeInTheDocument();
    await finish();
    expect(model.loads()).toBe(1);
  });

  it('joins a download that play started, and a switch that goes off in Settings does not stop it', async () => {
    void loadEmbeddingModel('game');
    await loads(1);
    storeSwitchOn();
    await openHelp();
    await idle();
    await act(() => disposeEmbeddingModel('game'));
    await openHelpSettings();
    await report(MB, 2 * MB);
    expect(within(settingsDialog()).getByText('1 / 2 MB')).toBeInTheDocument();
    await finish();
    expect(model.loads()).toBe(1);
  });

  it('answers a question from the other sources until the model is ready', async () => {
    const fetchSpy = stubHelpStream(sseReply('Select **Add Trait**.'));
    storeSwitchOn();
    await openHelp();
    await loads(1);
    await userEvent.type(screen.getByRole('textbox', { name: 'Ask a Question' }), 'How do I add a trait?');
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    await screen.findByRole('button', { name: /^Sources/ });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(embeds()).toBe(0);
    expect(model.loads()).toBe(1);
  });

  it('does not start when the window unmounts before the device has answered', async () => {
    let answer = () => {};
    const asked = new Promise<void>((resolve) => { answer = resolve; });
    model.openCache.mockImplementationOnce(async () => { await asked; return { match: async () => undefined }; });
    storeSwitchOn();
    const view = await openHelp();
    view.unmount();
    await act(async () => answer());
    await idle();
    expect(model.loads()).toBe(0);
  });

  it('tries a model again at the next open when its files are on the device but did not open', async () => {
    storeSwitchOn();
    await openHelp();
    await loads(1);
    cacheFiles();
    await fail('bad file');
    await closeHelp();
    await reopenHelp();
    await loads(2);
  });
});

describe('a Semantic Search whose files are on the device but did not open', () => {
  it('shows no progress while Retry opens them, and shows the failure when they fail again', async () => {
    const { dialog } = await openSettings();
    await userEvent.click(semanticBox(dialog));
    await loads(1);
    cacheFiles();
    await fail('bad file');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Retry' }));
    await loads(2);
    await waitFor(() => expect(within(dialog).queryByRole('progressbar')).toBeNull());
    await fail('bad file');
    expect(await within(dialog).findByText('Model download failed: bad file')).toBeInTheDocument();
  });
});

describe('a download that play started, in the help window', () => {
  it('shows no progress and no error on the row while the switch is off', async () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ semanticOffer: 'decided' }));
    const play = loadEmbeddingModel('game').catch(() => {});
    await loads(1);
    const { dialog } = await openSettings();
    await report(MB, 2 * MB);
    expect(within(dialog).queryByRole('progressbar')).toBeNull();
    await fail('network down');
    await play;
    expect(within(dialog).queryByText(/download failed/)).toBeNull();
  });
});
