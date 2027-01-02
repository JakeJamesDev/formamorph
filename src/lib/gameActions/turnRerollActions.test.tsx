// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { ActionSnapshot } from '@/lib/actionList';
import { getGameplayText, setGameplayText } from '@/lib/gameplayTextStore';
import { buildStateSnapshot } from '@/lib/saveCodec';
import { setTurnChromeEnterMsForTests, TURN_CHROME_ENTER_MS } from '@/lib/turnChrome';
import { parseTurnContent } from '@/lib/turnDigest';
import { OPENING_STAND_IN } from '@/lib/turnPipeline/turnPasses';
import { sseReply, sseResponse } from '@/test/aiTextFixtures';
import { strength } from '@/test/scriptLandingFixture';
import { committedTurn, hanging, setupTurnActions as setup } from '@/test/turnActionsFixture';
import { expectEnded, fillRunningGame } from '@/test/viewLifetimeMap';
import { waitSoon } from '@/test/waitSoon';
import type { ChatMessage, Entity, GameState, PersonaRef } from '@/types';

// The turn end waits out the action row's open time; these tests read the order, not the timing.
beforeAll(() => setTurnChromeEnterMsForTests(0));
afterAll(() => setTurnChromeEnterMsForTests(TURN_CHROME_ENTER_MS));
afterEach(() => { vi.unstubAllGlobals(); });

type Game = ReturnType<typeof setup>;
const lastTurn = (history: readonly ChatMessage[]) => parseTurnContent(history.at(-1)?.content ?? '');
const pagesOf = (...ids: string[]) => ids.flatMap((id) => committedTurn(id, `Page ${id}.`));
/** The store as it stands, as the page snapshot of a played turn. */
const snapshotNow = (t: Game, over: Partial<ReturnType<Game['playStore']['snapshot']>> = {}): GameState =>
  buildStateSnapshot({ ...t.playStore.snapshot(), ...over }, { timestamp: 'played', gameplayText: '', currentPage: 1 });
const settled = (t: Game) => waitSoon(() => {
  expect(t.playStore.get('isWaitingForAI')).toBe(false);
  expect(t.run.abortController.current).toBeNull();
});

describe('rollback', () => {
  it('restores the page snapshot, keeps the later ones and drops the discarded turns', async () => {
    const t = setup({ history: pagesOf('t0', 't1', 't2') });
    // Written after the actions were bound: the rollback reads the stores when it runs.
    t.playStore.set('gameStates', [snapshotNow(t, { gameTime: 60 }), snapshotNow(t, { gameTime: 120 }), snapshotNow(t, { gameTime: 180 })]);
    t.playStore.set('gameTime', 180);
    t.playStore.set('sentActions', { t2: { told: false, entries: [] } });
    t.viewStore.set('userPage', 2);
    const logged = t.playStore.get('logEntries').length;

    t.actions.handleRollback();

    expect(t.playStore.get('gameTime')).toBe(120);
    expect(t.playStore.get('fullMessageHistory')).toEqual(pagesOf('t0', 't1'));
    expect(t.playStore.get('gameStates').map((s) => s.gameTime)).toEqual([60, 120, 180]);
    expect(t.viewStore.get('userPage')).toBeNull();
    expect(t.effects).toContain('cancelSceneImage');
    // The cleanup between turns ran: the discarded turn's sent list is gone.
    expect(t.playStore.get('sentActions')).toEqual({});
    expect(t.playStore.get('logEntries')).toHaveLength(logged + 1);
  });
});

