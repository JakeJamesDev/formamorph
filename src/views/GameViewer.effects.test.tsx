import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { sseReply, sseResponse } from '@/test/aiTextFixtures';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { harborWorld, renderGameViewer } from '@/test/gameViewer';

import { deleteSaveRecord, getAllSaveRecords } from '@/components/modals/dbUtils';
import type { Effect, Entity, Item, Placement, PlayerStat, Trait, World } from '@/types';
import { defaultEffectsPrompt } from '@/components/game/GamePrompts';
import { useTestGameplay, type TestGameplay } from '@/test/testGameplay';

/** An item use that applies an Effect, in the live game: the Effects list, the log, and undo. */

vi.hoisted(() => { vi.stubEnv('VITE_DEFAULT_ENDPOINT', ''); });
vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('react-toastify', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn(), warn: vi.fn(), dismiss: vi.fn(), isActive: vi.fn() }),
  ToastContainer: () => null,
}));

const stat = (id: string, name: string): PlayerStat => ({ id, name, type: 'number', description: '', min: 0, max: 100, value: 50, regen: 0, descriptors: [] });
const brave: Trait = { id: 'brave', name: 'Brave', modifiers: [] };
const ash: Entity = { id: 'ash', name: 'Ash', persona: true, personaOnly: true, traits: [brave], stats: [stat('nerve', 'Nerve')] };
const steady: Effect = {
  id: 'steady', name: 'Steady', description: '', duration: { kind: 'time', hours: 2 },
  modifiers: [{ id: 'n', kind: 'stat', statId: 'nerve', facet: 'value', amount: 5 }, { id: 'b', kind: 'trait', traitId: 'brave' }],
};
const tonic: Item = { id: 'tonic', name: 'Tonic', uses: 1, equipRequires: [], modifiers: [{ id: 'a', kind: 'effect', effectId: 'steady', when: 'used' }], };
const placements: Placement[] = [{ id: 'p-tonic', where: { kind: 'you' }, quantity: 2, source: { kind: 'item', itemId: 'tonic' } }];
const world: World = { ...harborWorld({ entities: [ash] }), items: [tonic], effects: [steady], placements };

let live: TestGameplay | null = null;
const Probe = () => { live = useTestGameplay(); return null; };
const gameplay = () => {
  if (!live) throw new Error('no gameplay yet');
  return live;
};
const nerve = () => gameplay().entityStats.ash?.find((s) => s.id === 'nerve')?.value;
const isBrave = () => !!gameplay().ownedTraits.ash?.granted?.includes('brave');
const effectsList = () => screen.queryByRole('list', { name: 'Effects' });

async function start(over: Partial<World> = {}) {
  renderGameViewer({ ...world, ...over }, { inGameplay: <Probe />, initialPersona: { ref: { source: 'world', entityId: 'ash' } } });
  await screen.findByPlaceholderText(/Type your action/);
  await waitFor(() => expect(gameplay().itemInstances).toHaveLength(1));
  gameplay().setActiveTab('inventory');
  await screen.findByRole('button', { name: 'Use Tonic' });
}

beforeEach(async () => {
  for (const { id } of await getAllSaveRecords()) await deleteSaveRecord(id);
  live = null;
  localStorage.clear();
});
afterEach(() => { vi.unstubAllGlobals(); });

