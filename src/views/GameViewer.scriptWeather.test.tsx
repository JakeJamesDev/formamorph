import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { harborWorld, renderGameViewer } from '@/test/gameViewer';
import { sseResponse, sseReply } from '@/test/aiTextFixtures';

import type { WeatherChange } from '@/lib/weather';
import { closedTurns } from '@/lib/memoryView';
import { queueSkill } from '@/lib/actionList';
import { deleteSaveRecord, getAllSaveRecords } from '@/components/modals/dbUtils';
import type { Entity, Item, PlayerStat, Requirement, Script, Trait, WeatherKind, World } from '@/types';
import { useTestGameplay, type TestGameplay } from '@/test/testGameplay';

/** The Weather Change, and a weather held until the turn ends. The rest of a Script's weather is in
 *  `src/lib/gameActions/scriptWeather.test.ts`. */

vi.hoisted(() => { vi.stubEnv('VITE_DEFAULT_ENDPOINT', ''); });
vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('react-toastify', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn(), warn: vi.fn(), dismiss: vi.fn(), isActive: vi.fn() }),
  ToastContainer: () => null,
}));

const stat = (id: string, name: string): PlayerStat =>
  ({ id, name, type: 'number', description: '', min: 0, max: 1000, value: 0, regen: 0, descriptors: [] });
const script = (id: string, timing: Script['timing'], code: string): Script => ({ id, timing, code });
const inWeather = (kind: WeatherKind): Requirement[] => [{ all: [{ kind: 'weather', kinds: [kind] }] }];

/** Wet needs a storm, and counts its own switch runs. */
const wet: Trait = {
  id: 'wet', name: 'Wet', modifiers: [], requires: inWeather('storm'),
  scripts: [script('sw', 'switch', 'if (trait.enabled) stats.Runs.value += 1; else stats.Offs.value += 1;')],
};
const ash: Entity = { id: 'ash', name: 'Ash', persona: true, personaOnly: true };
const STORM = 'world.weather = "storm";';
/** What After the AI reads: the weather, Wet's requirement, and whether Wet is on. */
const READ = 'turn.choices.push(`${world.weather} ${traits.Wet.available ? "open" : "shut"} ${traits.Wet.enabled ? "on" : "off"}`);';

const worldOf = (scripts: Script[], over: Partial<World> = {}): World => {
  const base = harborWorld({ stats: [stat('runs', 'Runs'), stat('offs', 'Offs'), stat('seen', 'Seen')], entities: [ash] });
  return {
    ...base, worldOverview: { ...base.worldOverview, weather: { allowed: ['clear', 'rain', 'storm', 'brightSun'], defaultWeather: 'rain' } },
    traits: [wet], scripts, ...over,
  };
};

let play: TestGameplay | null = null;
const Probe = () => { play = useTestGameplay(); return null; };
const live = () => {
  if (!play) throw new Error('gameplay not mounted');
  return play;
};
const valueOf = (id: string) => live().globalStats.find((s) => s.id === id)?.value;
const isWet = () => live().globalTraits.some(({ id }) => id === 'wet') && !live().disabledTraitIds.includes('wet');