describe('roll back prefill', () => {
  const image = (id: string) => ({ id, mime: 'image/jpeg' as const, dataUrl: 'data:image/jpeg;base64,AAAA' });
  /** Four pages, each sent with its own action; the box holds other text and images. */
  const playedGame = (actions = ['look', 'open the gate', 'climb', 'swim']) => {
    const history = actions.flatMap((action, i): ChatMessage[] => [{ role: 'user', content: action }, committedTurn(`t${i}`)[1]]);
    const t = setup({ history });
    t.playStore.set('gameStates', history.filter((m) => m.role === 'user').map(() => snapshotNow(t)));
    t.playStore.set('actionAttachments', { t1: [image('next')], t2: [image('later')], t3: [image('last')] });
    t.viewStore.set('playerInput', 'half typed');
    t.viewStore.set('pendingAttachments', [image('waiting')]);
    return t;
  };

  it.each([
    ['one turn', 3, 'swim', 'last'],
    ['several turns', 1, 'open the gate', 'next'],
  ])('puts the action after the chosen turn back in the box, over %s', (_, page, action, attached) => {
    const t = playedGame();

    t.actions.handleRollback(page);

    expect(t.viewStore.get('playerInput')).toBe(action);
    expect(t.viewStore.get('pendingAttachments')).toEqual([image(attached)]);
    expect(t.playStore.get('actionList')).toEqual([]);
  });

  it('gives an empty box for a turn sent with a list and no text', () => {
    const t = playedGame(['look', '']);
    t.playStore.set('actionAttachments', {});

    t.actions.handleRollback(1);

    expect(t.viewStore.get('playerInput')).toBe('');
    expect(t.viewStore.get('pendingAttachments')).toEqual([]);
  });

  it.each([
    ['a roll back', (t: Game) => () => t.actions.handleRollback(1)],
    ['a regenerate', (t: Game) => () => t.actions.handleRegenerate(4)],
    ['a regenerate that reopens its list', (t: Game) => {
      t.playStore.set('sentActions', { t3: { told: true, entries: [], after: { state: snapshotNow(t), persona: null } } });
      return () => t.actions.handleRegenerate(4);
    }],
    ['a regenerate of page one', (t: Game) => {
      t.playStore.set('fullMessageHistory', t.playStore.get('fullMessageHistory').slice(0, 2));
      t.live.redraw = { narration: false, text: 'Knock.', start: () => 'Knock.' };
      return () => t.actions.handleRegenerate(1);
    }],
  ])('leaves the narration, the box and the history as they were when %s cannot restore', (_, act) => {
    const t = playedGame();
    t.live.restoreFails = true;
    setGameplayText('The harbor wakes.');
    const press = act(t);
    const before = t.playStore.get('fullMessageHistory');

    press();

    expect(t.effects).toContain('restoreState');
    expect(getGameplayText()).toBe('The harbor wakes.');
    expect(t.viewStore.get('playerInput')).toBe('half typed');
    expect(t.viewStore.get('pendingAttachments')).toEqual([image('waiting')]);
    expect(t.playStore.get('fullMessageHistory')).toEqual(before);
    expect(t.sent).toEqual([]);
    expect(t.deferred).toEqual([]);
  });
});

