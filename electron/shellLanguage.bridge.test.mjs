// @vitest-environment jsdom
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setUiLanguage } from '../src/i18n/uiLanguage';
import shellLanguage from './shellLanguage.cjs';

const { CATALOG_DIR, TEST_CATALOG_DIR, createShellText, listenForUiLanguage, readSavedCopy, regionLocaleArg } = shellLanguage;

/** Runs the real preload against a fake IPC that dispatches into the main process's handlers. */
function loadPreload({ handlers, argv }) {
  let exposed = null;
  const electron = {
    contextBridge: { exposeInMainWorld: (_name, api) => { exposed = api; } },
    ipcRenderer: {
      invoke: async (channel, ...args) => {
        const handler = handlers.get(channel);
        if (!handler) throw new Error(`No handler for ${channel}`);
        return handler({}, ...args);
      },
      on: () => {},
      removeListener: () => {},
      sendSync: () => undefined,
    },
  };
  const source = fs.readFileSync(path.resolve('electron/preload.cjs'), 'utf8');
  new Function('require', 'process', source)((id) => (id === 'electron' ? electron : undefined), { argv, platform: process.platform });
  return exposed;
}

let profileDir;
let handlers;
beforeEach(() => {
  profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fm-shell-bridge-'));
  handlers = new Map();
});
afterEach(() => {
  delete window.formamorphDesktop;
  localStorage.clear();
  fs.rmSync(profileDir, { recursive: true, force: true });
});

describe('the UI Language message path', () => {
  it('carries a choice changed in the app to the main process and onto disk', async () => {
    const shellText = createShellText({ profileDir, device: ['en-US'], catalogDirs: [CATALOG_DIR, TEST_CATALOG_DIR] });
    listenForUiLanguage({ handle: (channel, handler) => handlers.set(channel, handler) }, shellText);
    window.formamorphDesktop = loadPreload({ handlers, argv: [] });

    await setUiLanguage('qaa', ['en', 'qaa']);
    // The bridge call is not awaited by the app; let it settle.
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(readSavedCopy(profileDir)).toBe('qaa');
    expect(shellText.language()).toBe('qaa');

    await setUiLanguage(null, ['en', 'qaa']);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(readSavedCopy(profileDir)).toBeNull();
    expect(shellText.language()).toBe('en');
  });

  it('ignores a malformed value from the page and keeps the old copy', async () => {
    const shellText = createShellText({ profileDir, device: ['en-US'], catalogDirs: [CATALOG_DIR, TEST_CATALOG_DIR] });
    listenForUiLanguage({ handle: (channel, handler) => handlers.set(channel, handler) }, shellText);
    const bridge = loadPreload({ handlers, argv: [] });
    expect(await bridge.setUiLanguage('qaa')).toBe(true);
    expect(await bridge.setUiLanguage('"><script>')).toBe(false);
    expect(readSavedCopy(profileDir)).toBe('qaa');
  });

  it('hands the app the regional-format locale the main process passes', () => {
    expect(loadPreload({ handlers, argv: ['electron', regionLocaleArg('fi-FI')] }).regionLocale).toBe('fi-FI');
    expect(loadPreload({ handlers, argv: ['electron'] }).regionLocale).toBe('');
  });
});
