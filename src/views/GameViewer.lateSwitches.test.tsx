import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { harborWorld, renderGameViewer } from '@/test/gameViewer';
import { sseResponse, sseReply } from '@/test/aiTextFixtures';
import { callingTool, offerToolsToNarration } from '@/test/moveTurns';
import { phValues } from '@/test/placeholderValues';
import { scriptWorldTool } from '@/test/worldToolFixtures';

import { closedTurns } from '@/lib/memoryView';
import { encodePlaceholderToken } from '@/lib/placeholders';
import { scriptPrompts } from '@/lib/scriptPrompts';
import { parseTurnContent } from '@/lib/turnDigest';
import type { BooleanWorldOption, Effect, Entity, Item, PlayerStat, Script, Trait, World } from '@/types';
import { useTestGameplay, type TestGameplay } from '@/test/testGameplay';

/** The switch Scripts a landing fires finish before the next Timing or prompt starts. */

vi.hoisted(() => { vi.stubEnv('VITE_DEFAULT_ENDPOINT', ''); });
vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('react-toastify', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn(), warn: vi.fn(), dismiss: vi.fn(), isActive: vi.fn() }),
  ToastContainer: () => null,
}));

const stat = (id: string, name: string): PlayerStat =>
  ({ id, name, type: 'number', description: '', min: 0, max: 1000, value: 0, regen: 0, descriptors: [] });
const script = (id: string, timing: Script['timing'], code: string): Script => ({ id, timing, code });
/** Long enough that a Timing that does not wait starts first. */
const SLOW = 'for (let i = 0; i < 300000; i++) {}';

/** A trait of the played character, whose switch Script writes an Option, the weather and a stat. */
const blessed: Trait = {
  id: 'blessed', name: 'Blessed', modifiers: [], requires: [],
  scripts: [script('sw', 'switch', `${SLOW} options.Lit = true; world.weather = "storm"; stats.Seen.value += 7;`)],
};
const boon: Effect = {
  id: 'boon', name: 'Boon', description: '', duration: { kind: 'time', hours: 9 }, modifiers: [{ id: 'g', kind: 'trait', traitId: 'blessed' }],
};
const gem: Item = { id: 'gem', name: 'Gem', equipRequires: [], modifiers: [{ id: 'grant', kind: 'trait', traitId: 'blessed', when: 'owned' }] };
const lit: BooleanWorldOption = {
  id: 'lit', name: 'Lit', type: 'boolean', shownToPlayer: true, midGame: true, default: false,
  onPins: [{ placeholderId: 'tone', value: 'bright' }], offPins: [{ placeholderId: 'tone', value: 'dark' }],
};
const TONE = encodePlaceholderToken({ id: 'tone', mode: 'world', placementId: 'p1' });
const ash: Entity = { id: 'ash', name: 'Ash', persona: true, personaOnly: true, traits: [blessed] };
// Only the fields the turn reads.
const golem = { id: 'golem', name: 'Golem', aiDescription: `A ${TONE} golem.`, locations: ['harbor'], skills: ['mend'] } as unknown as Entity;
const mend = { id: 'mend', name: 'Mend', description: '', target: 'one', requires: [], rows: [{ id: 'r', kind: 'effect', on: 'user', effectId: 'boon', when: 'hit' }] };
const READ = '`${options.Lit ? "lit" : "unlit"} ${world.weather} ${stats.Seen.value}`';
const readAfter = script('read', 'after', `turn.choices.push(${READ});`);
const APPLY = 'effects.Boon.apply(persona);';

const worldOf = (scripts: Script[], over: Partial<World> = {}): World => {
  const base = harborWorld({ stats: [stat('seen', 'Seen'), stat('noted', 'Noted')], entities: [ash, golem] });
  return {
    ...base, worldOverview: { ...base.worldOverview, weather: { allowed: ['clear', 'rain', 'storm'], defaultWeather: 'rain' } },
    traits: [], effects: [boon], items: [gem], options: [lit], skills: [mend],
    placeholders: [{ id: 'tone', name: 'Tone', values: phValues(['dark', 'bright']) }], scripts, ...over,
  } as unknown as World;
};
const onCall = (code: string): Partial<World> => ({ tools: [{ ...scriptWorldTool('call', 'call', code, 'call'), offeredTo: ['narration'] }] });

