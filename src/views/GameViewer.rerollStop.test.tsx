import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { harborWorld, renderGameViewer } from '@/test/gameViewer';
import { capabilityCheckReply, isCapabilityCheck, sseReply, sseResponse } from '@/test/aiTextFixtures';

import { deleteSaveRecord, getAllSaveRecords } from '@/components/modals/dbUtils';
import { scriptPrompts } from '@/lib/scriptPrompts';
import { parseTurnContent } from '@/lib/turnDigest';
import { NO_DELTAS } from '@/lib/useStatDeltas';
import type { Dictionary, Effect, Entity, PlayerStat, Script, Trait, World, WorldOption } from '@/types';
import { useTestGameplay, type TestGameplay } from '@/test/testGameplay';

/** A Stop during a stat re-roll puts the whole turn back, and the stopped re-roll lands nothing more. */

vi.hoisted(() => { vi.stubEnv('VITE_DEFAULT_ENDPOINT', ''); });
/** Holds the script runs of some kinds open, as a slow script would, until the test lets them end. */
const gate = vi.hoisted(() => {
  const state: { on: readonly string[]; started: number; open: () => void; opened: Promise<void> } = { on: [], started: 0, open: () => {}, opened: Promise.resolve() };
  return Object.assign(state, {
    hold(...kinds: string[]) {
      state.on = kinds;
      state.started = 0;
      state.opened = new Promise<void>((resolve) => { state.open = resolve; });
    },
    async pass(kind: string) {
      if (!state.on.includes(kind)) return;
      state.started += 1;
      await state.opened;
    },
  });
});
vi.mock('@/lib/statCodeTurn', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/statCodeTurn')>();
  return {
    ...actual,
    runStatCodeTurn: async (...args: Parameters<typeof actual.runStatCodeTurn>) => {
      const result = await actual.runStatCodeTurn(...args);
      await gate.pass(String(args[0].timing));
      return result;
    },
    runSwitchScripts: async (...args: Parameters<typeof actual.runSwitchScripts>) => {
      const result = await actual.runSwitchScripts(...args);
      await gate.pass('switch');
      return result;
    },
    runItemScripts: async (...args: Parameters<typeof actual.runItemScripts>) => {
      const result = await actual.runItemScripts(...args);
      await gate.pass('item');
      return result;
    },
    runEffectTick: async (...args: Parameters<typeof actual.runEffectTick>) => {
      const result = await actual.runEffectTick(...args);
      await gate.pass('eachTurn');
      return result;
    },
  };
});
vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('react-toastify', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn(), warn: vi.fn(), dismiss: vi.fn(), isActive: vi.fn() }),
  ToastContainer: () => null,
}));

const stat = (id: string, name: string, over: Partial<PlayerStat> = {}): PlayerStat =>
  ({ id, name, type: 'number', description: '', min: 0, max: 100, value: 50, regen: 0, descriptors: [], ...over });
const brave: Trait = { id: 'brave', name: 'Brave', modifiers: [] };
const bold: Trait = { id: 'bold', name: 'Bold', modifiers: [] };
const ash: Entity = { id: 'ash', name: 'Ash', persona: true, personaOnly: true, traits: [bold], stats: [stat('nerve', 'Nerve', { regen: 2 })] };
const lore: Dictionary = { id: 'lore', name: 'Lore', entries: [{ id: 'sealed', name: 'Sealed', key: ['vault'], value: 'SEALED', enabled: false }] };
const lit: WorldOption = { id: 'o-lit', name: 'Lit', type: 'boolean', shownToPlayer: true, midGame: true, default: false };
const poison: Effect = {
  id: 'poison', name: 'Poison', description: '', duration: { kind: 'permanent' }, modifiers: [], scripts: [{ id: 'tick', timing: 'eachTurn', code: 'owner.stats.Nerve.value -= 1; player.tell("It burns.");' }],
};
const dread: Effect = {
  id: 'dread', name: 'Dread', description: '', duration: { kind: 'permanent' }, modifiers: [{ id: 'b', kind: 'trait', traitId: 'bold' }],
};
/** Writes one of everything a re-roll replays, with the second turn moving what the first left and the re-roll's numbers moving the option and the choices: both kinds of stat, a trait, a pin, lore, an option, an item, an Effect and a tell. */
const AFTER = [
  'options.Lit = stats.Vigor.value < 32;',
  'stats.Vigor.value += 3; persona.stats.Nerve.value -= 4; items.Gem.give(persona); effects.Poison.apply(persona);',
  'if (turn.number === 2) { traits.Brave.enabled = true; placeholders.Tone.pin("bright"); dictionaries.Lore.entries.Sealed.enabled = true; }',
  'player.tell("Turn " + turn.number + " ends."); turn.choices.push("Vigor " + stats.Vigor.value);',
].join('\n');
const script = (id: string, timing: Script['timing'], code: string): Script => ({ id, timing, code });

