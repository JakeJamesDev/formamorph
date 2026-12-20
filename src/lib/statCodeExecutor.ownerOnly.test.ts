/**
 * @vitest-environment node
 * (No DOM needed; node keeps the QuickJS WASM engines loading through their filesystem paths.)
 */
// Owner-only reach on the prelude cost test's large world: what a run ships, and that every allowed member reads the
// same as under full shipping.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { largeWorld } from '@/test/largeWorld';
import { BASE, rook } from '@/test/parityWorld';
import { executeStatCode, type SandboxEntity, type StatCodeResult, type StatCodeRunOptions } from './statCodeExecutor';
import { runInSandbox } from './scriptSandbox';
import { dietSettings, OWNER_ONLY_MEMBERS, ownerOnlyReach } from './preludeDiet';

vi.mock(import('./scriptSandbox'), { spy: true });

afterEach(() => { dietSettings.ownerOnly = true; });

const SEED = [7, 7, 7, 7];

/** `code`'s result, and what its run handed the sandbox. */
async function run(code: string, options: StatCodeRunOptions, ownerOnly: boolean): Promise<{ result: StatCodeResult; shipped: Shipped }> {
  dietSettings.ownerOnly = ownerOnly;
  const result = await executeStatCode(code, [], null, { ...options, randomSeed: SEED, args: {} });
  const { program, hooks } = vi.mocked(runInSandbox).mock.lastCall![0];
  return { result, shipped: { program, state: hooks?.state ?? {}, data: hooks?.data ?? {} } };
}

interface Shipped {
  program: string;
  state: Record<string, unknown>;
  data: Record<string, { answers: readonly unknown[] }>;
}

/** The shipped values, each as the JSON text that crosses into the sandbox, and the roll draws. */
const valuesOf = ({ state, data }: Shipped): string[] => {
  const roll = (state.__formamorphRollPlaceholder as { state: { draws: string } } | undefined)?.state.draws;
  return [...Object.values(data).flatMap(({ answers }) => answers.filter((answer): answer is string => typeof answer === 'string')), ...(roll ? [roll] : [])];
};

/** Every entity, item and location id a value names. */
const idsIn = (values: readonly string[]): Set<string> => new Set(values.flatMap((value) => [...value.matchAll(/"([eil]\d+|p-me|x-own)(?=["-])/g)].map((m) => m[1])));

/** The entity entries shipped, by id. */
const entityEntries = (values: readonly string[]): string[] => values.flatMap((value) => {
  const parsed: unknown = JSON.parse(value);
  return parsed !== null && typeof parsed === 'object' && 'holding' in parsed && 'id' in parsed ? [String(parsed.id)] : [];
});

describe('owner-only reach beside a book', () => {
  it('maps the book’s placeholders, so its reads, rolls and writes match full shipping (Q8)', async () => {
    const code = [
      "dictionaries.Lore.placeholders.Era.value = 'second';",
      'return [JSON.stringify(owner.placeholders), dictionaries.Lore.placeholders.Era.roll(), dictionaries.Lore.enabled].join("|");',
    ].join('\n');
    expect(ownerOnlyReach(code, [])?.kept.has('dictionaries')).toBe(true);
    const full = await run(code, { ...BASE, owner: rook }, false);
    const only = await run(code, { ...BASE, owner: rook }, true);
    expect(full.result.error).toBeNull();
    expect(full.result.placeholders).toHaveLength(1);
    expect(only.result).toEqual(full.result);
  });
});

describe('owner-only reach on the large world', () => {
  const { options, owner } = largeWorld();
  const world = { ...options, owner };
  const unnamedPersona: SandboxEntity = { id: 'p-me', name: '', traits: [], description: 'The one you play.', stats: owner.stats };
  const COST_CODE = 'return Object.keys(owner.placeholders).length + owner.placeholders["Trait 0"].text;';

  it('ships only the owner’s entry, placeholder subtree and draws', async () => {
    const full = await run(COST_CODE, world, false);
    const only = await run(COST_CODE, world, true);
    expect(only.result).toEqual(full.result);
    const before = valuesOf(full.shipped);
    const after = valuesOf(only.shipped);
    const chars = (values: readonly string[]) => values.reduce((sum, value) => sum + value.length, 0);
    console.info(`shipped: full ${before.length} values, ${chars(before)} characters; owner-only ${after.length} values, ${chars(after)} characters`);
    expect(idsIn(before).size).toBeGreaterThan(1);
    expect(idsIn(after)).toEqual(new Set(['e5']));
    expect(entityEntries(after)).toEqual(['e5']);
    // The owner's root, which draws nothing, and its 6 placeholders.
    const draws: unknown[] = JSON.parse(after.at(-1)!);
    expect([draws.length, draws[0]]).toEqual([7, null]);
  });

  it('ships no placeholder node or draw when the code reads no placeholders', async () => {
    const only = await run('return owner.name;', world, true);
    expect(only.result.reply).toBe('Resident 5');
    expect(JSON.parse(valuesOf(only.shipped).at(-1)!)).toEqual([]);
  });

  it('ships what it ships today for a fallback run', async () => {
    const code = 'return owner.name + entities["Resident 1"].summary;';
    expect(ownerOnlyReach(code, [])).toBeNull();
    const today = await run(code, world, false);
    const after = await run(code, world, true);
    expect(after.shipped).toEqual(today.shipped);
  });

  it.each(Object.keys(OWNER_ONLY_MEMBERS))('reads owner.%s as full shipping does', async (member) => {
    const verb = OWNER_ONLY_MEMBERS[member].includes('world');
    const code = verb ? `owner.${member}('Place 3'); return 1;` : `return JSON.stringify(owner.${member}) ?? 'undefined';`;
    expect(ownerOnlyReach(code, [])).not.toBeNull();
    const full = await run(code, world, false);
    const only = await run(code, world, true);
    expect(full.result.error).toBeNull();
    expect(only.result).toEqual(full.result);
  });

  it.each<[string, (base: StatCodeRunOptions) => { options: StatCodeRunOptions; id: string }]>([
    ['a named entity', (base) => ({ options: base, id: 'e5' })],
    ['a named entity beside an unnamed persona', (base) => ({ options: { ...base, persona: unnamedPersona }, id: 'e5' })],
    ['the persona', (base) => ({ options: { ...base, persona: unnamedPersona, owner: unnamedPersona }, id: 'p-me' })],
    ['an own entry', (base) => {
      const stranger: SandboxEntity = { id: 'x-own', name: 'Stranger', traits: [], description: 'Not in the list.', stats: owner.stats };
      return { options: { ...base, owner: stranger }, id: 'x-own' };
    }],
  ])('ships the owner’s entry alone when the owner is %s', async (_kind, make) => {
    const { options: kindOptions, id } = make(world);
    const code = 'return [owner.id, owner.name, owner.description, owner.stats.Mood?.value].join("|");';
    const full = await run(code, kindOptions, false);
    const only = await run(code, kindOptions, true);
    expect(only.result).toEqual(full.result);
    expect(only.result.reply?.startsWith(`${id}|`)).toBe(true);
    expect(entityEntries(valuesOf(only.shipped))).toEqual([id]);
    expect(idsIn(valuesOf(only.shipped))).toEqual(new Set([id]));
  });
});
