/**
 * @vitest-environment node
 * (No DOM needed; node keeps the QuickJS WASM engine loading through its filesystem path.)
 */
import { describe, expect, it } from 'vitest';
import { largeWorld } from '@/test/largeWorld';
import { executeStatCode, type SandboxDictionary, type StatCodeRunOptions } from './statCodeExecutor';

/** One book of `count` enabled entries, each holding 1 KB of text. */
const bigBook = (count: number): SandboxDictionary => ({
  name: 'Lore', id: 'lore',
  entries: Array.from({ length: count }, (_, at) => ({
    id: `entry-${at}-0000-0000-0000-000000000000`, name: `Entry ${at}`, keys: [`key ${at}`, `alias ${at}`], value: 'x'.repeat(1024),
    enabled: true, constant: false,
  })),
});

const timeMs = async (code: string, dictionaries: readonly SandboxDictionary[]): Promise<number> => {
  const started = performance.now();
  await executeStatCode(code, [], null, { dictionaries });
  return performance.now() - started;
};

const median = (times: number[]) => [...times].sort((a, b) => a - b)[Math.floor(times.length / 2)];

/** The fastest time of each world's `return 1;` run, the worlds taking turns so a load spike hits both. Load only adds time. */
async function fastestPair(worlds: readonly (readonly SandboxDictionary[])[], runs = 11): Promise<number[]> {
  for (const world of worlds) await timeMs('return 1;', world);
  const times = worlds.map((): number[] => []);
  for (let run = 0; run < runs; run++) {
    for (const [at, world] of worlds.entries()) times[at].push(await timeMs('return 1;', world));
  }
  return times.map((runTimes) => Math.min(...runTimes));
}

/** The fastest time of an owner-scoped Script on each world, the worlds taking turns so a load spike hits both. Load only adds time. */
async function ownerScopedPair(worlds: readonly StatCodeRunOptions[], runs = 11): Promise<number[]> {
  const code = 'return self.value + Object.keys(owner.placeholders).length + owner.placeholders["Trait 0"].text.length;';
  const once = async (options: StatCodeRunOptions) => {
    const started = performance.now();
    const result = await executeStatCode(code, [], options.owner?.stats?.stats[0] ?? null, options);
    if (result.error) throw new Error(result.error);
    return performance.now() - started;
  };
  for (const world of worlds) await once(world);
  const times = worlds.map((): number[] => []);
  for (let run = 0; run < runs; run++) {
    for (const [at, world] of worlds.entries()) times[at].push(await once(world));
  }
  return times.map((runTimes) => Math.min(...runTimes));
}

describe('the prelude cost (Q37, Q48)', () => {
  it('keeps an owner-scoped Script on a large world within 1.5 times the empty world’s cost (Q10)', async () => {
    const { options, owner } = largeWorld();
    const ownerStat = owner.stats!.stats[0];
    const [empty, large] = await ownerScopedPair([{ owner: { ...owner, placeholders: undefined, stats: { stats: [ownerStat] } } }, { ...options, owner }]);
    console.info(`owner-scoped: empty world ${empty.toFixed(1)} ms, large world ${large.toFixed(1)} ms`);
    // Loading every map up front runs 1.6x to 1.9x.
    expect(large).toBeLessThanOrEqual(1.5 * empty);
  });

  it('keeps a run that reads no entry near the empty world’s cost', async () => {
    const book = bigBook(10_000);
    const [empty, full] = await fastestPair([[], [book]]);
    const readEntries = () => timeMs('return Object.keys(dictionaries.Lore.entries).length;', [book]);
    const reading = median([await readEntries(), await readEntries(), await readEntries()]);
    console.info(`return 1: empty world ${empty.toFixed(1)} ms, 10,000 entries of 1 KB ${full.toFixed(1)} ms; reading one book’s entries ${reading.toFixed(1)} ms`);
    expect(full).toBeLessThanOrEqual(3 * empty);
    // A smaller book than the cost runs: all 10,000 entries can pass the script time limit on a slow machine.
    const read = await executeStatCode('return Object.keys(dictionaries.Lore.entries).length;', [], null, { dictionaries: [bigBook(2_000)], args: {} });
    expect(read.error).toBeNull();
    expect(read.reply).toBe('2000');
  });
});
