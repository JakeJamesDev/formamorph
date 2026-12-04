// @vitest-environment node
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

const fsFault = vi.hoisted(() => ({ renameCode: null }));
// Stands in for a rename across drives, which a one-drive CI runner cannot make.
vi.mock('node:fs', async (importOriginal) => {
  const fs = await importOriginal();
  const renameSync = (from, to) => {
    if (fsFault.renameCode) throw Object.assign(new Error(`rename failed: ${fsFault.renameCode}`), { code: fsFault.renameCode });
    return fs.renameSync(from, to);
  };
  return { ...fs, default: { ...fs, renameSync }, renameSync };
});
import { stashMaps } from './stashSourceMaps.mjs';

let root;
afterEach(() => {
  fsFault.renameCode = null;
  rmSync(root, { recursive: true, force: true });
});

const write = (file, text = '') => {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, text);
};

describe('stashMaps', () => {
  it('moves every map out of the output and keeps everything else', () => {
    root = mkdtempSync(path.join(tmpdir(), 'stash-maps-'));
    const out = path.join(root, 'dist');
    const stash = path.join(root, 'sourcemaps');
    write(path.join(out, 'assets', 'index-a.js'));
    write(path.join(out, 'assets', 'index-a.js.map'));
    write(path.join(out, 'assets', 'worker-b.js.map'));
    write(path.join(stash, 'assets', 'old-build.js.map'));

    expect(stashMaps(out, stash).sort()).toEqual(['assets/index-a.js.map', 'assets/worker-b.js.map']);
    expect(existsSync(path.join(out, 'assets', 'index-a.js'))).toBe(true);
    expect(existsSync(path.join(out, 'assets', 'index-a.js.map'))).toBe(false);
    expect(existsSync(path.join(stash, 'assets', 'worker-b.js.map'))).toBe(true);
    expect(existsSync(path.join(stash, 'assets', 'old-build.js.map'))).toBe(false);
  });

  it('copies each map when the stash is on another drive, and leaves none in the output', () => {
    root = mkdtempSync(path.join(tmpdir(), 'stash-maps-'));
    const out = path.join(root, 'dist');
    const stash = path.join(root, 'sourcemaps');
    write(path.join(out, 'assets', 'index-a.js'));
    write(path.join(out, 'assets', 'index-a.js.map'), 'map text');
    fsFault.renameCode = 'EXDEV';

    expect(stashMaps(out, stash)).toEqual(['assets/index-a.js.map']);
    expect(readFileSync(path.join(stash, 'assets', 'index-a.js.map'), 'utf8')).toBe('map text');
    expect(existsSync(path.join(out, 'assets', 'index-a.js.map'))).toBe(false);
    expect(existsSync(path.join(out, 'assets', 'index-a.js'))).toBe(true);
  });

  it('still throws any other rename failure', () => {
    root = mkdtempSync(path.join(tmpdir(), 'stash-maps-'));
    const out = path.join(root, 'dist');
    write(path.join(out, 'index-a.js.map'));
    fsFault.renameCode = 'EACCES';

    expect(() => stashMaps(out, path.join(root, 'sourcemaps'))).toThrow('EACCES');
  });
});