describe('regenerate', () => {
  it('restores the turn\'s start and sends it again at once, its snapshot on the same page', async () => {
    const t = setup({ history: pagesOf('t0', 't1') });
    t.playStore.set('gameStates', [snapshotNow(t, { gameTime: 60 }), snapshotNow(t, { gameTime: 120 })]);
    t.playStore.set('gameTime', 120);

    t.actions.handleRegenerate();
    // The re-send starts in the same call, over the restored clock.
    expect(t.playStore.get('isWaitingForAI')).toBe(true);
    expect(t.playStore.get('gameTime')).toBe(60);
    await settled(t);

    expect(t.deferred).toEqual([]);
    const history = t.playStore.get('fullMessageHistory');
    expect(history.slice(0, 2)).toEqual(pagesOf('t0'));
    expect(history.slice(2).map((m) => m.role)).toEqual(['user', 'assistant']);
    expect(lastTurn(history)?.narration).toBe('The ferry bell rings twice.');
    expect(t.sent.filter((s) => s.kind === 'narration')).toHaveLength(1);
    // The re-sent turn's snapshot replaces the regenerated one on page two.
    const states = t.playStore.get('gameStates');
    expect(states).toHaveLength(2);
    expect(states[0].gameTime).toBe(60);
    expect(states[1].choices).toEqual(['Walk on', 'Wait']);
    expect(t.viewStore.get('committedTurns')).toBe(1);
    expect(t.viewStore.get('landedTurns')).toBe(1);
    expect(t.effects.filter((e) => e.startsWith('autosave'))).toEqual(['autosave:2']);
  });

  it('drops the re-sent action on a Stop and leaves the turn\'s start with its choices', async () => {
    const t = setup({ history: pagesOf('t0', 't1'), narration: (signal) => hanging([], signal) });
    t.actions.handleRegenerate();
    await waitSoon(() => expect(t.sent.map((s) => s.kind)).toContain('narration'));

    t.actions.abortGeneration();
    await settled(t);

    expect(t.playStore.get('fullMessageHistory')).toEqual(pagesOf('t0'));
    expect(t.playStore.get('choices')).toEqual(['Wait']);
    expect(t.viewStore.get('committedTurns')).toBe(0);
    expect(t.viewStore.get('landedTurns')).toBe(0);
  });

  it('restores the persona a reopened turn was sent with, and sends nothing', () => {
    const mira: Entity = { id: 'mira', name: 'Mira', persona: true, traits: [] };
    const asMira: PersonaRef = { source: 'world', entityId: 'mira' };
    const t = setup({ history: pagesOf('t0', 't1'), entities: [mira] });
    const after: ActionSnapshot = { state: snapshotNow(t, { personaRef: asMira }), persona: asMira };
    const entry = { id: 'use-1', facts: { kind: 'use', item: { key: 'tonic', name: 'Tonic' }, instanceId: 'i1' } as const, count: 1, hidden: false };
    t.playStore.set('sentActions', { t1: { told: false, entries: [{ ...entry, snapshots: [after] }], after } });

    t.actions.handleRegenerate();

    expect(t.playStore.get('personaRef')).toEqual(asMira);
    expect(t.sent).toEqual([]);
    expect(t.deferred).toEqual([]);
  });

  it('re-sends at once from the turn\'s start when the record lost its snapshots (Q57)', async () => {
    const t = setup({ history: pagesOf('t0', 't1') });
    t.playStore.set('gameStates', [snapshotNow(t, { gameTime: 60 }), snapshotNow(t, { gameTime: 120 })]);
    const entry = { id: 'use-1', facts: { kind: 'use', item: { key: 'tonic', name: 'Tonic' }, instanceId: 'i1' } as const, count: 1, hidden: false };
    t.playStore.set('sentActions', { t1: { told: true, entries: [entry], after: { state: snapshotNow(t, { gameTime: 90 }), persona: null } } });

    t.actions.handleRegenerate();

    expect(t.playStore.get('isWaitingForAI')).toBe(true);
    expect(t.playStore.get('gameTime')).toBe(60);
    expect(t.playStore.get('actionList')).toEqual([]);
    await settled(t);
  });

  it('starts a redrawn Opening Narration on page one at once', async () => {
    const t = setup({ history: pagesOf('t0') });
    const starts: string[] = [];
    t.live.redraw = { narration: true, text: 'The tide turns.', start: (action) => { starts.push(action); return ''; } };

    t.actions.handleRegenerate(1);
    expect(t.playStore.get('isWaitingForAI')).toBe(true);
    await settled(t);

    expect(starts).toEqual(['look']);
    expect(t.deferred).toEqual([]);
    const history = t.playStore.get('fullMessageHistory');
    expect(history).toHaveLength(2);
    expect(history[0].content).toBe(OPENING_STAND_IN);
    expect(lastTurn(history)?.narration).toBe('The tide turns.');
    expect(t.playStore.get('isGameStarted')).toBe(true);
  });

  it('starts a redrawn Opening Narration that set the start weather after the next render', () => {
    const t = setup({ history: pagesOf('t0') });
    t.live.redraw = { narration: true, text: 'The tide turns.', start: () => { t.live.startWeatherSet = true; return ''; } };

    t.actions.handleRegenerate(1);

    // The play context reads the start weather only once the render after the redraw commits.
    expect(t.sent).toEqual([]);
    expect(t.playStore.get('isWaitingForAI')).toBe(false);
    expect(t.deferred).toEqual([{ action: OPENING_STAND_IN, options: { writtenNarration: 'The tide turns.' } }]);
  });

  it('fills the box with a redrawn Opening Action on page one and sends nothing', () => {
    const t = setup({ history: pagesOf('t0') });
    t.playStore.set('sentActions', { t0: { told: false, entries: [] } });
    t.live.redraw = { narration: false, text: 'Knock on the door.', start: () => 'Knock on the door.' };

    t.actions.handleRegenerate(1);

    expect(t.sent).toEqual([]);
    expect(t.deferred).toEqual([]);
    expect(t.playStore.get('isWaitingForAI')).toBe(false);
    expect(t.playStore.get('isGameStarted')).toBe(false);
    expect(t.playStore.get('fullMessageHistory')).toEqual([]);
    expect(t.viewStore.get('playerInput')).toBe('Knock on the door.');
    // The cleanup between turns ran: the dropped turn's sent list is gone.
    expect(t.playStore.get('sentActions')).toEqual({});
  });

  it('reopens a turn sent with a list at its start, the list live again and the action in the box', () => {
    const t = setup({ history: pagesOf('t0', 't1') });
    t.playStore.set('gameTime', 120);
    const atSend: ActionSnapshot = { state: snapshotNow(t, { gameTime: 90 }), persona: null };
    const listed: ActionSnapshot = { state: snapshotNow(t, { gameTime: 60 }), persona: null };
    const entry = { id: 'travel', facts: { kind: 'travel', from: null, to: { id: 'pier', name: 'Pier' } } as const, count: 1, hidden: false };
    t.playStore.set('sentActions', { t1: { told: true, entries: [{ ...entry, snapshots: [listed] }], after: atSend } });
    const image = { id: 'a1', mime: 'image/jpeg' as const, dataUrl: 'data:image/jpeg;base64,AAAA' };
    t.playStore.set('actionAttachments', { t1: [image] });
    t.viewStore.set('pendingAttachments', [{ ...image, id: 'waiting' }]);
    // The player reads an older turn when they reopen.
    t.viewStore.set('userPage', 1);

    // Chat regenerates the latest turn, whichever turn is viewed.
    t.actions.handleRegenerate(2);

    expect(t.sent).toEqual([]);
    expect(t.deferred).toEqual([]);
    expect(t.playStore.get('gameTime')).toBe(90);
    expect(t.playStore.get('fullMessageHistory')).toEqual(pagesOf('t0'));
    expect(t.playStore.get('actionList')).toEqual([{ ...entry, snapshots: [listed] }]);
    expect(t.playStore.get('sentActions')).toEqual({});
    expect(t.viewStore.get('playerInput')).toBe('look');
    expect(t.viewStore.get('pendingAttachments')).toEqual([image]);
    expect(t.viewStore.get('userPage')).toBeNull();
    expect(t.effects).toContain('cancelSceneImage');
  });
});

