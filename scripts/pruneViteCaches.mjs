import { existsSync, lstatSync, readdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const DAY = 24 * 60 * 60 * 1000;
const OWNER_SUFFIX = '.owner';

/** Latest change to a cache folder or one of its subfolders; a new file dates its folder, and stating every file costs seconds. */
function lastUse(folder) {
  let latest = lstatSync(folder).mtimeMs;
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    if (entry.isDirectory()) latest = Math.max(latest, lstatSync(path.join(folder, entry.name)).mtimeMs);
  }
  return latest;
}

/** The checkout an owner file names, or null when it names none. The newline ends a whole write, so a half-written path never counts. */
function readOwner(file) {
  try {
    const text = readFileSync(file, 'utf8');
    return text.endsWith('\n') && path.isAbsolute(text.trim()) ? text.trim() : null;
  } catch {
    return null;
  }
}

function writeOwner(file, checkout) {
  if (readOwner(file) === checkout) return;
  try {
    writeFileSync(file, `${checkout}\n`);
  } catch {
    // Without an owner file the cache goes by age.
  }
}

/**
 * Marks this checkout's caches as used and as its own, then deletes each sibling cache whose checkout is gone, or that is unused for `maxAgeMs`.
 * Every checkout and port gets its own folder in the shared node_modules, and nothing else removes a finished worktree's.
 * A cache's owner file sits beside its folder, because Vitest empties the folder when the lockfile changes.
 * Returns the names of the caches it deleted.
 */
export function pruneViteCaches(cacheRoot, ownFolders, checkout, { maxAgeMs = 7 * DAY, now = Date.now() } = {}) {
  if (!existsSync(cacheRoot)) return [];
  const own = new Set(ownFolders.map((folder) => path.basename(folder)));
  const stamp = new Date(now);
  for (const name of own) {
    if (existsSync(path.join(cacheRoot, name))) utimesSync(path.join(cacheRoot, name), stamp, stamp);
    writeOwner(path.join(cacheRoot, name + OWNER_SUFFIX), checkout);
  }
  const names = readdirSync(cacheRoot);
  const removed = [];
  for (const name of names) {
    const folder = path.join(cacheRoot, name);
    const ownerFile = folder + OWNER_SUFFIX;
    try {
      // lstat reports a link or junction as not a directory, so nothing past one is deleted.
      if (own.has(name) || !lstatSync(folder).isDirectory()) continue;
      const owner = readOwner(ownerFile);
      const orphan = owner !== null && !existsSync(owner);
      if (!orphan && now - lastUse(folder) < maxAgeMs) continue;
      rmSync(folder, { recursive: true, force: true });
      rmSync(ownerFile, { force: true });
      removed.push(name);
    } catch {
      // A folder another process holds open stays for the next load.
    }
  }
  // A config load names an owner before its cache exists, so a checkout can leave an owner file with no cache.
  for (const name of names.filter((entry) => entry.endsWith(OWNER_SUFFIX))) {
    const file = path.join(cacheRoot, name);
    const owner = readOwner(file);
    if (owner === null || existsSync(owner) || existsSync(file.slice(0, -OWNER_SUFFIX.length))) continue;
    rmSync(file, { force: true });
  }
  return removed;
}