// The world's older optional arrays have no place here, so the literal is cast.
const worldOf = (scripts: readonly Script[] = [], { ticks = false } = {}): World => ({
  ...harborWorld({ stats: [stat('vigor', 'Vigor', { regen: 1 })], entities: [ash] }),
  traits: [brave],
  dictionaries: [lore],
  options: [lit],
  placeholders: [{ id: 'tone', name: 'Tone', values: [{ id: 'v1', value: 'plain' }, { id: 'v2', value: 'bright' }] }],
  items: [{ id: 'gem', name: 'Gem', equipRequires: [], modifiers: [], scripts: [script('got', 'gained', 'stats.Vigor.value += 1;')] }],
  effects: [ticks ? poison : { ...poison, scripts: [] }, dread],
  scripts: [script('after', 'after', AFTER), ...scripts],
} as unknown as World);

let live: TestGameplay | null = null;
const Probe = () => { live = useTestGameplay(); return null; };
const gameplay = () => {
  if (!live) throw new Error('no gameplay yet');
  return live;
};

/** Every part of the turn a re-roll moves, as the game holds it now. */
const turnState = () => {
  const g = gameplay();
  return structuredClone({
    globalStats: g.globalStats, entityStats: g.entityStats, globalTraits: g.globalTraits, disabledTraitIds: g.disabledTraitIds,
    appliedTraitValues: g.appliedTraitValues, cascadeOffTraitIds: g.cascadeOffTraitIds, ownedTraits: g.ownedTraits,
    codePins: g.codePins, loreToggles: g.loreToggles, mediaOverrides: g.mediaOverrides, worldOptionValues: g.worldOptionValues,
    itemInstances: g.itemInstances, itemEffects: g.itemEffects, modifiers: g.modifiers, bodies: g.bodies, runtimeItems: g.runtimeItems,
    scriptTells: g.scriptTells, choices: g.choices, gameTime: g.gameTime,
    entityStatChanges: g.viewEntityStatChanges, bands: g.statDeltas.held, chips: g.statDeltas.recent,
    history: g.fullMessageHistory, pages: g.gameStates,
  });
};

const stats = (vigor: number) => JSON.stringify({ 'Global Stats': { Vigor: vigor } });
let statReply = '';
/** The stat request that the endpoint never answers until it is stopped. */
let holdStats = false;
let failStats = false;
let holdNarration = false;
let calls = { stats: 0, narration: 0 };

/** An open reply that ends only when its request is aborted. */
const openReply = (init: RequestInit) => new Response(new ReadableStream<Uint8Array>({
  start(controller) { init.signal?.addEventListener('abort', () => controller.error(new DOMException('Aborted', 'AbortError'))); },
}), { headers: { 'Content-Type': 'text/event-stream' } });

