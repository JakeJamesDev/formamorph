import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { harborWorld, renderGameViewer } from '@/test/gameViewer';
import { sseResponse, sseReply } from '@/test/aiTextFixtures';
import { useGameplay } from '@/contexts/GameplayContext';
import type { Entity, PlayerStat, Script, Stat, World } from '@/types';

/** A re-rolled Inventory pass pays under the Stat Enabled gates the turn's pass paid under (Q40). */

vi.hoisted(() => { vi.stubEnv('VITE_DEFAULT_ENDPOINT', ''); });
vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('react-toastify', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn(), warn: vi.fn(), dismiss: vi.fn(), isActive: vi.fn() }),
  ToastContainer: () => null,
}));

const whenCalm: NonNullable<Stat['enabledWhen']> = [{ all: [{ kind: 'stat', id: 'calm', operator: '>=', value: 50, unit: 'raw' }] }];
const number = (id: string, name: string, value: number, over: Partial<PlayerStat> = {}): PlayerStat =>
  ({ id, name, type: 'number', description: '', min: 0, max: 1000, value, regen: 0, descriptors: [], ...over });
const funds = () => number('funds', 'Funds', 50, { enabledWhen: whenCalm });
const script = (timing: Script['timing'], code: string): Script => ({ id: `${timing}-script`, timing, code });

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
const calm = () => valueOf('calm');
const luck = () => valueOf('luck');

let statCalls = 0;
let choiceCalls = 0;

function stubEndpoint(payer: string) {
  const operation = { op: 'pay', item: '', quantity: 1, owner: payer, to: '', price: '30' };
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
    if (!init?.body) return new Response(JSON.stringify({ data: [{ id: 'm' }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    const { messages } = JSON.parse(init.body as string) as { messages: { role: string; content: string }[] };
    const system = messages.find((m) => m.role === 'system')?.content ?? '';
    if (system.includes('inventory keeper')) return sseResponse(sseReply(JSON.stringify({ operations: [operation] })));
    if (system.includes('stat tracker')) {
      statCalls += 1;
      // The re-roll's reply differs, so a re-roll that put the turn back instead of landing shows.
      return sseResponse(sseReply(statCalls > 1 ? 'Luck: +7' : 'No changes.'));
    }
    if (system.includes('player choice writer')) {
      choiceCalls += 1;
      return sseResponse(sseReply(choiceCalls > 1 ? '1. Stay\n2. Run' : '1. Wait\n2. Go'));
    }
    return sseResponse(sseReply('The money changes hands.'));
  }));
}

beforeEach(() => {
  play = null;
  statCalls = 0;
  choiceCalls = 0;
  localStorage.clear();
  localStorage.setItem('FORMAMORPH_endpointUrl', 'http://127.0.0.1:5190/v1/chat/completions');
  localStorage.setItem('FORMAMORPH_thinkingMode', 'off');
});

const rerollReady = () => waitFor(() => expect(screen.getByRole('button', { name: 'Regenerate Stats' })).toBeEnabled());

const READS_FUNDS = 'turn.choices.push("Funds " + stats.Funds.value);';
const READS_GUARD_FUNDS = 'turn.choices.push("Funds " + entities.Guard.stats.Funds.value);';

interface Case { name: string; calm: number; scripts: Script[]; turn: number; calmAfter: number }

/** Funds is spendable from 50 Calm. A payment takes 30 of its 50. */
const SWITCHES: Case[] = [
  { name: 'an After script switched the stat off', calm: 90, scripts: [script('after', 'stats.Calm.value = 10;')], turn: 20, calmAfter: 10 },
  { name: 'an After script switched the stat on', calm: 10, scripts: [script('after', 'stats.Calm.value = 90;')], turn: 50, calmAfter: 90 },
  { name: 'an output script switched the stat off', calm: 90, scripts: [script('output', 'stats.Calm.value = 10;')], turn: 20, calmAfter: 10 },
];
const BOX_OFF_AFTER_ON = [script('before', 'stats.Calm.value = 10;'), script('after', 'stats.Calm.value = 90;')];
const BOX_ON_AFTER_OFF = [script('before', 'stats.Calm.value = 90;'), script('after', 'stats.Calm.value = 10;')];
const PLAYER_CASES: Case[] = [
  ...SWITCHES,
  { name: 'the before box switched it off and an After script on', calm: 90, scripts: BOX_OFF_AFTER_ON, turn: 50, calmAfter: 90 },
  { name: 'the before box switched it on and an After script off', calm: 10, scripts: BOX_ON_AFTER_OFF, turn: 20, calmAfter: 10 },
];
// An entity pays under the gates the turn was sent with, so the before box's switch does not count.
const ENTITY_CASES: Case[] = [
  ...SWITCHES,
  { name: 'the before box switched it off', calm: 90, scripts: [script('before', 'stats.Calm.value = 10;')], turn: 20, calmAfter: 10 },
  { name: 'the before box switched it on', calm: 10, scripts: [script('before', 'stats.Calm.value = 90;')], turn: 50, calmAfter: 90 },
];

const PAYERS = [
  {
    payer: 'you', reads: READS_FUNDS, cases: PLAYER_CASES,
    paidFrom: () => valueOf('funds'),
  },
  {
    payer: 'Guard', reads: READS_GUARD_FUNDS, cases: ENTITY_CASES,
    paidFrom: () => live().entityStats.guard?.find((s) => s.id === 'funds')?.value,
  },
];

describe.each(PAYERS)('a turn that switched the stat $payer pays with', ({ payer, reads, cases, paidFrom }) => {
  async function playTurn(at: Case) {
    const guard = { id: 'guard', name: 'Guard', description: 'A bored guard.', locations: ['harbor'], stats: [funds()] } as Entity;
    const world: World = {
      ...harborWorld({
        stats: [...(payer === 'you' ? [funds()] : []), number('calm', 'Calm', at.calm), number('luck', 'Luck', 0)], entities: payer === 'you' ? [] : [guard],
      }),
      currencies: [{ id: 'credits', name: 'Credits', backing: { kind: 'stat', statId: 'funds' } }],
      scripts: [...at.scripts, { id: 'reads', timing: 'after', code: reads }],
    };
    renderGameViewer(world, { inGameplay: <Probe /> });
    await screen.findByPlaceholderText(/Type your action/);
    stubEndpoint(payer);
    fireEvent.change(screen.getByPlaceholderText(/Type your action/), { target: { value: 'I pay.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await rerollReady();
    await waitFor(() => expect(calm()).toBe(at.calmAfter));
    expect(paidFrom()).toBe(at.turn);
  }

  it.each(cases)('pays the same in a stat re-roll: $name', async (at) => {
    await playTurn(at);
    fireEvent.click(screen.getByRole('button', { name: 'Regenerate Stats' }));
    await waitFor(() => expect(statCalls).toBe(2));
    await rerollReady();
    await waitFor(() => expect([luck(), calm()]).toEqual([7, at.calmAfter]));
    expect(paidFrom()).toBe(at.turn);
  });

  it.each(cases)('pays the same in a choices re-roll: $name', async (at) => {
    await playTurn(at);
    await waitFor(() => expect(live().choices).toEqual(['Wait', 'Go', `Funds ${at.turn}`]));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Regenerate Choices' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Regenerate Choices' }));
    await waitFor(() => expect(choiceCalls).toBe(2));
    await rerollReady();
    await waitFor(() => expect(live().choices).toEqual(['Stay', 'Run', `Funds ${at.turn}`]));
  });
});
