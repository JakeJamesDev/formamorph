// The shell's own text: the UI Language pick, the shell catalog and the main process's copy of the saved choice.
const fs = require('node:fs');
const path = require('node:path');
const i18next = require('i18next');
const { pickUiLanguage } = require('./uiLanguage.cjs');
const { GENERATED_LANGUAGE, generatedCatalog } = require('./generatedLanguage.cjs');
const { EVERY_DECIMAL, FIXED_FORMAT_LOCALE, formatLocaleOf, regionOf } = require('./formatLocaleRule.cjs');
const { portableUserDataDir } = require('./portableProfile.cjs');

const ENGLISH = 'en';
const NAMESPACE = 'shell';
const SAVED_COPY_FILE = 'ui-language.json';

// Inside app.asar too: electron-builder.yml ships these files at the same relative path.
const CATALOG_DIR = path.join(__dirname, '..', 'src', 'i18n', 'locales');
const TEST_CATALOG_DIR = path.join(__dirname, '..', 'src', 'i18n', 'testLocales');

const MAX_TAG_LENGTH = 35;
const LANGUAGE_TAG = /^[A-Za-z]{2,8}(?:-[A-Za-z0-9]{1,8})*$/;

/** True for a short, well-formed BCP 47 language tag. */
function isLanguageTag(value) {
  return typeof value === 'string' && value.length <= MAX_TAG_LENGTH && LANGUAGE_TAG.test(value);
}

// The sandboxed preload cannot require this file, so it repeats these two names.
const UI_LANGUAGE_CHANNEL = 'ui-language-saved';
const REGION_LOCALE_ARG = '--formamorph-region-locale=';

/** The operating system's regional-format locale as a tag, or empty when it is not one. */
function regionTag(systemLocale) {
  const tag = typeof systemLocale === 'string' ? systemLocale.replace(/_/g, '-') : '';
  return isLanguageTag(tag) ? tag : '';
}

/** The renderer argument that carries the operating system's regional-format locale, empty when it is not a tag. */
function regionLocaleArg(systemLocale) {
  return REGION_LOCALE_ARG + regionTag(systemLocale);
}

/** The saved copy in a profile folder, or null when it is missing, unreadable or malformed. */
function readSavedCopy(profileDir) {
  try {
    const { language } = JSON.parse(fs.readFileSync(path.join(profileDir, SAVED_COPY_FILE), 'utf8'));
    return isLanguageTag(language) ? language : null;
  } catch {
    return null;
  }
}

/** Each language's shell catalog found in the folders, later folders adding languages. Unreadable files are skipped. */
function readCatalogs(dirs) {
  const catalogs = {};
  for (const dir of dirs) {
    let languages = [];
    try { languages = fs.readdirSync(dir); } catch { continue; }
    for (const language of languages) {
      try {
        catalogs[language] = JSON.parse(fs.readFileSync(path.join(dir, language, `${NAMESPACE}.json`), 'utf8'));
      } catch {
        // No shell catalog for this language.
      }
    }
  }
  return catalogs;
}

/** The catalogs in the folders, with the generated test language built from English when asked. */
function shellCatalogs(catalogDirs, generated) {
  const catalogs = readCatalogs(catalogDirs);
  if (generated && catalogs[ENGLISH]) catalogs[GENERATED_LANGUAGE] = generatedCatalog(catalogs[ENGLISH]);
  return catalogs;
}

/** An i18next instance over the shell catalogs. `{{value, number}}` formats in `formatLocale()`. */
function catalogInstance({ catalogs, language, formatLocale }) {
  const instance = i18next.createInstance();
  void instance.init({
    lng: language,
    fallbackLng: ENGLISH,
    ns: [NAMESPACE],
    defaultNS: false,
    resources: Object.fromEntries(Object.entries(catalogs).map(([tag, bundle]) => [tag, { [NAMESPACE]: bundle }])),
    initAsync: false,
    enableSelector: 'strict',
    // Native dialogs show plain text.
    interpolation: { escapeValue: false },
  });
  // The built-in `number` reads the language alone, so it would miss the region.
  instance.services.formatter?.add('number', (value) => (
    typeof value === 'number' ? new Intl.NumberFormat(formatLocale(), EVERY_DECIMAL).format(value) : String(value)
  ));
  return instance;
}

/** The profile folder that holds the saved copy. A launcher handoff start reads the profile the launcher start will use. */
function savedCopyDir({ env, handoffLauncher, defaultUserData }) {
  const launcherEnv = handoffLauncher ? { FORMAMORPH_ROOT: path.win32.dirname(handoffLauncher) } : env;
  return portableUserDataDir(launcherEnv) ?? defaultUserData;
}

/**
 * The shell's text instance. It reads the saved copy and the catalogs at once, so a dialog can use it before any window exists.
 * `setSaved` takes the app's choice, or null to clear it, and switches the language at once.
 * `generated` adds the generated test language, built from the English catalog. `region` is the operating system's
 * regional-format locale, which sets the number format with the picked language, as the page's format rule does.
 * `setRegion` takes it later, for a start that can read it only once the app is ready.
 */
