import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { harborWorld, renderGameViewer } from '@/test/gameViewer';
import { sseReply, sseResponse } from '@/test/aiTextFixtures';
import { useGameplay } from '@/contexts/GameplayContext';
import { presetStoreCodec, type PromptPresetStore } from '@/lib/promptPresets';
import { parseTurnContent } from '@/lib/turnDigest';
import { parseTurns } from '@/lib/turnBanding';
import { clockReading, elapsedAtDayTime, hoursByPosition } from '@/lib/gameClock';
import { setDeviceRegionForTests } from '@/i18n/formatLocale';
import type { Effect, Entity, Item, Placement, PlayerStat, Trait, World } from '@/types';

/** A wait from the status panel clock lands at once, lists, undoes, and reaches the next turn (Q4, Q5, Q7). */

vi.hoisted(() => { vi.stubEnv('VITE_DEFAULT_ENDPOINT', ''); });
vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('react-toastify', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn(), warn: vi.fn(), dismiss: vi.fn(), isActive: vi.fn() }),
  ToastContainer: () => null,
}));

const ENDPOINT = 'http://127.0.0.1:5190/v1/chat/completions';
const MODEL = 'm';

const stat = (over: Partial<PlayerStat> & Pick<PlayerStat, 'id' | 'name' | 'value'>): PlayerStat =>
  ({ type: 'number', description: '', min: 0, max: 1000, regen: 0, descriptors: [], ...over });
// Rest regens one an hour, so its value shows the hours charged.
const rest = stat({ id: 'rest', name: 'Rest', value: 0, regen: 1 });
const mark = stat({ id: 'mark', name: 'Mark', value: 0 });
// On exactly at night; its switch script marks each switch.
const nocturne: Trait = {
  id: 'nocturne', name: 'Nocturne', modifiers: [], mode: 'alwaysOn', requires: [{ all: [{ kind: 'time', dayparts: ['night'] }] }],
  scripts: [{ id: 'sw', timing: 'switch', code: 'stats.Mark.value = trait.enabled ? 1 : 2;' }],
};
const world: World = { ...harborWorld({ stats: [rest, mark] }), traits: [nocturne] };

let live: ReturnType<typeof useGameplay> | null = null;
const Probe = () => { live = useGameplay(); return null; };
const gameplay = () => {
  if (!live) throw new Error('no gameplay yet');
  return live;
};
const valueOf = (id: string) => gameplay().globalStats.find((s) => s.id === id)?.value;
const tray = () => screen.queryByRole('region', { name: 'Since Last Turn' });
const rows = () => within(tray() ?? document.body).queryAllByRole('listitem').map((li) => li.textContent);