let statCalls = 0;
let choiceCalls = 0;
let holdStats = false;
/** The item the story gives the player, and the Skill it shows. */
let gained: string | undefined;
let used: string | undefined;
function stubEndpoint() {
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
    if (!init?.body) return new Response(JSON.stringify({ data: [{ id: 'm' }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    const { messages } = JSON.parse(init.body as string) as { messages: { role: string; content: string }[] };
    const system = messages.find((m) => m.role === 'system')?.content ?? '';
    if (system.includes('stat tracker')) {
      statCalls += 1;
      if (holdStats) {
        return new Response(new ReadableStream<Uint8Array>({
          start(controller) { init.signal?.addEventListener('abort', () => controller.error(new DOMException('Aborted', 'AbortError'))); },
        }), { headers: { 'Content-Type': 'text/event-stream' } });
      }
      return sseResponse(sseReply('No changes.'));
    }
    if (system.includes('You track the weather')) return sseResponse(sseReply('rain'));
    if (system.includes('inventory keeper')) {
      return sseResponse(sseReply(JSON.stringify({ operations: gained ? [{ op: 'gain', item: gained, quantity: 1, owner: '', to: 'player' }] : [] })));
    }
    if (system.includes('skill spotter')) return sseResponse(sseReply(JSON.stringify({ uses: used ? [{ skill: used, targets: ['Golem'] }] : [] })));
    if (system.includes('player choice writer')) {
      choiceCalls += 1;
      return sseResponse(sseReply('1. Wait\n2. Go'));
    }
    return sseResponse(sseReply('The ferry bell rings. The wind drops.'));
  }));
}

beforeEach(async () => {
  for (const { id } of await getAllSaveRecords()) await deleteSaveRecord(id);
  play = null;
  statCalls = 0;
  choiceCalls = 0;
  holdStats = false;
  gained = undefined;
  used = undefined;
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
async function finishTurn(turn = 1) {
  await waitFor(() => expect(closedTurns(live().fullMessageHistory)).toBe(turn));
  await ready();
  await ready('Regenerate Choices');
}
async function playTurn(world: World) {
  await mount(world);
  send();
  await finishTurn();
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

describe('a run that a turn lands before its commit', () => {
  const mend = { id: 'mend', name: 'Mend', description: '', target: 'self', rows: [], requires: [], scripts: [script('u', 'used', STORM)] };
  // Only the fields the turn reads.
  const skilled = { entities: [{ ...ash, skills: ['mend'] }], skills: [mend] } as unknown as Partial<World>;
  const queueMend = () => act(() => live().setActionList((list) =>
    queueSkill(list, { kind: 'skill', skill: { id: 'mend', name: 'Mend' }, user: { kind: 'you' }, targets: [] }, 'w1')));
  const wetBefore = script('b', 'before', 'if (world.weather === "storm") traits.Wet.enabled = true;');

  it('gives the turn and both re-rolls the weather a queued Skill set', async () => {
    await mount(worldOf([wetBefore, script('r', 'after', READ)], skilled));
    const { weatherChange } = (window as unknown as { __fmDev: { weatherChange: () => { change: WeatherChange | null; seq: number } | null } }).__fmDev; // a dev hook
    const reported = weatherChange()?.seq ?? 0;
    queueMend();
    send();
    await finishTurn();
    expect([live().choices.at(-1), live().weather, isWet()]).toEqual(['storm open on', 'storm', true]);
    // One Weather Change. An opening turn shows no foreground.
    expect(weatherChange()).toEqual({ change: { from: 'rain', to: 'storm', foreground: false }, seq: reported + 1 });
    await rerollStats(2);
    await waitFor(() => expect(live().choices.at(-1)).toBe('storm open on'));
    await rerollChoices(2);
    await waitFor(() => expect(live().choices.at(-1)).toBe('storm open on'));
    expect([live().weather, isWet()]).toEqual(['storm', true]);
  });

  it('lands the weather After the AI set over a queued Skill’s', async () => {
    await mount(worldOf([script('c', 'after', 'if (world.weather === "storm") world.weather = "clear";')], skilled));
    queueMend();
    send();
    await finishTurn();
    // The turn closed, so any weather held for its end has landed too.
    await waitFor(() => expect(screen.getByRole('button', { name: 'Send' })).toBeInTheDocument());
    expect(live().heldWrites?.weather).toBeUndefined();
    expect(live().weather).toBe('clear');
  });

  it('keeps a queued Skill’s weather when the player stops the turn', async () => {
    holdStats = true;
    await mount(worldOf([wetBefore], skilled));
    queueMend();
    send();
    await waitFor(() => expect(statCalls).toBe(1));
    fireEvent.click(screen.getByRole('button', { name: 'Stop generating' }));
    await ready();
    await waitFor(() => expect(live().weather).toBe('storm'));
    expect(isWet()).toBe(true);
  });

  it('holds a weather set after the commit until the turn ends, so the next run reads the landed one', async () => {
    gained = 'Gem';
    used = 'Golem/Mend';
    // The story's item script runs first, then the story's Skill script. Both run after the commit.
    const gem: Item = { id: 'gem', name: 'Gem', modifiers: [], equipRequires: [], scripts: [script('g', 'gained', `${STORM} stats.Runs.value = 1;`)] };
    const reads = script('u', 'used', 'stats.Seen.value = stats.Runs.value * 10 + (world.weather === "storm" ? 1 : 2);');
    // Only the fields the turn reads.
    const golem = { id: 'golem', name: 'Golem', aiDescription: 'A golem.', locations: ['harbor'], skills: ['mend'] } as unknown as Entity;
    await playTurn(worldOf([], { items: [gem], entities: [ash, golem], skills: [{ ...mend, target: 'one', scripts: [reads] }] } as unknown as Partial<World>));
    await waitFor(() => expect(valueOf('seen')).toBe(12));
    await waitFor(() => expect(live().weather).toBe('storm'));
  });
});
