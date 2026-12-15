import { existsSync, lstatSync, readdirSync, rmSync, utimesSync } from 'node:fs';
import path from 'node:path';

const DAY = 24 * 60 * 60 * 1000;

/** Latest change to a cache folder or one of its subfolders; a new file dates its folder, and stating every file costs seconds. */
function lastUse(folder) {
  let latest = lstatSync(folder).mtimeMs;
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    if (entry.isDirectory()) latest = Math.max(latest, lstatSync(path.join(folder, entry.name)).mtimeMs);
  }
  return latest;
}

/**
 * Marks this checkout's caches as used and deletes sibling caches unused for `maxAgeMs`.
 * Every checkout and port gets its own folder in the shared node_modules, and nothing else removes a finished worktree's.
 * Returns the names it deleted.
 */
export function pruneViteCaches(cacheRoot, ownFolders, { maxAgeMs = 7 * DAY, now = Date.now() } = {}) {
  if (!existsSync(cacheRoot)) return [];
  const own = new Set(ownFolders.map((folder) => path.basename(folder)));
  const stamp = new Date(now);
  for (const name of own) {
    if (existsSync(path.join(cacheRoot, name))) utimesSync(path.join(cacheRoot, name), stamp, stamp);
  }
  const removed = [];
  for (const name of readdirSync(cacheRoot)) {
    const folder = path.join(cacheRoot, name);
    try {
      const stat = lstatSync(folder);
      // lstat reports a link or junction as not a directory, so nothing past one is deleted.
      if (own.has(name) || !stat.isDirectory()) continue;
      if (now - lastUse(folder) < maxAgeMs) continue;
      rmSync(folder, { recursive: true, force: true });
      removed.push(name);
    } catch {
      // A folder another process holds open stays for the next load.
    }
  }
  return removed;
}
