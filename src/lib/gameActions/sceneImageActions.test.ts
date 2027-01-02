import { describe, expect, it, vi } from 'vitest';
import { createGameViewStore } from '@/lib/gameViewState';
import { createPlaythroughStore, emptyPlaythrough } from '@/lib/playthroughState';
import type { PlayWorld } from '@/lib/playReads';
import { parseTurnContent, serializeTurnContent } from '@/lib/turnDigest';
import type { TurnPlanInput } from '@/lib/turnPipeline/turnPlan';
import type { BooleanWorldOption, ChatMessage, Entity, GameLocation } from '@/types';
import { encodePlaceholderToken } from '@/lib/placeholders';
import { buildStateSnapshot } from '@/lib/saveCodec';
import { phValues } from '@/test/placeholderValues';
import { waitSoon } from '@/test/waitSoon';
import { loadedIds } from './loadIds';
import { createPlayContext, type PlayInputs } from './playContext';
import { createRunControl } from './runControl';
import { endViewPlay } from './viewLifetimes';
import {
  sceneImageOver, watchSceneImageQueue,
  type SceneImageSettings, type SceneNotice,
} from './sceneImageActions';

const harbor: GameLocation = { id: 'harbor', name: 'Harbor', isStarting: true, imageTags: 'harbor, dock' } as GameLocation;
const mira: Entity = { id: 'mira', name: 'Mira', locations: ['harbor'], imageTags: 'red hair' } as Entity;
const wenna: Entity = { id: 'wenna', name: 'Wenna', locations: ['harbor'], aiDescription: 'A tall sailor.' } as Entity;

const world: PlayWorld = {
  traits: [], traitGroups: [], locations: [harbor], connections: [],
  playEntities: [mira, wenna], playStats: [], statGroups: [], options: [], items: [], worldOverview: { name: 'Sedge' } as PlayWorld['worldOverview'],
  stats: [], worldPlaceholders: [], placeholderGroups: [], placeholders: [], placeholderOwners: new Map(), dictionaries: [],
};

const turn = (turnId: string, entities: string[] = ['Mira'], sceneTags?: string): ChatMessage[] => [
  { role: 'user', content: 'go' },
  {
    role: 'assistant',
    content: serializeTurnContent({
      narration: 'The harbor wakes.', choices: [], stat_changes: [], turnId, entities, locationId: 'harbor', ...(sceneTags && { sceneTags }),
    }),
  },
];

const settings = {
  imageGenDisabled: false, imageProvider: 'a1111', imageEndpoint: '', imageApiToken: '', imageModel: 'm', imagePositivePrompt: '', imageNegativePrompt: '',
  imageSteps: 20, imageCfg: 7, imageSampler: 's', imageAdetailer: false, imageWorkflow: '', imageInvokeEncoder: '', imageInvokeVae: '', imageInvokeBoard: '',
  imageTagPrompt: 'List tags.', imageTagUserPrompt: '<SUBJECT DESCRIPTION>', imageCleanTags: true, imageLandscapeWidth: 832, imageLandscapeHeight: 512,
} as unknown as SceneImageSettings;

interface Gate { promise: Promise<string>; resolve: (value: string) => void }
const gate = (): Gate => {
  let resolve!: (value: string) => void;
  const promise = new Promise<string>((r) => { resolve = r; });
  return { promise, resolve };
};