describe('view lifetimes', () => {
  /** A played game of three pages, every view value and run handle filled. */
  const filledGame = () => {
    const t = setup({ history: pagesOf('t0', 't1', 't2') });
    t.playStore.set('gameStates', [snapshotNow(t), snapshotNow(t), snapshotNow(t)]);
    return { t, filled: fillRunningGame(t.viewStore, t.run) };
  };

  it('ends the turn and keeps the session and the play on a roll back', () => {
    const { t, filled } = filledGame();

    t.actions.handleRollback(2);

    // The roll back marks the AI context turns it drops, and fills the box with the next turn's action.
    expectEnded(t, filled, ['turn'], ['debugTurns', 'playerInput', 'pendingAttachments', 'replacedNames']);
    expect(t.run.replacedNames.current).toBeNull();
    expect(t.viewStore.get('playerInput')).toBe('look');
    expect(t.viewStore.get('pendingAttachments')).toEqual([]);
    expect(t.viewStore.get('debugTurns').map((turn) => turn.turnId)).toEqual(['filled']);
    expect(t.effects.slice(0, 3)).toEqual(['stopPreview', 'resetReveal', 'restoreState']);
  });

  it('marks the AI context turns a roll back drops when the play began at a load', () => {
    const t = setup({ history: pagesOf('t0', 't1', 't2', 't3', 't4') });
    t.playStore.set('gameStates', Array.from({ length: 5 }, () => snapshotNow(t)));
    // The save held t0 to t2, so the log starts at t3. The stopped turn never reached the history.
    t.viewStore.set('debugTurns', [
      { action: 'look', requests: [], turnId: 't3' },
      { action: 'look', requests: [], turnId: 'stopped', aborted: true },
      { action: 'look', requests: [], turnId: 't4' },
    ]);

    t.actions.handleRollback(4);

    expect(t.viewStore.get('debugTurns').map((turn) => [turn.turnId, !!turn.pruned])).toEqual([['t3', false], ['stopped', false], ['t4', true]]);
  });

  it('ends the turn on a regenerate that waits for Send, the box refilled', () => {
    const { t, filled } = filledGame();
    const atSend: ActionSnapshot = { state: snapshotNow(t), persona: null };
    t.playStore.set('sentActions', { t2: { told: true, entries: [], after: atSend } });

    t.actions.handleRegenerate(3);

    expect(t.sent).toEqual([]);
    expect(t.deferred).toEqual([]);
    // The re-roll keeps the dropped turn's names for the send over the two turns that stand.
    expectEnded(t, filled, ['turn'], ['debugTurns', 'playerInput', 'pendingAttachments', 'replacedNames']);
    expect(t.run.replacedNames.current?.length).toBe(4);
    expect(t.viewStore.get('playerInput')).toBe('look');
    expect(t.effects.slice(0, 3)).toEqual(['stopPreview', 'resetReveal', 'restoreState']);
  });

  it('ends the turn when a regenerate of page one fills the box with an Opening Action', () => {
    const t = setup({ history: pagesOf('t0') });
    t.live.redraw = { narration: false, text: 'Knock.', start: () => 'Knock.' };
    const filled = fillRunningGame(t.viewStore, t.run);

    t.actions.handleRegenerate(1);

    expectEnded(t, filled, ['turn'], ['debugTurns', 'playerInput', 'replacedNames']);
    expect(t.run.replacedNames.current?.length).toBe(0);
    expect(t.effects.slice(0, 3)).toEqual(['stopPreview', 'resetReveal', 'restoreState']);
  });

  it('ends nothing when a regenerate of page one draws the same opening', () => {
    const t = setup({ history: pagesOf('t0') });
    t.live.redraw = { narration: true, text: 'Page t0.', start: () => '' };
    const filled = fillRunningGame(t.viewStore, t.run);

    t.actions.handleRegenerate(1);

    expectEnded(t, filled, []);
    expect(t.effects).toEqual([]);
  });

  it('reads an unsent turn\'s list and Redo before the handles end, then drops the list and prefills the box', () => {
    const { t } = filledGame();
    const entry = { id: 'travel', facts: { kind: 'travel', from: null, to: { id: 'pier', name: 'Pier' } } as const, count: 1, hidden: false, snapshots: [] };
    const box = { text: 'unsent', images: [] };
    t.run.unlandedList.current = { turnId: 'gone', list: [entry], sent: { t0: { told: false, entries: [] } }, box };
    t.viewStore.set('playerInput', '');
    t.run.redoTurn.current = 't0';
    t.playStore.set('itemRedos', { filled: [] } as never);

    t.actions.handleRollback(2);

    // The cleanup read the unsent turn's record; its list does not come back (Q8), and the prefill wins.
    expect(t.playStore.get('sentActions')).toEqual({ t0: { told: false, entries: [] } });
    expect(t.playStore.get('actionList')).toEqual([]);
    expect(t.viewStore.get('playerInput')).toBe('look');
    expect(t.playStore.get('itemRedos')).toEqual({});
  });
});

