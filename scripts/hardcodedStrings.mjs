#!/usr/bin/env node
// Hardcoded-string check: names user-facing text left inline in an area that i18next.config.mjs lists.
// Usage: node scripts/hardcodedStrings.mjs [file ...]   (no files: every listed area)
import { realpathSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import config, { hardcodedStringAreas } from '../i18next.config.mjs';

/** A change to one of these files rechecks every listed area. */
export const CHECK_SETUP = ['i18next.config.mjs', 'scripts/hardcodedStrings.mjs'];

const toPosix = (file) => file.replaceAll('\\', '/');

/** The files among `files` that sit inside a listed area. */
export function filesInAreas(files, areas = hardcodedStringAreas) {
  return files.filter((file) => areas.some((area) => path.matchesGlob(toPosix(file), area)));
}

/**
 * Lints the listed areas, or only `files` inside them. The CLI loads only when there is a file to check.
 * @returns `skipped` names why nothing ran; `issues` maps each file to its hardcoded strings.
 */
export async function checkHardcodedStrings({ files, areas = hardcodedStringAreas, loadCli = () => import('i18next-cli') } = {}) {
  if (!areas.length) return { skipped: 'no areas are listed', issues: {} };
  const input = files ? filesInAreas(files, areas) : areas;
  if (!input.length) return { skipped: 'no file is in a listed area', issues: {} };

  const { Linter } = await loadCli();
  const linter = new Linter({ ...config, extract: { ...config.extract, input } });
  const errors = [];
  linter.on('error', (error) => errors.push(error));
  const { files: found } = await linter.run();
  if (errors.length) throw errors[0];
  const issues = {};
  for (const [file, list] of Object.entries(found)) {
    const hardcoded = list.filter((issue) => issue.type === 'hardcoded');
    if (hardcoded.length) issues[toPosix(file)] = hardcoded.map(({ text, line }) => ({ text, line }));
  }
  return { issues };
}

/** One `file:line  "text"` line per issue. */
export function formatIssues(issues) {
  return Object.entries(issues).flatMap(([file, list]) => list.map(({ text, line }) => `${file}:${line}  Hardcoded string: "${text}"`));
}

/** Runs the check, prints the result, and returns the exit code. */
export async function main(files) {
  const { skipped, issues } = await checkHardcodedStrings({ files });
  if (skipped) {
    console.log(`Hardcoded-string check skipped: ${skipped}.`);
    return 0;
  }
  const lines = formatIssues(issues);
  if (!lines.length) {
    console.log('Hardcoded-string check: no issues.');
    return 0;
  }
  console.error(lines.join('\n'));
  console.error(`\nHardcoded-string check: ${lines.length} string(s) to move to the catalog.`);
  return 1;
}

// Real paths, case-folded on Windows: a junction or a lowercase drive letter must not skip the check silently.
const samePath = (a, b) => {
  const [x, y] = [a, b].map((file) => realpathSync.native(file));
  return process.platform === 'win32' ? x.toLowerCase() === y.toLowerCase() : x === y;
};

if (process.argv[1] && samePath(process.argv[1], fileURLToPath(import.meta.url))) {
  const args = process.argv.slice(2);
  process.exit(await main(args.length ? args : undefined));
}