const setup = (options: { imageTagPrompt?: string; history?: ChatMessage[]; imageGenDisabled?: boolean; waiting?: boolean; world?: PlayWorld } = {}) => {
  const playStore = createPlaythroughStore({
    ...emptyPlaythrough(), currentLocation: harbor, isGameStarted: true, gameTime: 8,
    fullMessageHistory: options.history ?? turn('t1'), isWaitingForAI: options.waiting ?? false,
  });
  const viewStore = createGameViewStore();
  const { play, set } = createPlayContext();
  set({
    gameData: { locations: [harbor] }, libraryPersona: { libraryPersona: null, personaPending: false }, placeholderSession: {}, listRunner: null, listLanding: {}, passQueue: null,
    playWorld: options.world ?? world, playSession: { placeholders: options.world?.placeholders ?? [], rolls: { world: {} } }, narrationVerbatimTurns: 1, characterMentions: false,
    sceneSwitches: { timeContext: false, aiClock: false, startWeatherSet: false },
  } as unknown as PlayInputs);
  const run = createRunControl();
  const notices: SceneNotice[] = [];
  const tagRequests: { signal: AbortSignal }[] = [];
  const jobsSeen: (string | null)[] = [];
  const drawn: { prompt: string; signal: AbortSignal }[] = [];
  const derived: string[] = [];
  const live = { ...settings, imageGenDisabled: options.imageGenDisabled ?? false, imageTagPrompt: options.imageTagPrompt ?? settings.imageTagPrompt };
  const port = {
    settings: () => live,
    aiSnapshot: () => ({}) as never,
    sendAiRequest: vi.fn(async (request: { signal: AbortSignal }) => { tagRequests.push(request); jobsSeen.push(viewStore.get('sceneImageJob')); return 'smiling'; }),
    generateImage: vi.fn(async (_provider: unknown, params: { prompt: string }, opts: { signal: AbortSignal }) => {
      jobsSeen.push(viewStore.get('sceneImageJob'));
      drawn.push({ prompt: params.prompt, signal: opts.signal });
      return 'data:image/png;base64,AAA';
    }),
    buildImagePrompt: vi.fn(async (subject: { description: string }) => { derived.push(subject.description); return 'tall, sailor cap'; }),
    loadKnownTags: async () => ['harbor', 'dock', 'smiling'],
    notify: (notice: SceneNotice) => notices.push(notice),
  };
  const reads = {
    standalonePassInput: () => ({ prompts: { sceneTags: 'tag it', sceneTagsUser: '<NARRATION>' } }) as unknown as TurnPlanInput,
    contextValues: () => ({}),
  };
  const family = sceneImageOver({ playStore, viewStore, play, run, reads, port: port as never });
  return { live, playStore, viewStore, play, run, port, family, actions: family.actions, notices, tagRequests, jobsSeen, drawn, derived };
};

const settled = (ctx: ReturnType<typeof setup>) => waitSoon(() => expect(ctx.viewStore.get('sceneImageJob')).toBeNull());
const tagsOf = (ctx: ReturnType<typeof setup>, id = 't1') => {
  for (const message of ctx.playStore.get('fullMessageHistory')) {
    const parsed = message.role === 'assistant' ? parseTurnContent(message.content) : null;
    if (parsed?.turnId === id) return parsed.sceneTags;
  }
  return undefined;
};

describe('draw', () => {
  it('runs the tag pass, stores the composed line and adds the image under the turn', async () => {
    const ctx = setup();
    ctx.actions.onSceneImage();
    await waitSoon(() => expect(ctx.playStore.get('sceneImages')).toEqual({ t1: ['data:image/png;base64,AAA'] }));
    await settled(ctx);
    const line = tagsOf(ctx);
    expect(line).toContain('red hair');
    expect(line).toContain('harbor');
    expect(line).toContain('smiling');
    expect(ctx.drawn[0]?.prompt).toBe(line);
    // The job reads tags during the pass and image during the render, then clears.
    expect(ctx.jobsSeen).toEqual(['tags', 'image']);
    expect(ctx.viewStore.get('sceneImageProgress')).toBeNull();
  });

  it('draws the character an older turn stored under a name they lost since', async () => {
    const who = { id: 'who', name: 'Who', values: phValues(['Grumald', 'Vexora']) };
    const guard = { ...mira, id: 'guard', name: encodePlaceholderToken({ id: 'who', mode: 'world', placementId: 'p-who' }) };
    const pinned = (value: string) => [{ placeholderId: 'who', value }];
    const renamed: BooleanWorldOption = {
      id: 'renamed', name: 'Renamed', type: 'boolean', shownToPlayer: true, midGame: true, default: false, onPins: pinned('Vexora'), offPins: pinned('Grumald'),
    };
    const ctx = setup({
      history: turn('t1', ['Grumald']),
      world: { ...world, playEntities: [guard, wenna], options: [renamed], worldPlaceholders: [who], placeholders: [who] },
    });
    const then = { ...ctx.playStore.snapshot(), worldOptionValues: { renamed: false } };
    ctx.playStore.set('gameStates', [buildStateSnapshot(then, { timestamp: 'then', gameplayText: '', currentPage: 1 })]);
    ctx.playStore.set('worldOptionValues', { renamed: true });
    // The last step of a load, which finds the old name in the page snapshot.
    ctx.playStore.set('fullMessageHistory', loadedIds(ctx.playStore.snapshot(), ctx.play, ctx.run));
    ctx.actions.onSceneImage();
    await settled(ctx);
    expect(tagsOf(ctx)).toContain('red hair');
    expect(ctx.derived).toEqual([]);
  });

  it('renders an explicit line verbatim and skips the tag pass', async () => {
    const ctx = setup();
    ctx.actions.onSceneImage('moonlit, harbor');
    await waitSoon(() => expect(ctx.playStore.get('sceneImages').t1).toHaveLength(1));
    expect(ctx.port.sendAiRequest).not.toHaveBeenCalled();
    expect(ctx.drawn[0]?.prompt).toBe('moonlit, harbor');
    expect(tagsOf(ctx)).toBe('moonlit, harbor');
  });

  it('redraws from the line the turn stores', async () => {
    const ctx = setup({ history: turn('t1', ['Mira'], 'edited line') });
    ctx.actions.onSceneImage();
    await waitSoon(() => expect(ctx.drawn).toHaveLength(1));
    expect(ctx.drawn[0]?.prompt).toBe('edited line');
    expect(ctx.port.sendAiRequest).not.toHaveBeenCalled();
  });

  it('draws the page the caller names, not the one on screen', async () => {
    const history = [...turn('t1'), ...turn('t2')];
    const ctx = setup({ history });
    ctx.actions.onSceneImage('x', 1);
    await waitSoon(() => expect(ctx.playStore.get('sceneImages').t1).toHaveLength(1));
    expect(ctx.playStore.get('sceneImages').t2).toBeUndefined();
  });

  it('draws the page the player paged back to', async () => {
    const ctx = setup({ history: [...turn('t1'), ...turn('t2')] });
    ctx.viewStore.set('userPage', 1);
    ctx.actions.onSceneImage('x');
    await waitSoon(() => expect(ctx.playStore.get('sceneImages').t1).toHaveLength(1));
  });

  it('reports a failed render, logs it and clears the job', async () => {
    const ctx = setup();
    ctx.port.generateImage.mockRejectedValueOnce(new Error('boom'));
    ctx.actions.onSceneImage('x');
    await settled(ctx);
    await waitSoon(() => expect(ctx.notices).toEqual([{ kind: 'failed', tagsOnly: false, error: expect.any(Error) }]));
    expect(ctx.playStore.get('logEntries').map((e) => e.kind)).toEqual(['system']);
    expect(ctx.playStore.get('sceneImages')).toEqual({});
  });
});

