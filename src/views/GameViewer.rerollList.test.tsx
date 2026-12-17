import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { harborWorld, renderGameViewer } from '@/test/gameViewer';
import { sseReply, sseResponse } from '@/test/aiTextFixtures';
import { oneRoutine } from '@/test/routines';

import type { Entity, GameLocation, GameState, Item, Placement, PlayerStat, Trait, World } from '@/types';
import { useTestGameplay, type TestGameplay } from '@/test/testGameplay';

/** A stat re-roll of the latest turn lands every live Listed Action again, in list order (Q16). */

vi.hoisted(() => { vi.stubEnv('VITE_DEFAULT_ENDPOINT', ''); });
vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('react-toastify', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn(), warn: vi.fn(), dismiss: vi.fn(), isActive: vi.fn() }),
  ToastContainer: () => null,
}));

const ENDPOINT = 'http://127.0.0.1:5190/v1/chat/completions';
const MODEL = 'm';

const stat = (id: string, name: string, value: number): PlayerStat =>
  ({ id, name, type: 'number', description: '', min: 0, max: 100, value, regen: 0, descriptors: [] });
// Grit is what the stat tracker rolls; Calm is what the player and the Tonic write.
const grit = stat('grit', 'Grit', 50);
const calm = stat('calm', 'Calm', 50);
const bold: Trait = { id: 'bold', name: 'Bold', modifiers: [], playerToggle: true };
const tonic = { id: 'tonic', name: 'Tonic', uses: 1, modifiers: [], equipRequires: [], scripts: [{ id: 'u', timing: 'used', code: 'stats.Calm.value = 90;' }] } as Item;
const placements: Placement[] = [{ id: 'p-tonic', where: { kind: 'you' }, quantity: 3, source: { kind: 'item', itemId: 'tonic' } }];
const HARBOR = { id: 'harbor', name: 'Harbor', isStarting: true } as GameLocation;
const MARKET = { id: 'market', name: 'Market' } as GameLocation;
// Bram keeps the harbor by day and the market from evening on, so the cast moves with a wait into the night.
const bram: Entity = {
  id: 'bram', name: 'Bram', kind: 'unique', knownIn: ['harbor'], aiDescription: 'A dock hand.', routines: oneRoutine([{ id: 'home', place: 'harbor', weight: 1, schedule: [
    { id: 'day', time: 'allDay', action: { kind: 'stay', place: 'harbor' } },
    { id: 'eve', time: { start: 18 * 60, end: 0 }, action: { kind: 'stay', place: 'market' } },
  ] }]),
} as Entity;
const ash = { id: 'ash', name: 'Ash', persona: true, personaOnly: true } as Entity;
const mira = { id: 'mira', name: 'Mira', persona: true, personaOnly: true } as Entity;
const world: World = {
  ...harborWorld({ stats: [grit, calm], entities: [bram, ash, mira] }), traits: [bold], items: [tonic], placements, locations: [HARBOR, MARKET],
  connections: [{ id: 'quay', a: 'harbor', b: 'market', aToB: {}, bToA: {} }],
} as World;

let live: TestGameplay | null = null;
const Probe = () => { live = useTestGameplay(); return null; };
const gameplay = () => {
  if (!live) throw new Error('no gameplay yet');
  return live;
};
const valueOf = (id: string) => gameplay().globalStats.find((s) => s.id === id)?.value;
const isBold = () => gameplay().globalTraits.some((t) => t.id === 'bold') && !gameplay().disabledTraitIds.includes('bold');
const tonics = () => gameplay().itemInstances.find((c) => c.item.kind === 'item' && c.item.itemId === 'tonic')?.quantity ?? 0;
const tray = () => screen.queryByRole('region', { name: 'Since Last Turn' });
const rows = () => within(tray() ?? document.body).queryAllByRole('listitem').map((li) => li.textContent);
/** Where the characters stand in `state`, and where their routines are. */
const cast = ({ entityPositions, uniqueStates }: GameState) => ({ entityPositions, uniqueStates });
/** The latest page's stored state. */
const page = () => gameplay().gameStates.at(-1)!;

