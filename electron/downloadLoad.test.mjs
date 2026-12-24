// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest';
import mod from './downloadLoad.cjs';

const { createDownloadLoad } = mod;
const FILE = 'new.gguf';

let policy;
let loaded;
let finish;
/** Starts a download that ends when `finish` is called. */
const start = (autoLoad = true) => policy.run(
  { fileName: FILE, autoLoad },
  () => new Promise((resolve, reject) => { finish = { ok: () => resolve(`/models/${FILE}`), fail: () => reject(new Error('cut')) }; }),
  async (path) => { loaded.push(path); },
);

beforeEach(() => { policy = createDownloadLoad(); loaded = []; });

describe('a finished download', () => {
  it('loads while the engine is in use', async () => {
    const run = start();
    finish.ok();
    expect(await run).toBe(`/models/${FILE}`);
    expect(loaded).toEqual([`/models/${FILE}`]);
  });

  it('stays unloaded when its caller asked for the file only', async () => {
    const run = start(false);
    policy.setEngineWanted(true);
    finish.ok();
    await run;
    expect(loaded).toEqual([]);
  });

  it('stays unloaded when the player picked another AI meanwhile', async () => {
    const run = start();
    policy.setEngineWanted(false);
    finish.ok();
    expect(await run).toBe(`/models/${FILE}`);
    expect(loaded).toEqual([]);
  });

  it('loads when the player came back to the engine in time', async () => {
    const run = start();
    policy.setEngineWanted(false);
    policy.setEngineWanted(true);
    finish.ok();
    await run;
    expect(loaded).toHaveLength(1);
  });

  it('leaves a model that the player loaded by hand in place, for that download only', async () => {
    const run = start();
    policy.setLoads('other.gguf', false);
    policy.setLoads(FILE, false);
    finish.ok();
    await run;
    expect(loaded).toEqual([]);

    const next = start();
    finish.ok();
    await next;
    expect(loaded).toHaveLength(1);
  });

  it('is not held back by a call for another file', async () => {
    const run = start();
    policy.setLoads('other.gguf', false);
    finish.ok();
    await run;
    expect(loaded).toHaveLength(1);
  });
});

it('a download that fails loads nothing and passes its error on', async () => {
  const run = start();
  finish.fail();
  await expect(run).rejects.toThrow('cut');
  expect(loaded).toEqual([]);
});
