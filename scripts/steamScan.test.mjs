// The Steam build's environment, and the scan over a folder shaped like a packaged app.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createPackage } from '@electron/asar';
import { afterEach, describe, expect, it } from 'vitest';
import { applySteamBuildEnv } from './steamBuildEnv.mjs';
import { scanSteamApp } from './steamScan.mjs';

const roots = [];
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

const write = (root, files) => {
  for (const [file, content] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), content);
  }
};

/** A packaged app: `packed` inside `resources/app.asar`, `loose` beside it. */
async function packagedApp(packed, loose = {}) {
  const source = mkdtempSync(path.join(tmpdir(), 'steam-source-'));
  const root = mkdtempSync(path.join(tmpdir(), 'steam-app-'));
  roots.push(source, root);
  write(source, { 'dist/index.html': '<!doctype html>', ...packed });
  mkdirSync(path.join(root, 'resources'));
  await createPackage(source, path.join(root, 'resources', 'app.asar'));
  write(root, loose);
  return root;
}

const EXPLICIT = '["nipples","penis","pussy","testicles","fellatio","ejaculation","anus","vaginal"]';
const DEMO = 'const a="https://api.lyonade.net/v1";';

describe('the Steam scan', () => {
  it('passes an app with none of the forbidden items', async () => {
    const root = await packagedApp({ 'dist/assets/index.js': 'const a="https://api.formamorph.ai/api",b=["nipples"];' });
    expect(await scanSteamApp(root)).toEqual([]);
  });

  it.each([
    ['an Avatar file in the archive', { 'dist/default-avatar.vrm': 'vrm' }, {}, 'Avatar file: resources/app.asar/dist/default-avatar.vrm'],
    ['an Avatar file beside it', {}, { 'resources/praline-avatar.vrm': 'vrm' }, 'Avatar file: resources/praline-avatar.vrm'],
    ['the Demo AI address', { 'dist/assets/index.js': DEMO }, {}, 'Demo AI address: resources/app.asar/dist/assets/index.js'],
    ['the explicit tag list', { 'dist/assets/tags.js': `export default ${EXPLICIT}` }, {}, 'Explicit tag list: resources/app.asar/dist/assets/tags.js'],
    ['the tag list inside JSON.parse', { 'dist/assets/tags.js': `JSON.parse(${JSON.stringify(EXPLICIT)})` }, {}, 'Explicit tag list: resources/app.asar/dist/assets/tags.js'],
  ])('reports %s', async (_what, packed, loose, line) => {
    expect(await scanSteamApp(await packagedApp(packed, loose))).toEqual([line]);
  });

  it('allows one whole address with a reason, and no other address on that host', async () => {
    const allowed = [{ address: 'https://api.lyonade.net/license', reason: 'a license notice' }];
    const notice = await packagedApp({ 'dist/notices.txt': 'See https://api.lyonade.net/license.' });
    expect(await scanSteamApp(notice, allowed)).toEqual([]);
    const both = await packagedApp({ 'dist/notices.txt': `https://api.lyonade.net/license ${DEMO}` });
    expect(await scanSteamApp(both, allowed)).toHaveLength(1);
  });

  it('refuses a folder with nothing to scan', async () => {
    const root = mkdtempSync(path.join(tmpdir(), 'steam-empty-'));
    roots.push(root);
    await expect(scanSteamApp(root)).rejects.toThrow(/No file to scan/);
  });
});

describe('the Steam build environment', () => {
  it('sets the older switches and empties the endpoint values', () => {
    const env = applySteamBuildEnv(
      { VITE_STEAM_BUILD: 'true', VITE_DEFAULT_API_TOKEN: 'secret', VITE_DEFAULT_IMAGE_API_TOKEN: 'secret' },
      ['VITE_DEFAULT_ENDPOINT', 'VITE_DEFAULT_TEXT_PRESETS'],
    );
    expect(env).toMatchObject({
      FORMAMORPH_AVATARS: 'none', FORMAMORPH_LOSSLESS_WORLDS: '1', VITE_SFW_TAGS: 'true',
      VITE_DEFAULT_ENDPOINT: '', VITE_DEFAULT_TEXT_PRESETS: '',
      VITE_DEFAULT_API_TOKEN: '', VITE_DEFAULT_IMAGE_API_TOKEN: '',
    });
  });

  it('changes nothing for another build', () => {
    const env = { FORMAMORPH_AVATARS: 'nsfw', VITE_DEFAULT_API_TOKEN: 'secret' };
    expect(applySteamBuildEnv({ ...env })).toEqual(env);
  });
});