/** The stat tracker's change, one per call: the turn's roll, then each re-roll's. */
function stubRolls(rolls: readonly string[]) {
  let asked = 0;
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
    if (!init?.body) return new Response(JSON.stringify({ data: [{ id: MODEL }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    const body = JSON.parse(init.body as string) as { messages: { role: string; content: string }[] };
    const system = body.messages.find((m) => m.role === 'system')?.content ?? '';
    if (system.startsWith('NARRATOR')) return sseResponse(sseReply('The tide turns.'));
    if (system.includes('stat tracker')) return sseResponse(sseReply(rolls[Math.min(asked++, rolls.length - 1)]));
    return sseResponse(sseReply('1. Wait\n2. Go'));
  }));
}

/** One turn rolled at Grit +3, so a re-roll at +7 shows which roll stands. */
async function playTurn() {
  renderGameViewer(world, { inGameplay: <Probe />, initialPersona: { ref: { source: 'world', entityId: 'ash' } } });
  stubRolls(['Grit: +3', 'Grit: +7']);
  fireEvent.change(await screen.findByPlaceholderText(/Type your action/), { target: { value: 'I look around.' } });
  fireEvent.click(screen.getByRole('button', { name: 'Send' }));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Regenerate Stats' })).toBeEnabled());
  expect(valueOf('grit')).toBe(53);
}

async function reroll(name: 'Regenerate Stats' | 'Regenerate Choices' = 'Regenerate Stats') {
  act(() => gameplay().setActiveTab('stats'));
  const button = await screen.findByRole('button', { name });
  await waitFor(() => expect(button).toBeEnabled());
  fireEvent.click(button);
  await waitFor(() => expect(screen.getByRole('button', { name: 'Regenerate Stats' })).toBeEnabled());
}

async function undo() {
  const button = within(tray() as HTMLElement).getByRole('button', { name: 'Undo' });
  await waitFor(() => expect(button).toBeEnabled());
  fireEvent.click(button);
}

async function editCalm(to: number) {
  act(() => gameplay().setActiveTab('stats'));
  const edit = await screen.findByRole('button', { name: 'Edit Stats' });
  if (edit.getAttribute('aria-pressed') !== 'true') fireEvent.click(edit);
  fireEvent.change(await screen.findByRole('spinbutton', { name: 'Calm' }), { target: { value: String(to) } });
  await waitFor(() => expect(valueOf('calm')).toBe(to));
}

async function useTonic() {
  act(() => gameplay().setActiveTab('inventory'));
  const use = await screen.findByRole('button', { name: 'Use Tonic' });
  await waitFor(() => expect(use).toBeEnabled());
  const before = tonics();
  fireEvent.click(use);
  await waitFor(() => expect(tonics()).toBe(before - 1));
}

async function switchBold() {
  act(() => gameplay().setActiveTab('traits'));
  const section = await screen.findByRole('group', { name: 'Global' });
  const header = within(section).getByRole('button', { name: /^Global,/ });
  if (header.getAttribute('aria-expanded') !== 'true') fireEvent.click(header);
  const disabled = within(section).queryByRole('button', { name: /^Disabled/ });
  if (disabled?.getAttribute('aria-expanded') === 'false') fireEvent.click(disabled);
  const box = await within(section).findByRole('checkbox', { name: /Bold/ });
  await waitFor(() => expect(box).toBeEnabled());
  fireEvent.click(box);
  await waitFor(() => expect(isBold()).toBe(true));
}

async function waitUntilNight() {
  const clock = screen.getByRole('button', { name: /^Change Story Time/ });
  await waitFor(() => expect(clock.getAttribute('aria-disabled')).toBeNull());
  fireEvent.click(clock);
  const popover = await screen.findByRole('dialog');
  fireEvent.click(within(popover).getByRole('button', { name: 'Until Night' }));
  fireEvent.click(within(popover).getByRole('button', { name: 'Wait' }));
}

async function switchPersona(name: string) {
  const row = await screen.findByTestId('persona-row');
  const change = within(row).getByRole('button', { name: 'Change' });
  await waitFor(() => expect(change).toBeEnabled());
  fireEvent.click(change);
  const dialog = await screen.findByRole('dialog');
  fireEvent.click(await within(dialog).findByRole('radio', { name }));
  fireEvent.click(within(dialog).getByRole('button', { name: 'Change' }));
}
const personaId = () => {
  const ref = gameplay().personaRef;
  return ref?.source === 'world' ? ref.entityId : ref?.source;
};

async function travelTo(name: string) {
  act(() => gameplay().setActiveTab('location'));
  const open = await screen.findByRole('button', { name: /^Current Location:/ });
  await waitFor(() => expect(open).toBeEnabled());
  fireEvent.click(open);
  const dialog = await screen.findByRole('dialog');
  fireEvent.click(within(dialog).getByRole('button', { name: new RegExp(`^${name}`) }));
}

beforeEach(() => {
  live = null;
  localStorage.clear();
  localStorage.setItem('FORMAMORPH_endpointUrl', ENDPOINT);
  localStorage.setItem('FORMAMORPH_modelName', MODEL);
});
afterEach(() => { vi.unstubAllGlobals(); });

describe('a stat re-roll with live entries', () => {
  it('keeps a stat edit on the re-rolled stats, and its Undo returns the re-rolled turn', async () => {
    await playTurn();
    await editCalm(70);
    await reroll();
    await waitFor(() => expect(valueOf('grit')).toBe(57));
    await waitFor(() => expect(valueOf('calm')).toBe(70));
    expect(rows()).toEqual(['Calm 50 → 70Only You']);
    await undo();
    await waitFor(() => expect(valueOf('calm')).toBe(50));
    expect(valueOf('grit')).toBe(57);
  });

  it('keeps a trait switch, and its Undo returns the re-rolled turn', async () => {
    await playTurn();
    await switchBold();
    await reroll();
    await waitFor(() => expect(valueOf('grit')).toBe(57));
    await waitFor(() => expect(isBold()).toBe(true));
    await undo();
    await waitFor(() => expect(isBold()).toBe(false));
    expect(valueOf('grit')).toBe(57);
  });

  it('keeps an item use with its script, and its Undo returns the re-rolled turn', async () => {
    await playTurn();
    await useTonic();
    await waitFor(() => expect(valueOf('calm')).toBe(90));
    await reroll();
    await waitFor(() => expect(valueOf('grit')).toBe(57));
    await waitFor(() => expect(tonics()).toBe(2));
    expect(valueOf('calm')).toBe(90);
    await undo();
    await waitFor(() => expect(tonics()).toBe(3));
    expect(valueOf('calm')).toBe(50);
    expect(valueOf('grit')).toBe(57);
  });

  it('lands mixed kinds again in list order', async () => {
    await playTurn();
    // The Tonic writes Calm 90 and the edit after it writes 60: out of order, Calm would end at 60 then 90.
    await useTonic();
    await switchBold();
    await editCalm(60);
    await reroll();
    await waitFor(() => expect(valueOf('grit')).toBe(57));
    await waitFor(() => expect(rows()).toEqual(['Used Tonic', 'Turned on Bold', 'Calm 90 → 60Only You']));
    expect(valueOf('calm')).toBe(60);
    expect(tonics()).toBe(2);
    expect(isBold()).toBe(true);
  });

  it('stores the page at the pre-wait location and cast, and lands the wait and the travel again live', async () => {
    await playTurn();
    const end = gameplay().gameTime;
    const turnState = gameplay().saveCurrentGameState();
    await waitUntilNight();
    await waitFor(() => expect(gameplay().gameTime).toBeGreaterThan(end));
    const night = gameplay().gameTime;
    expect(cast(gameplay().saveCurrentGameState())).not.toEqual(cast(turnState));
    await travelTo('Market');
    await waitFor(() => expect(gameplay().currentLocation?.id).toBe('market'));
    const traveled = gameplay().saveCurrentGameState();

    await reroll();
    await waitFor(() => expect(valueOf('grit')).toBe(57));
    await waitFor(() => expect(page().locationId).toBe('harbor'));
    expect(page().gameTime).toBe(end);
    expect(cast(page())).toEqual(cast(turnState));
    await waitFor(() => expect(gameplay().currentLocation?.id).toBe('market'));
    expect(gameplay().gameTime).toBe(night);
    expect(cast(gameplay().saveCurrentGameState())).toEqual(cast(traveled));
    expect(rows()).toEqual([`Waited ${night - end} h`, 'Traveled to Market']);
  });

  it('keeps a persona switch, and Undo of an entry before it returns the persona from before it', async () => {
    await playTurn();
    await useTonic();
    await switchPersona('Mira');
    await waitFor(() => expect(personaId()).toBe('mira'));
    await reroll();
    await waitFor(() => expect(valueOf('grit')).toBe(57));
    await waitFor(() => expect(rows()).toEqual(['Used Tonic', 'Switched persona to Mira']));
    expect(personaId()).toBe('mira');
    await undo();
    await waitFor(() => expect(personaId()).toBe('ash'));
    await undo();
    await waitFor(() => expect(tonics()).toBe(3));
    expect(personaId()).toBe('ash');
    expect(valueOf('grit')).toBe(57);
  });

  it('a choice re-roll lands nothing again', async () => {
    await playTurn();
    await useTonic();
    await reroll('Regenerate Choices');
    expect(tonics()).toBe(2);
    expect(valueOf('grit')).toBe(53);
    expect(rows()).toEqual(['Used Tonic']);
  });
});
