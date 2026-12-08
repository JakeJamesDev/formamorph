// @vitest-environment node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import shellLanguage from './shellLanguage.cjs';
import leavePrompt from './leavePrompt.cjs';
import { GENERATED_LANGUAGE } from './generatedLanguage.cjs';

const { CATALOG_DIR, TEST_CATALOG_DIR, SAVED_COPY_FILE, createShellText, startShellText, readSavedCopy, savedCopyDir, regionLocaleArg, isLanguageTag } = shellLanguage;
const { leavePromptOptions, confirmLeave } = leavePrompt;

const WITH_TEST_LANGUAGE = [CATALOG_DIR, TEST_CATALOG_DIR];
const ENGLISH_TITLE = 'Unsaved Changes';
const TEST_TITLE = 'Ûñšáṽéð Çĥáñĝéš';

let profileDir;
beforeEach(() => {
  profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fm-shell-language-'));
});
afterEach(() => {
  fs.rmSync(profileDir, { recursive: true, force: true });
});

const writeCopy = (content) => fs.writeFileSync(path.join(profileDir, SAVED_COPY_FILE), content);
const shell = (device) => createShellText({ profileDir, device, catalogDirs: WITH_TEST_LANGUAGE });

/** An Electron `app` that refuses the regional-format locale until `ready()` is called, as Electron does. */
function fakeApp({ isPackaged = false, device = ['en-US'], systemLocale = 'en-US' } = {}) {
  let isReady = false;
  let markReady;
  const whenReady = new Promise((resolve) => { markReady = resolve; });
  return {
    isPackaged,
    getPath: () => profileDir,
    getPreferredSystemLanguages: () => device,
    getSystemLocale: () => {
      if (!isReady) throw new Error('app.getSystemLocale() can only be called after app is ready');
      return systemLocale;
    },
    whenReady: () => whenReady,
    ready: async () => {
      isReady = true;
      markReady();
      await whenReady;
    },
  };
}

describe('the shell language with no saved copy', () => {
  it('follows the first shipped language in the operating system list', () => {
    expect(shell(['ja-JP', 'qaa', 'en-US']).language()).toBe('qaa');
    expect(leavePromptOptions(shell(['ja-JP', 'qaa'])).title).toBe(TEST_TITLE);
  });

  it('falls back to English when no listed language is shipped', () => {
    const text = shell(['ja-JP', 'ko']);
    expect(text.language()).toBe('en');
    expect(leavePromptOptions(text).title).toBe(ENGLISH_TITLE);
  });
});

describe('the shell language with a saved copy', () => {
  it('follows the copy over the operating system list', () => {
    writeCopy(JSON.stringify({ language: 'qaa' }));
    expect(shell(['en-US']).language()).toBe('qaa');
    writeCopy(JSON.stringify({ language: 'en' }));
    expect(shell(['qaa']).language()).toBe('en');
  });

  it('reads a corrupt or malformed copy as no copy, without throwing', () => {
    writeCopy('{not json');
    expect(readSavedCopy(profileDir)).toBeNull();
    expect(shell(['qaa']).language()).toBe('qaa');
    writeCopy(JSON.stringify({ language: '<script>' }));
    expect(readSavedCopy(profileDir)).toBeNull();
  });
});

describe('the copy the app sends', () => {
  it('stores a choice on disk and switches the text at once', () => {
    const text = shell(['en-US']);
    expect(text.setSaved('qaa')).toBe(true);
    expect(readSavedCopy(profileDir)).toBe('qaa');
    expect(leavePromptOptions(text).title).toBe(TEST_TITLE);
  });

  it('clears the choice with null, so the operating system list decides again', () => {
    writeCopy(JSON.stringify({ language: 'qaa' }));
    const text = shell(['en-US']);
    expect(text.setSaved(null)).toBe(true);
    expect(readSavedCopy(profileDir)).toBeNull();
    expect(text.language()).toBe('en');
  });

  it('still switches, and says so, when the copy cannot be written', () => {
    const blocked = path.join(profileDir, 'file');
    fs.writeFileSync(blocked, '');
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    // A file where the profile folder should be makes the write fail.
    const text = createShellText({ profileDir: blocked, device: ['en-US'], catalogDirs: WITH_TEST_LANGUAGE });
    expect(text.setSaved('qaa')).toBe(false);
    expect(text.language()).toBe('qaa');
    expect(logged).toHaveBeenCalledOnce();
    logged.mockRestore();
  });

  it.each([['a script', '<script>'], ['a number', 42], ['an object', {}], ['a long string', `en-${'x'.repeat(40)}`], ['undefined', undefined]])(
    'ignores %s and keeps the old copy',
    (_label, value) => {
      const text = shell(['en-US']);
      text.setSaved('qaa');
      expect(text.setSaved(value)).toBe(false);
      expect(readSavedCopy(profileDir)).toBe('qaa');
      expect(text.language()).toBe('qaa');
    },
  );
});

