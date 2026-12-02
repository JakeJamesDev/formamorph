import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { sseReply, sseResponse } from '@/test/aiTextFixtures';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { harborWorld, renderGameViewer } from '@/test/gameViewer';
import { useGameplay } from '@/contexts/GameplayContext';
import { deleteSaveRecord, getAllSaveRecords } from '@/components/modals/dbUtils';
import type { Effect, Entity, Item, Placement, PlayerStat, Script, World } from '@/types';

/** Each Turn scripts in play, and a stat re-roll's Effect step: expiry, then the ticks, as the live turn ran them. */

vi.hoisted(() => { vi.stubEnv('VITE_DEFAULT_ENDPOINT', ''); });
vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('react-toastify', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn(), warn: vi.fn(), dismiss: vi.fn(), isActive: vi.fn() }),
  ToastContainer: () => null,
}));

const stat = (id: string, name: string): PlayerStat => ({ id, name, type: 'number', description: '', min: 0, max: 100, value: 50, regen: 0, descriptors: [] });
const ash: Entity = { id: 'ash', name: 'Ash', persona: true, personaOnly: true, traits: [], stats: [stat('nerve', 'Nerve')] };
const tonic = (effectId: string, quantity = 1): { item: Item; placement: Placement } => ({
  item: { id: 'tonic', name: 'Tonic', uses: 1, equipRequires: [], modifiers: [{ id: 'a', kind: 'effect', effectId, when: 'used' }], },
  placement: { id: 'p-tonic', where: { kind: 'you' }, quantity, source: { kind: 'item', itemId: 'tonic' } },
});
const eachTurn = (code: string): Script[] => [{ id: 'tick', timing: 'eachTurn', code }];
const script = (id: string, timing: Script['timing'], code: string): Script => ({ id, timing, code });

const worldOf = (effect: Effect, { quantity = 1, scripts = [] }: { quantity?: number; scripts?: Script[] } = {}): World => {
  const { item, placement } = tonic(effect.id, quantity);
  return { ...harborWorld({ stats: [stat('vigor', 'Vigor')], entities: [ash] }), items: [item], effects: [effect], placements: [placement], scripts };
};

let live: ReturnType<typeof useGameplay> | null = null;
const Probe = () => { live = useGameplay(); return null; };
const gameplay = () => {
  if (!live) throw new Error('no gameplay yet');
  return live;
};
const nerve = () => gameplay().entityStats.ash?.find((s) => s.id === 'nerve')?.value;
const endTimes = () => (gameplay().modifiers.ash ?? []).map((copy) => copy.endsAt);
const effectLines = (from: number) => gameplay().logEntries.slice(from).map((entry) => entry.text).filter((text) => text.startsWith('Bleed'));