function stubEndpoint() {
  const narration: string[] = [];
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
    if (!init?.body) return new Response(JSON.stringify({ data: [{ id: MODEL }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    const body = JSON.parse(init.body as string) as { messages: { role: string; content: string }[] };
    const system = body.messages.find((m) => m.role === 'system')?.content ?? '';
    if (system.startsWith('NARRATOR')) {
      narration.push(init.body as string);
      return sseResponse(sseReply('The night passes.'));
    }
    return sseResponse(sseReply('1. Wait\n2. Go'));
  }));
  return narration;
}

async function playTurn(action: string) {
  fireEvent.change(await screen.findByPlaceholderText(/Type your action/), { target: { value: action } });
  fireEvent.click(screen.getByRole('button', { name: 'Send' }));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Regenerate Stats' })).toBeEnabled());
}

async function waitUntilNight() {
  const clock = screen.getByRole('button', { name: /^Change Story Time/ });
  await waitFor(() => expect(clock.getAttribute('aria-disabled')).toBeNull());
  fireEvent.click(clock);
  const popover = await screen.findByRole('dialog');
  fireEvent.click(within(popover).getByRole('button', { name: 'Until Night' }));
  fireEvent.click(within(popover).getByRole('button', { name: 'Wait' }));
}

beforeEach(() => {
  live = null;
  localStorage.clear();
  localStorage.setItem('FORMAMORPH_endpointUrl', ENDPOINT);
  localStorage.setItem('FORMAMORPH_modelName', MODEL);
  localStorage.setItem('FORMAMORPH_thinkingMode', 'off');
  const prompts: PromptPresetStore = {
    activeId: 'mine',
    presets: [{ id: 'mine', name: 'Mine', values: { systemPrompt: 'NARRATOR.' } as never, style: 'markdown' }],
  };
  localStorage.setItem('FORMAMORPH_promptPresets', presetStoreCodec.serialize(prompts));
});
afterEach(() => { vi.unstubAllGlobals(); });

describe('a wait from the clock', () => {
  it('passes the time with regen, fires the switch a daypart flip causes, lists, and undoes all of it', async () => {
    renderGameViewer(world, { inGameplay: <Probe /> });
    stubEndpoint();
    // No wait before the opening turn has landed.
    const clock = await screen.findByRole('button', { name: /^Change Story Time/ });
    expect(clock).toHaveAttribute('aria-disabled', 'true');
    await playTurn('I look around.');
    const before = { time: gameplay().gameTime, rest: valueOf('rest') };
    expect(before.time).toBeLessThan(12);

    await waitUntilNight();
    // Day 1, 20:00.
    await waitFor(() => expect(gameplay().gameTime).toBe(12));
    await waitFor(() => expect(valueOf('mark')).toBe(1));
    expect(valueOf('rest')).toBe(before.rest! + 12 - before.time);
    expect(rows()).toEqual([`Waited ${12 - before.time} h`]);

    const undo = within(tray() as HTMLElement).getByRole('button', { name: 'Undo' });
    await waitFor(() => expect(undo).toBeEnabled());
    fireEvent.click(undo);
    await waitFor(() => expect(gameplay().gameTime).toBe(before.time));
    expect(valueOf('rest')).toBe(before.rest);
    expect(valueOf('mark')).toBe(0);
    expect(tray()).toBeNull();
  });

  it('tells the next narration, and the next turn stores the span as its clock offset', async () => {
    renderGameViewer(world, { inGameplay: <Probe /> });
    const narration = stubEndpoint();
    await playTurn('I look around.');
    const span = 12 - gameplay().gameTime;

    await waitUntilNight();
    await waitFor(() => expect(gameplay().gameTime).toBe(12));
    await playTurn('I sleep.');
    expect(narration[1]).toContain(`- ${span} hours passed`);
    const history = gameplay().fullMessageHistory;
    const turn = parseTurnContent(history[history.length - 1].content);
    expect(turn?.clockOffset).toBe(span);
    // The turn's log time matches the live clock, the wait included.
    expect(hoursByPosition(parseTurns(history))(history.length - 1)).toBe(gameplay().gameTime);
  });
});

describe('a Set Time from the clock', () => {
  /** Sets the clock to `hour:minute` on the current day through the Set Time tab. */
  async function setTime(hour: number, minute: number) {
    const clock = screen.getByRole('button', { name: /^Change Story Time/ });
    await waitFor(() => expect(clock.getAttribute('aria-disabled')).toBeNull());
    fireEvent.mouseDown(clock);
    fireEvent.click(clock);
    const popover = await screen.findByRole('dialog');
    const tab = within(popover).getByRole('tab', { name: 'Set Time' });
    fireEvent.mouseDown(tab);
    fireEvent.click(tab);
    const columns = popover.querySelectorAll<HTMLElement>('[data-time-column]');
    fireEvent.click(within(columns[0]).getByRole('button', { name: String(hour).padStart(2, '0') }));
    fireEvent.click(within(columns[1]).getByRole('button', { name: String(minute).padStart(2, '0') }));
    fireEvent.click(within(popover).getByRole('button', { name: 'Set Time' }));
  }

  beforeEach(() => { setDeviceRegionForTests('de-DE'); });

  it('sets the clock back as a correction: no regen, a set-back row, and a negative offset on the next turn', async () => {
    renderGameViewer(world, { inGameplay: <Probe /> });
    const narration = stubEndpoint();
    await playTurn('I look around.');
    const before = { time: gameplay().gameTime, rest: valueOf('rest') };
    const { hour } = clockReading(before.time);

    await setTime(hour - 1, 0);
    const to = elapsedAtDayTime(1, hour - 1, 0);
    await waitFor(() => expect(gameplay().gameTime).toBe(to));
    expect(valueOf('rest')).toBe(before.rest);
    expect(rows()).toEqual(['Set the clock back 1 h']);

    await playTurn('I wait.');
    // 09:00 back to 08:00, the opening.
    expect(narration[1]).toContain('- Time correction: it is morning, 1 hour earlier than the last scene');
    const history = gameplay().fullMessageHistory;
    expect(parseTurnContent(history[history.length - 1].content)?.clockOffset).toBe(to - before.time);
  });

  it('restores the pre-edit state and drops the entry when an edit returns to the starting minute (Q13)', async () => {
    renderGameViewer(world, { inGameplay: <Probe /> });
    stubEndpoint();
    await playTurn('I look around.');
    const start = gameplay().gameTime;
    const before = { rest: valueOf('rest'), mark: valueOf('mark') };
    const { hour, minute } = clockReading(start);

    await waitUntilNight();
    await waitFor(() => expect(gameplay().gameTime).toBe(12));
    await waitFor(() => expect(valueOf('mark')).toBe(1));
    expect(valueOf('rest')).not.toBe(before.rest);

    await setTime(hour, minute);
    await waitFor(() => expect(gameplay().gameTime).toBe(start));
    expect(valueOf('rest')).toBe(before.rest);
    expect(valueOf('mark')).toBe(before.mark);
    expect(tray()).toBeNull();
  });

  it('brings back an Effect the wait ended when the edit returns to the starting minute (Q13)', async () => {
    const ash: Entity = { id: 'ash', name: 'Ash', persona: true, personaOnly: true, traits: [], stats: [] };
    const steady: Effect = { id: 'steady', name: 'Steady', description: '', duration: { kind: 'time', hours: 2 }, modifiers: [] };
    const tonic: Item = { id: 'tonic', name: 'Tonic', uses: 1, equipRequires: [], modifiers: [{ id: 'a', kind: 'effect', effectId: 'steady', when: 'used' }] };
    const placements: Placement[] = [{ id: 'p-tonic', where: { kind: 'you' }, quantity: 1, source: { kind: 'item', itemId: 'tonic' } }];
    renderGameViewer({ ...world, entities: [ash], items: [tonic], effects: [steady], placements }, {
      inGameplay: <Probe />, initialPersona: { ref: { source: 'world', entityId: 'ash' } },
    });
    stubEndpoint();
    await playTurn('I look around.');
    gameplay().setActiveTab('inventory');
    fireEvent.click(await screen.findByRole('button', { name: 'Use Tonic' }));
    await waitFor(() => expect(gameplay().modifiers.ash).toHaveLength(1));
    const { hour, minute } = clockReading(gameplay().gameTime);

    await waitUntilNight();
    await waitFor(() => expect(gameplay().modifiers.ash ?? []).toHaveLength(0));
    await setTime(hour, minute);
    await waitFor(() => expect(gameplay().modifiers.ash).toHaveLength(1));
    expect(rows()).toEqual(['Used Tonic']);
  });
});
