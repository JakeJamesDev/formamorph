import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import { act, fireEvent, screen, within } from '@testing-library/react';
import { renderMiddlePanel, stubChatLayout, type Gameplay, type Settings, type TurnFixture } from '@/test/gamePanels';
import type { ListedAction, ListedActionFacts, SentActionList } from '@/lib/actionList';

// three.js needs a WebGL context and the TTS engine a Web Audio graph; jsdom has neither.
vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('@/lib/useTtsPlayback', () => import('@/test/stubs/ttsPlayback'));

type Sent = SentActionList<never>;
const entry = (facts: ListedActionFacts, count = 1, hidden = false): ListedAction<never> =>
  ({ id: `${facts.kind}-${count}`, facts, count, hidden, snapshots: [] });
const used = (count = 1, hidden = false) => entry({ kind: 'use', item: { key: 'tonic', name: 'Tonic' }, instanceId: 'i1' }, count, hidden);
const moved = entry({ kind: 'travel', from: null, to: { id: 'pier', name: 'Pier' } });
const list = (told: boolean, ...entries: ListedAction<never>[]): Sent => ({ told, entries });

const OPENING: TurnFixture = { action: 'START GAME', narration: 'The ferry docks.', turnId: 't1' };
const turn = (turnId: string, action = 'I wait.'): TurnFixture => ({ action, narration: `Narration ${turnId}.`, turnId });
const chat = (settings: Settings) => settings.setNarrationLayout('chat');
const IMAGE = { id: 'a1', mime: 'image/jpeg', dataUrl: 'data:image/jpeg;base64,AAAA' };

const seedSent = (records: Record<string, Sent>) => (gameplay: Gameplay) => gameplay.setSentActions(records);
const renderChat = (turns: TurnFixture[], records: Record<string, Sent>, seed?: (g: Gameplay) => void) =>
  renderMiddlePanel({}, { turns, settings: chat, seed: (g) => { seedSent(records)(g); seed?.(g); } });

const article = async (page: number) => (await screen.findAllByRole('article'))[page - 1];
const line = (el: HTMLElement) => within(el).queryByRole('button', { name: /action/ });
const onlyYou = (el: HTMLElement) => within(el).getAllByRole('listitem', { hidden: true }).map((li) => li.hasAttribute('data-only-you'));