describe('tags', () => {
  it('stores the line and stops before any image', async () => {
    const ctx = setup();
    ctx.actions.onSceneTags();
    await waitSoon(() => expect(tagsOf(ctx)).toContain('smiling'));
    await settled(ctx);
    expect(ctx.port.generateImage).not.toHaveBeenCalled();
    expect(ctx.playStore.get('sceneImages')).toEqual({});
  });

  it('derives tags for an untagged subject, caches them for the game, and derives again on a tags-only re-roll', async () => {
    const ctx = setup({ history: turn('t1', ['Wenna']) });
    ctx.actions.onSceneImage();
    await waitSoon(() => expect(ctx.drawn).toHaveLength(1));
    await settled(ctx);
    expect(ctx.derived).toEqual(['A tall sailor.']);
    expect(tagsOf(ctx)).toContain('sailor cap');
    expect(ctx.run.derivedSceneTags.current.get('wenna')).toBe('tall, sailor cap');
    ctx.actions.onSceneImage(undefined, 1);
    await waitSoon(() => expect(ctx.drawn).toHaveLength(2));
    await settled(ctx);
    // The second draw reuses the stored line; no new derivation.
    expect(ctx.derived).toHaveLength(1);
    ctx.actions.onSceneTags();
    await waitSoon(() => expect(ctx.derived).toHaveLength(2));
  });

  it('sends the scene pass alone while the tag prompt is empty, and derives once it is filled', async () => {
    const ctx = setup({ history: turn('t1', ['Wenna']), imageTagPrompt: '' });
    ctx.actions.onSceneTags();
    await waitSoon(() => expect(tagsOf(ctx)).toContain('smiling'));
    await settled(ctx);
    expect(ctx.port.buildImagePrompt).not.toHaveBeenCalled();
    expect(ctx.run.derivedSceneTags.current.has('wenna')).toBe(false);
    expect(ctx.notices).toEqual([]);
    ctx.live.imageTagPrompt = 'List tags.';
    ctx.actions.onSceneTags();
    await waitSoon(() => expect(tagsOf(ctx)).toContain('sailor cap'));
  });

  it('leaves an untagged subject out and says so when the derivation fails', async () => {
    const ctx = setup({ history: turn('t1', ['Wenna']) });
    ctx.port.buildImagePrompt.mockRejectedValueOnce(new Error('cant'));
    ctx.actions.onSceneTags();
    await settled(ctx);
    await waitSoon(() => expect(tagsOf(ctx)).toBeDefined());
    expect(ctx.notices).toEqual([{ kind: 'subjectTagsFailed', error: expect.any(Error) }]);
    expect(tagsOf(ctx)).not.toContain('sailor');
  });
});

