import { afterEach, describe, expect, it } from 'vitest';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CudaEngineRow, useCudaStatus } from '@/components/modals/CudaEngineRow';
import { TooltipProvider } from '@/components/ui/tooltip';
import { createDownloads, type Downloads } from '@/lib/downloads/downloads';
import { nvidiaEngineDownload } from '@/lib/downloads/nvidiaEngineDownload';
import type { CudaInstallError } from '@/lib/imageGen/desktop';
import { useLocalLlmStatus } from '@/lib/useLocalLlmStatus';
import { cudaRig, DRIVER_TOO_OLD, NO_CARD } from '@/test/cudaRig';
import { DownloadsList } from './DownloadsList';

afterEach(() => { delete window.formamorphDesktop; });

function Both({ source }: { source: Downloads }) {
  const engine = useLocalLlmStatus();
  const status = useCudaStatus();
  return (
    <TooltipProvider>
      <section aria-label="list"><DownloadsList source={source} /></section>
      <section aria-label="panel"><CudaEngineRow engine={engine} status={status} /></section>
    </TooltipProvider>
  );
}

/** The list and the engine panel over one fake desktop. */
async function open(...args: Parameters<typeof cudaRig>) {
  const rig = cudaRig(...args);
  window.formamorphDesktop = rig.desktop as unknown as Window['formamorphDesktop'];
  const source = createDownloads([nvidiaEngineDownload(window.formamorphDesktop)]);
  await act(async () => {});
  const view = render(<Both source={source} />);
  await act(async () => {});
  return { ...rig, source, view, list: within(screen.getByRole('region', { name: 'list' })), panel: within(screen.getByRole('region', { name: 'panel' })) };
}
const button = (name: string | RegExp) => ({ name });

describe('the CUDA Engine row beside the engine panel', () => {
  it('follows a download started in the panel', async () => {
    const user = userEvent.setup();
    const r = await open();
    expect(r.list.getByText('597 MB download')).toBeInTheDocument();
    await user.click(r.panel.getByRole('button', button('Download (597 MB)')));
    act(() => r.receive(200_000_000));
    expect(r.list.getByText('200 MB of 597 MB')).toBeInTheDocument();
    act(() => r.step('verify'));
    for (const place of [r.list, r.panel]) {
      expect(place.getByText('Checking the files…')).toBeInTheDocument();
      expect(place.queryByRole('button', button(/Cancel/))).toBeNull();
    }
    act(() => r.finish());
    expect(r.list.getByText('779 MB on this device')).toBeInTheDocument();
  });

  it('starts a download that the panel follows, and Cancel leaves both with the part that arrived', async () => {
    const user = userEvent.setup();
    const r = await open();
    await user.click(r.list.getByRole('button', button('Download CUDA Engine')));
    act(() => r.receive(200_000_000));
    expect(r.panel.getByText('200 MB of 597 MB')).toBeInTheDocument();
    await user.click(r.list.getByRole('button', button('Cancel CUDA Engine Download')));
    expect(r.list.getByText('200 MB of 597 MB downloaded')).toBeInTheDocument();
    expect(r.panel.getByText('200 MB of 597 MB downloaded')).toBeInTheDocument();
    expect(r.panel.getByRole('button', button('Resume Download'))).toBeEnabled();
  });

  it.each<CudaInstallError>([
    { kind: 'no-space', neededBytes: 1_363_265_321, freeBytes: 800_000_000 },
    { kind: 'digest', asset: 'cudart.zip' },
    { kind: 'failed', message: 'HTTP 503' },
  ])('words the error $kind as the panel does', async (error) => {
    const r = await open();
    await act(async () => { await r.desktop.cuda.install(); });
    act(() => r.fail(error));
    const text = r.panel.getByText(/Not enough free space|was damaged|download failed/).textContent!;
    expect(r.list.getByText(text)).toBeInTheDocument();
    expect(r.list.getByRole('button', button('Retry CUDA Engine Download'))).toBeEnabled();
  });

  it('asks before Delete, and says what happens to a running engine', async () => {
    const user = userEvent.setup();
    const r = await open({ installed: true }, 'ready');
    await user.click(r.list.getByRole('button', button('Delete CUDA Engine')));
    const dialog = screen.getByRole('alertdialog', { name: 'Delete CUDA Engine?' });
    expect(dialog).toHaveTextContent('This frees 779 MB. This stops the engine and unloads your model. You can load it again afterward. Without CUDA, the built-in engine uses Vulkan.');
    expect(r.calls).toEqual([]);
    act(() => r.setEngine('stopped'));
    expect(dialog).not.toHaveTextContent('stops the engine');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
    expect(r.calls).toEqual(['remove']);
    expect(r.list.getByText('597 MB download')).toBeInTheDocument();
  });

  it('keeps the row of an unsupported card until the list closes, with Delete off once the files are gone', async () => {
    const user = userEvent.setup();
    const r = await open({ support: DRIVER_TOO_OLD, partialBytes: 200_000_000 });
    expect(r.list.getByText('Your NVIDIA driver is too old for CUDA. Update it to version 580 or later.')).toBeInTheDocument();
    expect(r.list.getByRole('button', button('Download CUDA Engine'))).toBeDisabled();
    expect(r.panel.getByRole('button', button('Remove'))).toBeEnabled();
    await user.click(r.list.getByRole('button', button('Delete CUDA Engine')));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    expect(r.list.getByRole('button', button('Delete CUDA Engine'))).toBeDisabled();
    r.view.unmount();
    render(<TooltipProvider><DownloadsList source={r.source} /></TooltipProvider>);
    expect(screen.queryByRole('button', { name: 'Delete CUDA Engine' })).toBeNull();
  });

  it('deletes files that are left without an NVIDIA card, where the panel has no row', async () => {
    const user = userEvent.setup();
    const r = await open({ ...NO_CARD, installed: true });
    expect(r.panel.queryByRole('button')).toBeNull();
    expect(r.list.getByText('779 MB on this device')).toBeInTheDocument();
    expect(r.list.getByRole('button', button('Download CUDA Engine'))).toBeDisabled();
    await user.click(r.list.getByRole('button', button('Delete CUDA Engine')));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    expect(r.calls).toEqual(['remove']);
    expect(r.list.getByRole('button', button('Delete CUDA Engine'))).toBeDisabled();
  });

  it('adds no row to a list that is open when the card is found', async () => {
    const r = await open(NO_CARD);
    Object.assign(r.machine, { nvidia: true, support: { supported: true } });
    act(() => r.push());
    expect(r.source.getItems()[0].hidden).toBe(false);
    expect(r.list.queryByRole('button', button('Download CUDA Engine'))).toBeNull();
  });
});
