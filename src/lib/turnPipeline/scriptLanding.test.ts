/**
 * @vitest-environment node
 * (No DOM needed; node keeps the QuickJS WASM engine loading through its filesystem path.)
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { assembleScriptRun, type PlaythroughRead, type PreTurnCodeState } from './scriptLanding';
import { authoredData, bold, held, livePlaythrough, scripts, strength, worn } from '@/test/scriptLandingFixture';
import { runStatCodeTurn, type SandboxState } from '@/lib/statCodeTurn';

/** The state the turn was sent from: other pins, lore, traits and Item Instances than live play holds now. */
const preTurn: PreTurnCodeState = {
  codePins: { mood: 'angry' }, loreToggles: {}, mediaOverrides: {}, globalTraits: [bold], disabledTraitIds: [], appliedTraitValues: {},
  cascadeOffTraitIds: {}, ownedTraits: {}, entityStats: {},
};

const input = { before: [strength(6)], afterAsks: [strength(6)], asks: [], clock: { deltaHours: 0, elapsedHours: 0 }, timing: 'after' as const };

/** The state fields the read-point table gives a pre-turn source: every other field reads live under any source. */
const BASE_SOURCED = [
  'enabled', 'gateStats', 'owners', 'itemInstances', 'loreToggles', 'media', 'effects', 'bodies',
  'ownerTraits.acquired', 'ownerTraits.disabledTraitIds', 'ownerTraits.appliedValues', 'ownerTraits.cascadeOffTraitIds', 'ownerTraits.ownedTraits',
  'ownerTraits.world', 'placeholders.pins', 'placeholders.codePins',
];

/** Each field of `a` whose value, as data, differs from `b`'s, one level into the owner and placeholder blocks. */
function differingFields(a: SandboxState, b: SandboxState): string[] {
  const json = (value: unknown) => JSON.stringify(value) ?? 'undefined';
  const out: string[] = [];
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]) as Set<keyof SandboxState>;
  for (const key of keys) {
    if (key === 'ownerTraits' || key === 'placeholders') {
      const inner = (value: unknown) => (value ?? {}) as Record<string, unknown>;
      for (const sub of new Set([...Object.keys(inner(a[key])), ...Object.keys(inner(b[key]))])) {
        if (json(inner(a[key])[sub]) !== json(inner(b[key])[sub])) out.push(`${key}.${sub}`);
      }
    } else if (json(a[key]) !== json(b[key])) out.push(key);
  }
  return out.sort();
}

// The sandbox reports a failing script on the console; a test asserts the result instead.
beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe('the playthrough read', () => {
  it('a pre-turn read differs from a live read only in the fields the read-point table gives a pre-turn source', () => {
    const live = livePlaythrough([strength(6)], [worn]);
    const sentItems = held([]);
    const sentGates = { player: new Set(['strength']), sent: { global: new Set(['strength']), owners: {} } };
    const fromLive = assembleScriptRun(authoredData(), live, input);
    const fromPreTurn = assembleScriptRun(authoredData(), {
      ...live, source: 'preTurn', base: preTurn, items: sentItems, gates: sentGates, optionValues: { mode: 'hard' },
    }, input);
    const differing = differingFields(fromPreTurn.turn.state, fromLive.turn.state);
    expect(differing.filter((field) => !BASE_SOURCED.includes(field))).toEqual([]);
    expect(differing).toEqual([
      'enabled', 'gateStats', 'itemInstances', 'loreToggles', 'ownerTraits.acquired', 'ownerTraits.world', 'placeholders.codePins', 'placeholders.pins',
    ]);
    expect(fromPreTurn.turn.state.placeholders?.pins).toEqual({ mood: 'angry' });
    expect(fromLive.turn.state.placeholders?.pins).toEqual({ mood: 'calm' });
    // The live-only reads stay live under a pre-turn source.
    expect(fromPreTurn.turn.state.weather?.current).toBe('rain');
    expect(fromPreTurn.turn.state.notes).toBe('Rook owes me.');
  });

  it('live state passed as the base reads as a pre-turn read of the same values does', () => {
    const live = livePlaythrough([strength(6)], [worn]);
    const asBase = (source: PlaythroughRead['source']) => assembleScriptRun(authoredData(), { ...live, source, base: preTurn }, input).turn.state;
    expect(differingFields(asBase('liveBase'), asBase('preTurn'))).toEqual([]);
  });
});

describe('the inventory step', () => {
  it('settles a script’s inventory write, so a stat write that breaks an equip requirement unequips the item', async () => {
    const live = livePlaythrough([strength(6)], [worn]);
    const { turn } = assembleScriptRun(authoredData(scripts('stats.Strength.value = 4; items.Gem.give(persona);')), live, input);
    const out = await runStatCodeTurn(turn);
    const sword = out.items?.instances.find((c) => c.id === 'c-sword');
    expect(sword?.equipped).toBeUndefined();
    expect(out.worldWrites?.inventory?.filter((op) => op.kind === 'unequip')).toEqual([{ kind: 'unequip', instanceId: 'c-sword' }]);
  });

  it('leaves the item equipped while the requirement holds', async () => {
    const live = livePlaythrough([strength(6)], [worn]);
    const { turn } = assembleScriptRun(authoredData(scripts('stats.Strength.value = 5; items.Gem.give(persona);')), live, input);
    const out = await runStatCodeTurn(turn);
    expect(out.items?.instances.find((c) => c.id === 'c-sword')?.equipped).toBeDefined();
  });
});
