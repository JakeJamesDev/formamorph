import { describe, expect, it } from 'vitest';
import { compareReleaseVersions, isPatchRelease, summaryVersion } from './releaseKind';

describe('the release kind', () => {
  it.each([
    ['3.10.0', false, '3.10.0'],
    ['v3.10.0', false, '3.10.0'],
    ['3.11.0-beta.1', false, '3.11.0-beta.1'],
    ['3.10.1', true, '3.10.0'],
    ['v3.10.2', true, '3.10.0'],
    ['3.10.1-beta.1', true, '3.10.0'],
    ['4.0.0', false, '4.0.0'],
    ['4.0.3', true, '4.0.0'],
  ])('%s: patch %s, summary from %s', (version, patch, summary) => {
    expect(isPatchRelease(version)).toBe(patch);
    expect(summaryVersion(version)).toBe(summary);
  });

  it('treats a version it cannot read as a Feature Release that uses its own summary', () => {
    expect(isPatchRelease('nightly')).toBe(false);
    expect(summaryVersion('nightly')).toBe('nightly');
  });
});

describe('the release order', () => {
  it.each([
    ['3.9.0', '3.10.0'],
    ['3.10.0', '3.10.1'],
    ['3.10.1', '3.11.0'],
    ['3.10.9', '3.10.10'],
    ['3.10.0-beta.1', '3.10.0'],
    ['3.10.0-beta.2', '3.10.0-beta.10'],
    ['3.10.0-alpha', '3.10.0-beta'],
    ['3.10.0-beta', '3.10.0-beta.1'],
    ['3.9.4', '3.10.0-beta.1'],
    ['nightly', '0.0.1'],
  ])('%s is below %s', (lower, higher) => {
    expect(compareReleaseVersions(lower, higher)).toBeLessThan(0);
    expect(compareReleaseVersions(higher, lower)).toBeGreaterThan(0);
  });

  it('reads a leading v as the same version', () => {
    expect(compareReleaseVersions('v3.10.1', '3.10.1')).toBe(0);
  });
});