describe('an Effect applied from the Inventory tab', () => {
  it('lists the Effect on the Effects tab with its stat and time left, and logs its start', async () => {
    await start();
    fireEvent.click(screen.getByRole('button', { name: 'Use Tonic' }));
    await waitFor(() => expect(nerve()).toBe(55));
    expect(gameplay().modifiers.ash).toMatchObject([{ origin: { effectId: 'steady' }, values: { nerve: 5 } }]);
    await waitFor(() => expect(isBrave()).toBe(true));
    expect(effectsList()).toBeNull();
    act(() => gameplay().setActiveTab('effects'));
    const row = within(await waitFor(() => effectsList()!)).getByRole('listitem');
    expect(row.textContent).toContain('Steady');
    expect(row.textContent).toContain('2 h left');
    await userEvent.click(within(row).getByRole('button', { name: /Steady/ }));
    expect(screen.getByRole('list', { name: 'Steady changes' }).textContent).toContain('Nerve +5');
    const log = gameplay().logEntries.map((entry) => entry.text);
    expect(log).toEqual(expect.arrayContaining(['Steady started', 'Steady: Nerve +5']));
  });

  it('undoes the use: the Effect Copy and its +5 go', async () => {
    await start();
    fireEvent.click(screen.getByRole('button', { name: 'Use Tonic' }));
    await waitFor(() => expect(nerve()).toBe(55));
    const tray = await screen.findByRole('region', { name: 'Since Last Turn' });
    fireEvent.click(within(tray).getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(nerve()).toBe(50));
    expect(gameplay().modifiers).toEqual({});
    expect(isBrave()).toBe(false);
    act(() => gameplay().setActiveTab('effects'));
    expect(await screen.findByText('No effects to show.')).toBeTruthy();
  });
});

