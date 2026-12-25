import { useEffect } from 'react';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { harborWorld, renderGameViewer } from '@/test/gameViewer';
import { sseFrame, sseReply, sseResponse } from '@/test/aiTextFixtures';
import { scriptWorldTool } from '@/test/worldToolFixtures';
import { bodyFixture } from '@/test/bodyFixture';

import { UNKNOWN_REASONING_CAPABILITY } from '@/lib/reasoningEffort';
import type { PlaythroughState, PlaythroughStore } from '@/lib/playthroughState';
import type { WrittenSlices } from '@/lib/sliceStore';
import type { StatCodeTurn } from '@/lib/statCodeTurn';
import type { Effect, Entity, Item, PlayerStat, Script, World } from '@/types';
import { useTestGameplay, type TestGameplay } from '@/test/testGameplay';

/** An Effect or item a script lands settles over every stat change before it: the AI's, the regen's and the other scripts'. */

vi.hoisted(() => { vi.stubEnv('VITE_DEFAULT_ENDPOINT', ''); });
vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
/** Runs after each land step on the playthrough commits, with the slices it wrote. */
let onLand: (store: PlaythroughStore, written: WrittenSlices<PlaythroughState>) => void = () => {};
vi.mock('@/lib/turnPipeline/landTarget', async (original) => {
  const real = await original<typeof import('@/lib/turnPipeline/landTarget')>();
  return {
    ...real,
    storeLandTarget: (store: PlaythroughStore) => {
      const target = real.storeLandTarget(store);
      return { ...target, land: (fn: Parameters<typeof target.land>[0]) => {
        const written = target.land(fn);
        if (written) onLand(store, written);
        return written;
      } };
    },
  };
});
/** Runs as each script run starts executing, before it lands. */
let onRun: (turn: StatCodeTurn) => void = () => {};
vi.mock('@/lib/statCodeTurn', async (original) => {
  const real = await original<typeof import('@/lib/statCodeTurn')>();
  return { ...real, runStatCodeTurn: (turn: StatCodeTurn, ...rest: unknown[]) => { onRun(turn); return (real.runStatCodeTurn as (...args: unknown[]) => ReturnType<typeof real.runStatCodeTurn>)(turn, ...rest); } };
});

const ENDPOINT = 'http://127.0.0.1:5190/v1/chat/completions';
const MODEL = 'm';
const stat = (id: string, name: string, regen = 0): PlayerStat => ({ id, name, type: 'number', description: '', min: 0, max: 100, value: 50, regen, descriptors: [] });
const script = (timing: Script['timing'], code: string): Script => ({ id: timing, timing, code });
const ash: Entity = {
  id: 'ash', name: 'Ash', persona: true, personaOnly: true, traits: [{ id: 'brave', name: 'Brave', modifiers: [] }], stats: [stat('nerve', 'Nerve')],
};
const effect = (id: string, name: string, brave: boolean): Effect => ({
  id, name, description: '', duration: { kind: 'permanent' },
  modifiers: [{ id: 'n', kind: 'stat', statId: 'nerve', facet: 'value', amount: 5 }, ...(brave ? [{ id: 'b', kind: 'trait' as const, traitId: 'brave' }] : [])],
});
const charm: Item = {
  id: 'charm', name: 'Charm', slotRule: { mode: 'either', slotIds: ['neck'] }, equipRequires: [],
  modifiers: [{ id: 'c', kind: 'stat', statId: 'nerve', facet: 'value', amount: 7, when: 'equipped' }],
};
/** Vigor regenerates 4 in a turn, and the AI raises it by 7. */
const worldOf = (scripts: Script[], call = '1;'): World => ({
  ...harborWorld({ stats: [stat('vigor', 'Vigor', 4), stat('luck', 'Luck')], entities: [ash] }),
  effects: [effect('steady', 'Steady', true), effect('plain', 'Plain', false)], items: [charm], slots: [{ id: 'neck', name: 'Neck' }], bodies: [bodyFixture({ id: 'human', name: 'Humanoid', entries: [{ slotId: 'neck' }] })],
  placements: [{ id: 'p', where: { kind: 'you' }, quantity: 1, source: { kind: 'item', itemId: 'charm' } }],
  tools: [{ ...scriptWorldTool('fetch', 'fetch', call, 'call'), offeredTo: ['narration'] }], scripts,
});

