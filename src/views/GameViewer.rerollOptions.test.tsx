import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { harborWorld, renderGameViewer } from '@/test/gameViewer';
import { sseResponse, sseReply } from '@/test/aiTextFixtures';
import { callingTool, offerToolsToNarration } from '@/test/moveTurns';
import { scriptWorldTool } from '@/test/worldToolFixtures';
import { useGameplay } from '@/contexts/GameplayContext';
import { closedTurns } from '@/lib/memoryView';
import { encodePlaceholderToken } from '@/lib/placeholders';
import { phValues } from '@/test/placeholderValues';
import { parseTurnContent } from '@/lib/turnDigest';
import { optionRows } from '@/test/traitRows';
import type { BooleanWorldOption, Effect, Entity, Item, PlayerStat, Script, Trait, World, WorldOption } from '@/types';

/** A re-roll reads the World Option values the turn read (Q40, Q44). */

vi.hoisted(() => { vi.stubEnv('VITE_DEFAULT_ENDPOINT', ''); });
vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('react-toastify', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn(), warn: vi.fn(), dismiss: vi.fn(), isActive: vi.fn() }),
  ToastContainer: () => null,
}));

const number = (id: string, name: string, value: number, over: Partial<PlayerStat> = {}): PlayerStat =>
  ({ id, name, type: 'number', description: '', min: 0, max: 100000, value, regen: 0, descriptors: [], ...over });
const script = (id: string, timing: Script['timing'], code: string): Script => ({ id, timing, code });

let play: ReturnType<typeof useGameplay> | null = null;
function Probe() {
  play = useGameplay();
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
/** The item the story gives the player. */
let gained: string | undefined;
let gainedBy = 'you';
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
      const operations = gained ? [{ op: 'gain', item: gained, quantity: 1, owner: '', to: gainedBy }] : [];
      return sseResponse(sseReply(JSON.stringify({ operations })));
    }
    if (system.includes('player choice writer')) {
      choiceCalls += 1;
      return sseResponse(sseReply('1. Wait\n2. Go'));
    }
    return sseResponse(sseReply('The Golem rings the ferry bell.'));
  }));
}