describe('Chat sent actions', () => {
  let restore: () => void;
  beforeAll(() => { restore = stubChatLayout(); });
  afterAll(() => restore());

  it('counts rows, opens on click and marks the hidden ones', async () => {
    renderChat([OPENING, turn('t2')], { t2: list(true, used(2), { ...moved, hidden: true }) });
    const button = line(await article(2))!;
    expect(button.textContent).toBe('2 actions');
    expect(button.getAttribute('aria-expanded')).toBe('false');
    const body = document.getElementById(button.getAttribute('aria-controls')!)!;
    expect(body.hasAttribute('inert')).toBe(true);

    fireEvent.click(button);
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(body.hasAttribute('inert')).toBe(false);
    expect(onlyYou(body)).toEqual([false, true]);
  });

  it('keeps a line open when the Chat list remounts', async () => {
    const view = renderChat([OPENING, turn('t2')], { t2: list(true, used()) });
    fireEvent.click(line(await article(2))!);
    act(() => view.settings().setNarrationLayout('pages'));
    expect(screen.queryByRole('article')).toBeNull();
    act(() => view.settings().setNarrationLayout('chat'));
    expect(line(await article(2))!.getAttribute('aria-expanded')).toBe('true');
  });

  it('counts a repeated entry once, and marks every row of an untold record', async () => {
    renderChat([OPENING, turn('t2')], { t2: list(false, used(2)) });
    const el = await article(2);
    expect(line(el)!.textContent).toBe('1 action');
    expect(onlyYou(el)).toEqual([true]);
  });

  it('shows no line on the opening, or for a list with no entries', async () => {
    renderChat([OPENING, turn('t2', '')], { t1: list(true, used()), t2: list(true) });
    expect(line(await article(1))).toBeNull();
    const el = await article(2);
    expect(line(el)).toBeNull();
    expect(within(el).getByTestId('player-action')).toBeTruthy();
  });

  it('shows the line and the images of a turn that has no narration yet, then keeps the turn\'s own id', async () => {
    const view = renderMiddlePanel({ liveTurnId: 't3' }, {
      turns: [OPENING, turn('t2')],
      settings: chat,
      seed: (g) => {
        g.setFullMessageHistory((history) => [...history, { role: 'user', content: 'I drink.' }]);
        g.setSentActions({ t2: list(true, used(), moved), t3: list(true, used()) });
        g.setActionAttachments({ t3: [IMAGE] });
      },
    });
    const live = await article(3);
    expect(line(live)!.textContent).toBe('1 action');
    expect(live.querySelector(`img[src="${IMAGE.dataUrl}"]`)).toBeTruthy();
    // The narration lands: the turn keeps its line and images under its own id.
    act(() => view.gameplay().setFullMessageHistory((history) => [...history, { role: 'assistant', content: JSON.stringify({ narration: 'Warm.', turnId: 't3' }) }]));
    expect(line(await article(3))!.textContent).toBe('1 action');
    expect((await article(3)).querySelector(`img[src="${IMAGE.dataUrl}"]`)).toBeTruthy();
    // A turn with narration reads its own id while the live id is another turn's.
    expect(line(await article(2))!.textContent).toBe('2 actions');
    view.setProps({ liveTurnId: 't9' });
    expect(line(await article(3))!.textContent).toBe('1 action');
  });

  it('draws the line instead of a bubble for a turn sent without text, with its menu', async () => {
    renderChat([OPENING, turn('t2', '  ')], { t2: list(true, used()) });
    const el = await article(2);
    expect(within(el).queryByTestId('player-action')).toBeNull();

    fireEvent.contextMenu(line(el)!);
    expect((await screen.findByRole('menuitem', { name: 'Copy Text' })).getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(screen.getByRole('menuitem', { name: 'Edit' }));
    expect(await screen.findByRole('dialog')).toBeTruthy();
  });

  it('gives the line no menu while the bubble is there', async () => {
    renderChat([OPENING, turn('t2')], { t2: list(true, used()) });
    fireEvent.contextMenu(line(await article(2))!);
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('keeps the bubble and its menu for an empty action with no sent list, with Copy off', async () => {
    renderChat([OPENING, turn('t2', '')], {});
    fireEvent.contextMenu(within(await article(2)).getByTestId('player-action'));
    expect((await screen.findByRole('menuitem', { name: 'Copy Text' })).getAttribute('aria-disabled')).toBe('true');
    expect(screen.getByRole('menuitem', { name: 'Edit' }).getAttribute('aria-disabled')).toBeNull();
  });

  it('turns Copy off on an empty Pages action line', async () => {
    renderMiddlePanel({}, { turns: [OPENING, turn('t2', '')] });
    fireEvent.contextMenu(await screen.findByTestId('action-line'));
    expect((await screen.findByRole('menuitem', { name: 'Copy Text' })).getAttribute('aria-disabled')).toBe('true');
  });
});

describe('Chat sent actions in a virtualized list', () => {
  const TURN_PX = 200;
  let restore: () => void;
  beforeAll(() => {
    const real = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetHeight')!;
    const realWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetWidth')!;
    // A short viewport, so turns far from the scroll offset unmount.
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, get(this: HTMLElement) { return this.hasAttribute('data-chat-scroller') ? 400 : TURN_PX; } });
    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, get: () => 600 });
    restore = () => {
      Object.defineProperty(HTMLElement.prototype, 'offsetHeight', real);
      Object.defineProperty(HTMLElement.prototype, 'offsetWidth', realWidth);
    };
  });
  afterAll(() => restore());

  it('keeps a line open while its turn unmounts and comes back', async () => {
    const turns = [OPENING, ...Array.from({ length: 30 }, (_, i) => turn(`t${i + 2}`))];
    renderChat(turns, { t2: list(true, used()) });
    const scroller = await vi.waitFor(() => document.querySelector<HTMLElement>('[data-chat-scroller]')!);
    let top = 0;
    Object.defineProperty(scroller, 'scrollTop', { configurable: true, get: () => top, set: (v: number) => { top = v; } });
    const scrollTo = async (next: number) => { await act(async () => { top = next; fireEvent.scroll(scroller); }); };
    const second = () => scroller.querySelector<HTMLElement>('[data-index="1"]');

    await scrollTo(0);
    fireEvent.click(line(second()!)!);
    await scrollTo(25 * TURN_PX);
    expect(second()).toBeNull();
    await scrollTo(0);
    expect(line(second()!)!.getAttribute('aria-expanded')).toBe('true');
  });
});