function createShellText({ profileDir, device = [], catalogDirs = [CATALOG_DIR], generated = false, region = '' }) {
  const catalogs = shellCatalogs(catalogDirs, generated);
  const shipped = [...new Set([ENGLISH, ...Object.keys(catalogs)])];
  let saved = readSavedCopy(profileDir);
  const pickLanguage = () => pickUiLanguage({ saved, platform: null, device, shipped });
  // The page's rule: the regional-format locale, else the first preferred language's region.
  const regionFrom = (systemLocale) => regionOf(regionTag(systemLocale)) ?? regionOf(device[0]);
  let deviceRegion = regionFrom(region);
  const formatLocale = () => formatLocaleOf(instance.language, deviceRegion);
  const instance = catalogInstance({ catalogs, language: pickLanguage(), formatLocale });
  const listeners = new Set();

  return {
    t: (selector, values) => instance.t(selector, values),
    language: () => instance.language,
    /** The language and the format locale, as a process that follows this pick takes them. */
    pick: () => ({ language: instance.language, formatLocale: formatLocale() }),
    /** Calls `listener` after each language switch. */
    onChange(listener) {
      listeners.add(listener);
    },
    /**
     * Takes the app's choice and switches to it. Returns false for a value that is not a tag or null, which it ignores,
     * and for a choice it could not write to disk, which lasts until the app quits.
     */
    setSaved(value) {
      if (value !== null && !isLanguageTag(value)) return false;
      let written = true;
      try {
        fs.mkdirSync(profileDir, { recursive: true });
        fs.writeFileSync(path.join(profileDir, SAVED_COPY_FILE), JSON.stringify({ language: value }));
      } catch (err) {
        written = false;
        console.error('Saving the UI Language copy failed:', err);
      }
      saved = value;
      void instance.changeLanguage(pickLanguage());
      for (const listener of listeners) listener();
      return written;
    },
    /** Takes the operating system's regional-format locale and calls the listeners. */
    setRegion(systemLocale) {
      deviceRegion = regionFrom(systemLocale);
      for (const listener of listeners) listener();
    },
  };
}

/**
 * The shell text of a process that follows the main process's pick, such as the engine host: English in the fixed
 * format until `setLanguage` names a language. The main process sends only a language it picked, so the test
 * languages show in unpackaged starts only.
 */
function createPinnedShellText({ catalogDirs = [CATALOG_DIR, TEST_CATALOG_DIR] } = {}) {
  let locale = FIXED_FORMAT_LOCALE;
  const instance = catalogInstance({ catalogs: shellCatalogs(catalogDirs, true), language: ENGLISH, formatLocale: () => locale });
  return {
    t: (selector, values) => instance.t(selector, values),
    language: () => instance.language,
    /** Takes the main process's language and format locale. Returns false for a value that is not a tag, which it ignores. */
    setLanguage({ language, formatLocale } = {}) {
      if (!isLanguageTag(language) || !isLanguageTag(formatLocale)) return false;
      locale = formatLocale;
      void instance.changeLanguage(language);
      return true;
    },
  };
}

let current = null;

/** Makes `text` the shell text that `shellT` reads in this process. */
function useShellText(text) {
  current = text;
}

/** A sentence from the shell catalog in this process's shell text: English until a start sets one with `useShellText`. */
function shellT(selector, values) {
  current ??= createPinnedShellText({ catalogDirs: [CATALOG_DIR] });
  return current.t(selector, values);
}

/**
 * The shell text the main process starts with, from the profile this start's dialogs belong to. It is ready before
 * the app is; the regional-format locale joins once the app is ready, since Electron reads it only then.
 */
function startShellText({ app, env, handoffLauncher }) {
  const text = createShellText({
    profileDir: savedCopyDir({ env, handoffLauncher, defaultUserData: app.getPath('userData') }),
    device: app.getPreferredSystemLanguages(),
    // Unpackaged starts also read the hand-written test language and build the generated one.
    catalogDirs: app.isPackaged ? [CATALOG_DIR] : [CATALOG_DIR, TEST_CATALOG_DIR],
    generated: !app.isPackaged,
  });
  void app.whenReady().then(() => text.setRegion(app.getSystemLocale()));
  return text;
}

/** Takes the app's saved choice over IPC into the shell's copy. */
function listenForUiLanguage(ipcMain, shellText) {
  ipcMain.handle(UI_LANGUAGE_CHANNEL, (_event, tag) => shellText.setSaved(tag));
}

module.exports = {
  shellT, useShellText, createPinnedShellText,
  UI_LANGUAGE_CHANNEL, listenForUiLanguage, REGION_LOCALE_ARG, regionLocaleArg, CATALOG_DIR, TEST_CATALOG_DIR, SAVED_COPY_FILE,
  isLanguageTag, readSavedCopy, savedCopyDir, createShellText, startShellText,
};
