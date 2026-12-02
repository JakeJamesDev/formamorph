import { fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { harborWorld, renderGameViewer } from '@/test/gameViewer';
import { sseReply, sseResponse } from '@/test/aiTextFixtures';
import { useGameplay } from '@/contexts/GameplayContext';
import { deleteSaveRecord, getAllSaveRecords } from '@/components/modals/dbUtils';
import type { Dictionary, Effect, Entity, PlayerStat, Script, Trait, World, WorldOption } from '@/types';

/** Each Turn scripts run over what the turn's earlier landing steps left, and each over the one before it. */

vi.hoisted(() => { vi.stubEnv('VITE_DEFAULT_ENDPOINT', ''); });
vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('react-toastify', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn(), warn: vi.fn(), dismiss: vi.fn(), isActive: vi.fn() }),
  ToastContainer: () => null,
}));

const stat = (id: string, name: string, over: Partial<PlayerStat> = {}): PlayerStat =>
  ({ id, name, type: 'number', description: '', min: 0, max: 100, value: 50, regen: 0, descriptors: [], ...over });
const brave: Trait = { id: 'brave', name: 'Brave', modifiers: [] };
const ash: Entity = { id: 'ash', name: 'Ash', persona: true, personaOnly: true, traits: [] };
const lore: Dictionary = { id: 'lore', name: 'Lore', entries: [{ id: 'sealed', name: 'Sealed', key: ['vault'], value: 'SEALED', enabled: false }] };
const lit: WorldOption = { id: 'o-lit', name: 'Lit', type: 'boolean', shownToPlayer: true, midGame: true, default: false };
const script = (id: string, timing: Script['timing'], code: string): Script => ({ id, timing, code });

/** A world whose Before the AI script gives Ash `copies` of a Poison on the first turn, which ticks with `tick`. */
const worldOf = (tick: string, { copies = 1, after = '' }: { copies?: number; after?: string } = {}): World => {
  const poison: Effect = {
    id: 'poison', name: 'Poison', description: '', duration: { kind: 'permanent' }, stackMode: 'stack', statRows: [], traitRows: [],
    scripts: [{ id: 'tick', timing: 'eachTurn', code: tick }],
  };
  // The world's older optional arrays have no place here, so the literal is cast.
  return {
    ...harborWorld({ stats: [stat('vigor', 'Vigor', { regen: 1 })], entities: [ash] }),
    traits: [brave],
    dictionaries: [lore],
    options: [lit],
    placeholders: [{ id: 'tone', name: 'Tone', values: [{ id: 'v1', value: 'plain' }, { id: 'v2', value: 'bright' }] }],
    effects: [poison],
    scripts: [
      script('give', 'before', `if (turn.number === 1) { ${'effects.Poison.apply(persona); '.repeat(copies)}}`),
      ...(after ? [script('after', 'after', after)] : []),
    ],
  } as unknown as World;
};

let live: ReturnType<typeof useGameplay> | null = null;
const Probe = () => { live = useGameplay(); return null; };
const gameplay = () => {
  if (!live) throw new Error('no gameplay yet');
  return live;
};
const vigor = () => gameplay().globalStats.find((s) => s.id === 'vigor')?.value;
const braveOn = () => gameplay().globalTraits.some((t) => t.id === 'brave') && !gameplay().disabledTraitIds.includes('brave');

let asked = 0;
let vigorAsk = -9;
function stubEndpoint() {
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
    if (!init?.body) return new Response(JSON.stringify({ data: [{ id: 'm' }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    const { messages } = JSON.parse(init.body as string) as { messages: { role: string; content: string }[] };
    if (messages.find((m) => m.role === 'system')?.content.includes('stat tracker')) {
      asked += 1;
      return sseResponse(sseReply(JSON.stringify({ 'Global Stats': { Vigor: vigorAsk } })));
    }
    return sseResponse(sseReply('The bell rings.'));
  }));
}

const rerollButton = () => screen.getAllByRole('button', { name: 'Regenerate Stats' }).at(-1)!;
const idle = async () => {
  await waitFor(() => expect(gameplay().isWaitingForAI).toBe(false));
  await waitFor(() => expect(rerollButton()).toBeEnabled());
};

async function startGame(world: World) {
  renderGameViewer(world, { inGameplay: <Probe />, initialPersona: { ref: { source: 'world', entityId: 'ash' } } });
  await screen.findByPlaceholderText(/Type your action/);
  stubEndpoint();
}

async function playTurn() {
  const turns = gameplay().gameStates.length;
  fireEvent.change(screen.getByPlaceholderText(/Type your action/), { target: { value: 'I wait.' } });
  fireEvent.click(screen.getByRole('button', { name: 'Send' }));
  await waitFor(() => expect(gameplay().gameStates.length).toBe(turns + 1));
  await idle();
}

async function rerollStats() {
  const before = asked;
  fireEvent.click(rerollButton());
  await waitFor(() => expect(asked).toBe(before + 1));
  await idle();
}

beforeEach(async () => {
  for (const { id } of await getAllSaveRecords()) await deleteSaveRecord(id);
  live = null;
  asked = 0;
  vigorAsk = -9;
  localStorage.clear();
  localStorage.setItem('FORMAMORPH_endpointUrl', 'http://127.0.0.1:5190/v1/chat/completions');
  localStorage.setItem('FORMAMORPH_thinkingMode', 'off');
});
afterEach(() => { vi.unstubAllGlobals(); });

describe('an Each Turn script over the landed turn', () => {
  it('keeps the AI change and the regen of two turns, and of a stat re-roll', async () => {
    await startGame(worldOf('stats.Vigor.value -= 1;'));
    await playTurn();
    // 50 - 9 asked + 1 regen - 1 tick.
    expect(vigor()).toBe(41);
    await playTurn();
    expect(vigor()).toBe(32);
    vigorAsk = -20;
    await rerollStats();
    expect(vigor()).toBe(21);
  });

  it('keeps what the After the AI script changed, its trait switch included, in both modes', async () => {
    await startGame(worldOf('stats.Vigor.value -= traits.Brave.enabled ? 2 : 1;', {
      after: 'stats.Vigor.value += 3; traits.Brave.enabled = !traits.Brave.enabled;',
    }));
    await playTurn();
    // 50 - 9 asked + 1 regen + 3 - 2 for Brave, which the tick reads as on.
    expect([vigor(), braveOn()]).toEqual([43, true]);
    await playTurn();
    expect([vigor(), braveOn()]).toEqual([37, false]);
    vigorAsk = -20;
    await rerollStats();
    expect([vigor(), braveOn()]).toEqual([26, false]);
  });

  it.each([
    ['Code Pin', 'placeholders.Tone.value === "bright"', 'placeholders.Tone.pin("bright")'],
    ['lore switch', 'dictionaries.Lore.entries.Sealed.enabled', 'dictionaries.Lore.entries.Sealed.enabled = true'],
    ['Option', 'options.Lit', 'options.Lit = true'],
  ])('reads the %s an earlier tick wrote', async (_label, written, write) => {
    await startGame(worldOf(`if (${written}) stats.Vigor.value -= 10; else ${write};`, { copies: 2 }));
    await playTurn();
    // 50 - 9 asked + 1 regen - 10 from the second copy alone.
    expect(vigor()).toBe(32);
  });

  it('reads the Option the After the AI script set', async () => {
    await startGame(worldOf('if (options.Lit) stats.Vigor.value -= 10;', { after: 'options.Lit = true;' }));
    await playTurn();
    expect(vigor()).toBe(32);
  });
});
