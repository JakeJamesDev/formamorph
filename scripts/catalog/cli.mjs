// Command wrappers for the catalog tooling. Run from the repo root:
//   node scripts/catalog/cli.mjs status <language>
//   node scripts/catalog/cli.mjs summary
//   node scripts/catalog/cli.mjs snapshot [--out <file>]
//   node scripts/catalog/cli.mjs mark <language> <draft|reviewed> (--all | <namespace>:<key> ...)
//   node scripts/catalog/cli.mjs export [--from <file>] [--skip <id>,...] [--report <file>]
//   node scripts/catalog/cli.mjs upload
//   node scripts/catalog/cli.mjs missing [<language>] [--english <folder>] [--folder <folder>]
//   node scripts/catalog/cli.mjs draft <language> --from <file> [--english <folder>] [--folder <folder>]
//   node scripts/catalog/cli.mjs backtranslate [--report <file>] [--from <file>]
// `export` without `--from` and `upload` read FORMAMORPH_API_BASE and FORMAMORPH_STAFF_TOKEN.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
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

const catalogFolderOf = (language) => CATALOG_ROOTS.map((root) => join(root, language)).find((candidate) => existsSync(candidate)) ?? null;

const folderOf = (language) => {
  const folder = catalogFolderOf(language);
  if (!folder || language === 'en') throw new Error(`No catalog folder for "${language}" other than English.`);
  return folder;
};

const print = (value) => console.log(JSON.stringify(value, null, 2));

const optionOf = (args, name) => {
  const index = args.indexOf(name);
  if (index === -1) return undefined;
  const value = args[index + 1];
  if (!value || value.startsWith('--')) throw new Error(`${name} needs a value.`);
  return value;
};

// The uploaded catalogs are the shipped ones: the test language never reaches the server.
const shippedSnapshot = () => {
  const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
  return catalogSnapshot(version, ENGLISH_FOLDER, languagesIn(CATALOG_ROOTS[0]));
};

// The server ships a correction from the snapshot, so the snapshot must be the committed release.
const refuseUncommittedCatalogs = () => {
  const dirty = execFileSync('git', ['status', '--porcelain', '--', ...CATALOG_ROOTS], { encoding: 'utf8' }).trim();
  if (dirty) throw new Error(`Commit the catalog changes before the upload:\n${dirty}`);
};

// The report is a working file: inside the repo, git must ignore its path. Exit 128 means a path outside any repo.
const refuseTrackedReport = (file) => {
  try {
    execFileSync('git', ['check-ignore', '-q', '--', file], { stdio: 'ignore' });
  } catch (error) {
    if (error?.status === 1) throw new Error(`git does not ignore ${file}; write the report under .scratch/.`);
  }
};

/** The English and language folders of a draft command: the repo's, or the ones `--english` and `--folder` name. */
const draftFolders = (language, args) => {
  if (!language || language.startsWith('--')) throw new Error('Name the language.');
  if (language === 'en') throw new Error('English takes no drafts.');
  const folder = optionOf(args, '--folder') ?? languagesIn(CATALOG_ROOTS[0])[language];
  if (!folder) throw new Error(`"${language}" is no open language. Pass --folder to work on a copy.`);
  return { englishFolder: optionOf(args, '--english') ?? ENGLISH_FOLDER, folder };
};

const readReport = (file) => {
  if (!existsSync(file)) throw new Error(`No change report at ${file}; run the export first.`);
  return JSON.parse(readFileSync(file, 'utf8'));
};

const commands = {
  status: ([language]) => print(languageStatus(ENGLISH_FOLDER, folderOf(language))),
  summary: () => {
    const languages = Object.assign({}, ...CATALOG_ROOTS.map(languagesIn));
    print(Object.fromEntries(Object.entries(languages).map(([language, folder]) => [language, languageSummary(ENGLISH_FOLDER, folder)])));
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
    markStrings(ENGLISH_FOLDER, folder, keys, state);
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
    const report = exportCorrections({ englishFolder: ENGLISH_FOLDER, folderOf: catalogFolderOf, items, skip, testsFor: testsForKeys });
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
    const open = languagesIn(CATALOG_ROOTS[0]);
    print(Object.fromEntries(Object.entries(open).map(([code, folder]) => [code, missingStrings(ENGLISH_FOLDER, folder, code)])));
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
    'Usage: node scripts/catalog/cli.mjs status <language> | summary | snapshot [--out <file>] | mark <language> <draft|reviewed> (--all | <namespace>:<key> ...) | export [--from <file>] [--skip <id>,...] [--report <file>] | upload | missing [<language>] [--english <folder>] [--folder <folder>] | draft <language> --from <file> [--english <folder>] [--folder <folder>] | backtranslate [--report <file>] [--from <file>]',
  );
  process.exit(1);
}
try {
  await commands[command](args);
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
