// Command wrappers for the catalog tooling. Run from the repo root:
//   node scripts/catalog/cli.mjs status <language>
//   node scripts/catalog/cli.mjs summary
//   node scripts/catalog/cli.mjs snapshot [--out <file>]
//   node scripts/catalog/cli.mjs mark <language> <draft|reviewed> (--all | <namespace>:<key> ...)
//   node scripts/catalog/cli.mjs export [--from <file>] [--skip <id>,...] [--report <file>]
//   node scripts/catalog/cli.mjs upload
//   node scripts/catalog/cli.mjs missing [<language>] [--english <folder> ...] [--folder <folder> ...]
//   node scripts/catalog/cli.mjs draft <language> --from <file> [--english <folder> ...] [--folder <folder> ...]
//   node scripts/catalog/cli.mjs backtranslate [--report <file>] [--from <file>]
// `export` without `--from` and `upload` read FORMAMORPH_API_BASE and FORMAMORPH_STAFF_TOKEN.
// The server's catalog is a second root: `locales/` of the FormamorphServer folder beside the main checkout,
// or of FORMAMORPH_SERVER_DIR. Every command but `backtranslate` and a copy run needs it.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import {
  CATALOG_ROOTS,
  ENGLISH_FOLDER,
  catalogSnapshot,
  exportCorrections,
  fillBackTranslations,
  languageStatus,
  languageSummary,
  languagesIn,
  markStrings,
  missingStrings,
  needsBackTranslation,
  translatedKeys,
  writeDrafts,
} from './catalogTools.mjs';
import { testsForKeys } from './keyTests.mjs';
import { fetchAccepted, serverFrom, uploadSnapshot } from './server.mjs';

const DEFAULT_REPORT = '.scratch/catalog-export/report.json';

/** The server repo: FORMAMORPH_SERVER_DIR, else the FormamorphServer folder beside the main checkout (worktrees too). */
let foundServerRepo = null;
const serverRepo = () => {
  if (foundServerRepo) return foundServerRepo;
  if (process.env.FORMAMORPH_SERVER_DIR?.trim()) foundServerRepo = resolve(process.env.FORMAMORPH_SERVER_DIR.trim());
  else {
    const common = execFileSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { encoding: 'utf8' }).trim();
    foundServerRepo = join(dirname(dirname(common)), 'FormamorphServer');
  }
  return foundServerRepo;
};

/** The server's catalog root; throws naming the folder when its English catalog is absent. */
const serverLocales = () => {
  const locales = join(serverRepo(), 'locales');
  if (!existsSync(join(locales, 'en'))) throw new Error(`No server catalog at ${join(locales, 'en')}. Check out FormamorphServer beside this repo, or set FORMAMORPH_SERVER_DIR.`);
  return locales;
};

/** English across both roots. */
const englishCatalog = () => [ENGLISH_FOLDER, join(serverLocales(), 'en')];

/** A language across both roots: its client folder and its server folder, which may not exist yet. */
const catalogOf = (language, clientFolder) => [clientFolder, join(serverLocales(), language)];

/** Every client language other than English, under the given client roots: code → catalog. */
const catalogsIn = (roots) => Object.fromEntries(Object.entries(Object.assign({}, ...roots.map(languagesIn))).map(([language, folder]) => [language, catalogOf(language, folder)]));

const catalogFolderOf = (language) => {
  const folder = CATALOG_ROOTS.map((root) => join(root, language)).find((candidate) => existsSync(candidate));
  return folder ? catalogOf(language, folder) : null;
};

const folderOf = (language) => {
  const catalog = language === 'en' ? null : catalogFolderOf(language);
  if (!catalog) throw new Error(`No catalog folder for "${language}" other than English.`);
  return catalog;
};

const print = (value) => console.log(JSON.stringify(value, null, 2));

