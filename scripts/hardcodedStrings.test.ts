import { globSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { hardcodedStringAreas } from '../i18next.config.mjs';
import { checkHardcodedStrings, filesInAreas, formatIssues } from './hardcodedStrings.mjs';

const FIXTURES = 'scripts/fixtures/hardcodedStrings';
const LISTED = `${FIXTURES}/listed/**`;
const fixture = (area: string, name: string) => `${FIXTURES}/${area}/${name}`;

describe('checkHardcodedStrings', () => {
  it('names the file and each string of a component in a listed area', async () => {
    const { skipped, issues } = await checkHardcodedStrings({ areas: [LISTED] });
    expect(skipped).toBeUndefined();
    const file = fixture('listed', 'Greeting.jsx');
    expect(issues[file]?.map((issue) => issue.text).sort()).toEqual(['Open the welcome note', 'Welcome back, traveler']);
    expect(formatIssues(issues)).toContain(`${file}:3  Hardcoded string: "Welcome back, traveler"`);
  });

  it('passes the same string in an area that is not listed', async () => {
    const { issues } = await checkHardcodedStrings({ areas: [LISTED] });
    expect(Object.keys(issues).filter((file) => file.includes('/unlisted/'))).toEqual([]);

    const changed = await checkHardcodedStrings({ files: [fixture('unlisted', 'Greeting.jsx')], areas: [LISTED] });
    expect(changed).toEqual({ skipped: 'no file is in a listed area', issues: {} });
  });

  it('passes class names, ids, test ids and keys in a listed area', async () => {
    const { issues } = await checkHardcodedStrings({ files: [fixture('listed', 'NotUserFacing.jsx')], areas: [LISTED] });
    expect(issues).toEqual({});
  });

  it('does not see text in a plain module, a known limit of the CLI', async () => {
    // A change here means a CLI version or plugin now reads plain modules: update the guide's limit note.
    const { issues } = await checkHardcodedStrings({ files: [fixture('listed', 'plainModule.js')], areas: [LISTED] });
    expect(issues).toEqual({});
  });

  it('checks only the changed files inside listed areas', async () => {
    const files = [fixture('listed', 'Greeting.jsx'), fixture('unlisted', 'Greeting.jsx'), 'src/main.tsx'];
    expect(filesInAreas(files, [LISTED])).toEqual([fixture('listed', 'Greeting.jsx')]);
    const { issues } = await checkHardcodedStrings({ files, areas: [LISTED] });
    expect(Object.keys(issues)).toEqual([fixture('listed', 'Greeting.jsx')]);
  });
});

describe('the CLI load', () => {
  afterEach(() => {
    vi.doUnmock('i18next-cli');
    vi.resetModules();
  });

  it('never loads the CLI when no area is listed or no changed file is in one', async () => {
    const loadCli = vi.fn(() => import('i18next-cli'));
    await checkHardcodedStrings({ files: ['src/main.tsx'], areas: [], loadCli });
    await checkHardcodedStrings({ areas: [], loadCli });
    await checkHardcodedStrings({ files: ['src/main.tsx'], areas: [LISTED], loadCli });
    expect(loadCli).not.toHaveBeenCalled();
  });

  it.skipIf(hardcodedStringAreas.length)('runs the changed-file entry point with the real list without loading the CLI while the list is empty', async () => {
    vi.doMock('i18next-cli', () => {
      throw new Error('i18next-cli loaded');
    });
    vi.resetModules();
    const { main } = await import('./hardcodedStrings.mjs');
    await expect(main(['src/main.tsx'])).resolves.toBe(0);
  });
});

describe('the area list', () => {
  it('names only areas that match at least one file', () => {
    for (const area of hardcodedStringAreas) {
      expect(globSync(area), area).not.toEqual([]);
    }
  });
});