describe('gates', () => {
  it('does nothing while image generation is off', () => {
    const ctx = setup({ imageGenDisabled: true });
    ctx.actions.onSceneImage();
    expect(ctx.port.sendAiRequest).not.toHaveBeenCalled();
    expect(ctx.notices).toEqual([]);
  });

  it('does nothing while a job runs', async () => {
    const ctx = setup();
    const held = gate();
    ctx.port.sendAiRequest.mockImplementationOnce(() => held.promise);
    ctx.actions.onSceneTags();
    await waitSoon(() => expect(ctx.port.sendAiRequest).toHaveBeenCalledTimes(1));
    const running = ctx.run.sceneImageAbort.current;
    ctx.actions.onSceneTags();
    ctx.actions.onSceneImage();
    expect(ctx.run.sceneImageAbort.current).toBe(running);
    held.resolve('x');
    await settled(ctx);
  });

  it('tells the player when the page holds no turn', () => {
    const ctx = setup({ history: [] });
    ctx.actions.onSceneImage();
    expect(ctx.notices).toEqual([{ kind: 'noScene' }]);
  });
});

describe('cancel', () => {
  it('stops a render in flight and adds no image', async () => {
    const ctx = setup();
    const held = gate();
    ctx.port.generateImage.mockImplementationOnce(async (_p, _params, opts: { signal: AbortSignal }) => {
      ctx.jobsSeen.push('image');
      opts.signal.addEventListener('abort', () => held.resolve('late'));
      return held.promise;
    });
    ctx.actions.onSceneImage('x');
    await waitSoon(() => expect(ctx.jobsSeen).toContain('image'));
    ctx.actions.onCancelSceneImage();
    await settled(ctx);
    expect(ctx.run.sceneImageAbort.current?.signal.aborted).toBe(true);
    expect(ctx.playStore.get('sceneImages')).toEqual({});
    expect(ctx.notices).toEqual([]);
  });

  it('stops the tag pass before it stores a line', async () => {
    const ctx = setup();
    const held = gate();
    ctx.port.sendAiRequest.mockImplementationOnce(() => held.promise);
    ctx.actions.onSceneImage();
    await waitSoon(() => expect(ctx.viewStore.get('sceneImageJob')).toBe('tags'));
    ctx.actions.onCancelSceneImage();
    held.resolve('late');
    await settled(ctx);
    expect(tagsOf(ctx)).toBeUndefined();
    expect(ctx.port.generateImage).not.toHaveBeenCalled();
  });

  it('drops a click queued behind a turn', () => {
    const ctx = setup({ waiting: true });
    ctx.actions.onSceneImage();
    expect(ctx.run.pendingSceneImage.current).not.toBeNull();
    ctx.actions.onCancelSceneImage();
    expect(ctx.run.pendingSceneImage.current).toBeNull();
  });
});

