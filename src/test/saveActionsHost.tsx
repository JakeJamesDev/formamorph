// Builds the save actions family over the stores of a mounted provider stack, so a suite saves and loads as the game view does.
/* eslint-disable react-refresh/only-export-components -- test-only module; nothing is hot-reloaded */

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { GameActionsContext, type GameActionsHost } from '@/contexts/GameActionsContext';
import { useGameData } from '@/contexts/GameDataContext';
import { useLibraryPersona, usePlaythroughStore, useStatDeltaCalls } from '@/contexts/GameplayContext';
import { useGameViewStore } from '@/contexts/GameViewStoreContext';
import { usePlaceholderSession } from '@/contexts/PlaceholderSessionContext';
import { toastError } from '@/lib/linkToast';
import { createPlayContext, type PlayInputs } from '@/lib/gameActions/playContext';
import { createRunControl } from '@/lib/gameActions/runControl';
import { saveActionsOver, type SaveActionsPort } from '@/lib/gameActions/saveActions';
import type { GameActions } from '@/lib/gameActions/gameActions';
import * as followerBook from '@/lib/followerBook';
import { playReadsFrom } from '@/lib/gameActions/playReadsFrom';
import type { PlayState, PlayWorld } from '@/lib/playReads';
import { storeLandTarget } from '@/lib/turnPipeline/landTarget';
import type { FitEntity, FlattenSave } from '@/lib/saveCodec';
import { convertSaveFile } from '@/lib/saveConversionWorkerUtils';
import { loadToasts } from '@/lib/saveRead';
import { saveEffectsOver } from '@/lib/saveWriter';
import type { Connection, Effect, Entity, GameLocation, Item, Stat, Trait, TraitGroup, WorldVrmStore } from '@/types';

/** What a suite sets on the family's port and world; `resetSaveHarness` clears it. */
export const saveHarness = {
  settings: { autosaveEnabled: true, autosaveSlots: 3 },
  /** World values a load reads in place of the open world's; set by a load call that names them. */
  values: null as SaveWorldValues | null,
};

/** The world values a suite loads against when it stages them by hand, not through an opened world. */
export interface SaveWorldValues {
  locations: GameLocation[];
  stats?: Stat[];
  entities?: readonly (FitEntity & { name?: string })[];
  vrmStore?: WorldVrmStore;
  items?: readonly Item[];
  connections?: readonly Connection[];
  effects?: readonly Effect[];
  traits?: readonly Trait[];
  traitGroups?: readonly TraitGroup[];
}

export const resetSaveHarness = () => {
  saveHarness.settings = { autosaveEnabled: true, autosaveSlots: 3 };
  saveHarness.values = null;
};

/** The conversion worker, as the game view hands it over; a suite that has no module workers mocks this module. */
const flatten = convertSaveFile as FlattenSave;

/** The authored world's pure play reads, from the game data as the game view builds them. */
const playWorldOf = (data: ReturnType<typeof useGameData>): PlayWorld => ({
  traits: data.traits, traitGroups: data.traitGroups, locations: data.locations, connections: data.connections, playEntities: data.playEntities,
  playStats: data.playStats, statGroups: data.statGroups, items: data.items, slots: data.slots, bodies: data.bodies, effects: data.effects, skills: data.skills,
  options: data.options, worldOverview: data.worldOverview, stats: data.stats, worldPlaceholders: data.worldPlaceholders,
  placeholderGroups: data.placeholderGroups, placeholders: data.placeholders, placeholderOwners: data.placeholderOwners,
  dictionaries: data.dictionaries, currencies: data.currencies, placements: data.placements,
});

/** The inputs with the world values a suite staged laid over the open world's; an absent list reads as empty. */
const overlay = (inputs: PlayInputs): PlayInputs => {
  const { values } = saveHarness;
  if (!values) return inputs;
  const data = inputs.gameData;
  const staged = {
    ...data,
    locations: values.locations, playStats: values.stats ?? [], playEntities: [...(values.entities ?? [])] as Entity[], items: [...(values.items ?? [])],
    connections: [...(values.connections ?? [])], effects: [...(values.effects ?? [])],
    traits: [...(values.traits ?? data.traits)], traitGroups: [...(values.traitGroups ?? data.traitGroups)],
    worldOverview: { ...data.worldOverview, vrmStore: values.vrmStore },
  };
  return { ...inputs, gameData: staged, playWorld: playWorldOf(staged) };
};

/** Gives the tree below a Game Actions host whose save family runs over the provider stack's own stores. */
export function SaveActionsHost({ children }: { children: ReactNode }) {
  const gameData = useGameData();
  const libraryPersona = useLibraryPersona();
  const placeholderSession = usePlaceholderSession();
  const playStore = usePlaythroughStore();
  const viewStore = useGameViewStore();
  const statDeltas = useStatDeltaCalls();
  const latest = useRef({ gameData, statDeltas });
  latest.current = { gameData, statDeltas };
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  const [host] = useState((): GameActionsHost => {
    const { play, set } = createPlayContext();
    const read = play.read;
    play.read = () => overlay(read());
    const run = createRunControl();
    const port: SaveActionsPort = {
      ...saveEffectsOver(playStore),
      settings: () => saveHarness.settings,
      toasts: loadToasts,
      worldReadFailed: (error) => toastError(error, { headline: 'world read failed' }),
      mounted: () => mounted.current,
      swapWorld: (world) => { latest.current.gameData.loadWorldData(world, false, { stored: true }); },
      clearWeatherChange: () => {},
      cancelSceneImage: () => {},
      abortPasses: () => {},
      stopCommandPreview: () => {},
      resetReveal: () => {},
      stopReadAloud: () => {},
      clearStatDeltas: () => latest.current.statDeltas.clear(),
      rebaseDots: () => {},
      placeCast: (world) => followerBook.placeCast(playStore, world),
      loadRendered: async () => true,
    };
    const scriptLanding = {
      target: storeLandTarget(playStore), reads: (state: PlayState) => playReadsFrom(state, play, run),
      port: { log: () => {}, callouts: () => {}, startTotals: () => { throw new Error('The load settle reports no action totals'); } },
    };
    const save = saveActionsOver({
      playStore, viewStore, play, run, port, flatten, scriptLanding,
      endTurn: (turn) => { if (turn && run.runningTurn.current === turn) run.runningTurn.current = null; },
    });
    return {
      // Only the save family is under test here.
      actions: { save } as unknown as GameActions, runControl: run, play, provide: () => {}, setInputs: set,
    };
  });

  host.setInputs({
    gameData, libraryPersona, placeholderSession, listRunner: null, listLanding: null, passQueue: null,
    playWorld: playWorldOf(gameData), playSession: { placeholders: placeholderSession.placeholders, rolls: placeholderSession.rolls },
    narrationVerbatimTurns: 1, characterMentions: false, sceneSwitches: { timeContext: false, aiClock: false, startWeatherSet: false },
  // The inputs the save family reads; the rest of the play context stays unset.
  } as unknown as PlayInputs);

  return <GameActionsContext.Provider value={host}>{children}</GameActionsContext.Provider>;
}