let live: TestGameplay | null = null;
/** Runs after each render of the game, ahead of the writes that wait for that render. */
let onRender = () => {};
const Probe = () => { live = useTestGameplay(); useEffect(() => onRender()); return null; };
const gameplay = () => {
  if (!live) throw new Error('no gameplay yet');
  return live;
};
const valueOf = (id: string) => gameplay().globalStats.find((s) => s.id === id)?.value;
const nerve = () => gameplay().entityStats.ash?.[0].value;
const landed = () => ({ vigor: valueOf('vigor'), luck: valueOf('luck'), nerve: nerve(), copies: gameplay().modifiers.ash?.length ?? 0 });

/** How long each reply takes. Null answers with no pause, so no render falls between two steps of a turn. */
let replyMs: number | null = 0;
let statCalls = 0;
let requests = 0;
function stubEndpoint() {
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
    if (!init?.body) return new Response(JSON.stringify({ data: [{ id: MODEL }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    const { messages, tools } = JSON.parse(init.body as string) as { messages: { role: string; content: string }[]; tools?: unknown[] };
    const system = messages.find((m) => m.role === 'system')?.content ?? '';
    requests += 1;
    const wait = replyMs;
    if (wait !== null) await new Promise((resolve) => { setTimeout(resolve, wait); });
    if (tools?.length && !messages.some((m) => m.role === 'tool')) {
      return sseResponse([
        sseFrame({ tool_calls: [{ index: 0, id: 'call-1', type: 'function', function: { name: 'fetch', arguments: '{}' } }] }), sseFrame({}, 'tool_calls'), 'data: [DONE]\n\n',
      ]);
    }
    if (system.includes('stat tracker')) {
      statCalls += 1;
      return sseResponse(sseReply('{"Global Stats": {"Vigor": 7}}'));
    }
    if (system.includes('player choice writer')) return sseResponse(sseReply('1. Walk\n2. Wait'));
    return sseResponse(sseReply('The ferry bell rings twice.'));
  }));
}

beforeEach(() => {
  live = null;
  onRender = () => {};
  onLand = () => {};
  onRun = () => {};
  requests = 0;
  replyMs = 0;
  statCalls = 0;
  localStorage.clear();
  localStorage.setItem('FORMAMORPH_endpointUrl', ENDPOINT);
  localStorage.setItem('FORMAMORPH_modelName', MODEL);
  localStorage.setItem('FORMAMORPH_thinkingMode', 'off');
  localStorage.setItem('FORMAMORPH_toolsEnabled', 'true');
  localStorage.setItem('FORMAMORPH_reasoningSupport', JSON.stringify({
    [`${ENDPOINT}|${MODEL}`]: { ...UNKNOWN_REASONING_CAPABILITY, reasons: false, levels: [], tools: true, sources: { reasons: 'native', levels: 'native', tools: 'native' } },
  }));
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const statsButton = () => screen.getAllByRole('button', { name: 'Regenerate Stats' }).at(-1)!;
/** Lets the runs that a landing starts and nobody awaits finish. */
const rest = () => act(() => new Promise((resolve) => { setTimeout(resolve, 80); }));
async function send(world: World) {
  renderGameViewer(world, { inGameplay: <Probe />, initialPersona: { ref: { source: 'world', entityId: 'ash' } } });
  fireEvent.change(await screen.findByPlaceholderText(/Type your action/), { target: { value: 'I wait.' } });
  await waitFor(() => expect(screen.getByRole('button', { name: 'Send' })).toBeEnabled());
  stubEndpoint();
  fireEvent.click(screen.getByRole('button', { name: 'Send' }));
}

const STEADY = 'effects.Steady.apply(persona);';
const CHARM = 'items.Charm.instances[0].equip();';
const once = (code: string) => script('output', `if (narration.index === 0) { ${code} }`);

describe('an Effect or item that a script lands', () => {
  it.each<[string, Script[], Partial<ReturnType<typeof landed>>]>([
    ['an After the AI Effect', [script('after', STEADY)], { vigor: 61, nerve: 55 }],
    ['an After the AI Effect, over a During AI Output change', [once('stats.Vigor.value -= 10;'), script('after', STEADY)], { vigor: 51, nerve: 55 }],
    ['an After the AI Effect on the stat the same script changed', [script('after', 'persona.stats.Nerve.value -= 1; effects.Plain.apply(persona);')], { vigor: 61, nerve: 54 }],
    ['a During AI Output Effect, over a Before the AI change', [script('before', 'persona.stats.Nerve.value -= 10;'), once('effects.Plain.apply(persona);')], { vigor: 61, nerve: 45 }],
    ['a Before the AI Effect and item, over an At Game Start change', [script('start', 'stats.Luck.value += 2;'), script('before', `${CHARM} ${STEADY}`)], { vigor: 61, luck: 52, nerve: 62 }],
  ])('keeps every stat change before it: %s', async (_name, scripts, want) => {
    await send(worldOf(scripts));
    await waitFor(() => expect(statsButton()).toBeEnabled());
    await rest();
    const turn = landed();
    expect(turn).toMatchObject(want);
    fireEvent.click(statsButton());
    await waitFor(() => expect(statCalls).toBe(2));
    await waitFor(() => expect(statsButton()).toBeEnabled());
    await rest();
    expect(landed()).toEqual(turn);
  });

  it('keeps a Before the AI change when the AI calls the Tool before the game renders it', async () => {
    replyMs = null;
    await send(worldOf([script('before', 'persona.stats.Nerve.value -= 10;')], STEADY));
    await waitFor(() => expect(statsButton()).toBeEnabled());
    await rest();
    expect(landed()).toMatchObject({ vigor: 61, nerve: 45, copies: 1 });
  });
});

describe('a Stop while scripts land', () => {
  const HIT = 'persona.stats.Nerve.value -= 10;';
  /** Sends a turn, presses Stop once when `arm`'s callback says so, and expects the state the turn started with. */
  const stopped = async (world: World, arm: (stop: () => void) => void) => {
    replyMs = null;
    let stops = 0;
    let asked = 0;
    arm(() => {
      if (stops) return;
      stops += 1;
      asked = requests;
      // A plain click: `fireEvent` opens an `act` scope, which must not start inside a commit.
      screen.getByRole('button', { name: 'Stop generating' }).click();
    });
    await send(world);
    await waitFor(() => expect(stops).toBe(1));
    await waitFor(() => expect(gameplay().isWaitingForAI).toBe(false));
    await rest();
    expect(landed()).toEqual({ vigor: 50, luck: 50, nerve: 50, copies: 0 });
    expect(gameplay().fullMessageHistory).toEqual([]);
    expect(requests).toBe(asked);
  };

  // A click lands between two steps of the turn, never inside one: each stop waits for the step's synchronous code.
  /** Stops while the Before the AI run executes, before it lands. */
  const asBeforeRuns = (stop: () => void) => { onRun = (turn) => { if (turn.timing === 'before' && !turn.triggersOnly) queueMicrotask(stop); }; };
  /** Stops while the On Call run executes, before it lands. */
  const asCallRuns = (stop: () => void) => { onRun = (turn) => { if (turn.triggersOnly) queueMicrotask(stop); }; };
  /** Stops right after the land step that wrote the Effect copy. */
  const asEffectLands = (stop: () => void) => { onLand = (_store, written) => { if ('modifiers' in written) queueMicrotask(stop); }; };

  it.each<[string, Script[], string, (stop: () => void) => void]>([
    ['a Before the AI Effect is about to land', [script('before', `${HIT} ${STEADY}`)], '1;', asBeforeRuns],
    ['a Before the AI Effect landed', [script('before', `${HIT} ${STEADY}`)], '1;', asEffectLands],
    ['an On Call Effect is about to land', [script('before', HIT)], STEADY, asCallRuns],
    ['an On Call Effect landed', [script('before', HIT)], STEADY, asEffectLands],
    ['an On Call Effect landed with no script before it', [], STEADY, asEffectLands],
  ])('puts the whole turn back when %s', async (_name, scripts, call, arm) => {
    await stopped(worldOf(scripts, call), arm);
  });

  it('puts an At Game Start change back while the Before the AI script still runs', async () => {
    await stopped(worldOf([script('start', HIT), script('before', STEADY)]), (stop) => {
      onLand = (store) => { if (store.get('entityStats').ash?.[0].value === 40) queueMicrotask(stop); };
    });
  });

  it('puts a lone Before the AI Effect back during the narration', async () => {
    await stopped(worldOf([script('before', STEADY)]), (stop) => {
      onLand = (_store, written) => { if ('modifiers' in written) { replyMs = 300; setTimeout(stop, 100); } };
    });
  });
});