let play: TestGameplay | null = null;
const Probe = () => { play = useTestGameplay(); return null; };
const live = () => {
  if (!play) throw new Error('gameplay not mounted');
  return play;
};
const valueOf = (id: string) => live().globalStats.find((s) => s.id === id)?.value;
const storedTurn = () => parseTurnContent(live().fullMessageHistory.filter((m) => m.role === 'assistant').at(-1)!.content)!;
/** The lines a Script pushed, the AI's own choices left out. */
const pushed = () => live().choices.filter((choice) => !/^(Wait|Go)$/.test(choice));

let statCalls = 0;
let gained: string | undefined;
let used: string | undefined;
let narrationBodies: string[] = [];
let choiceBodies: string[] = [];
function stubEndpoint() {
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
    if (!init?.body) return new Response(JSON.stringify({ data: [{ id: 'm' }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    const { messages } = JSON.parse(init.body as string) as { messages: { role: string; content: string }[] };
    const system = messages.find((m) => m.role === 'system')?.content ?? '';
    if (system.includes('stat tracker')) {
      statCalls += 1;
      return sseResponse(sseReply('No changes.'));
    }
    if (system.includes('You track the weather')) return sseResponse(sseReply('rain'));
    if (system.includes('inventory keeper')) {
      return sseResponse(sseReply(JSON.stringify({ operations: gained ? [{ op: 'gain', item: gained, quantity: 1, owner: '', to: 'player' }] : [] })));
    }
    if (system.includes('skill spotter')) return sseResponse(sseReply(JSON.stringify({ uses: used ? [{ skill: used, targets: ['Player Character'] }] : [] })));
    if (system.includes('player choice writer')) {
      choiceBodies.push(init.body as string);
      return sseResponse(sseReply('1. Wait\n2. Go'));
    }
    if (system.includes('narrator stage')) narrationBodies.push(init.body as string);
    return sseResponse(sseReply('The Golem rings the ferry bell. The wind drops.'));
  }));
}

beforeEach(() => {
  play = null;
  statCalls = 0;
  gained = undefined;
  used = undefined;
  narrationBodies = [];
  choiceBodies = [];
  localStorage.clear();
  localStorage.setItem('FORMAMORPH_endpointUrl', 'http://127.0.0.1:5190/v1/chat/completions');
  localStorage.setItem('FORMAMORPH_thinkingMode', 'off');
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const ready = (name = 'Regenerate Stats') => waitFor(() => expect(screen.getByRole('button', { name })).toBeEnabled());
async function mount(world: World) {
  renderGameViewer(world, { inGameplay: <Probe />, initialPersona: { ref: { source: 'world', entityId: 'ash' } } });
  await screen.findByPlaceholderText(/Type your action/);
  stubEndpoint();
}
function send() {
  fireEvent.change(screen.getByPlaceholderText(/Type your action/), { target: { value: 'I wait.' } });
  fireEvent.click(screen.getByRole('button', { name: 'Send' }));
}
async function playTurn(world: World) {
  if (world.tools) offerToolsToNarration();
  await mount(world);
  if (world.tools) callingTool('call');
  send();
  await waitFor(() => expect(closedTurns(live().fullMessageHistory)).toBe(1));
  await ready();
  await ready('Regenerate Choices');
}
/** A stat re-roll, with `expected` checked after it. Regenerate Choices runs no switch Script a landing fires. */
async function rerollStats(expected: () => void) {
  fireEvent.click(screen.getByRole('button', { name: 'Regenerate Stats' }));
  await waitFor(() => expect(statCalls).toBe(2));
  await ready();
  await waitFor(expected);
}
const landed = () => {
  expect(pushed()).toEqual(['lit storm 7']);
  expect([live().worldOptionValues.lit, live().weather, valueOf('seen')]).toEqual([true, 'storm', 7]);
};

describe('a switch Script the story fires', () => {
  it('reaches After the AI from an item the story gives, live and in a stat re-roll', async () => {
    gained = 'Gem';
    await playTurn(worldOf([readAfter]));
    landed();
    await rerollStats(landed);
  });

  it('reaches After the AI from a Skill the story uses, live and in a stat re-roll', async () => {
    used = 'Golem/Mend';
    const onYou = { ...mend, rows: [{ ...mend.rows[0], on: undefined }] };
    await playTurn(worldOf([readAfter], { skills: [onYou] } as unknown as Partial<World>));
    expect(storedTurn().skillUses).toHaveLength(1);
    landed();
    await rerollStats(landed);
  });
});

describe('a switch Script an earlier Timing’s landing fires', () => {
  const note = `stats.Noted.value = (options.Lit ? 1 : 2) + (world.weather === "storm" ? 10 : 20) + stats.Seen.value * 100;`;

  it('reaches the narration and During AI Output from Before the AI', async () => {
    await playTurn(worldOf([script('b', 'before', APPLY), script('o', 'output', `if (narration.index === 0) ${note}`), readAfter]));
    expect(narrationBodies[0]).toContain('A bright golem.');
    expect(valueOf('noted')).toBe(711);
    landed();
    await rerollStats(landed);
  });

  it('reaches an On Call Tool from Before the AI', async () => {
    await playTurn(worldOf([script('b', 'before', APPLY), readAfter], onCall(note)));
    expect(valueOf('noted')).toBe(711);
    landed();
    await rerollStats(landed);
  });

  it('reaches During AI Output, the next prompt and After the AI from On Call', async () => {
    await playTurn(worldOf([script('o', 'output', `if (narration.index === 0) ${note}`), readAfter], onCall(APPLY)));
    expect(valueOf('noted')).toBe(711);
    expect(choiceBodies[0]).toContain('A bright golem.');
    landed();
    await rerollStats(landed);
  });

  it.each(['', 'clock.advance(60);'])('leaves the clock of During AI Output where it was, with "%s" in the switch Script of On Call', async (advance) => {
    const base = worldOf([script('o', 'output', 'if (narration.index === 0) stats.Noted.value = clock.elapsedHours * 60;')], onCall(APPLY));
    const timed: Trait = { ...blessed, scripts: [script('sw', 'switch', `${advance} stats.Seen.value += 7;`)] };
    await playTurn({ ...base, entities: base.entities.map((e) => (e.id === 'ash' ? { ...e, traits: [timed] } : e)) });
    expect([valueOf('seen'), valueOf('noted'), live().gameTime * 60]).toEqual([7, 0, 60]);
  });
});

describe('a Stop while After the AI waits for a switch Script', () => {
  /** The switch Script asks before it writes, and After the AI copies what it wrote. */
  const asking: Trait = { ...blessed, scripts: [script('sw', 'switch', 'if (player.confirm("Go on?")) stats.Seen.value += 7;')] };
  const world = () => {
    const base = worldOf([script('copy', 'after', 'stats.Noted.value = 100 + stats.Seen.value; turn.choices.push("After");')]);
    return { ...base, entities: base.entities.map((e) => (e.id === 'ash' ? { ...e, traits: [asking] } : e)) };
  };
  const asked = () => waitFor(() => expect(scriptPrompts.pending()).toHaveLength(1));
  const stop = () => fireEvent.click(screen.getByRole('button', { name: 'Stop generating' }));
  const answer = () => act(async () => scriptPrompts.answer(scriptPrompts.pending()[0].id, true));
  /** Lets every promise and render that a stopped run still has queued run out. */
  const runOut = () => act(async () => { for (let n = 0; n < 50; n += 1) await new Promise((resolve) => setTimeout(resolve, 2)); });
  const takesTheNextTurn = async () => {
    gained = undefined;
    send();
    await waitFor(() => expect(closedTurns(live().fullMessageHistory)).toBe(2));
    await ready();
  };

  it('closes the question of a live turn, lands the turn with After the AI, and takes the next turn', async () => {
    gained = 'Gem';
    await mount(world());
    send();
    await asked();
    // After the AI has not run: it waits for the answer.
    expect(valueOf('noted')).toBe(0);
    stop();
    await ready();
    expect(scriptPrompts.pending()).toEqual([]);
    expect(closedTurns(live().fullMessageHistory)).toBe(1);
    expect([valueOf('seen'), valueOf('noted')]).toEqual([0, 100]);
    // A Stop drops the choices of the scripts, as it does while After the AI runs.
    expect(pushed()).toEqual([]);
    expect(live().itemInstances).toHaveLength(1);
    await takesTheNextTurn();
  });

  it('puts the turn back when it stops a stat re-roll, and takes the next turn', async () => {
    gained = 'Gem';
    await mount(world());
    send();
    await asked();
    await answer();
    await ready();
    await ready('Regenerate Choices');
    const state = () => structuredClone({
      stats: live().globalStats, items: live().itemInstances, effects: live().itemEffects, choices: live().choices, pages: live().gameStates,
      history: live().fullMessageHistory, options: live().worldOptionValues, time: live().gameTime,
    });
    const turn = state();
    expect([valueOf('seen'), valueOf('noted')]).toEqual([7, 107]);
    fireEvent.click(screen.getByRole('button', { name: 'Regenerate Stats' }));
    await asked();
    stop();
    await ready();
    await runOut();
    expect(scriptPrompts.pending()).toEqual([]);
    expect(state()).toEqual(turn);
    await takesTheNextTurn();
  });
});
