import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { pruneViteCaches } from './pruneViteCaches.mjs';

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 15);
const HERE = import.meta.dirname;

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

/** A checkout folder, and a function that loads the config from it. */
function checkout(name) {
  const folder = path.join(outside, name);
  mkdirSync(folder);
  return { folder, load: () => pruneViteCaches(root, [path.join(root, `${name}-vitest`)], folder, { now: NOW }) };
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

    const removed = pruneViteCaches(root, [], HERE, { now: NOW });

    expect(removed.sort()).toEqual(['formamorph-49164', 'ticket-done-vitest']);
    expect(existsSync(path.join(root, 'ticket-live-5180'))).toBe(true);
  });

  it('counts a recent write inside the folder as use', () => {
    const folder = cache('ticket-busy-vitest', 20);
    const recent = new Date(NOW - DAY);
    utimesSync(path.join(folder, 'deps'), recent, recent);

    expect(pruneViteCaches(root, [], HERE, { now: NOW })).toEqual([]);
  });

  it('keeps and marks the caller\'s own folders however old', () => {
    const own = cache('formamorph-5173', 40);

    expect(pruneViteCaches(root, [own], HERE, { now: NOW })).toEqual([]);
    expect(statSync(own).mtimeMs).toBe(NOW);
  });

  it('keeps the caller\'s own folders even when the window is zero', () => {
    const own = cache('formamorph-5173', 0);
    cache('ticket-other-5180', 0);

    expect(pruneViteCaches(root, [own], HERE, { now: NOW, maxAgeMs: 0 })).toEqual(['ticket-other-5180']);
    expect(existsSync(own)).toBe(true);
  });

  it('deletes a fresh cache once its checkout is gone', () => {
    const done = checkout('ticket-done-01');
    const live = checkout('ticket-live-01');
    cache('ticket-done-01-vitest', 0);
    cache('ticket-live-01-vitest', 0);
    done.load();
    live.load();
    renameSync(done.folder, path.join(outside, 'landed'));

    expect(pruneViteCaches(root, [], HERE, { now: NOW })).toEqual(['ticket-done-01-vitest']);
    expect(readdirSync(root).sort()).toEqual(['ticket-live-01-vitest', 'ticket-live-01-vitest.owner']);
  });

  it('owns a cache that did not exist yet when the config loaded', () => {
    const done = checkout('ticket-done-01');
    done.load();
    cache('ticket-done-01-vitest', 0);
    renameSync(done.folder, path.join(outside, 'landed'));

    expect(pruneViteCaches(root, [], HERE, { now: NOW })).toEqual(['ticket-done-01-vitest']);
  });

  it('gives a reused cache name to the checkout that loads now', () => {
    const first = checkout('ticket-again-01');
    first.load();
    cache('ticket-again-01-vitest', 0);
    renameSync(first.folder, path.join(outside, 'landed'));
    mkdirSync(path.join(outside, 'elsewhere'));
    const again = path.join(outside, 'elsewhere', 'ticket-again-01');
    mkdirSync(again);

    expect(pruneViteCaches(root, [path.join(root, 'ticket-again-01-vitest')], again, { now: NOW })).toEqual([]);
    expect(pruneViteCaches(root, [], HERE, { now: NOW })).toEqual([]);
    expect(readFileSync(path.join(root, 'ticket-again-01-vitest.owner'), 'utf8')).toBe(`${again}\n`);
  });

  it('still deletes an unused cache whose checkout exists, with its owner file', () => {
    const idle = checkout('formamorph-old');
    idle.load();
    cache('formamorph-old-vitest', 9);

    expect(pruneViteCaches(root, [], HERE, { now: NOW })).toEqual(['formamorph-old-vitest']);
    expect(readdirSync(root)).toEqual([]);
  });

  it.each([
    ['is empty', () => ''],
    ['is half written', () => path.join(outside, 'gone')],
    ['holds no full path', () => 'gone\n'],
  ])('goes by age when the owner file %s', (_, text) => {
    cache('ticket-odd-01-vitest', 2);
    writeFileSync(path.join(root, 'ticket-odd-01-vitest.owner'), text());

    expect(pruneViteCaches(root, [], HERE, { now: NOW })).toEqual([]);
  });

  it('removes the owner file of a gone checkout that never made a cache', () => {
    const done = checkout('ticket-done-01');
    const live = checkout('ticket-live-01');
    done.load();
    live.load();
    renameSync(done.folder, path.join(outside, 'landed'));

    pruneViteCaches(root, [], HERE, { now: NOW });

    expect(readdirSync(root)).toEqual(['ticket-live-01-vitest.owner']);
  });

  it('leaves files and links alone, and never touches what a link points to', () => {
    writeFileSync(path.join(outside, 'keep.txt'), 'x');
    const link = path.join(root, 'linked');
    symlinkSync(outside, link, 'junction');
    writeFileSync(`${link}.owner`, `${path.join(outside, 'gone')}\n`);
    writeFileSync(path.join(root, 'stray.json'), '{}');
    const old = new Date(NOW - 30 * DAY);
    utimesSync(path.join(root, 'stray.json'), old, old);

    expect(pruneViteCaches(root, [], HERE, { now: NOW })).toEqual([]);
    expect(existsSync(path.join(outside, 'keep.txt'))).toBe(true);
    expect(existsSync(path.join(root, 'stray.json'))).toBe(true);
    expect(existsSync(`${link}.owner`)).toBe(true);
  });

  it('does nothing when the cache folder is missing', () => {
    expect(pruneViteCaches(path.join(root, 'absent'), [], HERE, { now: NOW })).toEqual([]);
  });
});