function stubEndpoint() {
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
    if (!init?.body) return new Response(JSON.stringify({ data: [{ id: 'm' }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    const body = JSON.parse(init.body as string) as { messages?: { role: string; content: string }[] };
    if (isCapabilityCheck(body)) return capabilityCheckReply();
    const messages = body.messages ?? [];
    const system = messages.find((m) => m.role === 'system')?.content ?? '';
    if (system.includes('stat tracker')) {
      calls.stats += 1;
      if (failStats) return new Response('upstream down', { status: 500 });
      return holdStats ? openReply(init) : sseResponse(sseReply(statReply));
    }
    if (system.includes('inventory keeper')) return sseResponse(sseReply(JSON.stringify({ operations: [{ op: 'gain', item: 'Gem', quantity: 1, owner: '', to: 'you' }] })));
    if (system.includes('player choice writer')) return sseResponse(sseReply('1. Wait\n2. Go'));
    calls.narration += 1;
    return holdNarration ? openReply(init) : sseResponse(sseReply(`The bell rings ${calls.narration}.`));
  }));
}

const rerollButton = () => screen.getAllByRole('button', { name: 'Regenerate Stats' }).at(-1)!;
const stop = () => fireEvent.click(screen.getByRole('button', { name: 'Stop generating' }));
const idle = async () => {
  await waitFor(() => expect(gameplay().isWaitingForAI).toBe(false));
  await waitFor(() => expect(rerollButton()).toBeEnabled());
};
/** Lets every promise and render a stopped re-roll still has queued run out. */
const runOut = () => act(async () => { for (let n = 0; n < 50; n += 1) await new Promise((resolve) => setTimeout(resolve, 2)); });

const typeAndSend = (action: string) => {
  fireEvent.change(screen.getByPlaceholderText(/Type your action/), { target: { value: action } });
  fireEvent.click(screen.getByRole('button', { name: 'Send' }));
};

async function playTurn(action: string) {
  const turns = gameplay().gameStates.length;
  typeAndSend(action);
  await waitFor(() => expect(gameplay().gameStates.length).toBe(turns + 1));
  await idle();
}

/** A game whose second turn just ended, with everything the After the AI script writes in place. */
async function start(scripts: readonly Script[] = [], options: { ticks?: boolean } = {}) {
  renderGameViewer(worldOf(scripts, options), { inGameplay: <Probe />, initialPersona: { ref: { source: 'world', entityId: 'ash' } } });
  await screen.findByPlaceholderText(/Type your action/);
  stubEndpoint();
  await playTurn('I wait.');
  await playTurn('I wait again.');
  expect(gameplay().gameStates).toHaveLength(2);
  return turnState();
}

/** Starts a re-roll that answers other numbers, and waits until one script run of each kind is held. */
async function rerollHeldAt(...kinds: string[]) {
  statReply = stats(-20);
  gate.hold(...kinds);
  fireEvent.click(rerollButton());
  await waitFor(() => expect(gate.started).toBe(kinds.length));
}

const letGo = async () => {
  gate.on = [];
  gate.open();
  await runOut();
};

beforeEach(async () => {
  for (const { id } of await getAllSaveRecords()) await deleteSaveRecord(id);
  live = null;
  statReply = stats(-9);
  holdStats = false;
  failStats = false;
  holdNarration = false;
  calls = { stats: 0, narration: 0 };
  gate.on = [];
  localStorage.clear();
  localStorage.setItem('FORMAMORPH_endpointUrl', 'http://127.0.0.1:5190/v1/chat/completions');
  localStorage.setItem('FORMAMORPH_thinkingMode', 'off');
});
afterEach(() => { gate.open(); vi.unstubAllGlobals(); });

const before = script('before', 'before', 'stats.Vigor.value += 2; persona.stats.Nerve.value += 1; player.tell("Dawn.");');

describe('a stopped stat re-roll, with a before-box script that writes', () => {
  const scripts = [before];

  it('restores the whole turn while the stat request runs', async () => {
    const turn = await start(scripts);
    holdStats = true;
    fireEvent.click(rerollButton());
    await waitFor(() => expect(calls.stats).toBe(3));
    // The panels hold the turn until the re-roll lands (Q10).
    expect(turnState()).toEqual(turn);
    stop();
    await idle();
    await runOut();
    expect(turnState()).toEqual(turn);
  });

  it('restores the whole turn while stat code runs, after the stat request answered', async () => {
    const turn = await start(scripts);
    await rerollHeldAt('after');
    expect(calls.stats).toBe(3);
    stop();
    await idle();
    expect(turnState()).toEqual(turn);
    await letGo();
    expect(turnState()).toEqual(turn);
  });

  it('puts back a live clock that moved after the turn, which the re-roll had set to the turn\'s end', async () => {
    await start(scripts);
    const end = gameplay().gameTime;
    act(() => gameplay().setGameTime(end + 5));
    const turn = turnState();
    await rerollHeldAt('after');
    // The re-roll sets the clock to the turn's end in its draft; the panels keep the live clock (Q10).
    expect(gameplay().gameTime).toBe(end + 5);
    stop();
    await idle();
    expect(turnState()).toEqual(turn);
    await letGo();
    expect(turnState()).toEqual(turn);
  });

  it('restores the whole turn when the stat request fails', async () => {
    const turn = await start(scripts);
    failStats = true;
    fireEvent.click(rerollButton());
    await waitFor(() => expect(calls.stats).toBeGreaterThan(2));
    await idle();
    await runOut();
    expect(turnState()).toEqual(turn);
  });
});

describe('a stopped stat re-roll', () => {
  it('brings the bar bands and chips back', async () => {
    const turn = await start();
    expect(turn.bands.global).toMatchObject({ vigor: expect.any(Number) });
    await rerollHeldAt('after');
    expect(turnState().bands).toEqual(turn.bands);
    stop();
    await idle();
    expect(turnState().bands).toEqual(turn.bands);
    expect(turnState().chips).toEqual(turn.chips);
    await letGo();
  });

  it.each([['before', [before]], ['eachTurn', []], ['item', []]] as const)('lands nothing from a %s run the Stop found open', async (kind, scripts) => {
    const turn = await start(scripts, { ticks: true });
    await rerollHeldAt(kind);
    stop();
    await idle();
    await letGo();
    expect(turnState()).toEqual(turn);
  });

  it('keeps the change an entity stat shows after the player edited the stat by hand', async () => {
    await start();
    const nerve = gameplay().entityStats.ash[0].value;
    act(() => gameplay().commitManualEntityStatEdit('ash', 'nerve', nerve + 10));
    const turn = turnState();
    await rerollHeldAt('after');
    stop();
    await idle();
    await letGo();
    expect(turnState()).toEqual(turn);
  });

  it('tells and asks nothing from the scripts that run on after the Stop canceled their question', async () => {
    let answering = true;
    const leave = scriptPrompts.subscribe(() => {
      if (answering) for (const { id } of scriptPrompts.pending()) scriptPrompts.answer(id, true);
    });
    onTestFinished(leave);
    const turn = await start([
      script('ask', 'before', 'player.confirm("Go on?");'),
      script('late', 'before', 'player.tell("Late."); player.confirm("Really?");'),
    ]);
    answering = false;
    fireEvent.click(rerollButton());
    await waitFor(() => expect(scriptPrompts.pending()).toHaveLength(1));
    stop();
    await idle();
    await runOut();
    expect(scriptPrompts.pending()).toEqual([]);
    expect(turnState()).toEqual(turn);
  });

  it.each([
    ['nothing from a switch run the Stop found open', ['switch', 'eachTurn']],
    ['no memory line of a switch run that ended before the Stop', ['eachTurn']],
  ] as const)('lands %s', async (_label, held) => {
    // The re-roll's Effect grants Bold again, which fires the switch run beside the landing.
    const turn = await start([
      script('dread', 'after', 'if (turn.number === 2) effects.Dread.apply(persona);'),
      script('sw', 'switch', 'stats.Vigor.value += 9; memory.add("Switched.");'),
    ], { ticks: true });
    // Nothing waits for the switch run, so a tick holds the landing open beside it.
    await rerollHeldAt(...held);
    stop();
    await idle();
    await letGo();
    expect(turnState()).toEqual(turn);
  });

  it('shows the turn as it was when the player pages back and forward', async () => {
    const turn = await start();
    await rerollHeldAt('after');
    stop();
    await idle();
    await letGo();
    expect(gameplay().gameStates).toEqual(turn.pages);
    const shown = () => structuredClone({ stats: gameplay().viewStats, entities: gameplay().viewEntityStats, items: gameplay().viewItemInstances });
    const latest = shown();
    act(() => gameplay().setUserPage(1));
    await waitFor(() => expect(gameplay().isViewingPast).toBe(true));
    expect(gameplay().viewStats).toEqual(turn.pages[0].globalStats);
    act(() => gameplay().setUserPage(null));
    await waitFor(() => expect(gameplay().isViewingPast).toBe(false));
    expect(shown()).toEqual(latest);
    expect(gameplay().viewStats).toEqual(turn.globalStats);
    // The page still shows the turn once a newer turn makes it a past one.
    await playTurn('I go on.');
    act(() => gameplay().setUserPage(2));
    await waitFor(() => expect(gameplay().isViewingPast).toBe(true));
    expect(gameplay().viewStats).toEqual(turn.globalStats);
    expect(gameplay().viewEntityStats).toEqual(turn.entityStats);
  });

  it('writes nothing over a turn sent after it, and that turn stops whole', async () => {
    const turn = await start([before]);
    await rerollHeldAt('after');
    stop();
    await idle();
    // The new turn's own runs pass; the old re-roll's run stays held.
    gate.on = [];
    holdNarration = true;
    typeAndSend('I leave.');
    await waitFor(() => expect(gameplay().fullMessageHistory.at(-1)?.role).toBe('user'));
    // The last turn's bands and chips have left.
    await waitFor(() => expect([gameplay().statDeltas.recent, gameplay().statDeltas.draining]).toEqual([NO_DELTAS, NO_DELTAS]));
    const running = turnState();
    expect(running.globalStats).not.toEqual(turn.globalStats);
    await letGo();
    expect(turnState()).toEqual(running);
    expect(gameplay().isWaitingForAI).toBe(true);
    stop();
    await idle();
    // A stopped live turn clears the last turn's changes from the bars.
    const { bands: _bands, chips: _chips, entityStatChanges: _changes, ...rest } = turnState();
    const { bands: _turnBands, chips: _turnChips, entityStatChanges: _turnChanges, ...turnRest } = turn;
    expect(rest).toEqual(turnRest);
  });

  it('leaves the next turn its own clock for the Effects it applies', async () => {
    await start([before, script('late', 'before', 'if (turn.number === 3) effects.Dread.apply(persona);')]);
    const now = gameplay().gameTime;
    await rerollHeldAt('before');
    stop();
    await idle();
    gate.on = [];
    holdNarration = true;
    typeAndSend('I leave.');
    await waitFor(() => expect(gameplay().fullMessageHistory.at(-1)?.role).toBe('user'));
    const dreadCopy = () => gameplay().modifiers.ash.find((copy) => copy.origin.kind === 'effect' && copy.origin.effectId === 'dread');
    await waitFor(() => expect(dreadCopy()?.startedAt).toBe(now));
    await letGo();
    stop();
    await idle();
  });

  it('lands nothing and restores nothing over a save loaded while the re-roll ran', async () => {
    await start();
    await act(async () => { await gameplay().saveGame('slot', 'Sedge Landing'); });
    const id = (await getAllSaveRecords()).find((record) => record.name === 'slot')!.id;
    await rerollHeldAt('after');
    await act(async () => { await gameplay().loadGame(id, [{ id: 'harbor', name: 'Harbor' }]); });
    await runOut();
    const loaded = turnState();
    await letGo();
    expect(turnState()).toEqual(loaded);
    expect(gameplay().isWaitingForAI).toBe(false);
  });

  it('lets a finished re-roll land once, with the stat changes on the stored turn', async () => {
    const turn = await start();
    statReply = stats(-20);
    fireEvent.click(rerollButton());
    await waitFor(() => expect(calls.stats).toBe(3));
    await idle();
    await runOut();
    const vigor = (state: ReturnType<typeof turnState>) => state.globalStats.find((s) => s.id === 'vigor')!.value;
    expect(vigor(turnState())).toBe(vigor(turn) - 11);
    expect(parseTurnContent(gameplay().fullMessageHistory.at(-1)!.content)?.stat_changes).toEqual([{ vigor: -20 }]);
    expect(gameplay().gameStates[1].globalStats).toEqual(gameplay().globalStats);
  });
});