describe('regenerate choices', () => {
  it('lands the new choices on the turn and snapshots, counts and autosaves the page once', async () => {
    const t = setup({ history: pagesOf('t0') });
    t.actions.handleRegenerateChoices();
    await settled(t);

    expect(t.playStore.get('choices')).toEqual(['Walk on', 'Wait']);
    expect(lastTurn(t.playStore.get('fullMessageHistory'))?.choices).toEqual(['Walk on', 'Wait']);
    expect(t.playStore.get('gameStates').map((s) => s.choices)).toEqual([['Walk on', 'Wait']]);
    expect(t.viewStore.get('committedTurns')).toBe(1);
    expect(t.viewStore.get('landedTurns')).toBe(0);
    expect(t.effects.filter((e) => e.startsWith('autosave'))).toEqual(['autosave:1']);
  });

  it('puts the old choices back on a Stop and snapshots nothing', async () => {
    const t = setup({ history: pagesOf('t0'), reply: { choices: (signal) => hanging([], signal) } });
    const pagesBefore = t.playStore.get('gameStates');
    t.actions.handleRegenerateChoices();
    await waitSoon(() => expect(t.sent.map((s) => s.kind)).toContain('choices'));
    expect(t.playStore.get('choices')).toEqual([]);

    t.actions.abortGeneration();
    await settled(t);

    expect(t.playStore.get('choices')).toEqual(['Wait']);
    expect(lastTurn(t.playStore.get('fullMessageHistory'))?.choices).toEqual(['Wait']);
    expect(t.playStore.get('gameStates')).toBe(pagesBefore);
    expect(t.viewStore.get('committedTurns')).toBe(0);
    expect(t.viewStore.get('landedTurns')).toBe(0);
    expect(t.run.choicesReroll.current).toBeNull();
  });
});

