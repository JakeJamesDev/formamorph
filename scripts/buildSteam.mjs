/**
 * Builds and packages the Windows Steam app in `release-steam/`, then scans it. `npm run steam:build`.
 */
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import { scanSteamApp } from './steamScan.mjs';

const root = path.resolve(import.meta.dirname, '..');
const node = (...args) => execFileSync(process.execPath, args, { cwd: root, stdio: 'inherit' });

process.env.VITE_STEAM_BUILD = 'true';
node('scripts/fetchLlamaServer.mjs', '--platform', 'win');
// vite.config.js sets the rest of the Steam environment from the switch.
const { build } = await import('vite');
await build({ root });
node(createRequire(import.meta.url).resolve('electron-builder/cli.js'), '--win', 'dir', '--publish', 'never', '-c.directories.output=release-steam');

const found = await scanSteamApp(path.join(root, 'release-steam', 'win-unpacked'));
if (found.length) {
  console.error(`The Steam app holds forbidden items:\n${found.join('\n')}`);
  process.exit(1);
}
console.log('The Steam app passed the scan.');
