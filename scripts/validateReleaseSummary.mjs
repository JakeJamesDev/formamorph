// Validate one release's notes. The file name is the version. A Feature Release needs a Release Summary
// (docs/whats-new/<version>.md), checked with the app's own parser. A Patch Release must have none, and its
// notes come from its changelog section. Prints each problem to stderr and exits 1 on any error.
//
// Usage:
//   node scripts/validateReleaseSummary.mjs docs/whats-new/3.7.0.md         → validate only
//   node scripts/validateReleaseSummary.mjs docs/whats-new/3.7.0.md --body  → also print the GitHub release body
//   … --changelog path.md                                                   → read a different changelog file
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parseReleaseSummary } from '../src/lib/whatsNew/releaseSummary.ts';
import { isPatchRelease } from '../src/lib/whatsNew/releaseKind.ts';
import { inProgressBounds, leadNotes, releaseBounds } from './changelogFormat.mjs';

export const FULL_CHANGELOG_URL = 'https://github.com/JakeJamesDev/formamorph/wiki/Changelog';

/** The release body: the notes, then a thematic break the parser stops at, then the Full changelog link. */
export function releaseBody(markdown) {
  return `${markdown.trimEnd()}\n\n---\n\n[Full changelog](${FULL_CHANGELOG_URL})\n`;
}

/** A Patch Release's notes from its changelog section, or null when the changelog has none for it. A
 *  pre-release has no released section, so it reads the In Progress one. */
function patchNotes(changelog, version) {
  let lines;
  try {
    lines = readFileSync(changelog, 'utf8').split(/\r?\n/);
  } catch {
    return null;
  }
  const bounds = releaseBounds(lines, version) ?? (version.includes('-') ? inProgressBounds(lines) : null);
  return bounds ? leadNotes(lines, bounds[0], bounds[1]) : null;
}

function validatePatch(file, version, changelog, printBody) {
  if (existsSync(file)) {
    process.stderr.write(`error: ${file}: ${version} is a Patch Release, which ships no Release Summary. Delete the file.\n`);
    return 1;
  }
  const notes = patchNotes(changelog, version);
  if (notes === null) {
    const section = version.includes('-') ? 'In Progress section' : `released section for ${version}`;
    process.stderr.write(`error: ${changelog} has no ${section}.\n`);
    return 1;
  }
  if (printBody) process.stdout.write(releaseBody(notes));
  return 0;
}

function main() {
  const args = process.argv.slice(2);
  const at = args.indexOf('--changelog');
  const changelog = at === -1 ? 'docs/Changelog.md' : args[at + 1];
  const file = args.find((arg, i) => !arg.startsWith('--') && (at === -1 || i !== at + 1));
  if (!file || !changelog || changelog.startsWith('--')) {
    process.stderr.write('Usage: node scripts/validateReleaseSummary.mjs <docs/whats-new/<version>.md> [--body] [--changelog <file>]\n');
    return 2;
  }
  const version = path.basename(file, '.md');
  const printBody = args.includes('--body');
  if (isPatchRelease(version)) return validatePatch(file, version, changelog, printBody);
  let markdown;
  try {
    markdown = readFileSync(file, 'utf8');
  } catch {
    process.stderr.write(`error: No Release Summary at ${file}.\n`);
    return 1;
  }
  const { problems } = parseReleaseSummary(markdown, { version });
  for (const problem of problems) {
    const where = problem.line === null ? file : `${file}:${problem.line}`;
    process.stderr.write(`${problem.severity}: ${where}: ${problem.message}\n`);
  }
  if (problems.some((problem) => problem.severity === 'error')) return 1;
  if (printBody) process.stdout.write(releaseBody(markdown));
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  process.exitCode = main();
}