/** Answers every request; the stat pass changes nothing. The render stubs fetch, so this runs after it. */
const stubEndpoint = (narration = 'The night passes.') => vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
  if (!init?.body) return new Response(JSON.stringify({ data: [{ id: 'm' }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  const system = (JSON.parse(init.body as string) as { messages: { role: string; content: string }[] }).messages[0]?.content ?? '';
  return sseResponse(sseReply(system.includes('stat tracker') ? 'No changes' : narration));
}));

describe('an Effect at the end of a turn', () => {
  beforeEach(() => {
    localStorage.setItem('FORMAMORPH_endpointUrl', 'http://127.0.0.1:5190/v1/chat/completions');
    localStorage.setItem('FORMAMORPH_thinkingMode', 'off');
  });
  it('lands a script’s apply through the settle: the copy, its +5, its trait and its log line', async () => {
    renderGameViewer({ ...world, scripts: [{ id: 's', name: 'Steady', timing: 'before', code: 'effects.Steady.apply(persona, "permanent");' }] }, {
      inGameplay: <Probe />, initialPersona: { ref: { source: 'world', entityId: 'ash' } },
    });
    stubEndpoint();
    await screen.findByPlaceholderText(/Type your action/);
    fireEvent.change(screen.getByPlaceholderText(/Type your action/), { target: { value: 'I breathe.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(gameplay().logEntries.map((entry) => entry.text)).toContain('Steady started'));
    expect(gameplay().modifiers.ash).toMatchObject([{ origin: { effectId: 'steady' }, values: { nerve: 5 } }]);
    expect(gameplay().modifiers.ash[0].endsAt).toBeUndefined();
    await waitFor(() => expect(nerve()).toBe(55));
    await waitFor(() => expect(isBrave()).toBe(true));
  });

  it('ends once the turn\'s time passes its end, and gives back its +5', async () => {
    // The turn takes four hours, past the two the Effect lasts.
    renderGameViewer({ ...world, scripts: [{ id: 'b', name: 'Before', timing: 'before', code: 'clock.advance(240);' }] }, {
      inGameplay: <Probe />, initialPersona: { ref: { source: 'world', entityId: 'ash' } },
    });
    stubEndpoint();
    await screen.findByPlaceholderText(/Type your action/);
    await waitFor(() => expect(gameplay().itemInstances).toHaveLength(1));
    gameplay().setActiveTab('inventory');
    fireEvent.click(await screen.findByRole('button', { name: 'Use Tonic' }));
    await waitFor(() => expect(nerve()).toBe(55));
    await waitFor(() => expect(isBrave()).toBe(true));

    fireEvent.change(screen.getByPlaceholderText(/Type your action/), { target: { value: 'I sleep.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    // The Inventory tab stays open, so the turn's end shows as its log line.
    await waitFor(() => expect(gameplay().logEntries.map((entry) => entry.text)).toContain('Steady ended'));
    expect(gameplay().gameTime).toBe(4);
    expect(nerve()).toBe(50);
    expect(gameplay().modifiers).toEqual({});
    await waitFor(() => expect(isBrave()).toBe(false));
    expect(gameplay().logEntries.map((entry) => entry.text)).toEqual(expect.arrayContaining(['Steady ended', 'Steady: Nerve -5']));
  });
});

const hex: Effect = { id: 'hex', name: 'Whisper Hex', description: 'A secret.', hidden: true, duration: { kind: 'time', hours: 2 }, modifiers: [{ id: 'h', kind: 'stat', statId: 'grit', facet: 'max', amount: 4 }] };
const sharp: Effect = { id: 'sharp', name: 'Sharp', description: '', duration: { kind: 'time', hours: 2 }, modifiers: [{ id: 'g', kind: 'stat', statId: 'grit', facet: 'value', amount: 3 }] };
/** In the Harbor with Ash. */
const bo: Entity = { id: 'bo', name: 'Bo', locations: ['harbor'], stats: [stat('grit', 'Grit')] };
/** In no location, so never in the scene. */
const cy: Entity = { id: 'cy', name: 'Cy', locations: [], stats: [stat('grit', 'Grit')] };
const copyOf = (effectId: string, values: Record<string, number> = {}) => ({ copyId: `c-${effectId}`, origin: { kind: 'effect' as const, effectId }, startedAt: 0, endsAt: 2, values });
const logText = () => gameplay().logEntries.map((entry) => entry.text);
const sendAction = (action: string) => {
  fireEvent.change(screen.getByPlaceholderText(/Type your action/), { target: { value: action } });
  fireEvent.click(screen.getByRole('button', { name: 'Send' }));
};
/** One turn whose narration names Bo, which puts Bo In Scene. */
const meetBo = async () => {
  stubEndpoint('Bo waves at you.');
  sendAction('I wave at Bo.');
  await waitFor(() => expect(gameplay().metEntities).toContain('bo'));
  await waitFor(() => expect(gameplay().isWaitingForAI).toBe(false));
};
/** Every text and attribute on the page, open tooltips and accessible names included. */
const pageSource = () => document.body.innerHTML;

describe('a Hidden Effect in play', () => {
  /** The Tonic's Effect, hidden under a name no other text holds. */
  const secret: Effect = { ...steady, name: 'Whisper Curse', hidden: true };

  it('works from an item use with no list row, log line, tooltip or popup naming it', async () => {
    await start({ effects: [secret] });
    const use = screen.getByRole('button', { name: 'Use Tonic' });
    await userEvent.hover(use);
    expect(await screen.findByText('Use Tonic', { selector: 'div' })).toBeTruthy();
    expect(pageSource()).not.toContain('Whisper');
    fireEvent.click(use);
    await waitFor(() => expect(nerve()).toBe(55));
    await waitFor(() => expect(isBrave()).toBe(true));
    expect(gameplay().modifiers.ash).toHaveLength(1);
    expect(effectsList()).toBeNull();
    expect(logText().filter((line) => line.includes('Whisper'))).toEqual([]);
    expect((await screen.findByRole('region', { name: 'Since Last Turn' })).innerHTML).not.toContain('Whisper');
    fireEvent.click(screen.getByRole('button', { name: 'Tonic' }));
    await screen.findByRole('dialog');
    expect(pageSource()).not.toContain('Whisper');
  });
});

describe('a Hidden Effect at the end of a turn', () => {
  beforeEach(() => {
    localStorage.setItem('FORMAMORPH_endpointUrl', 'http://127.0.0.1:5190/v1/chat/completions');
    localStorage.setItem('FORMAMORPH_thinkingMode', 'off');
  });

  it('ends and gives back its +5 with no log line naming it', async () => {
    const secret: Effect = { ...steady, name: 'Whisper Curse', hidden: true };
    renderGameViewer({ ...world, effects: [secret], scripts: [{ id: 'b', name: 'Before', timing: 'before', code: 'clock.advance(240);' }] }, {
      inGameplay: <Probe />, initialPersona: { ref: { source: 'world', entityId: 'ash' } },
    });
    stubEndpoint();
    await screen.findByPlaceholderText(/Type your action/);
    await waitFor(() => expect(gameplay().itemInstances).toHaveLength(1));
    gameplay().setActiveTab('inventory');
    fireEvent.click(await screen.findByRole('button', { name: 'Use Tonic' }));
    await waitFor(() => expect(nerve()).toBe(55));

    sendAction('I sleep.');
    await waitFor(() => expect(gameplay().modifiers).toEqual({}));
    await waitFor(() => expect(gameplay().isWaitingForAI).toBe(false));
    expect(nerve()).toBe(50);
    expect(logText().filter((line) => line.includes('Whisper'))).toEqual([]);
    expect(pageSource()).not.toContain('Whisper');
  });
});

describe('an entity\'s Effects', () => {
  const entityWorld = { entities: [ash, bo], effects: [steady, sharp, hex] };
  /** Bo holds one visible and one Hidden Effect, both ending long after the turn that met Bo. */
  const hold = () => act(() => {
    gameplay().setModifiers({ bo: [copyOf('sharp'), copyOf('hex')].map((copy) => ({ ...copy, endsAt: gameplay().gameTime + 2 })) });
  });
  beforeEach(() => {
    localStorage.setItem('FORMAMORPH_endpointUrl', 'http://127.0.0.1:5190/v1/chat/completions');
    localStorage.setItem('FORMAMORPH_thinkingMode', 'off');
  });

  it('lists the visible ones in the picked entity\'s Effects card, and none in its Inventory card', async () => {
    await start(entityWorld);
    await meetBo();
    hold();
    act(() => gameplay().setActiveTab('effects'));
    const card = await screen.findByRole('region', { name: 'Bo effects' });
    const rows = within(within(card).getByRole('list', { name: 'Effects' })).getAllByRole('listitem');
    expect(rows.map((item) => item.textContent)).toEqual([expect.stringMatching(/^Sharp.+ left$/)]);
    expect(pageSource()).not.toContain('Whisper');
    act(() => gameplay().setActiveTab('inventory'));
    expect(screen.queryByRole('list', { name: 'Effects' })).toBeNull();
  });

  it('lists the visible ones in the entity\'s popup', async () => {
    await start(entityWorld);
    await meetBo();
    hold();
    await userEvent.click(screen.getByRole('tab', { name: 'Entities' }));
    // Bo's Entities tab row is the view's pick already, so one click opens the popup.
    const row = within(screen.getByRole('tabpanel', { name: 'Entities' })).getByRole('button', { name: 'Bo' });
    expect(row.getAttribute('aria-current')).toBe('true');
    await userEvent.click(row);
    const popup = await screen.findByRole('dialog');
    const list = await within(popup).findByRole('list', { name: 'Effects' });
    expect(list.textContent).toContain('Sharp');
    expect(within(list).getAllByRole('listitem')).toHaveLength(1);
    expect(pageSource()).not.toContain('Whisper');
  });

  it('shows the Effects tab in a world with Effects and no items, and no Inventory tab for an entity\'s Effects', async () => {
    renderGameViewer({ ...harborWorld({ entities: [bo] }), effects: [sharp, hex] }, { inGameplay: <Probe /> });
    await screen.findByPlaceholderText(/Type your action/);
    await waitFor(() => expect(gameplay().entityStats.bo).toBeDefined());
    await meetBo();
    expect(await screen.findByRole('tab', { name: 'Effects' })).toBeTruthy();
    hold();
    await screen.findByRole('tab', { name: 'Effects' });
    expect(screen.queryByRole('tab', { name: 'Inventory' })).toBeNull();
  });
});

describe('an Effect on an entity out of the scene', () => {
  beforeEach(() => {
    localStorage.setItem('FORMAMORPH_endpointUrl', 'http://127.0.0.1:5190/v1/chat/completions');
    localStorage.setItem('FORMAMORPH_thinkingMode', 'off');
  });

  it('ends on time and gives back its value', async () => {
    renderGameViewer({ ...world, entities: [ash, cy], effects: [sharp], scripts: [{ id: 'b', name: 'Before', timing: 'before', code: 'clock.advance(240);' }] }, {
      inGameplay: <Probe />, initialPersona: { ref: { source: 'world', entityId: 'ash' } },
    });
    stubEndpoint();
    await screen.findByPlaceholderText(/Type your action/);
    await waitFor(() => expect(gameplay().entityStats.cy).toBeDefined());
    const grit = () => gameplay().entityStats.cy.find((s) => s.id === 'grit')?.value;
    act(() => {
      gameplay().setEntityStats((prev) => ({ ...prev, cy: prev.cy.map((s) => ({ ...s, value: 53 })) }));
      gameplay().setModifiers({ cy: [copyOf('sharp', { grit: 3 })] });
    });

    sendAction('I sleep.');
    await waitFor(() => expect(logText()).toContain('Sharp ended'));
    expect(gameplay().modifiers).toEqual({});
    expect(grit()).toBe(50);
  });
});

describe('the narrator and Effects', () => {
  const untold: Effect = { ...sharp, id: 'untold', name: 'Ledger Mark', description: 'Bookkeeping.', tellNarrator: false };
  const told: Effect = { ...steady, description: 'Hands that do not shake.' };
  beforeEach(() => {
    localStorage.setItem('FORMAMORPH_endpointUrl', 'http://127.0.0.1:5190/v1/chat/completions');
    localStorage.setItem('FORMAMORPH_thinkingMode', 'off');
  });

  it('sends the player\'s and the In Scene entities\' told Effects in the narration request, a Hidden one marked', async () => {
    // Dee stands in the Harbor too, but the story never shows her, so she is never In Scene.
    const dee: Entity = { id: 'dee', name: 'Dee', locations: ['harbor'], stats: [stat('grit', 'Grit')] };
    await start({ entities: [ash, bo, cy, dee], effects: [told, sharp, hex, untold] });
    await meetBo();
    act(() => {
      const ends = gameplay().gameTime + 2;
      gameplay().setModifiers({
        ash: [{ ...copyOf('steady'), endsAt: ends }],
        bo: [copyOf('hex'), copyOf('untold')].map((copy) => ({ ...copy, endsAt: ends })),
        cy: [{ ...copyOf('sharp'), endsAt: ends }],
        dee: [{ ...copyOf('sharp'), endsAt: ends }],
      });
    });
    const systems: string[] = [];
    const lastUser = new Map<string, string>();
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
      if (!init?.body) return new Response(JSON.stringify({ data: [{ id: 'm' }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      const { messages } = JSON.parse(init.body as string) as { messages: { role: string; content: string }[] };
      const system = messages[0]?.content ?? '';
      systems.push(system);
      lastUser.set(system, messages[messages.length - 1]?.content ?? '');
      return sseResponse(sseReply(system.includes('stat tracker') ? 'No changes' : 'Bo nods.'));
    }));
    sendAction('I talk to Bo.');
    await waitFor(() => expect(gameplay().isWaitingForAI).toBe(false));
    const narration = systems.find((system) => system.includes('narrator stage'));
    expect(narration).toContain('## Effects');
    expect(narration).toContain('- **Ash**\n  - Steady (2 hours left): Hands that do not shake.\n');
    expect(narration).toContain('- **Bo**\n  - Whisper Hex (unknown to the player, 2 hours left): A secret.\n');
    expect(narration).not.toContain('Ledger Mark');
    expect(narration).not.toContain('Sharp');
    // The player's own Effects ride the action too; In Scene others' stay in the system prompt.
    expect(lastUser.get(narration ?? '')?.endsWith(`\n\n${defaultEffectsPrompt}\n- Steady (2 hours left): Hands that do not shake.`)).toBe(true);
  });
});
