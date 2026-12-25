import { existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { STALE_MS, removeSandboxes, removeStaleSandboxes } from './keptProtectionSandboxes.mjs';

const MODULE = 'a'.repeat(40);
const OTHER = 'b'.repeat(40);
const HOUR = 60 * 60 * 1000;

let dir;
let root;
let modules;
let caches;

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'kept-protection-'));
  root = path.join(dir, '.stryker-tmp');
  modules = path.join(dir, 'node_modules');
  caches = path.join(modules, '.vite');
  mkdirSync(caches, { recursive: true });
  writeFileSync(path.join(modules, 'installed.js'), '');
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

/** A sandbox as Stryker leaves it: a copied file, the linked node_modules and a Vitest cache, last touched `age` ms ago. */
function sandbox(folder, name, age) {
  const at = path.join(root, folder, name);
  mkdirSync(path.join(at, 'src'), { recursive: true });
  writeFileSync(path.join(at, 'src', 'a.ts'), '');
  symlinkSync(modules, path.join(at, 'node_modules'), 'junction');
  mkdirSync(path.join(caches, `${name}-vitest`));
  const when = new Date(Date.now() - age);
  utimesSync(at, when, when);
  return at;
}

describe('removeStaleSandboxes', () => {
  it("clears a killed run's sandbox and cache under any module, and leaves the linked node_modules whole", () => {
    const first = sandbox(MODULE, 'sandbox-one', STALE_MS + HOUR);
    const second = sandbox(OTHER, 'sandbox-two', STALE_MS + HOUR);
    expect(removeStaleSandboxes(root, caches)).toEqual(['sandbox-one', 'sandbox-two']);
    expect([first, second, path.join(caches, 'sandbox-one-vitest'), path.join(caches, 'sandbox-two-vitest')].filter(existsSync)).toEqual([]);
    expect(existsSync(path.join(modules, 'installed.js'))).toBe(true);
  });

  it('leaves a sandbox that another run may still use', () => {
    const live = sandbox(OTHER, 'sandbox-live', STALE_MS - HOUR);
    expect(removeStaleSandboxes(root, caches)).toEqual([]);
    expect(existsSync(path.join(live, 'node_modules'))).toBe(true);
    expect(existsSync(path.join(caches, 'sandbox-live-vitest'))).toBe(true);
  });

  it("leaves the selection replay's own folder", () => {
    const replay = sandbox('selection-replay', 'sandbox-old', STALE_MS + HOUR);
    expect(removeStaleSandboxes(root, caches)).toEqual([]);
    expect(existsSync(replay)).toBe(true);
  });

  it('does nothing before the first run makes the folder', () => {
    expect(removeStaleSandboxes(root, caches)).toEqual([]);
  });
});

describe('removeSandboxes', () => {
  it("clears a module's own sandbox at any age, and no other module's", () => {
    const own = sandbox(MODULE, 'sandbox-own', 0);
    const other = sandbox(OTHER, 'sandbox-other', 0);
    removeSandboxes(path.join(root, MODULE), caches);
    expect(existsSync(own)).toBe(false);
    expect(existsSync(other)).toBe(true);
    expect(existsSync(path.join(modules, 'installed.js'))).toBe(true);
  });
});