/** Every value of a repeatable option, in order. */
const optionsOf = (args, name) =>
  args.flatMap((arg, index) => {
    if (arg !== name) return [];
    const value = args[index + 1];
    if (!value || value.startsWith('--')) throw new Error(`${name} needs a value.`);
    return [value];
  });

const optionOf = (args, name) => optionsOf(args, name)[0];

// The uploaded catalogs are the shipped ones: the test language never reaches the server.
const shippedSnapshot = () => {
  const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
  return catalogSnapshot(version, englishCatalog(), catalogsIn(CATALOG_ROOTS.slice(0, 1)));
};

// The server ships a correction from the snapshot, so the snapshot must be the committed release, in both repos.
const refuseUncommittedCatalogs = () => {
  const locales = serverLocales();
  const client = execFileSync('git', ['status', '--porcelain', '--', ...CATALOG_ROOTS], { encoding: 'utf8' }).trimEnd();
  const server = execFileSync('git', ['status', '--porcelain', '--', '.'], { cwd: locales, encoding: 'utf8' }).trimEnd();
  const dirty = [client, server && `In ${dirname(locales)}:\n${server}`].filter(Boolean);
  if (dirty.length) throw new Error(`Commit the catalog changes before the upload:\n${dirty.join('\n')}`);
};

// The report is a working file: inside the repo, git must ignore its path. Exit 128 means a path outside any repo.
const refuseTrackedReport = (file) => {
  try {
    execFileSync('git', ['check-ignore', '-q', '--', file], { stdio: 'ignore' });
  } catch (error) {
    if (error?.status === 1) throw new Error(`git does not ignore ${file}; write the report under .scratch/.`);
  }
};

/** The English and language catalogs of a draft command: both roots, or the folders `--english` and `--folder` name, in parallel. */
const draftFolders = (language, args) => {
  if (!language || language.startsWith('--')) throw new Error('Name the language.');
  if (language === 'en') throw new Error('English takes no drafts.');
  const [english, folders] = [optionsOf(args, '--english'), optionsOf(args, '--folder')];
  if (folders.length) {
    if (english.length !== folders.length) throw new Error('Pass one --english folder per --folder, in the same order.');
    return { englishFolder: english, folder: folders };
  }
  if (english.length) throw new Error('--english works on a copy; pass --folder too.');
  const open = languagesIn(CATALOG_ROOTS[0])[language];
  if (!open) throw new Error(`"${language}" is no open language. Pass --folder to work on a copy.`);
  return { englishFolder: englishCatalog(), folder: catalogOf(language, open) };
};

const readReport = (file) => {
  if (!existsSync(file)) throw new Error(`No change report at ${file}; run the export first.`);
  return JSON.parse(readFileSync(file, 'utf8'));
};