describe('regenerate stats', () => {
  /** Two pages; the latest turn took Strength from 4 to 6. */
  const statGame = (reply?: NonNullable<Parameters<typeof setup>[0]>['reply']) => {
    const t = setup({ history: pagesOf('t0', 't1'), stats: [strength(6)], ...(reply && { reply }) });
    t.playStore.set('gameStates', [snapshotNow(t, { globalStats: [strength(4)] }), snapshotNow(t)]);
    return t;
  };
  const strengthNow = (t: Game) => t.playStore.get('globalStats').find((s) => s.id === 'strength')?.value;

  it('re-asks the stats over the turn\'s start and snapshots, counts and autosaves the page once', async () => {
    const t = statGame();
    t.actions.handleRegenerateStats();
    await settled(t);

    expect(t.sent.map((s) => s.kind)).toContain('stats');
    // The stat request answered no change, so the turn lands over its start.
    expect(strengthNow(t)).toBe(4);
    const states = t.playStore.get('gameStates');
    expect(states).toHaveLength(2);
    expect(states[1].globalStats?.find((s) => s.id === 'strength')?.value).toBe(4);
    expect(t.viewStore.get('committedTurns')).toBe(1);
    expect(t.viewStore.get('landedTurns')).toBe(0);
    expect(t.effects.filter((e) => e.startsWith('autosave'))).toEqual(['autosave:2']);
    expect(t.run.rerollDraft.current).toBeNull();
    expect(t.run.reroll.current).toBeNull();
  });

  it('re-asks the player\'s stats as text when the pick names only an entity\'s and the endpoint refuses the schema', async () => {
    const vigor = { ...strength(2), id: 'vigor', name: 'Vigor' };
    const bram = { id: 'bram', name: 'Bram', locations: ['harbor'], stats: [vigor] } as unknown as Entity;
    const answers = [
      () => new Response('{"error":{"message":"bad request"}}', { status: 400 }),
      () => sseResponse(sseReply('Strength: +3')),
    ];
    const t = setup({
      history: pagesOf('t0', 't1'), stats: [strength(6)], entities: [bram],
      reply: { statPick: () => sseResponse(sseReply('{"stats":["Bram/Vigor"]}')), stats: () => answers.shift()!() },
    });
    t.playStore.set('entityStats', { bram: [vigor] });
    // Bram took part in the turn, so the re-roll asks about Bram's stats.
    t.playStore.set('fullMessageHistory', t.playStore.get('fullMessageHistory').map((message, i, all) => (i === all.length - 1
      ? { ...message, content: JSON.stringify({ ...JSON.parse(message.content as string) as object, entities: ['Bram'] }) } : message)));
    t.playStore.set('gameStates', [snapshotNow(t, { globalStats: [strength(4)] }), snapshotNow(t)]);
    t.actions.handleRegenerateStats();
    await settled(t);

    const asked = t.sent.filter((s) => s.kind === 'stats').map((s) => JSON.parse(s.body) as { response_format?: { json_schema: { schema: { required: string[] } } } });
    expect(asked.map((body) => body.response_format?.json_schema.schema.required)).toEqual([['Bram'], undefined]);
    expect(strengthNow(t)).toBe(7);
  });

  it('leaves the turn as it was on a Stop and snapshots nothing', async () => {
    const t = statGame({ stats: (signal) => hanging([], signal) });
    const pagesBefore = t.playStore.get('gameStates');
    t.actions.handleRegenerateStats();
    await waitSoon(() => expect(t.sent.map((s) => s.kind)).toContain('stats'));

    t.actions.abortGeneration();
    await settled(t);

    expect(strengthNow(t)).toBe(6);
    expect(t.playStore.get('gameStates')).toBe(pagesBefore);
    expect(t.viewStore.get('committedTurns')).toBe(0);
    expect(t.viewStore.get('landedTurns')).toBe(0);
    expect(t.run.rerollDraft.current).toBeNull();
    expect(t.run.reroll.current).toBeNull();
  });
});
