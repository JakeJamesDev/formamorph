import { namesAsStored } from '@/lib/turnParticipants';
import { describe, expect, it, vi } from 'vitest';
import { act, render } from '@testing-library/react';
import { useCallback, useLayoutEffect } from 'react';
import { GameActionsProvider, usePlayContext } from '@/contexts/GameActionsContext';
import { useGameData } from '@/contexts/GameDataContext';
import { useLibraryPersona, usePlaythroughStore } from '@/contexts/GameplayContext';
import { renderInGame } from '@/test/gamePanels';
import { createPlayReads, type PlayState, type PlayWorld } from './playReads';
import { createPlayContext, type PlayInputs } from './gameActions/playContext';
import { playReadsFrom } from './gameActions/playReadsFrom';
import { frozenPlay } from './gameActions/turnStart';
import { emptyPlaythrough } from './playthroughState';
import { useInPlayWorld } from './useInPlayWorld';
import { useViewedGates } from './useViewedGates';
import { useGameViewStore } from '@/contexts/GameViewStoreContext';
import { useAmbientSoundFollow, useViewedLookFollow } from './useViewedFollows';
import { RightPanel } from '@/components/game/GamePanels';
import type { Entity, GameLocation } from '@/types';

const evaluations = vi.hoisted(() => ({ count: 0 }));
vi.mock('@/lib/inPlayGates', async (original) => {
  const actual = await original<typeof import('@/lib/inPlayGates')>();
  return { ...actual, evaluateGates: (...args: Parameters<typeof actual.evaluateGates>) => { evaluations.count++; return actual.evaluateGates(...args); } };
});
vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('@/lib/useTtsPlayback', () => import('@/test/stubs/ttsPlayback'));

const DOCKS: GameLocation = { id: 'docks', name: 'Docks', isStarting: true };
/** Out in the rain only. */
const GULL: Entity = { id: 'gull', name: 'Gull', locations: ['docks'], enabledWhen: [{ all: [{ kind: 'weather', kinds: ['rain'] }] }] };

const HOOK_READERS = 4;
const PLAY_READERS = 3;
const seen: boolean[] = [];
let readNow: () => boolean[] = () => [];
let setWeather: () => void = () => {};

const HookReader = () => {
  const inPlay = useInPlayWorld();
  seen.push(inPlay.isEntityOn(GULL));
  return null;
};

/** The play reads a land step takes: a new read object over the store's state, per read. */
const PlayReader = () => {
  const play = usePlayContext();
  const store = usePlaythroughStore();
  const data = useGameData();
  const { libraryPersona } = useLibraryPersona();
  useLayoutEffect(() => {
    // GameData holds every list the gates read under the same names; the view's other PlayWorld fields stay unread.
    const world = data as unknown as PlayWorld;
    readNow = () => Array.from({ length: PLAY_READERS }, () => createPlayReads(store.snapshot(), world, {
      participants: () => namesAsStored,
      libraryPersona, session: { placeholders: [], rolls: {} }, verbatimTurns: 1, characterMentions: false,
      switches: { timeContext: false, aiClock: false, startWeatherSet: false }, gates: play.gates,
    }).inPlay().isEntityOn(GULL));
    setWeather = () => store.set('weather', 'rain');
  });
  return null;
};

describe('the gate memo shared by every reader', () => {
  it('evaluates the gates once for N hook and play readers of one state', () => {
    renderInGame(<>{Array.from({ length: HOOK_READERS }, (_, i) => <HookReader key={i} />)}<PlayReader /></>, {
      world: { locations: [DOCKS], entities: [GULL] },
    });
    evaluations.count = 0;
    seen.length = 0;
    act(() => setWeather());
    const played = readNow();
    expect(seen.slice(-HOOK_READERS)).toEqual(Array(HOOK_READERS).fill(true));
    expect(played).toEqual(Array(PLAY_READERS).fill(true));
    expect(evaluations.count).toBe(1);
  });
});

