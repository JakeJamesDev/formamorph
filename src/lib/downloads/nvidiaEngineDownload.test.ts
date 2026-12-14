import { describe, expect, it } from 'vitest';
import { cudaBytes, cudaRig, DRIVER_TOO_OLD, NO_CARD } from '@/test/cudaRig';
import { createDownloads } from './downloads';
import { nvidiaEngineDownload } from './nvidiaEngineDownload';

const { download: ALL, unpacked: UNPACKED } = cudaBytes;

/** The module over a fake desktop, once the desktop told its first state. */
async function open(...args: Parameters<typeof cudaRig>) {
  const rig = cudaRig(...args);
  const module = createDownloads([nvidiaEngineDownload(rig.desktop)]);
  await Promise.resolve();
  await Promise.resolve();
  return { ...rig, module, item: () => module.getItems()[0] };
}

describe('the CUDA engine in the downloads module', () => {
  it('is hidden in a browser, and without files where no card can use it', async () => {
    const browser = createDownloads([nvidiaEngineDownload(undefined)]);
    browser.refresh();
    browser.download('nvidiaEngine');
    await browser.remove('nvidiaEngine');
    expect(browser.getItems()[0]).toMatchObject({ hidden: true, phase: 'absent', size: null });

    expect((await open(NO_CARD)).item().hidden).toBe(true);
    expect((await open({ support: DRIVER_TOO_OLD })).item().hidden).toBe(true);
    expect((await open()).item().hidden).toBe(false);
  });

  it('shows an unsupported card its reason while any file is there, and still deletes', async () => {
    for (const files of [{ installed: true }, { olderBytes: 900 }, { partialBytes: 900 }]) {
      const r = await open({ support: DRIVER_TOO_OLD, ...files });
      const bytes = files.installed ? UNPACKED : 900;
      expect(r.item()).toMatchObject({
        hidden: false, phase: 'absent', storedBytes: bytes, size: { bytes, where: 'device' },
        unsupported: 'Your NVIDIA driver is too old for CUDA. Update it to version 580 or later.',
      });
      r.module.download('nvidiaEngine');
      expect(r.calls).toEqual([]);
      await r.module.remove('nvidiaEngine');
      expect(r.item()).toMatchObject({ hidden: true, storedBytes: 0 });
    }
  });

  it('shows files that are left without an NVIDIA card, and still deletes them', async () => {
    for (const files of [{ installed: true }, { olderBytes: 900 }, { partialBytes: 900 }]) {
      const r = await open({ ...NO_CARD, ...files });
      expect(r.item()).toMatchObject({
        hidden: false, storedBytes: files.installed ? UNPACKED : 900,
        unsupported: 'Couldn’t read your NVIDIA driver details, so CUDA isn’t available.',
      });
      await r.module.remove('nvidiaEngine');
      expect(r.item()).toMatchObject({ hidden: true, storedBytes: 0 });
    }
  });

  it('downloads, then names each step after the transfer, and ends ready with the size on the device', async () => {
    const r = await open();
    expect(r.item()).toMatchObject({ phase: 'absent', size: { bytes: ALL, where: 'download' }, storedBytes: 0 });
    r.module.download('nvidiaEngine');
    r.receive(200_000_000);
    expect(r.item()).toMatchObject({ phase: 'downloading', progress: { loaded: 200_000_000, total: ALL }, step: null });
    r.step('verify');
    expect(r.item()).toMatchObject({ phase: 'downloading', step: 'Checking the files…' });
    expect(r.module.getActivity().percent).toBe(100);
    r.step('unpack');
    expect(r.item().step).toBe('Installing…');
    r.module.cancel('nvidiaEngine');
    expect(r.calls).toEqual(['install']);
    r.finish();
    expect(r.item()).toMatchObject({ phase: 'ready', finished: true, size: { bytes: UNPACKED, where: 'device' } });
  });

  it('keeps the partial files on Cancel, and the next download continues from them', async () => {
    const r = await open();
    r.module.download('nvidiaEngine');
    r.receive(200_000_000);
    r.module.cancel('nvidiaEngine');
    expect(r.item()).toMatchObject({ phase: 'absent', error: null, arrived: 200_000_000, storedBytes: 200_000_000 });
    expect(r.module.getActivity().shown).toBe(false);
    r.module.download('nvidiaEngine');
    expect(r.startedFrom()).toBe(200_000_000);
    r.module.cancel('nvidiaEngine');
    await r.module.remove('nvidiaEngine');
    expect(r.item()).toMatchObject({ storedBytes: 0, arrived: 0 });
  });

  it('says that an older version needs new files, and shows a replacement that failed before the page was open', async () => {
    const waiting = await open({ olderBytes: UNPACKED });
    expect(waiting.item()).toMatchObject({ phase: 'absent', notice: expect.stringContaining('CUDA needs new files'), storedBytes: UNPACKED });
    expect(waiting.module.getActivity().shown).toBe(false);

    const offline = await open({ olderBytes: UNPACKED, error: { kind: 'failed', message: 'offline' } });
    expect(offline.item()).toMatchObject({ phase: 'failed', error: expect.stringContaining('offline') });
    expect(offline.module.getActivity().failed).toBe(true);
    offline.module.download('nvidiaEngine');
    expect(offline.item()).toMatchObject({ phase: 'downloading', error: null });
  });

  it('warns about the running engine only while it runs', async () => {
    const r = await open({ installed: true }, 'ready');
    expect(r.item().deleteWarning).toMatch(/stops the engine/);
    r.setEngine('stopped');
    expect(r.item().deleteWarning).toBeNull();
    r.setEngine('loading');
    expect(r.item().deleteWarning).toMatch(/stops the engine/);
  });
});