function stubEndpoint() {
  const calls = { stats: 0 };
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
    if (!init?.body) return new Response(JSON.stringify({ data: [{ id: 'm' }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    const { messages } = JSON.parse(init.body as string) as { messages: { role: string; content: string }[] };
    const system = messages.find((m) => m.role === 'system')?.content ?? '';
    if (system.includes('stat tracker')) {
      calls.stats += 1;
      return sseResponse(sseReply('{"Global Stats": {"Vigor": 0}}'));
    }
    return sseResponse(sseReply('The night passes.'));
  }));
  return calls;
}

const regenerateStats = () => screen.getAllByRole('button', { name: 'Regenerate Stats' }).at(-1)!;

/** Starts `world`, uses the Tonic `uses` times at hour 0, then plays one turn; hands back the log length before the turn. */
async function useThenPlay(world: World, uses = 1) {
  renderGameViewer(world, { inGameplay: <Probe />, initialPersona: { ref: { source: 'world', entityId: 'ash' } } });
  const calls = stubEndpoint();
  await screen.findByPlaceholderText(/Type your action/);
  await waitFor(() => expect(gameplay().itemInstances).toHaveLength(1));
  gameplay().setActiveTab('inventory');
  for (let n = 1; n <= uses; n += 1) {
    fireEvent.click(await screen.findByRole('button', { name: 'Use Tonic' }));
    await waitFor(() => expect(Object.values(gameplay().modifiers).flat()).toHaveLength(n));
  }
  const before = gameplay().logEntries.length;
  // Regenerate Stats sits on the Stats tab.
  act(() => gameplay().setActiveTab('stats'));
  fireEvent.change(screen.getByPlaceholderText(/Type your action/), { target: { value: 'I rest.' } });
  fireEvent.click(screen.getByRole('button', { name: 'Send' }));
  await waitFor(() => expect(gameplay().isWaitingForAI).toBe(false));
  await waitFor(() => expect(regenerateStats()).toBeEnabled());
  return { calls, before };
}

async function rerollStats(calls: { stats: number }) {
  const before = calls.stats;
  const from = gameplay().logEntries.length;
  fireEvent.click(regenerateStats());
  await waitFor(() => expect(calls.stats).toBe(before + 1));
  await waitFor(() => expect(regenerateStats()).toBeEnabled());
  return from;
}

beforeEach(async () => {
  for (const { id } of await getAllSaveRecords()) await deleteSaveRecord(id);
  live = null;
  localStorage.clear();
  localStorage.setItem('FORMAMORPH_endpointUrl', 'http://127.0.0.1:5190/v1/chat/completions');
  localStorage.setItem('FORMAMORPH_thinkingMode', 'off');
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('an Effect\'s Each Turn script', () => {
  const poison: Effect = {
    id: 'poison', name: 'Poison', description: '', duration: { kind: 'permanent' }, statRows: [], traitRows: [],
    // A one-hour tick costs 1; a single 180-minute tick costs 7, so three hourly ticks cannot pass for it.
    scripts: eachTurn('owner.stats.Nerve.value -= args.minutes === 180 ? 7 : 1;'),
  };

  it('runs once over a 3-hour rest, reading 180 minutes', async () => {
    await useThenPlay(worldOf(poison, { scripts: [script('rest', 'before', 'clock.advance(180);')] }));
    expect(gameplay().gameTime).toBe(3);
    await waitFor(() => expect(nerve()).toBe(43));
  });

  it('runs once per copy of a Stack Effect', async () => {
    const bleed: Effect = { ...poison, id: 'bleed', name: 'Bleed', stackMode: 'stack', scripts: eachTurn('owner.stats.Nerve.value -= 1;') };
    await useThenPlay(worldOf(bleed, { quantity: 3 }), 3);
    expect(gameplay().modifiers.ash).toHaveLength(3);
    await waitFor(() => expect(nerve()).toBe(47));
  });

  it('does not run for a Before the AI copy shorter than the turn, which ends at expiry', async () => {
    const sting: Effect = { ...poison, id: 'sting', name: 'Sting', duration: { kind: 'time', hours: 1 }, scripts: eachTurn('owner.stats.Nerve.value -= 9;') };
    renderGameViewer(worldOf(sting, { scripts: [script('b', 'before', 'effects.Sting.apply(persona); clock.advance(240);')] }), {
      inGameplay: <Probe />, initialPersona: { ref: { source: 'world', entityId: 'ash' } },
    });
    stubEndpoint();
    await screen.findByPlaceholderText(/Type your action/);
    fireEvent.change(screen.getByPlaceholderText(/Type your action/), { target: { value: 'I rest.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(gameplay().logEntries.map((entry) => entry.text)).toContain('Sting ended'));
    await waitFor(() => expect(gameplay().isWaitingForAI).toBe(false));
    expect(gameplay().modifiers).toEqual({});
    expect(nerve()).toBe(50);
  });
});

describe('a stat re-roll\'s Effect step', () => {
  // Bleed starts at hour 0 from the Tonic and ends at 2; the turn takes four hours.
  const bleed = (over: Partial<Effect> = {}): Effect => ({
    id: 'bleed', name: 'Bleed', description: '', duration: { kind: 'time', hours: 2 }, traitRows: [],
    statRows: [{ id: 'n', statId: 'nerve', facet: 'value', amount: -5 }], ...over,
  });
  const fourHours = script('rest', 'before', 'clock.advance(240);');

  it.each([['stack'], ['extend']] as const)('ends a %s copy the turn outlasted, as the live turn did', async (stackMode) => {
    const { calls } = await useThenPlay(worldOf(bleed({ stackMode }), { scripts: [fourHours] }));
    await waitFor(() => expect(nerve()).toBe(50));
    expect(gameplay().modifiers).toEqual({});
    const from = await rerollStats(calls);
    expect(nerve()).toBe(50);
    expect(gameplay().modifiers).toEqual({});
    expect(effectLines(from)).toEqual(['Bleed ended', 'Bleed: Nerve +5']);
  });

  it('runs the Each Turn scripts once more over the pre-turn state, as the live turn did', async () => {
    const poison: Effect = {
      id: 'bleed', name: 'Bleed', description: '', duration: { kind: 'permanent' }, statRows: [], traitRows: [],
      scripts: eachTurn('owner.stats.Nerve.value -= args.minutes / 60;'),
    };
    const { calls } = await useThenPlay(worldOf(poison, { scripts: [fourHours] }));
    await waitFor(() => expect(nerve()).toBe(46));
    await rerollStats(calls);
    expect(nerve()).toBe(46);
    expect(endTimes()).toEqual([undefined]);
  });

  it('runs the Each Turn script of a copy the replayed Before the AI script applies, as the live turn did', async () => {
    const poison: Effect = {
      id: 'bleed', name: 'Bleed', description: '', duration: { kind: 'permanent' }, statRows: [], traitRows: [],
      scripts: eachTurn('owner.stats.Nerve.value -= args.minutes / 60;'),
    };
    const world = worldOf(poison, { scripts: [script('rest', 'before', 'effects.Bleed.apply(persona); clock.advance(240);')] });
    const { calls } = await useThenPlay(world, 0);
    await waitFor(() => expect(nerve()).toBe(46));
    await rerollStats(calls);
    expect(nerve()).toBe(46);
    expect(endTimes()).toEqual([undefined]);
  });

  it.each([['stack'], ['extend']] as const)(
    'matches the live turn when After the AI applies a %s copy again: stats, end times and log lines',
    async (stackMode) => {
      const again = script('again', 'after', 'effects.Bleed.apply(persona);');
      const { calls, before } = await useThenPlay(worldOf(bleed({ stackMode }), { scripts: [fourHours, again] }));
      await waitFor(() => expect(endTimes()).toEqual([6]));
      const liveTurn = { nerve: nerve(), ends: endTimes(), lines: effectLines(before) };
      expect(liveTurn).toEqual({
        nerve: 45, ends: [6], lines: ['Bleed ended', 'Bleed: Nerve +5', 'Bleed started', 'Bleed: Nerve -5'],
      });
      const from = await rerollStats(calls);
      expect({ nerve: nerve(), ends: endTimes(), lines: effectLines(from) }).toEqual(liveTurn);
    },
  );

  // After the AI sets the turn to four hours once the copy already landed; it ends six hours after that (R32).
  const sixHourStack = bleed({ stackMode: 'stack', duration: { kind: 'time', hours: 6 } });
  const copies = () => ({ nerve: nerve(), ends: endTimes(), started: gameplay().modifiers.ash?.map((copy) => copy.startedAt) });

  it('ends an After the AI copy relative to the final end time when that script changes the minutes, as the re-roll does', async () => {
    const { calls } = await useThenPlay(worldOf(sixHourStack, { scripts: [script('apply', 'after', 'effects.Bleed.apply(persona); clock.advance(240);')] }), 0);
    expect(gameplay().gameTime).toBe(4);
    await waitFor(() => expect(endTimes()).toEqual([10]));
    const liveTurn = copies();
    expect(liveTurn).toEqual({ nerve: 45, ends: [10], started: [4] });
    await rerollStats(calls);
    expect(copies()).toEqual(liveTurn);
  });

  // The copy ends at 2, between the first end at 1 and the final end at 4.
  it.each([
    ['Refresh', undefined, { nerve: 45, ends: [6], started: [0], lines: [] }],
    ['Stack', 'stack', { nerve: 45, ends: [6], started: [4], lines: ['Bleed started', 'Bleed: Nerve -5', 'Bleed ended', 'Bleed: Nerve +5'] }],
    // An Extend adds two hours to the held end, so the copy ends with the turn.
    ['Extend', 'extend', { nerve: 50, ends: [], started: undefined, lines: ['Bleed ended', 'Bleed: Nerve +5'] }],
  ] as const)(
    'matches the live turn when After the AI advances the clock past the end of the %s copy it applies again',
    async (_name, stackMode, expected) => {
      const again = script('again', 'after', 'effects.Bleed.apply(persona); clock.advance(240);');
      const { calls, before } = await useThenPlay(worldOf(bleed({ stackMode }), { scripts: [again] }));
      expect(gameplay().gameTime).toBe(4);
      const liveTurn = { ...copies(), lines: effectLines(before) };
      expect(liveTurn).toEqual(expected);
      const from = await rerollStats(calls);
      expect(gameplay().gameTime).toBe(4);
      expect({ ...copies(), lines: effectLines(from) }).toEqual(liveTurn);
    },
  );

  it('ticks regen before and after the script that advanced the clock, as the live turn did', async () => {
    // The script caps the first hour's regen at 55, so the other three hours land on it: 55 + 3 * 10 = 85.
    const world = worldOf(bleed(), { scripts: [script('cap', 'after', 'stats.Vigor.value = Math.min(stats.Vigor.value, 55); clock.advance(240);')] });
    const { calls } = await useThenPlay({ ...world, stats: [{ ...stat('vigor', 'Vigor'), regen: 10 }] }, 0);
    const vigor = () => gameplay().globalStats.find((s) => s.id === 'vigor')?.value;
    await waitFor(() => expect(vigor()).toBe(85));
    await rerollStats(calls);
    expect(vigor()).toBe(85);
  });

  it('ends a During AI Output copy relative to the final end time and never ticks it that turn, in the re-roll as in the turn', async () => {
    const scripts = [script('apply', 'output', 'effects.Bleed.apply(persona);'), script('rest', 'after', 'clock.advance(240);')];
    const ticking = { ...sixHourStack, scripts: eachTurn('owner.stats.Nerve.value -= 1;') };
    const { calls, before } = await useThenPlay(worldOf(ticking, { scripts }), 0);
    expect(gameplay().gameTime).toBe(4);
    const liveTurn = { nerve: 45, ends: [10], started: [4] };
    await waitFor(() => expect(copies()).toEqual(liveTurn));
    const liveLines = effectLines(before);
    for (let again = 0; again < 2; again += 1) {
      const from = await rerollStats(calls);
      expect(copies()).toEqual(liveTurn);
      expect(effectLines(from)).toEqual(liveLines);
    }
  });

  it('keeps a copy that a During AI Output script removed removed', async () => {
    const scripts = [script('cure', 'output', 'effects.Bleed.remove(persona);')];
    const { calls } = await useThenPlay(worldOf(bleed({ duration: { kind: 'permanent' } }), { scripts }));
    await waitFor(() => expect(gameplay().modifiers).toEqual({}));
    expect(nerve()).toBe(50);
    await rerollStats(calls);
    expect(gameplay().modifiers).toEqual({});
    expect(nerve()).toBe(50);
  });
});
