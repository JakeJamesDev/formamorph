import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdtempSync, readdirSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { strippedWorldFile } from './stripSeededWorlds.mjs';

describe('strippedWorldFile', () => {
  let dir: string;
  let file: string;
  let cache: string;
  beforeEach(() => {
    dir = mkdtempSync(path.join(os.tmpdir(), 'stripped-'));
    file = path.join(dir, 'world.json');
    cache = path.join(dir, 'cache');
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  const write = (name: string, at: number) => {
    writeFileSync(file, JSON.stringify({ name, art: 'data:image/png;base64,AAAA' }));
    utimesSync(file, at, at);
  };
  const read = () => JSON.parse(strippedWorldFile(file, cache)) as { name: string; art: string };

  it('strips the images, and answers from the kept copy while the file is unchanged', () => {
    write('Dock', 1000);
    const text = strippedWorldFile(file, cache);
    expect(JSON.parse(text)).toEqual({ name: 'Dock', art: '<stripped image/png 0 KB>' });
    const [entry] = readdirSync(cache);
    const kept = statSync(path.join(cache, entry)).mtimeMs;
    expect(strippedWorldFile(file, cache)).toBe(text);
    expect(statSync(path.join(cache, entry)).mtimeMs).toBe(kept);
  });

  it('reads the file again after an edit, one of the same length included, and replaces its kept copy', () => {
    write('Dock', 1000);
    read();
    write('Pier', 2000);
    expect(read().name).toBe('Pier');
    write('A longer name', 2000);
    expect(read().name).toBe('A longer name');
    expect(readdirSync(cache)).toHaveLength(1);
  });
});
