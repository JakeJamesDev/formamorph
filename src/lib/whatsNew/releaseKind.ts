// Which releases are Patch Releases, and which summary a version uses. No imports and no DOM, because the
// build and the release workflow's validator load it too.

interface ReleaseVersion {
  major: number;
  minor: number;
  patch: number;
  pre: string[];
}

function readVersion(version: string): ReleaseVersion | null {
  const match = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/.exec(version);
  if (!match) return null;
  return { major: Number(match[1]), minor: Number(match[2]), patch: Number(match[3]), pre: match[4]?.split('.') ?? [] };
}

/** A Patch Release has a last number above 0, with or without a pre-release suffix. */
export function isPatchRelease(version: string): boolean {
  return (readVersion(version)?.patch ?? 0) > 0;
}

/** The version whose Release Summary `version` shows: its Feature Release for a patch, else itself. */
export function summaryVersion(version: string): string {
  const read = readVersion(version);
  return read && read.patch > 0 ? `${read.major}.${read.minor}.0` : version.replace(/^v/, '');
}

function comparePre(a: string[], b: string[]): number {
  // A release is above its own pre-releases.
  if (a.length === 0 || b.length === 0) return b.length - a.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (a[i] === undefined) return -1;
    if (b[i] === undefined) return 1;
    const [x, y] = [a[i], b[i]];
    const [xNumeric, yNumeric] = [/^\d+$/.test(x), /^\d+$/.test(y)];
    if (xNumeric && yNumeric && Number(x) !== Number(y)) return Number(x) - Number(y);
    if (xNumeric !== yNumeric) return xNumeric ? -1 : 1;
    if (!xNumeric && x !== y) return x < y ? -1 : 1;
  }
  return 0;
}

/** Semver order: negative when `a` is below `b`. A version that cannot be read is below every other. */
export function compareReleaseVersions(a: string, b: string): number {
  const [x, y] = [readVersion(a), readVersion(b)];
  if (!x || !y) return Number(x !== null) - Number(y !== null);
  return x.major - y.major || x.minor - y.minor || x.patch - y.patch || comparePre(x.pre, y.pre);
}