const commands = {
  status: ([language]) => print(languageStatus(englishCatalog(), folderOf(language))),
  summary: () => {
    const english = englishCatalog();
    print(Object.fromEntries(Object.entries(catalogsIn(CATALOG_ROOTS)).map(([language, catalog]) => [language, languageSummary(english, catalog)])));
  },
  snapshot: (args) => {
    const body = `${JSON.stringify(shippedSnapshot(), null, 2)}\n`;
    const out = optionOf(args, '--out');
    if (out) writeFileSync(out, body);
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
    markStrings(englishCatalog(), folder, keys, state);
    console.log(`Marked ${keys.length} ${language} strings ${state}.`);
  },
  export: async (args) => {
    const from = optionOf(args, '--from');
    const skip = (optionOf(args, '--skip') ?? '').split(',').map((id) => id.trim()).filter(Boolean);
    const reportFile = optionOf(args, '--report') ?? DEFAULT_REPORT;
    refuseTrackedReport(reportFile);
    const listed = from ? JSON.parse(readFileSync(from, 'utf8')) : await fetchAccepted(serverFrom(process.env));
    const items = Array.isArray(listed) ? listed : listed?.data;
    if (!Array.isArray(items)) throw new Error(`${from ?? 'The server'} gave no list of accepted corrections.`);
    const unknownSkips = skip.filter((id) => !items.some((item) => String(item.id) === id));
    if (unknownSkips.length) throw new Error(`No accepted correction has the id ${unknownSkips.join(', ')}.`);
    const report = exportCorrections({ englishFolder: englishCatalog(), folderOf: catalogFolderOf, items, skip, testsFor: testsForKeys });
    mkdirSync(dirname(reportFile), { recursive: true });
    writeFileSync(reportFile, `${JSON.stringify(report, null, 2)}\n`);
    const counts = {};
    for (const { outcome } of report.entries) counts[outcome] = (counts[outcome] ?? 0) + 1;
    console.log(`Exported ${items.length} accepted corrections: ${Object.entries(counts).map(([outcome, count]) => `${count} ${outcome}`).join(', ') || 'none'}.`);
    console.log(`Report: ${reportFile}`);
  },
  // The open languages are the shipped ones; the test language is drafted only through --folder.
  missing: ([language, ...args]) => {
    if (language && !language.startsWith('--')) {
      const { englishFolder, folder } = draftFolders(language, args);
      print(missingStrings(englishFolder, folder, language));
      return;
    }
    if (language) throw new Error('Name the language before --english or --folder.');
    const english = englishCatalog();
    print(Object.fromEntries(Object.entries(catalogsIn(CATALOG_ROOTS.slice(0, 1))).map(([code, catalog]) => [code, missingStrings(english, catalog, code)])));
  },
  draft: ([language, ...args]) => {
    const { englishFolder, folder } = draftFolders(language, args);
    const from = optionOf(args, '--from');
    if (!from) throw new Error('draft needs --from <file>.');
    const drafts = JSON.parse(readFileSync(from, 'utf8'));
    if (!Array.isArray(drafts)) throw new Error(`${from} holds no list of drafts.`);
    const { written, failed } = writeDrafts({ englishFolder, folder, language, drafts });
    console.log(`Wrote ${written.length} ${language} drafts; ${failed.length} failed.`);
    for (const { namespace, key, reason } of failed) console.log(`  ${namespace}:${key}: ${reason}`);
    if (failed.length) process.exitCode = 1;
  },
  backtranslate: (args) => {
    const reportFile = optionOf(args, '--report') ?? DEFAULT_REPORT;
    const report = readReport(reportFile);
    const from = optionOf(args, '--from');
    if (!from) {
      print(report.entries.filter(needsBackTranslation).filter((entry) => !entry.backTranslation?.trim()));
      return;
    }
    const { missing } = fillBackTranslations(report, JSON.parse(readFileSync(from, 'utf8')));
    writeFileSync(reportFile, `${JSON.stringify(report, null, 2)}\n`);
    console.log(missing.length ? `${missing.length} changes still lack a back-translation: ${missing.join(', ')}.` : 'Every change outside English has a back-translation.');
    if (missing.length) process.exitCode = 1;
  },
  upload: async () => {
    const server = serverFrom(process.env);
    refuseUncommittedCatalogs();
    const counts = await uploadSnapshot(server, shippedSnapshot());
    console.log(`Uploaded the ${counts.release} snapshot: ${counts.shipped} corrections shipped, ${counts.closed} closed, ${counts.returned ?? 0} returned to the reviewers, ${counts.olderEnglish} pending on older English.`);
  },
};

const [command, ...args] = process.argv.slice(2);
if (!(command in commands)) {
  console.error(
    'Usage: node scripts/catalog/cli.mjs status <language> | summary | snapshot [--out <file>] | mark <language> <draft|reviewed> (--all | <namespace>:<key> ...) | export [--from <file>] [--skip <id>,...] [--report <file>] | upload | missing [<language>] [--english <folder> ...] [--folder <folder> ...] | draft <language> --from <file> [--english <folder> ...] [--folder <folder> ...] | backtranslate [--report <file>] [--from <file>]',
  );
  process.exit(1);
}
try {
  await commands[command](args);
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