describe('the gate memo on a past page', () => {
  const YARD: GameLocation = { id: 'yard', name: 'Yard' };
  const turns = [
    { narration: 'Rain on the yard.', turnId: 't1', weather: 'rain' as const, locationId: 'yard' },
    { narration: 'The docks dry.', turnId: 't2', locationId: 'docks' },
  ];

  it('evaluates a past page once for the picture readers, the Traits tab, the Skills list, the Avatar look and the ambience, and keeps the live entry', () => {
    const viewed: boolean[] = [];
    const lookWeather: string[] = [];
    let turnTo: (page: number) => void = () => {};
    const PictureReader = () => {
      viewed.push(useViewedGates().inPlay.isEntityOn(GULL));
      return null;
    };
    /** The Avatar look's own follow, which reads the page on each page change. */
    const Look = () => {
      const play = usePlayContext();
      const view = useGameViewStore();
      const data = useGameData();
      const { libraryPersona } = useLibraryPersona();
      // GameData holds every list the gates read under the same names; the view's other PlayWorld fields stay unread.
      const world = data as unknown as PlayWorld;
      const readsOf = useCallback((state: PlayState) => {
        lookWeather.push(state.weather);
        return createPlayReads(state, world, {
          participants: () => namesAsStored,
          libraryPersona, session: { placeholders: [], rolls: {} }, verbatimTurns: 1, characterMentions: false,
          switches: { timeContext: false, aiClock: false, startWeatherSet: false }, gates: play.gates,
        });
      }, [world, libraryPersona, play]);
      useViewedLookFollow(readsOf, world);
      useAmbientSoundFollow(readsOf, world);
      useLayoutEffect(() => { turnTo = (page) => view.set('userPage', page); });
      return null;
    };
    renderInGame(<><HookReader />{Array.from({ length: HOOK_READERS }, (_, i) => <PictureReader key={i} />)}<Look /><RightPanel onLocationClick={() => {}} onTravel={() => {}} /></>, {
      world: { locations: [DOCKS, YARD], entities: [GULL] }, turns, seed: (g) => { g.setCurrentLocation(DOCKS); g.setActiveTab('traits'); },
    });

    evaluations.count = 0;
    lookWeather.length = 0;
    act(() => turnTo(1));
    expect(viewed.slice(-HOOK_READERS)).toEqual(Array(HOOK_READERS).fill(true));
    expect(lookWeather, 'the look read the past page').toContain('rain');
    expect(evaluations.count, 'evaluations for the past page').toBe(1);

    lookWeather.length = 0;
    act(() => turnTo(2));
    expect(viewed.slice(-HOOK_READERS)).toEqual(Array(HOOK_READERS).fill(false));
    expect(lookWeather, 'the look read the latest page').not.toContain('rain');
    expect(lookWeather.length).toBeGreaterThan(0);
    expect(evaluations.count, 'evaluations once back on the latest page').toBe(1);
  });
});

describe('the reads a turn freezes at its send', () => {
  it('share the game’s gate memo with the live reads', () => {
    const { play, set } = createPlayContext();
    // The lists the gates read; the rest of a PlayWorld stays unread here.
    const playWorld = {
      traits: [], traitGroups: [], locations: [DOCKS], connections: [], playEntities: [GULL], playStats: [], items: [], options: [],
      worldOverview: null,
    } as unknown as PlayWorld;
    // The inputs the play reads take; the rest stay unread here.
    const inputs = {
      playWorld, libraryPersona: { libraryPersona: null }, playSession: { placeholders: [], rolls: {} }, narrationVerbatimTurns: 1,
      characterMentions: false, sceneSwitches: { timeContext: false, aiClock: false, startWeatherSet: false },
    } as unknown as PlayInputs;
    set(inputs);
    const run = { runningTurn: { current: null } };
    const state = { ...emptyPlaythrough(), currentLocation: DOCKS, weather: 'rain' as const };
    evaluations.count = 0;
    expect(playReadsFrom(state, frozenPlay(inputs, play), run).inPlay().isEntityOn(GULL)).toBe(true);
    expect(playReadsFrom(state, play, run).inPlay().isEntityOn(GULL)).toBe(true);
    expect(evaluations.count).toBe(1);
  });
});

describe('the gate memo of a mounted game', () => {
  it('drops its reaches when the game unmounts', () => {
    let gates: ReturnType<typeof usePlayContext>['gates'];
    const Grab = () => { gates = usePlayContext().gates; return null; };
    const view = render(<GameActionsProvider><Grab /></GameActionsProvider>);
    gates!.reach(['a'], () => ({}) as never);
    expect(gates!.size).toBe(1);
    view.unmount();
    expect(gates!.size).toBe(0);
  });
});
