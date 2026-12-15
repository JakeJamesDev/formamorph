// @vitest-environment node
import { existsSync, mkdirSync, mkdtempSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { pruneViteCaches } from './pruneViteCaches.mjs';

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 15);

let root;
let outside;

/** A cache folder with one entry, both last written `days` before NOW. */
function cache(name, days) {
  const folder = path.join(root, name);
  mkdirSync(path.join(folder, 'deps'), { recursive: true });
  writeFileSync(path.join(folder, 'deps', '_metadata.json'), '{}');
  const when = new Date(NOW - days * DAY);
  utimesSync(path.join(folder, 'deps'), when, when);
  utimesSync(folder, when, when);
  return folder;
}

beforeEach(() => {
  root = mkdtempSync(path.join(os.tmpdir(), 'vite-caches-'));
  outside = mkdtempSync(path.join(os.tmpdir(), 'vite-caches-target-'));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
  rmSync(outside, { recursive: true, force: true });
});

describe('pruneViteCaches', () => {
  it('deletes caches unused for the window and keeps recent ones', () => {
    cache('ticket-done-vitest', 9);
    cache('formamorph-49164', 30);
    cache('ticket-live-5180', 2);

    const removed = pruneViteCaches(root, [], { now: NOW });

    expect(removed.sort()).toEqual(['formamorph-49164', 'ticket-done-vitest']);
    expect(existsSync(path.join(root, 'ticket-live-5180'))).toBe(true);
  });

  it('counts a recent write inside the folder as use', () => {
    const folder = cache('ticket-busy-vitest', 20);
    const recent = new Date(NOW - DAY);
    utimesSync(path.join(folder, 'deps'), recent, recent);

    expect(pruneViteCaches(root, [], { now: NOW })).toEqual([]);
  });

  it('keeps and marks the caller\'s own folders however old', () => {
    const own = cache('formamorph-5173', 40);

    expect(pruneViteCaches(root, [own], { now: NOW })).toEqual([]);
    expect(statSync(own).mtimeMs).toBe(NOW);
  });

  it('keeps the caller\'s own folders even when the window is zero', () => {
    const own = cache('formamorph-5173', 0);
    cache('ticket-other-5180', 0);

    expect(pruneViteCaches(root, [own], { now: NOW, maxAgeMs: 0 })).toEqual(['ticket-other-5180']);
    expect(existsSync(own)).toBe(true);
  });

  it('leaves files and links alone, and never touches what a link points to', () => {
    writeFileSync(path.join(outside, 'keep.txt'), 'x');
    const link = path.join(root, 'linked');
    symlinkSync(outside, link, 'junction');
    writeFileSync(path.join(root, 'stray.json'), '{}');
    const old = new Date(NOW - 30 * DAY);
    utimesSync(path.join(root, 'stray.json'), old, old);

    expect(pruneViteCaches(root, [], { now: NOW })).toEqual([]);
    expect(existsSync(path.join(outside, 'keep.txt'))).toBe(true);
    expect(existsSync(path.join(root, 'stray.json'))).toBe(true);
  });

  it('does nothing when the cache folder is missing', () => {
    expect(pruneViteCaches(path.join(root, 'absent'), [], { now: NOW })).toEqual([]);
  });
});
