/**
 * @vitest-environment node
 * (No DOM needed; node keeps the QuickJS WASM engine loading through its filesystem path.)
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { rerunChoiceScripts, type TurnReplayPort } from './turnReplay';
import { fakeReplayPort, mark, nerve, script, trace, turnWith, WORLD } from '@/test/turnReplayFixture';
import type { TurnSkillUse } from '@/types';

const rerun = (port: TurnReplayPort, prev = turnWith(), signal = new AbortController().signal, page = 1) =>
  rerunChoiceScripts(port, { prev, action: 'wait', drawn: ['Swim', 'Turn back'], page, signal });

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe('the scripted choices rerun', () => {
  it('runs the start scripts, the before box, each On Call write and the During AI Output writes, in that order', async () => {
    const { port } = fakeReplayPort();
    expect(await rerun(port)).toEqual({ ran: true, changed: true, choices: ['Trace 123', 'Nerve 2', 'Mark 6'] });
  });

  it('runs the start scripts on page one of a playthrough with a recorded setup only', async () => {
    const later = await rerun(fakeReplayPort().port, turnWith(), new AbortController().signal, 2);
    const loaded = await rerun(fakeReplayPort(WORLD, { hasOpeningSetup: () => false }).port);
    expect(later).toMatchObject({ choices: ['Trace 13', 'Nerve 2', 'Mark 6'] });
    expect(loaded).toMatchObject({ choices: ['Trace 13', 'Nerve 2', 'Mark 6'] });
  });

  it('lands nothing, though its runs write stats', async () => {
    const { port, landing } = fakeReplayPort();
    const before = landing.state();
    await rerun(port, turnWith({ scriptMemory: undefined, inventoryOps: [] }));
    expect(landing.steps()).toEqual([]);
    expect(landing.lands()).toBe(0);
    expect(landing.state()).toBe(before);
  });

  it('gates the runs after an On Call write under the Options that write left', async () => {
    const gated: (boolean | undefined)[] = [];
    const { port } = fakeReplayPort(WORLD, {
      statGatesOffAt: ({ optionValues }) => { gated.push(optionValues?.lit as boolean | undefined); return { global: new Set(), owners: {} }; },
    });
    const lit = { toolId: 'tool', args: {}, timing: 'call' as const, writes: { options: [{ id: 'lit', value: true }] } };
    await rerun(port, turnWith({ toolCalls: [lit] }));
    // The sent gates read before any run; the last gates read after the write.
    expect(gated[0]).toBeUndefined();
    expect(gated.at(-1)).toBe(true);
  });

  it('reports the new draw unchanged when no script edits it', async () => {
    const { port, inventoryPasses } = fakeReplayPort([script('after', 'stats.Mark.value = 1;')]);
    expect(await rerun(port)).toEqual({ ran: true, changed: false });
    expect(inventoryPasses).toHaveLength(1);
  });

  it('lays the Inventory pass under the After the AI batch', async () => {
    // The pass leaves the whole code state, as the view's own settle does.
    const state = {
      globalStats: [trace(1), nerve(0), mark(40)], codePins: {}, loreToggles: {}, mediaOverrides: {}, globalTraits: [], disabledTraitIds: [],
      appliedTraitValues: {}, cascadeOffTraitIds: {}, ownedTraits: {}, entityStats: {},
    };
    const { port } = fakeReplayPort(WORLD, { inventoryPass: () => ({ state, settled: { instances: [], ledger: {}, bodies: { base: {} } } }) });
    expect(await rerun(port)).toMatchObject({ choices: ['Trace 1', 'Nerve 0', 'Mark 40'] });
  });

  it('lays the turn\'s saved Skill Uses over what the Inventory pass left', async () => {
    const passed = {
      globalStats: [trace(1), nerve(0), mark(40)], codePins: {}, loreToggles: {}, mediaOverrides: {}, globalTraits: [], disabledTraitIds: [],
      appliedTraitValues: {}, cascadeOffTraitIds: {}, ownedTraits: {}, entityStats: {},
    };
    const use: TurnSkillUse = { user: { kind: 'you' }, skillId: 'mend', targets: [], hit: true };
    const items = { instances: [], effects: {}, modifierCopies: {}, bodies: { base: {} } };
    const skillUses = vi.fn<TurnReplayPort['skillUses']>((_uses, base) => ({ state: { ...base, globalStats: [trace(1), nerve(0), mark(90)] }, items }));
    const { port } = fakeReplayPort(WORLD, { inventoryPass: () => ({ state: passed, settled: { instances: [], ledger: {}, bodies: { base: {} } } }), skillUses });
    expect(await rerun(port, turnWith({ skillUses: [use] }))).toMatchObject({ choices: ['Trace 1', 'Nerve 0', 'Mark 90'] });
    expect(skillUses.mock.calls[0].slice(0, 2)).toEqual([[use], passed]);
    expect(skillUses.mock.calls[0][4]).toEqual({ player: new Set(), sent: { global: new Set(), owners: {} } });
  });

  it('cannot run without a pre-turn state', async () => {
    const { port, reads } = fakeReplayPort(WORLD, { preTurnState: () => null });
    expect(await rerun(port)).toEqual({ ran: false });
    expect(reads).toEqual([]);
  });

  it('ends at a Stop, assembling no later run', async () => {
    const controller = new AbortController();
    const { port } = fakeReplayPort();
    const read = port.read;
    let runs = 0;
    port.read = (preTurn, reads) => {
      runs += 1;
      // The second run is the before box.
      if (runs === 2) controller.abort();
      return read(preTurn, reads);
    };
    expect(await rerun(port, turnWith(), controller.signal)).toEqual({ ran: false });
    expect(runs).toBe(2);
  });
});