describe('a render that outlives its play', () => {
  /** A draw whose render ignores the abort until the test ends it, as ComfyUI's waits do. */
  const drawAcrossLoad = async () => {
    const ctx = setup();
    const renders: (Gate & { reject: (error: Error) => void; report: (p: { progress: number; preview?: string }) => void })[] = [];
    ctx.port.generateImage.mockImplementation((_p, _params, opts) => {
      let resolve!: (value: string) => void;
      let reject!: (error: Error) => void;
      const promise = new Promise<string>((res, rej) => { resolve = res; reject = rej; });
      renders.push({ promise, resolve, reject, report: (opts as unknown as { onProgress: (p: { progress: number; preview?: string }) => void }).onProgress });
      return promise;
    });
    ctx.actions.onSceneImage('old scene');
    await waitSoon(() => expect(renders).toHaveLength(1));
    // The load's order: the abort, then the reset.
    ctx.actions.onCancelSceneImage();
    endViewPlay(ctx.viewStore, ctx.run);
    ctx.playStore.set('fullMessageHistory', turn('t2'));
    ctx.actions.onSceneImage('new scene');
    await waitSoon(() => expect(renders).toHaveLength(2));
    return { ctx, old: renders[0], next: renders[1] };
  };
  const card = ({ viewStore }: ReturnType<typeof setup>) => [viewStore.get('sceneImageJob'), viewStore.get('sceneImageProgress'), viewStore.get('sceneImagePreview')];

  it("leaves the loaded play's draw its progress, its preview and its Stop", async () => {
    const { ctx, old, next } = await drawAcrossLoad();
    next.report({ progress: 0.2, preview: 'new frame' });
    old.report({ progress: 0.9, preview: 'old frame' });
    expect(card(ctx)).toEqual(['image', 0.2, 'new frame']);

    old.resolve('data:old');
    await old.promise;
    await new Promise((r) => setTimeout(r));
    expect(card(ctx)).toEqual(['image', 0.2, 'new frame']);

    next.resolve('data:new');
    await settled(ctx);
    expect(ctx.playStore.get('sceneImages')).toEqual({ t2: ['data:new'] });
  });

  it('reports no failure to the loaded play', async () => {
    const { ctx, old } = await drawAcrossLoad();
    const logged = ctx.playStore.get('logEntries');
    old.reject(new Error('ComfyUI stopped responding'));
    await old.promise.catch(() => {});
    await new Promise((r) => setTimeout(r));
    expect(ctx.notices).toEqual([]);
    expect(ctx.playStore.get('logEntries')).toEqual(logged);
    expect(ctx.viewStore.get('sceneImageJob')).toBe('image');
  });
});

describe('delete', () => {
  it('removes one image and the turn entry with the last', () => {
    const ctx = setup();
    ctx.playStore.set('sceneImages', { t1: ['a', 'b'] });
    ctx.actions.onDeleteSceneImage('t1', 0);
    expect(ctx.playStore.get('sceneImages')).toEqual({ t1: ['b'] });
    ctx.actions.onDeleteSceneImage('t1', 0);
    expect(ctx.playStore.get('sceneImages')).toEqual({});
  });
});

describe('a click made mid-turn', () => {
  it('queues, and the watch replays it once the turn ends', async () => {
    const ctx = setup({ waiting: true });
    const off = watchSceneImageQueue({ playStore: ctx.playStore, viewStore: ctx.viewStore, run: ctx.run, family: () => ctx.family });
    ctx.actions.onSceneImage('queued line');
    expect(ctx.notices).toEqual([{ kind: 'queued', tagsOnly: false }]);
    expect(ctx.drawn).toEqual([]);
    ctx.playStore.set('isWaitingForAI', false);
    await waitSoon(() => expect(ctx.playStore.get('sceneImages').t1).toHaveLength(1));
    expect(ctx.drawn[0]?.prompt).toBe('queued line');
    expect(ctx.run.pendingSceneImage.current).toBeNull();
    off();
  });

  it('waits while a job runs, not only while a turn runs', async () => {
    const ctx = setup({ waiting: true });
    const off = watchSceneImageQueue({ playStore: ctx.playStore, viewStore: ctx.viewStore, run: ctx.run, family: () => ctx.family });
    ctx.actions.onSceneImage('queued line');
    ctx.viewStore.set('sceneImageJob', 'image');
    ctx.playStore.set('isWaitingForAI', false);
    await Promise.resolve();
    expect(ctx.drawn).toEqual([]);
    ctx.viewStore.set('sceneImageJob', null);
    await waitSoon(() => expect(ctx.drawn).toHaveLength(1));
    off();
  });

  it('drops a click whose turn was rolled back while it waited', async () => {
    const ctx = setup({ waiting: true });
    const off = watchSceneImageQueue({ playStore: ctx.playStore, viewStore: ctx.viewStore, run: ctx.run, family: () => ctx.family });
    ctx.actions.onSceneImage('queued line');
    ctx.playStore.set('fullMessageHistory', []);
    ctx.playStore.set('isWaitingForAI', false);
    await waitSoon(() => expect(ctx.run.pendingSceneImage.current).toBeNull());
    expect(ctx.drawn).toEqual([]);
    off();
  });

  it('stops watching once unsubscribed', async () => {
    const ctx = setup({ waiting: true });
    const off = watchSceneImageQueue({ playStore: ctx.playStore, viewStore: ctx.viewStore, run: ctx.run, family: () => ctx.family });
    ctx.actions.onSceneImage('queued line');
    off();
    ctx.playStore.set('isWaitingForAI', false);
    await Promise.resolve();
    await Promise.resolve();
    expect(ctx.drawn).toEqual([]);
  });
});
