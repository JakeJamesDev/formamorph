import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { harborWorld, renderGameViewer } from '@/test/gameViewer';
import { sseResponse, sseReply } from '@/test/aiTextFixtures';
import { callingTool, offerToolsToNarration } from '@/test/moveTurns';
import { scriptWorldTool } from '@/test/worldToolFixtures';

import { closedTurns } from '@/lib/memoryView';
import { encodePlaceholderToken } from '@/lib/placeholders';
import { phValues } from '@/test/placeholderValues';
import { parseTurnContent } from '@/lib/turnDigest';
import { optionRows } from '@/test/traitRows';
import type { BooleanWorldOption, Effect, Entity, Item, PlayerStat, Script, Trait, World, WorldOption } from '@/types';
import { useTestGameplay, type TestGameplay } from '@/test/testGameplay';

/** An Option a Script sets reaches the rest of the turn (Q8, Q15), and a re-roll gives the turn's result (Q40, Q44). */

vi.hoisted(() => { vi.stubEnv('VITE_DEFAULT_ENDPOINT', ''); });
vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('react-toastify', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn(), warn: vi.fn(), dismiss: vi.fn(), isActive: vi.fn() }),
  ToastContainer: () => null,
}));

const number = (id: string, name: string, value: number, over: Partial<PlayerStat> = {}): PlayerStat =>
  ({ id, name, type: 'number', description: '', min: 0, max: 100000, value, regen: 0, descriptors: [], ...over });
const script = (id: string, timing: Script['timing'], code: string): Script => ({ id, timing, code });

let play: TestGameplay | null = null;
function Probe() {
  play = useTestGameplay();
  return null;
}
const live = () => {
  if (!play) throw new Error('gameplay not mounted');
  return play;
};
const valueOf = (id: string) => live().globalStats.find((s) => s.id === id)?.value;

