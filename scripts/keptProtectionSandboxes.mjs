// Deletes the kept-protection check's Stryker sandboxes: a module's own, and any module's that a killed run left behind.
import { existsSync, lstatSync, readdirSync, rmSync, statSync, unlinkSync } from 'node:fs';
import path from 'node:path';

/** No run lasts this long. Age decides, because a killed run can leave its Stryker child alive under a dead parent. */
export const STALE_MS = 24 * 60 * 60 * 1000;

/** Deletes one sandbox and its Vitest caches in the shared node_modules. The junction goes first, so nothing follows it. */
function removeSandbox(tempDir, name, caches) {
  const link = path.join(tempDir, name, 'node_modules');
  if (lstatSync(link, { throwIfNoEntry: false })?.isSymbolicLink()) unlinkSync(link);
  // Windows can refuse this just after the workers exit; the next run retries it.
  try {
    rmSync(path.join(tempDir, name), { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
  } catch (error) {
    console.warn(`Could not delete ${name} yet: ${error instanceof Error ? error.message : error}`);
  }
  if (!existsSync(caches)) return;
  for (const cache of readdirSync(caches).filter((folder) => folder.startsWith(`${name}-`))) rmSync(path.join(caches, cache), { recursive: true, force: true });
}

/** Deletes every sandbox of one module. */
export function removeSandboxes(tempDir, caches) {
  if (!existsSync(tempDir)) return;
  for (const name of readdirSync(tempDir)) removeSandbox(tempDir, name, caches);
}

/** Deletes the sandboxes under any module's folder that are too old to be running, and returns their names. */
export function removeStaleSandboxes(root, caches, now = Date.now()) {
  if (!existsSync(root)) return [];
  const removed = [];
  // Only module folders, named by a sha1: `selection-replay` keeps its own state beside them.
  for (const slug of readdirSync(root).filter((folder) => /^[0-9a-f]{40}$/.test(folder))) {
    const tempDir = path.join(root, slug);
    for (const name of readdirSync(tempDir).filter((folder) => folder.startsWith('sandbox-'))) {
      const stat = statSync(path.join(tempDir, name), { throwIfNoEntry: false });
      if (!stat || now - stat.mtimeMs < STALE_MS) continue;
      removeSandbox(tempDir, name, caches);
      removed.push(name);
    }
  }
  return removed;
}