describe('a dialog with no window', () => {
  it('reads the saved copy when nothing but the shell text exists', () => {
    writeCopy(JSON.stringify({ language: 'qaa' }));
    const dialog = { showMessageBoxSync: vi.fn(() => 1) };
    // No window exists: the box is built from the shell text alone.
    confirmLeave(null, dialog, shell([]))({ preventDefault: vi.fn() });
    expect(dialog.showMessageBoxSync).toHaveBeenCalledWith(null, expect.objectContaining({ title: TEST_TITLE, buttons: ['Ļéáṽé', 'Šţáý'] }));
  });

  it('starts from the launcher profile in a handoff start, where no window and no profile switch exist yet', () => {
    const root = path.join(profileDir, 'root');
    fs.mkdirSync(path.join(root, 'userdata'), { recursive: true });
    fs.writeFileSync(path.join(root, 'userdata', SAVED_COPY_FILE), JSON.stringify({ language: 'qaa' }));
    const text = startShellText({ app: fakeApp(), env: {}, handoffLauncher: path.join(root, 'Formamorph.exe') });
    expect(leavePromptOptions(text).title).toBe(TEST_TITLE);
  });

  it('starts before the app is ready and takes the regional-format locale once it is', async () => {
    const app = fakeApp({ device: ['en-US'], systemLocale: 'de-DE' });
    const text = startShellText({ app, env: {} });
    const changed = vi.fn();
    text.onChange(changed);
    expect(text.pick()).toEqual({ language: 'en', formatLocale: 'en-US' });
    await app.ready();
    expect(text.pick()).toEqual({ language: 'en', formatLocale: 'en-DE' });
    expect(changed).toHaveBeenCalledOnce();
  });

  it('is created at the top level of the main process, before the launcher handoff notice', () => {
    const main = fs.readFileSync(new URL('./main.cjs', import.meta.url), 'utf8');
    // The handoff notice is the one dialog that opens before any window; a call inside a branch would not be at column 0.
    const created = main.search(/^const shellText = startShellText\(/m);
    expect(created).toBeGreaterThan(-1);
    expect(created).toBeLessThan(main.indexOf('handOff({'));
  });
});

describe('where the saved copy lives', () => {
  it('uses the launcher profile for a handoff start, which runs before the profile is set', () => {
    const dir = savedCopyDir({ env: {}, handoffLauncher: 'C:\\Games\\Formamorph\\Formamorph.exe', defaultUserData: 'C:\\AppData\\Formamorph' });
    expect(dir).toBe(path.join('C:\\Games\\Formamorph', 'userdata'));
  });

  it('uses the portable profile of a launcher start, else the default user data', () => {
    expect(savedCopyDir({ env: { FORMAMORPH_ROOT: '/games/fm' }, handoffLauncher: null, defaultUserData: '/profile/default' })).toBe(path.join('/games/fm', 'userdata'));
    expect(savedCopyDir({ env: {}, handoffLauncher: null, defaultUserData: '/profile/default' })).toBe('/profile/default');
  });
});

describe('the shell catalog', () => {
  it('exists for every shipped language, so the shell and the app pick from the same list', () => {
    const languages = fs.readdirSync(CATALOG_DIR);
    expect(languages).toContain('en');
    for (const language of languages) expect(fs.existsSync(path.join(CATALOG_DIR, language, 'shell.json')), language).toBe(true);
  });

  it('builds the generated test language from English in an unpackaged start only', () => {
    const start = (isPackaged) => startShellText({ app: fakeApp({ isPackaged, device: [GENERATED_LANGUAGE] }), env: {} });
    expect(start(false).language()).toBe(GENERATED_LANGUAGE);
    expect(leavePromptOptions(start(false))).toMatchObject({ title: TEST_TITLE, buttons: ['Ļéáṽé', 'Šţáý'] });
    expect(start(true).language()).toBe('en');
  });

  it('reads the English proof dialog without the web bundler', () => {
    const text = createShellText({ profileDir, device: ['qaa'] });
    // The packaged catalog list has no test language.
    expect(text.language()).toBe('en');
    expect(leavePromptOptions(text)).toMatchObject({ title: ENGLISH_TITLE, message: 'Leave without saving?', buttons: ['Leave', 'Stay'] });
  });
});

describe('the regional-format locale argument', () => {
  it('carries a well-formed tag and drops anything else', () => {
    expect(regionLocaleArg('fi-FI')).toBe('--formamorph-region-locale=fi-FI');
    expect(regionLocaleArg('en_GB')).toBe('--formamorph-region-locale=en-GB');
    expect(regionLocaleArg('')).toBe('--formamorph-region-locale=');
    expect(regionLocaleArg('x;rm -rf')).toBe('--formamorph-region-locale=');
  });

  it('accepts only short well-formed tags', () => {
    expect(isLanguageTag('pt-BR')).toBe(true);
    expect(isLanguageTag('zh-Hant-TW')).toBe(true);
    expect(isLanguageTag('e')).toBe(false);
    expect(isLanguageTag('en--US')).toBe(false);
  });
});
