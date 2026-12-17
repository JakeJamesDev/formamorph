// Lists, through vitest's own selection, the test files a change selects and the ones a fix reaches.
// scripts/narrowedRerun.mjs starts it as a child process: it reads the request file and writes its answer.
// Usage: node scripts/rerunListing.mjs <request.json> <answer.json>
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { createVitest } from 'vitest/node';

const [requestFile, answerFile] = process.argv.slice(2);
// Each is a list of repo paths; a null selection selects every test file.
const { selection, fix } = JSON.parse(readFileSync(requestFile, 'utf8'));

const vitest = await createVitest({ watch: false, run: true, reporters: [], related: selection ?? undefined });
const { root } = vitest.config;
const names = (specifications) => [...new Set(specifications.map(({ moduleId }) => path.relative(root, moduleId).replace(/\\/g, '/')))].sort();
const all = names(await vitest.globTestSpecifications());
const relevant = await vitest.getRelevantTestSpecifications();
const selected = names(relevant);
// The selection split by vitest project, so a one-project run can name what it leaves out.
const projects = {};
for (const { project } of relevant) projects[project.name] ??= names(relevant.filter((spec) => spec.project.name === project.name));
// One instance answers both, so the second walk reuses the first one's transforms.
vitest.config.related = fix.map((file) => path.posix.join(root, file));
const reached = names(await vitest.getRelevantTestSpecifications());

writeFileSync(answerFile, JSON.stringify({ selected, reached, all, projects }));
process.exit(0);
