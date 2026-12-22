// @vitest-environment node
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);
const Module = require('node:module');

const RELEASE = {
  tag_name: 'v9.9.9',
  assets: ['app-9.9.9-win.zip', 'app-9.9.9-win.zip.sha512', 'Formamorph-9.9.9-win.zip', 'Formamorph-9.9.9.dmg']
    .map((name) => ({ name, browser_download_url: `https://dl.test/${name}` })),
};

// One fixed profile with a staged payload. Every run writes the same files, so none pile up.
const PROFILE = path.join(os.tmpdir(), 'fm-updater-test');

/** Runs the real updater against a stand-in Electron, which registers its IPC handlers. */
function loadUpdater(electron) {
  const load = Module._load;
  const files = ['./updater.cjs', './winUpdate.cjs'].map((f) => require.resolve(f));
  const forget = () => files.forEach((f) => { delete require.cache[f]; });
  forget();
  Module._load = function (id, ...rest) { return id === 'electron' ? electron : load.call(this, id, ...rest); };
  try {
    require('./updater.cjs').init({ getWindow: () => null });
  } finally {
    Module._load = load;
    forget();
  }
}

describe('the updater on Windows', () => {
  const realPlatform = process.platform;
  let handlers;
  let openExternal;
  let fetched;
  const invoke = (channel, opts) => handlers.get(channel)({}, opts);

  beforeEach(() => {
    const updates = path.join(PROFILE, 'updates');
    const zip = path.join(updates, 'app-9.9.9-win.zip');
    fs.mkdirSync(updates, { recursive: true });
    fs.writeFileSync(zip, 'staged');
    fs.writeFileSync(path.join(updates, 'pending.json'), JSON.stringify({ version: '9.9.9', zip }));
    handlers = new Map();
    openExternal = vi.fn(async () => {});
    fetched = [];
    Object.defineProperty(process, 'platform', { value: 'win32' });
    loadUpdater({
      app: { getPath: () => PROFILE, quit: vi.fn() },
      ipcMain: { handle: (channel, fn) => handlers.set(channel, fn) },
      net: {
        fetch: async (url) => {
          fetched.push(url);
          return url.endsWith('/releases') ? { ok: true, json: async () => [RELEASE] } : { ok: false, status: 404, text: async () => '' };
        },
      },
      shell: { openExternal },
    });
  });
  afterEach(() => {
    Object.defineProperty(process, 'platform', { value: realPlatform });
    vi.unstubAllEnvs();
  });

  describe('with no launcher', () => {
    beforeEach(() => { vi.stubEnv('FORMAMORPH_ROOT', undefined); });

    it('reports the missing launcher', async () => {
      expect(await invoke('update-missing-launcher')).toBe(true);
    });

    it('opens the full zip in the browser and never downloads the payload', async () => {
      expect(await invoke('update-download', { version: 'v9.9.9' })).toEqual({ openedInBrowser: true });
      expect(openExternal.mock.calls).toEqual([['https://dl.test/Formamorph-9.9.9-win.zip']]);
      expect(fetched).toHaveLength(1);
    });

    it('does not resume a staged payload it cannot apply', async () => {
      expect(await invoke('update-pending')).toBeNull();
    });
  });

  describe('started by the launcher', () => {
    beforeEach(() => { vi.stubEnv('FORMAMORPH_ROOT', 'D:\\Games\\Formamorph'); });

    it('reports no missing launcher and resumes a staged payload', async () => {
      expect(await invoke('update-missing-launcher')).toBe(false);
      expect(await invoke('update-pending')).toEqual({ version: '9.9.9' });
    });

    it('downloads the payload in the app', async () => {
      await expect(invoke('update-download', { version: 'v9.9.9' })).rejects.toThrow('HTTP 404');
      expect(fetched).toContain('https://dl.test/app-9.9.9-win.zip');
      expect(openExternal).not.toHaveBeenCalled();
    });
  });
});
