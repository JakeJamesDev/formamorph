/**
 * Reads a packaged Steam app and reports what must not be in it. Each forbidden item is one module in
 * `steamForbidden/`: `file` (a path pattern), `addresses` (hosts) or `contains(content)`.
 */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import allowedAddresses from './steamAllowedAddresses.mjs';
import { readAsar } from './readAsar.mjs';

const ITEMS = path.join(import.meta.dirname, 'steamForbidden');

export async function forbiddenItems() {
  const names = readdirSync(ITEMS).filter((name) => name.endsWith('.mjs'));
  return Promise.all(names.map(async (name) => (await import(pathToFileURL(path.join(ITEMS, name)).href)).default));
}

/** Every file of the packaged app, with the files inside each `.asar`. */
function* packagedFiles(root, folder = '') {
  for (const entry of readdirSync(path.join(root, folder), { withFileTypes: true })) {
    const relative = folder ? `${folder}/${entry.name}` : entry.name;
    if (entry.isDirectory()) yield* packagedFiles(root, relative);
    else {
      const data = readFileSync(path.join(root, relative));
      if (!relative.endsWith('.asar')) yield { path: relative, data };
      else for (const packed of readAsar(data)) yield { path: `${relative}/${packed.path}`, data: packed.data };
    }
  }
}

// What can be part of one address in text.
const ADDRESS_CHAR = /[A-Za-z0-9._~:/?#@!$&*+,;=%-]/;

/** The whole address around the match at `index`. */
function addressAt(content, index, length) {
  let start = index;
  let end = index + length;
  while (start > 0 && ADDRESS_CHAR.test(content[start - 1])) start -= 1;
  while (end < content.length && ADDRESS_CHAR.test(content[end])) end += 1;
  return content.slice(start, end).replace(/[.,;:]+$/, '');
}

function hasForbiddenAddress(content, host, allowed) {
  for (let index = content.indexOf(host); index !== -1; index = content.indexOf(host, index + host.length)) {
    if (!allowed.has(addressAt(content, index, host.length))) return true;
  }
  return false;
}

/** One line for each forbidden item found in the packaged app at `root`. */
export async function scanSteamApp(root, allowed = allowedAddresses) {
  const items = await forbiddenItems();
  const permitted = new Set(allowed.map((entry) => entry.address));
  const found = [];
  let read = 0;
  for (const file of packagedFiles(root)) {
    read += 1;
    const content = file.data.toString('latin1');
    for (const item of items) {
      const hit = item.file?.test(file.path)
        || item.addresses?.some((host) => hasForbiddenAddress(content, host, permitted))
        || item.contains?.(content);
      if (hit) found.push(`${item.name}: ${file.path}`);
    }
  }
  if (read === 0) throw new Error(`No file to scan in ${root}`);
  return found;
}
