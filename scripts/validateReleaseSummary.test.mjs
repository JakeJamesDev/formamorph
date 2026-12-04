// @vitest-environment node
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { WIKI_CHANGELOG_URL } from '../src/services/UpdateService';
import { parseReleaseSummary } from '../src/lib/whatsNew/releaseSummary';
import { FULL_CHANGELOG_URL } from './validateReleaseSummary.mjs';

const run = (...args) => spawnSync('node', ['scripts/validateReleaseSummary.mjs', ...args], { encoding: 'utf8' });

describe('the Release Summary validator', () => {
  it('passes the 3.7.0 seed silently', () => {
    const result = run('docs/whats-new/3.7.0.md');
    expect(result.stderr).toBe('');
    expect(result.status).toBe(0);
  });

  it('fails an invalid summary and prints each problem with its line', () => {
    const result = run('scripts/fixtures/release-summary/3.7.0.md');
    expect(result.status).toBe(1);
    expect(result.stderr.trim().split('\n')).toEqual([
      'error: scripts/fixtures/release-summary/3.7.0.md:7: The emoji 🦄 on "Unmapped icon" has no icon. Use one from the icon map.',
      'error: scripts/fixtures/release-summary/3.7.0.md:9: Unknown heading "## Highlights". Use only "## Major", "## New" and "## Fixes".',
    ]);
  });

  it('fails when the version has no summary', () => {
    const result = run('docs/whats-new/0.0.0.md');
    expect(result.status).toBe(1);
    expect(result.stderr).toBe('error: No Release Summary at docs/whats-new/0.0.0.md.\n');
  });

  it('prints the release body as the summary plus a Full changelog link the parser ignores', () => {
    const seed = readFileSync('docs/whats-new/3.7.0.md', 'utf8');
    const result = run('docs/whats-new/3.7.0.md', '--body');
    expect(result.status).toBe(0);
    expect(result.stdout).toBe(`${seed.trimEnd()}\n\n---\n\n[Full changelog](${WIKI_CHANGELOG_URL})\n`);
    expect(FULL_CHANGELOG_URL).toBe(WIKI_CHANGELOG_URL);
    expect(parseReleaseSummary(result.stdout)).toEqual(parseReleaseSummary(seed));
  });

  it('prints no body for an invalid summary', () => {
    expect(run('scripts/fixtures/release-summary/3.7.0.md', '--body').stdout).toBe('');
  });
});

describe('the Release Summary validator on a Patch Release', () => {
  const FIXTURES = 'scripts/fixtures/release-summary';
  const patch = (version, ...args) => run(`${FIXTURES}/${version}.md`, '--changelog', `${FIXTURES}/patch-notes.md`, ...args);
  const LINK = `---\n\n[Full changelog](${WIKI_CHANGELOG_URL})\n`;

  it('fails a patch that has a summary file, valid or not', () => {
    const result = patch('9.9.1', '--body');
    expect(result.status).toBe(1);
    expect(result.stderr).toBe(`error: ${FIXTURES}/9.9.1.md: 9.9.1 is a Patch Release, which ships no Release Summary. Delete the file.\n`);
    expect(result.stdout).toBe('');
  });

  it('fails a patch pre-release that has a summary file', () => {
    const result = patch('9.9.4-beta.1', '--body');
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('9.9.4-beta.1 is a Patch Release, which ships no Release Summary.');
    expect(result.stdout).toBe('');
  });

  it('exits with the usage line when --changelog names no file', () => {
    const result = run(`${FIXTURES}/9.9.2.md`, '--changelog', '--body');
    expect(result.status).toBe(2);
    expect(result.stderr).toMatch(/^Usage: /);
  });

  it('fails a patch when the changelog file is missing', () => {
    const result = run(`${FIXTURES}/9.9.2.md`, '--changelog', `${FIXTURES}/absent.md`);
    expect(result.status).toBe(1);
    expect(result.stderr).toBe(`error: ${FIXTURES}/absent.md has no released section for 9.9.2.\n`);
  });

  it('passes a patch with no summary file and a released changelog section', () => {
    const result = patch('9.9.2');
    expect(result.stderr).toBe('');
    expect(result.status).toBe(0);
    expect(result.stdout).toBe('');
  });

  it('prints the patch\'s player-facing changelog leads and the Full changelog link as the body', () => {
    const result = patch('9.9.4', '--body');
    expect(result.status).toBe(0);
    expect(result.stdout).toBe(
      `### Fixed\n\n- Saving a dictionary no longer fails\n- Text to Speech no longer plays garbled audio\n\n${LINK}`,
    );
  });

  it('reads docs/Changelog.md when no changelog is named', () => {
    const result = run('docs/whats-new/3.6.2.md', '--body');
    expect(result.status).toBe(0);
    expect(result.stdout).toBe(
      `### Fixed\n\n- The built-in engine loads models again in the Linux and macOS desktop apps\n\n${LINK}`,
    );
  });

  it('prints the maintenance line for a patch with no player-facing entry', () => {
    const result = patch('9.9.2', '--body');
    expect(result.status).toBe(0);
    expect(result.stdout).toBe(`- Maintenance and internal improvements.\n\n${LINK}`);
  });

  it('fails a patch whose version has no released changelog section', () => {
    const result = patch('9.9.3', '--body');
    expect(result.status).toBe(1);
    expect(result.stderr).toBe(`error: ${FIXTURES}/patch-notes.md has no released section for 9.9.3.\n`);
    expect(result.stdout).toBe('');
  });

  it('builds a patch pre-release body from the In Progress section', () => {
    const result = patch('9.9.3-beta.1', '--body');
    expect(result.status).toBe(0);
    expect(result.stdout).toBe(`### Fixed\n\n- The unreleased fix is listed here\n\n${LINK}`);
  });

  it('still requires a summary for a Feature Release', () => {
    const result = patch('9.9.0', '--body');
    expect(result.status).toBe(1);
    expect(result.stderr).toBe(`error: No Release Summary at ${FIXTURES}/9.9.0.md.\n`);
  });
});

describe('the release workflow', () => {
  const release = readFileSync('.github/workflows/release.yml', 'utf8');
  const job = (name) => {
    const start = release.indexOf(`\n  ${name}:\n`);
    const next = release.slice(start + 1).search(/\n {2}[\w-]+:\n/);
    return release.slice(start, next === -1 ? undefined : start + 1 + next);
  };
  const VALIDATE = 'node scripts/validateReleaseSummary.mjs "docs/whats-new/${GITHUB_REF_NAME#v}.md"';

  it('validates the tag\'s summary in the build job before anything builds or publishes', () => {
    const build = job('build');
    const validate = build.indexOf(VALIDATE);
    expect(validate).toBeGreaterThan(-1);
    expect(validate).toBeLessThan(build.indexOf('run: npm ci'));
    expect(validate).toBeLessThan(build.indexOf('run: npm run ${{ matrix.script }}'));
  });

  it('publishes the summary plus a Full changelog link as the release body', () => {
    const publish = job('publish');
    expect(publish).toContain(`${VALIDATE} --body > notes.md`);
    expect(publish).toContain('body_path: notes.md');
    expect(release).not.toContain('extractReleaseNotes');
  });
});