beforeEach(() => {
  play = null;
  statCalls = 0;
  choiceCalls = 0;
  holdStats = false;
  statBodies = [];
  gained = undefined;
  gainedBy = 'you';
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
const sting: Effect = {
  id: 'sting', name: 'Sting', description: '', duration: { kind: 'time', hours: 0.5 }, modifiers: [{ id: 'm', kind: 'stat', statId: 'cracks', facet: 'max', amount: -20 }, { id: 'v', kind: 'stat', statId: 'cracks', facet: 'value', amount: -5 }],
};
interface Row { name: string; scripts: Script[]; over?: Partial<World>; tool?: string; pass?: string; to?: string }
const cases: Row[] = [
  { name: 'an earlier After script flips', scripts: [script('w', 'after', FLIP), read] },
  { name: 'a later After script flips', scripts: [read, script('w', 'after', FLIP)] },
  { name: 'the before box flips', scripts: [script('w', 'before', FLIP), read] },
  { name: 'a start script flips', scripts: [script('w', 'start', FLIP), read] },
  { name: 'a start script and the before box flip', scripts: [script('w', 'start', FLIP), script('w2', 'before', FLIP), read] },
  { name: 'the before box and an After script flip', scripts: [script('w', 'before', FLIP), script('w2', 'after', FLIP), read] },
  { name: 'a start script flips ahead of the before box', scripts: [script('w', 'start', FLIP), script('r', 'before', CALM), read] },
  { name: 'a start script flips ahead of the before box, with no entity', scripts: [script('w', 'start', FLIP), script('r', 'before', CALM), read], over: { entities: [] } },
  { name: 'the before box flips, with no entity', scripts: [script('w', 'before', FLIP), read], over: { entities: [] } },
  { name: 'an output script flips, with no entity', scripts: [script('w', 'output', FLIP), read], over: { entities: [] } },
  {
    name: 'an On Call Tool flips, with no entity', scripts: [read], tool: 'dim',
    over: { entities: [], tools: [{ ...scriptWorldTool('dim', 'dim', FLIP, 'call'), offeredTo: ['narration'] }] },
  },
  {
    name: 'an After script flips ahead of an Effect that ends', over: { effects: [sting] },
    scripts: [script('e', 'before', 'effects.Sting.apply(entities.Golem);'), script('w', 'after', FLIP)],
  },
  { name: 'a start script flips beside a stat write', scripts: [script('w', 'start', `${FLIP} stats.Mood.value -= 1;`), script('r', 'before', CALM)] },
  { name: 'the before box flips beside a stat write', scripts: [script('w', 'before', `${FLIP} stats.Mood.value -= 1;`), read] },
  { name: 'an output script flips beside a stat write', scripts: [script('w', 'output', `${FLIP} stats.Mood.value -= 1;`), read] },
  {
    name: 'an On Call Tool flips beside a stat write', scripts: [read], tool: 'dim',
    over: { tools: [{ ...scriptWorldTool('dim', 'dim', `${FLIP} stats.Mood.value -= 1;`, 'call'), offeredTo: ['narration'] }] },
  },
  {
    name: 'an After script flips behind a found item that grants the gated trait', pass: 'Charm', over: { items: [charm] },
    scripts: [read, script('w', 'after', FLIP)],
  },
  { name: 'the before box flips, an After script moves an entity bound', scripts: [script('w', 'before', FLIP), script('m', 'after', 'entities.Golem.stats.Cracks.max -= 10;')] },
  { name: 'the before box flips, an output script takes the gated trait', scripts: [script('w', 'before', FLIP), script('g', 'output', 'traits.Glow.enabled = true;'), read] },
  {
    name: 'an On Call Tool flips, an output script takes the gated trait', scripts: [script('g', 'output', 'traits.Glow.enabled = true;'), read], tool: 'dim',
    over: { tools: [{ ...scriptWorldTool('dim', 'dim', FLIP, 'call'), offeredTo: ['narration'] }] },
  },
  {
    name: 'an After script flips behind a found item whose granted trait runs a switch script', pass: 'Charm',
    to: 'Golem',
    scripts: [script('w', 'after', FLIP)], over: { items: [charm], entities: [glowingGolem] },
  },
  {
    name: 'an After script flips ahead of an item script that gives the granting item', pass: 'Gem', scripts: [script('w', 'after', FLIP)],
    over: { items: [{ ...gem, scripts: [script('got', 'gained', 'items.Charm.give(entities.Golem);')] }, charm], entities: [glowingGolem] },
  },
  { name: 'an output script flips', scripts: [script('w', 'output', FLIP), read] },
  {
    name: 'an On Call Tool flips', scripts: [read], tool: 'dim',
    over: { tools: [{ ...scriptWorldTool('dim', 'dim', FLIP, 'call'), offeredTo: ['narration'] }] },
  },
  {
    name: 'the before box takes the gated trait, an After script flips',
    scripts: [script('g', 'before', 'traits.Glow.enabled = true;'), read, script('w', 'after', FLIP)],
  },
  {
    name: 'the before box flips, an After script takes the gated trait',
    scripts: [script('w', 'before', FLIP), script('g', 'after', 'traits.Glow.enabled = true;'), read],
  },
  { name: 'the before box flips ahead of an item script', scripts: [script('w', 'before', FLIP)], over: { items: [gem] }, pass: 'Gem' },
  {
    name: 'an After script flips ahead of an Each Turn script', over: { effects: [gleam] },
    scripts: [script('e', 'before', 'effects.Gleam.apply(entities.Golem);'), script('w', 'after', FLIP)],
  },
];
const rows = [true, false].flatMap((on) => cases.map((row) => ({ ...row, on })));

describe('a stat re-roll of a turn that wrote a World Option', () => {
  it.each(rows)('lands what the turn landed, twice: $name, starting $on', async ({ scripts, over, tool, pass, to = 'you', on }) => {
    if (tool) offerToolsToNarration();
    gained = pass;
    gainedBy = to;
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

  it.each([['', []], [', past a before box that wrote', [script('b', 'before', 'stats.Mood.value -= 1;')]]] as const)('asks with the placeholder pins of the Options the turn had%s', async (_name, before) => {
    await playTurn(worldOf([...before, script('w', 'after', FLIP)], true));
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
  it.each(rows.filter(({ scripts }) => scripts.includes(read)))('offers what the turn offered: $name, starting $on', async ({ scripts, over, tool, pass, to = 'you', on }) => {
    if (tool) offerToolsToNarration();
    gained = pass;
    gainedBy = to;
    await playTurn(worldOf(scripts, on, over), tool);
    const turn = landed();
    expect(turn.choices).toHaveLength(3);
    await rerollChoices(2);
    await waitFor(() => expect(landed()).toEqual(turn));
  }, 30_000);
});
