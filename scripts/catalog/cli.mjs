// Command wrappers for the catalog tooling. Run from the repo root:
//   node scripts/catalog/cli.mjs status <language>
//   node scripts/catalog/cli.mjs summary
//   node scripts/catalog/cli.mjs snapshot [--out <file>]
//   node scripts/catalog/cli.mjs mark <language> <draft|reviewed> (--all | <namespace>:<key> ...)
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CATALOG_ROOTS, ENGLISH_FOLDER, catalogSnapshot, languageStatus, languageSummary, languagesIn, markStrings, translatedKeys } from './catalogTools.mjs';

const folderOf = (language) => {
  const folder = CATALOG_ROOTS.map((root) => join(root, language)).find((candidate) => existsSync(candidate));
  if (!folder || language === 'en') throw new Error(`No catalog folder for "${language}" other than English.`);
  return folder;
};

const print = (value) => console.log(JSON.stringify(value, null, 2));

const commands = {
  status: ([language]) => print(languageStatus(ENGLISH_FOLDER, folderOf(language))),
  summary: () => {
    const languages = Object.assign({}, ...CATALOG_ROOTS.map(languagesIn));
    print(Object.fromEntries(Object.entries(languages).map(([language, folder]) => [language, languageSummary(ENGLISH_FOLDER, folder)])));
  },
  // The uploaded catalogs are the shipped ones: the test language never reaches the server.
  snapshot: (args) => {
    const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
    const body = `${JSON.stringify(catalogSnapshot(version, ENGLISH_FOLDER, languagesIn(CATALOG_ROOTS[0])), null, 2)}\n`;
    const out = args[args.indexOf('--out') + 1];
    if (args.includes('--out') && out) writeFileSync(out, body);
    else process.stdout.write(body);
  },
  mark: ([language, state, ...names]) => {
    const folder = folderOf(language);
    const keys = names.includes('--all')
      ? translatedKeys(folder)
      : names.map((name) => {
          const [namespace, key] = name.split(/:(.*)/s);
          return { namespace, key };
        });
    markStrings(ENGLISH_FOLDER, folder, keys, state);
    console.log(`Marked ${keys.length} ${language} strings ${state}.`);
  },
};

const [command, ...args] = process.argv.slice(2);
if (!(command in commands)) {
  console.error('Usage: node scripts/catalog/cli.mjs status <language> | summary | snapshot [--out <file>] | mark <language> <draft|reviewed> (--all | <namespace>:<key> ...)');
  process.exit(1);
}
try {
  commands[command](args);
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
