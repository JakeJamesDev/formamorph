// Command wrappers for the catalog tooling. Run from the repo root:
//   node scripts/catalog/cli.mjs status <language>
//   node scripts/catalog/cli.mjs summary
//   node scripts/catalog/cli.mjs snapshot [--out <file>]
//   node scripts/catalog/cli.mjs mark <language> <draft|reviewed> (--all | <namespace>:<key> ...)
//   node scripts/catalog/cli.mjs export [--from <file>] [--skip <id>,...] [--report <file>]
//   node scripts/catalog/cli.mjs upload
// `export` without `--from` and `upload` read FORMAMORPH_API_BASE and FORMAMORPH_STAFF_TOKEN.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { CATALOG_ROOTS, ENGLISH_FOLDER, catalogSnapshot, exportCorrections, languageStatus, languageSummary, languagesIn, markStrings, translatedKeys } from './catalogTools.mjs';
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
  upload: async () => {
    const server = serverFrom(process.env);
    refuseUncommittedCatalogs();
    const counts = await uploadSnapshot(server, shippedSnapshot());
    console.log(`Uploaded the ${counts.release} snapshot: ${counts.shipped} corrections shipped, ${counts.closed} closed, ${counts.olderEnglish} pending on older English.`);
  },
};

const [command, ...args] = process.argv.slice(2);
if (!(command in commands)) {
  console.error(
    'Usage: node scripts/catalog/cli.mjs status <language> | summary | snapshot [--out <file>] | mark <language> <draft|reviewed> (--all | <namespace>:<key> ...) | export [--from <file>] [--skip <id>,...] [--report <file>] | upload',
  );
  process.exit(1);
}
try {
  await commands[command](args);
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
