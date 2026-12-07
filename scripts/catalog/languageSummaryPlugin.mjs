// `virtual:language-summary`: per shipped language, whether it holds a draft string and its reviewed share,
// computed at build time by the catalog tooling (src/i18n/languageSummary.ts reads it).
import { readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { CATALOG_ROOTS, ENGLISH_FOLDER, languageSummary, languagesIn } from './catalogTools.mjs';

const MODULE_ID = 'virtual:language-summary';

// Production ships the first root only, as the app's catalog glob does.
const rootsOf = (withTestLanguages) => (withTestLanguages ? CATALOG_ROOTS : CATALOG_ROOTS.slice(0, 1));

/** The summary of each language folder the app ships; the test languages join outside production builds. */
export function shippedLanguageSummaries(root, { withTestLanguages }) {
  const folders = Object.assign({}, ...rootsOf(withTestLanguages).map((catalogRoot) => languagesIn(resolve(root, catalogRoot))));
  const english = resolve(root, ENGLISH_FOLDER);
  return Object.fromEntries(
    Object.entries(folders)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([language, folder]) => [language, languageSummary(english, folder)]),
  );
}

/** Every catalog and status file under the roots, so an edit to any of them rebuilds the module. */
function catalogFiles(root, withTestLanguages) {
  return rootsOf(withTestLanguages).flatMap((catalogRoot) => {
    const folder = resolve(root, catalogRoot);
    return readdirSync(folder, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .flatMap((entry) => readdirSync(join(folder, entry.name)).filter((name) => name.endsWith('.json')).map((name) => join(folder, entry.name, name)));
  });
}

/** The Vite plugin that serves the summary module. */
export function languageSummaryPlugin(root) {
  let withTestLanguages = true;
  return {
    name: 'language-summary',
    configResolved(config) {
      withTestLanguages = !config.isProduction;
    },
    resolveId(id) {
      return id === MODULE_ID ? `\0${MODULE_ID}` : null;
    },
    load(id) {
      if (id !== `\0${MODULE_ID}`) return null;
      for (const file of catalogFiles(root, withTestLanguages)) this.addWatchFile(file);
      return `export default ${JSON.stringify(shippedLanguageSummaries(root, { withTestLanguages }))}`;
    },
  };
}