let statCalls = 0;
let choiceCalls = 0;
let holdStats = false;
let statBodies: string[] = [];
let narrationBodies: string[] = [];
let choiceBodies: string[] = [];
/** The item the story gives the player. */
let gained: string | undefined;
function stubEndpoint() {
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
    if (!init?.body) return new Response(JSON.stringify({ data: [{ id: 'm' }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    const { messages } = JSON.parse(init.body as string) as { messages: { role: string; content: string }[] };
    const system = messages.find((m) => m.role === 'system')?.content ?? '';
    if (system.includes('stat tracker')) {
      statCalls += 1;
      statBodies.push(init.body as string);
      if (holdStats) {
        return new Response(new ReadableStream<Uint8Array>({
          start(controller) { init.signal?.addEventListener('abort', () => controller.error(new DOMException('Aborted', 'AbortError'))); },
        }), { headers: { 'Content-Type': 'text/event-stream' } });
      }
      return sseResponse(sseReply('No changes.'));
    }
    if (system.includes('inventory keeper')) {
      const operations = gained ? [{ op: 'gain', item: gained, quantity: 1, owner: '', to: 'you' }] : [];
      return sseResponse(sseReply(JSON.stringify({ operations })));
    }
    if (system.includes('player choice writer')) {
      choiceCalls += 1;
      choiceBodies.push(init.body as string);
      return sseResponse(sseReply('1. Wait\n2. Go'));
    }
    narrationBodies.push(init.body as string);
    return sseResponse(sseReply('The Golem rings the ferry bell.'));
  }));
}

beforeEach(() => {
  play = null;
  statCalls = 0;
  choiceCalls = 0;
  holdStats = false;
  statBodies = [];
  narrationBodies = [];
  choiceBodies = [];
  gained = undefined;
  localStorage.clear();
  localStorage.setItem('FORMAMORPH_endpointUrl', 'http://127.0.0.1:5190/v1/chat/completions');
  localStorage.setItem('FORMAMORPH_thinkingMode', 'off');
});

const ready = (name = 'Regenerate Stats') => waitFor(() => expect(screen.getByRole('button', { name })).toBeEnabled());

async function playTurn(world: World, tool?: string) {
  renderGameViewer(world, { inGameplay: <Probe /> });
  await screen.findByPlaceholderText(/Type your action/);
  stubEndpoint();
  if (tool) callingTool(tool);
  fireEvent.change(screen.getByPlaceholderText(/Type your action/), { target: { value: 'I wait.' } });
  fireEvent.click(screen.getByRole('button', { name: 'Send' }));
  await waitFor(() => expect(closedTurns(live().fullMessageHistory)).toBe(1));
  await ready();
  await ready('Regenerate Choices');
}
async function rerollStats(calls: number) {
  fireEvent.click(screen.getByRole('button', { name: 'Regenerate Stats' }));
  await waitFor(() => expect(statCalls).toBe(calls));
  await ready();
}
async function rerollChoices(calls: number) {
  fireEvent.click(screen.getByRole('button', { name: 'Regenerate Choices' }));
  await waitFor(() => expect(choiceCalls).toBe(calls));
  await ready('Regenerate Choices');
}

const FLIP = 'options.Lit = !options.Lit;';
const lit = (on: boolean): BooleanWorldOption => ({
  id: 'lit', name: 'Lit', type: 'boolean', shownToPlayer: true, midGame: true, default: on,
  onPins: [{ placeholderId: 'tone', value: 'bright' }], offPins: [{ placeholderId: 'tone', value: 'dark' }],
  onModifiers: optionRows([{ statId: 'mood', type: 'max', value: -950 }, { statId: 'cracks', type: 'max', value: -950, ownerId: 'golem' }]),
});
/** A trait in force only while Lit is on. */
const glow: Trait = { id: 'glow', name: 'Glow', modifiers: [], requires: [{ all: [{ kind: 'option', id: 'lit' }] }] };
const tone = { id: 'tone', name: 'Tone', values: phValues(['dark', 'bright']) };
const mark = { id: 'mark', name: 'Mark', values: phValues(['none']) };
const TONE = encodePlaceholderToken({ id: 'tone', mode: 'world', placementId: 'p1' });
// Only the fields a present stat owner reads.
const golem = {
  id: 'golem', name: 'Golem', aiDescription: `A ${TONE} golem.`, locations: ['harbor'],
  stats: [number('cracks', 'Cracks', 900, { max: 1000, description: `It cracks ${TONE}.` })],
} as unknown as Entity;
const worldOf = (scripts: Script[], on: boolean, over: Partial<World> = {}): World => ({
  ...harborWorld({
    stats: [number('calm', 'Calm', 1000, { description: `It feels ${TONE}.` }), number('mood', 'Mood', 900, { max: 1000 })],
    entities: [golem],
  }),
  traits: [glow], options: [lit(on)], placeholders: [tone, mark], scripts, ...over,
} as World);
// Each read moves Calm by its own decimal place: options, the gated trait, the Option's pin, then that pin in text.
const CALM = 'stats.Calm.value += options.Lit ? 1 : 10; stats.Calm.value += traits.Glow.enabled ? 100 : 0; '
  + 'stats.Calm.value += placeholders.Tone.value === "bright" ? 1000 : 3000; '
  + 'stats.Calm.value += entities.Golem?.description === "A bright golem." ? 10000 : 30000; stats.Mood.max -= 10;';
const read = script('read', 'after', `${CALM} turn.choices.push((options.Lit ? "On " : "Off ") + placeholders.Tone.value + (traits.Glow.enabled ? " glow " : " dim ") + stats.Calm.value);`);
/** Everything an Option can move in a turn. */
const landed = () => ({
  calm: valueOf('calm'), mood: valueOf('mood'), cracks: live().entityStats.golem?.[0]?.value, lit: live().worldOptionValues.lit,
  choices: live().choices, traits: live().globalTraits.map((t) => t.id), off: live().disabledTraitIds, owned: live().ownedTraits, pins: live().codePins, gems: live().itemInstances.length,
});

const gem: Item = { id: 'gem', name: 'Gem', modifiers: [], equipRequires: [], scripts: [script('got', 'gained', `${CALM} ${FLIP}`)] };
const charm: Item = {
  id: 'charm', name: 'Charm', equipRequires: [],
  modifiers: [{ id: 'm', kind: 'trait', traitId: 'glow', when: 'owned' }],
};
// Its switch script records its reads in a Code Pin: the run ends beside the landing, so its stat writes can interleave.
const glowingGolem: Entity = { ...golem, traits: [{ ...glow, scripts: [script('sw', 'switch', 'placeholders.Mark.pin(placeholders.Tone.value + options.Lit);')] }] };
const gleam: Effect = {
  id: 'gleam', name: 'Gleam', description: '', duration: { kind: 'permanent' }, modifiers: [], scripts: [script('tick', 'eachTurn', CALM)],
};
interface Row { name: string; on: boolean; scripts: Script[]; over?: Partial<World>; tool?: string; pass?: string }
/** Each row reaches a read of the turn's Options that no other row reaches. */
const both: Row[] = [
  { name: 'a start script flips ahead of the before box', on: true, scripts: [script('w', 'start', FLIP), script('r', 'before', CALM), read] },
  {
    name: 'an On Call Tool flips', on: true, scripts: [read], tool: 'dim',
    over: { tools: [{ ...scriptWorldTool('dim', 'dim', FLIP, 'call'), offeredTo: ['narration'] }] },
  },
  {
    name: 'an On Call Tool flips, an output script takes the gated trait', on: false, scripts: [script('g', 'output', 'traits.Glow.enabled = true;'), read], tool: 'dim',
    over: { tools: [{ ...scriptWorldTool('dim', 'dim', FLIP, 'call'), offeredTo: ['narration'] }] },
  },
];
const statRows: Row[] = [
  ...both,
  { name: 'the before box and an After script flip', on: true, scripts: [script('w', 'before', FLIP), script('w2', 'after', FLIP), read] },
  { name: 'the before box flips, an output script takes the gated trait', on: true, scripts: [script('w', 'before', FLIP), script('g', 'output', 'traits.Glow.enabled = true;'), read] },
  { name: 'the before box flips ahead of an item script', on: false, scripts: [script('w', 'before', FLIP)], over: { items: [gem] }, pass: 'Gem' },
  {
    name: 'an After script flips ahead of an item script that gives the granting item', on: false, pass: 'Gem', scripts: [script('w', 'after', FLIP)],
    over: { items: [{ ...gem, scripts: [script('got', 'gained', 'items.Charm.give(entities.Golem);')] }, charm], entities: [glowingGolem] },
  },
  {
    name: 'an After script flips ahead of an Each Turn script', on: true, over: { effects: [gleam] },
    scripts: [script('e', 'before', 'effects.Gleam.apply(entities.Golem);'), script('w', 'after', FLIP)],
  },
];
const choiceRows: Row[] = [...both, { name: 'an output script flips', on: true, scripts: [script('w', 'output', FLIP), read] }];

describe('a stat re-roll of a turn that wrote a World Option', () => {
  it.each(statRows)('lands what the turn landed, twice: $name', async ({ scripts, over, tool, pass, on }) => {
    if (tool) offerToolsToNarration();
    gained = pass;
    await playTurn(worldOf(scripts, on, over), tool);
    const turn = landed();
    expect(turn.lit).toBeTypeOf('boolean');
    if (pass) expect(turn.gems).toBeGreaterThan(0);
    if (scripts.includes(read) || over?.effects?.includes(gleam) || (pass === 'Gem' && over?.items?.includes(gem))) expect(turn.calm).toBeGreaterThan(1000);
    if (over?.entities?.includes(glowingGolem)) expect(turn.owned.golem?.granted).toEqual(['glow']);
    for (const calls of [2, 3]) {
      await rerollStats(calls);
      await waitFor(() => expect(landed()).toEqual(turn));
    }
  }, 30_000);

  it('gives Each Turn and an item script the latest Options, after the before box flips', async () => {
    gained = 'Gem';
    const scripts = [script('w', 'before', `effects.Gleam.apply(entities.Golem); ${FLIP}`)];
    await playTurn(worldOf(scripts, true, { effects: [gleam], items: [gem] }));
    // Calm 1000, then Each Turn and the Gem's script, both over Lit off with Glow gone in the settle (33010 each).
    const turn = landed();
    expect(turn.calm).toBe(67020);
    await rerollStats(2);
    await waitFor(() => expect(landed()).toEqual(turn));
  }, 30_000);

  it('asks with the placeholder pins of the Options the turn had', async () => {
    await playTurn(worldOf([script('w', 'after', FLIP)], true));
    await rerollStats(2);
    for (const body of statBodies) {
      expect(body).toContain('It feels bright.');
      expect(body).toContain('It cracks bright.');
      expect(body).not.toContain('dark');
    }
    expect(statBodies).toHaveLength(2);
  });

  it('puts back an Option the player changed after the turn', async () => {
    await playTurn(worldOf([read], false));
    const turn = landed();
    act(() => live().setWorldOptionValues({ lit: true }));
    await waitFor(() => expect(live().worldOptionValues.lit).toBe(true));
    await rerollStats(2);
    await waitFor(() => expect(landed()).toEqual(turn));
  });

  it('flips an Option once on a turn stopped after its narration, whatever the count of re-rolls', async () => {
    holdStats = true;
    renderGameViewer(worldOf([script('w', 'after', FLIP)], false), { inGameplay: <Probe /> });
    await screen.findByPlaceholderText(/Type your action/);
    stubEndpoint();
    fireEvent.change(screen.getByPlaceholderText(/Type your action/), { target: { value: 'I wait.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(statCalls).toBe(1));
    fireEvent.click(screen.getByRole('button', { name: 'Stop generating' }));
    await ready();
    // Unset reads the Option's default, off.
    expect(live().worldOptionValues.lit ?? false).toBe(false);
    holdStats = false;
    for (const calls of [2, 3, 4]) {
      await rerollStats(calls);
      await waitFor(() => expect(live().worldOptionValues.lit).toBe(true));
    }
  });

  it('leaves the Options of a turn saved before its record as they are', async () => {
    await playTurn(worldOf([script('w', 'output', 'options.Lit = true;'), read], false));
    act(() => live().setFullMessageHistory((history) => history.map((message) => {
      const turn = message.role === 'assistant' ? parseTurnContent(message.content) : null;
      if (!turn) return message;
      const older: Record<string, unknown> = { ...turn };
      delete older.scriptMemory;
      delete older.outputWrites;
      return { ...message, content: JSON.stringify(older) };
    })));
    await rerollStats(2);
    expect(live().worldOptionValues.lit).toBe(true);
  });
});

describe('a stat re-roll of a turn that renamed Hunger through an Option', () => {
  it('starves as the turn did', async () => {
    const need = { id: 'tone', name: 'Tone', values: phValues(['dark', 'bright', 'Hunger']) };
    const option: WorldOption = { ...lit(true), onPins: [{ placeholderId: 'tone', value: 'Hunger' }], onModifiers: undefined };
    await playTurn({
      ...worldOf([script('w', 'after', FLIP)], true, { placeholders: [need], options: [option] }),
      stats: [number('health', 'Health', 500), number('hunger', TONE, 10)],
    });
    await waitFor(() => expect(valueOf('health')).toBe(495));
    await rerollStats(2);
    await waitFor(() => expect(valueOf('health')).toBe(495));
  });
});

describe('a choices re-roll of a turn that wrote a World Option', () => {
  it.each(choiceRows)('offers what the turn offered: $name', async ({ scripts, over, tool, on }) => {
    if (tool) offerToolsToNarration();
    await playTurn(worldOf(scripts, on, over), tool);
    const turn = landed();
    expect(turn.choices).toHaveLength(3);
    for (const calls of [2, 3]) {
      await rerollChoices(calls);
      await waitFor(() => expect(landed()).toEqual(turn));
    }
  }, 30_000);
});

// The casts below build partial fixtures: a turn reads only these fields.
const onCall = (code: string) => ({ tools: [{ ...scriptWorldTool('dim', 'dim', code, 'call'), offeredTo: ['narration'] as const }] } as unknown as Partial<World>);
const SET = 'options.Lit = true;';
const runs = number('runs', 'Runs', 0);
const withRuns = (over: Partial<World> = {}): Partial<World> => ({ stats: [...worldOf([], false).stats, runs], ...over });

describe('an Option a Script sets', () => {
  it.each<{ name: string; scripts: Script[]; over?: Partial<World>; tool?: string }>([
    { name: 'At Game Start', scripts: [script('w', 'start', SET)] },
    { name: 'Before the AI', scripts: [script('w', 'before', SET)] },
    { name: 'On Call', scripts: [], over: onCall(SET), tool: 'dim' },
    { name: 'During AI Output', scripts: [script('w', 'output', SET)] },
  ])('reads as set in After the AI, from $name', async ({ scripts, over, tool }) => {
    if (tool) offerToolsToNarration();
    await playTurn(worldOf([...scripts, read], false, over), tool);
    expect(live().choices.at(-1)).toMatch(/^On bright /);
  });

  it('reads as set in During AI Output, after an On Call Tool set it', async () => {
    offerToolsToNarration();
    const seen = script('o', 'output', 'stats.Runs.value = options.Lit ? 1 : 2;');
    await playTurn(worldOf([seen], false, withRuns(onCall(SET))), 'dim');
    expect(valueOf('runs')).toBe(1);
  });

  it('reaches a narration prompt built before a Planning Tool wrote it and nothing else', async () => {
    offerToolsToNarration();
    localStorage.setItem('FORMAMORPH_thinkingMode', 'precall');
    // No trait or stat row follows the Option, so the Tool's one write is the Option itself.
    const plain = { traits: [], options: [{ ...lit(false), onModifiers: undefined }] };
    const tools = [{ ...scriptWorldTool('dim', 'dim', SET, 'call'), offeredTo: ['thinking' as const] }];
    await playTurn(worldOf([], false, { ...plain, tools }), 'dim');
    expect(narrationBodies.find((body) => body.includes('narrator stage'))).toContain('A bright golem.');
  });

  it('keeps on the trait Before the AI turned on with it, with one switch run', async () => {
    const counted: Trait = { ...glow, scripts: [script('sw', 'switch', 'stats.Runs.value += 1;')] };
    const scripts = [script('w', 'before', `${SET} traits.Glow.enabled = true;`)];
    await playTurn(worldOf(scripts, false, withRuns({ traits: [counted] })));
    expect(live().globalTraits.map((t) => t.id)).toEqual(['glow']);
    expect(live().disabledTraitIds).toEqual([]);
    expect(valueOf('runs')).toBe(1);
  });

  const skilled = {
    skills: [{ id: 'mend', name: 'Mend', description: '', target: 'one', rows: [], requires: [{ all: [{ kind: 'option', id: 'lit' }] }] }],
    entities: [{ ...golem, skills: ['mend'] }],
  } as unknown as Partial<World>;

  it.each([
    { name: 'set Before the AI', scripts: [script('w', 'before', SET)], description: 'A bright golem.', skill: true },
    { name: 'left unset', scripts: [], description: 'A dark golem.', skill: false },
  ])('reaches the narration prompt, its pin and a Skill result: $name', async ({ scripts, description, skill }) => {
    await playTurn(worldOf(scripts, false, skilled));
    const [body] = narrationBodies;
    expect(body).toContain(description);
    expect(body.includes('- Mend: would hit.')).toBe(skill);
  });
});

/** Regenerate Choices lays the turn's saved writes on again, so an item or Option write still opens its gate. */
describe('a gate a Script write opened', () => {
  const gemItem: Item = { id: 'gem', name: 'Gem', modifiers: [], equipRequires: [] };
  const rows = [
    { kind: 'Option', condition: { kind: 'option', id: 'lit' }, write: SET },
    { kind: 'item', condition: { kind: 'item', id: 'gem', owner: { kind: 'entity', id: 'golem' }, status: 'owned' }, write: 'items.Gem.give(entities.Golem);' },
  ] as const;
  const writers = ['Before the AI', 'On Call', 'During AI Output'] as const;
  it.each(rows.flatMap((row) => writers.map((writer) => ({ ...row, writer }))))(
    'stays open for Regenerate Choices: an $kind write from $writer', async ({ condition, write, writer }) => {
      if (writer === 'On Call') offerToolsToNarration();
      const requires = [{ all: [condition] }];
      const target = { id: 'target', name: 'Target', modifiers: [], requires } as unknown as Trait;
      const scripts = [
        ...(writer === 'On Call' ? [] : [script('w', writer === 'Before the AI' ? 'before' : 'output', write)]),
        script('r', 'after', 'turn.choices.push(traits.Target.available ? "open" : "shut");'),
      ];
      const over: Partial<World> = { traits: [target], items: [gemItem], ...(writer === 'On Call' && onCall(write)) };
      await playTurn(worldOf(scripts, false, over), writer === 'On Call' ? 'dim' : undefined);
      expect(live().choices.at(-1)).toBe('open');
      for (const calls of [2, 3]) {
        await rerollChoices(calls);
        await waitFor(() => expect(live().choices.at(-1)).toBe('open'));
      }
    }, 30_000,
  );
});

describe('a stopped stat re-roll', () => {
  it('leaves the Options as the turn left them', async () => {
    await playTurn(worldOf([script('w', 'after', FLIP)], false));
    expect(live().worldOptionValues.lit).toBe(true);
    holdStats = true;
    fireEvent.click(screen.getByRole('button', { name: 'Regenerate Stats' }));
    await waitFor(() => expect(statCalls).toBe(2));
    fireEvent.click(screen.getByRole('button', { name: 'Stop generating' }));
    await ready();
    expect(live().worldOptionValues.lit).toBe(true);
  });
});
