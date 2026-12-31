/**
 * The scripts one use in the Skills instrument fires, landed on the instrument's own game through play's Script
 * Landing: what the use's rows set off, then its When Used scripts, then what those writes set off in turn.
 */
import { namesAsStored } from '@/lib/turnParticipants';
import type { SlotOwner } from '@/lib/bodies';
import { drawnOpeningSourcesOf, resolveDrawnOpening, sandboxOpeningOf } from '@/lib/drawnOpening';
import type { ItemScriptEvent } from '@/lib/inventory';
import { effectLog, type EffectEvent } from '@/lib/modifierSettle';
import { authoredStartHour, startMinute, startRead } from '@/lib/openings';
import { allPlaceholders, placeholderOwners } from '@/lib/placeholderHomes';
import { encodePlaceholderToken, primeRolls } from '@/lib/placeholders';
import { createPlayReads, traitStateFrom, type PlayContext, type PlayState, type PlayWorld } from '@/lib/playReads';
import { inSceneIdsOf } from '@/lib/playScene';
import { createPlaythroughStore, emptyPlaythrough } from '@/lib/playthroughState';
import type { PositionBook } from '@/lib/positionEngine';
import { scriptPlaces } from '@/lib/positionPlay';
import type { UnitHome } from '@/lib/sandboxSnapshot';
import { playedEntityIds } from '@/lib/scope';
import type { ScriptPromptHost } from '@/lib/scriptPrompts';
import { sampleTurn } from '@/lib/scriptTestSamples';
import type { StatCodeResult } from '@/lib/statCodeExecutor';
import type { RunTiming } from '@/lib/statCodeTiming';
import { actionTotals } from '@/lib/statCodeTurn';
import { playStatWorld } from '@/lib/statLinks';
import type { TraitRuntimeState } from '@/lib/traitRuntime';
import { authoredDataOf } from '@/lib/turnPipeline/authoredData';
import { storeLandTarget } from '@/lib/turnPipeline/landTarget';
import { assembleScriptRun, playthroughReadOf, type ScriptLanding, type ScriptLandingContext } from '@/lib/turnPipeline/scriptLanding';
import { runSkillUseRuns, runTurnSettleRuns } from '@/lib/turnPipeline/scriptLandingBetweenTurns';
import type { BodyRuntime, ItemEffectLedger, ItemInstance, ModifierLedger, SkillCooldowns, TurnSkillUse } from '@/types';
import { lensPersonaRef, type BenchLens } from './lens';
import type { OpeningWorld } from './opening';
import type { OwnerSource } from './rules';

/** The world as the lens plays it, with the shared Opening pick. */
export type SkillBenchWorld = OpeningWorld & Pick<OwnerSource, 'benchOpening'>;

/** The game the uses so far left. */
export interface BenchGame {
  traits: TraitRuntimeState;
  modifiers: ModifierLedger;
  items: ItemEffectLedger;
  instances: readonly ItemInstance[];
  bodies: BodyRuntime;
  cooldowns: SkillCooldowns;
}

/** One use whose rows landed, with its scripts still to run. */
export interface LandedBenchUse {
  use: TurnSkillUse;
  /** The item events the rows fired. */
  events: readonly ItemScriptEvent[];
  /** The traits before the rows landed. */
  from: TraitRuntimeState;
  /** The game the rows left. */
  game: BenchGame;
}

/** Where a use's scripts run and who answers them. */
export interface BenchScriptHost {
  prompts: ScriptPromptHost;
  /** True once the instrument no longer waits for this use, so its scripts stop. */
  stopped(): boolean;
}

/** One script a use fired, with what it left. */
export interface BenchScriptRun {
  home: UnitHome;
  timing: RunTiming;
  outcome: StatCodeResult;
}

/** What a use's scripts did. */
export interface BenchScriptsLanded {
  game: BenchGame;
  events: EffectEvent[];
  /** The story log's lines, those that repeat an event left out. */
  log: string[];
  runs: BenchScriptRun[];
}

const playWorldOf = (world: SkillBenchWorld): PlayWorld => {
  const { stats = [], statGroups = [], entities = [] } = world;
  const played = playStatWorld({ stats, statGroups, entities });
  return {
    traits: world.traits ?? [], traitGroups: world.traitGroups ?? [], locations: world.locations ?? [], connections: world.connections ?? [],
    playEntities: played.entities, playStats: played.stats, stats, statGroups, items: world.items ?? [], slots: world.slots, bodies: world.bodies,
    effects: world.effects, skills: world.skills, options: world.options ?? [], worldOverview: world.worldOverview,
    worldPlaceholders: world.placeholders ?? [], placeholderGroups: world.placeholderGroups ?? [], placeholders: allPlaceholders(world),
    placeholderOwners: placeholderOwners(world), dictionaries: world.dictionaries ?? [], currencies: world.currencies, placements: world.placements,
  };
};

/** One roll for each placeholder and each name's chips, so every line of a use reads the same values. */
const rollsOf = (world: PlayWorld) => primeRolls(world.placeholders, [
  ...world.placeholders.map(({ id }) => encodePlaceholderToken({ id, mode: 'world', placementId: id })),
  ...[
    ...world.playEntities.flatMap((entity) => [entity, ...entity.stats ?? [], ...entity.traits ?? []]),
    ...world.playStats, ...world.traits, ...world.items, ...world.locations, ...world.effects ?? [], ...world.skills ?? [],
  ].map((one) => one.name),
]);

const gameOf = (state: PlayState): BenchGame => ({
  traits: traitStateFrom(state, state.globalStats, state.globalTraits), modifiers: state.modifiers, items: state.itemEffects,
  instances: state.itemInstances, bodies: state.bodies, cooldowns: state.skillCooldowns,
});

/** Runs what `landed` fires, as play does at the end of a turn's landing, and returns the game after them. */
export async function runBenchScripts(
  { world, lens, book }: { world: SkillBenchWorld; lens: BenchLens; book: PositionBook }, { use, events, from, game }: LandedBenchUse, host: BenchScriptHost,
): Promise<BenchScriptsLanded> {
  const playWorld = playWorldOf(world);
  const session: PlayContext['session'] = { placeholders: playWorld.placeholders, rolls: rollsOf(playWorld) };
  const playContext: PlayContext = {
    libraryPersona: null, session, verbatimTurns: 0, characterMentions: false, switches: { timeContext: true, aiClock: true, startWeatherSet: true },
    participants: () => namesAsStored,
  };
  const persona = lensPersonaRef(lens.persona?.id ?? null);
  const { traits } = game;
  const store = createPlaythroughStore({
    ...emptyPlaythrough(), isGameStarted: true, personaRef: persona, currentLocation: lens.location, playerStartLocationId: lens.location?.id,
    startHour: authoredStartHour(null, world.worldOverview), weather: startRead(null, world.worldOverview).weather, drawnOpening: world.benchOpening ?? null,
    worldOptionValues: lens.state.optionValues ?? {},
    entityPositions: book.positions, uniqueStates: book.uniques, genericStates: book.generics, entityHides: book.hides,
    globalStats: traits.stats, globalTraits: traits.traits, disabledTraitIds: traits.disabledTraitIds, appliedTraitValues: traits.appliedValues,
    cascadeOffTraitIds: traits.cascadeOffTraitIds ?? {}, ownedTraits: traits.ownedTraits ?? {}, entityStats: traits.entityStats ?? {},
    itemInstances: game.instances, itemEffects: game.items, modifiers: game.modifiers, bodies: game.bodies, skillCooldowns: game.cooldowns,
  });
  const readsOf = (state: PlayState) => createPlayReads(state, playWorld, playContext);

  const runs: BenchScriptRun[] = [];
  const changes: EffectEvent[] = [];
  const log: string[] = [];
  const signal = { get aborted() { return host.stopped(); } };
  // A commit starts its switch and item runs unawaited; each holds the actions while it runs, so the last release ends the use.
  let running = 0;
  let onIdle: (() => void) | undefined;
  const assemble: ScriptLandingContext['assemble'] = (stats, base, timing, clock, traitWorld) => {
    const state = store.snapshot();
    const reads = readsOf(state);
    const { pinSet: _pinSet, ...resolvers } = reads.resolvers();
    const now = startMinute(null, world.worldOverview);
    const read = playthroughReadOf(state, reads, {
      pins: reads.pinsFor(state.codePins).world, location: state.currentLocation, inSceneIds: inSceneIdsOf(reads.presence()),
      memories: [], notes: undefined, turn: sampleTurn(world.worldOverview, timing),
      opening: sandboxOpeningOf(resolveDrawnOpening(world.benchOpening, drawnOpeningSourcesOf(world)), (text, owner) =>
        (owner ? resolvers.resolveEntityText(owner, text) : resolvers.resolvePH(text))),
      places: scriptPlaces(book, reads.positionWorld(now, state.currentLocation?.id)), generics: book.generics,
      discovered: [], pinsFor: reads.pinsFor, ...resolvers, prompts: () => host.prompts,
    }, { source: 'liveBase', base, ...(traitWorld && { worldOverride: traitWorld }) }, () => null);
    const run = assembleScriptRun(authoredDataOf(reads, playWorld, world.scripts), read, { before: stats, afterAsks: stats, asks: [], clock, timing });
    return { ...run, turn: { ...run.turn, onRun: ({ home, timing: at }, outcome) => { runs.push({ home, timing: at, outcome }); } } };
  };
  const holderOf = (id: string): SlotOwner => (id === 'you' || playedEntityIds(persona, playWorld.playEntities).includes(id) ? { kind: 'you' } : { kind: 'entity', id });
  const at: ScriptLanding = {
    target: storeLandTarget(store),
    reads: readsOf,
    context: {
      mounted: () => !signal.aborted, playSignal: () => signal, turnRead: () => sampleTurn(world.worldOverview, 'used'), assemble,
      turnRunning: () => false, reroll: () => null, items: playWorld.items, effects: playWorld.effects, skills: playWorld.skills, holderOf,
      resolvePH: (text) => readsOf(store.snapshot()).resolvers().resolvePH(text), itemRunGeneration: () => 0, runningTurn: () => null, diaryNames: {},
      holdActions: () => {
        running += 1;
        return () => {
          running -= 1;
          if (!running) onIdle?.();
        };
      },
    },
    port: {
      log: (line) => { log.push(line); },
      callouts: (settled) => {
        changes.push(...settled);
        // The log already took a line for each event the player sees, just before.
        for (const line of effectLog({ events: settled, playerDiagnostics: [] }, at.context.resolvePH)) {
          const logged = log.lastIndexOf(line);
          if (logged >= 0) log.splice(logged, 1);
        }
      },
      startTotals: () => actionTotals((line) => { log.push(line); }),
      weatherChange: () => {},
    },
  };
  const idle = () => (running ? new Promise<void>((resolve) => { onIdle = resolve; }) : Promise.resolve());

  const totals = at.port.startTotals();
  await runTurnSettleRuns(at, events, from, traits, readsOf(store.snapshot()).gatedWorld(), totals);
  await idle();
  await runSkillUseRuns(at, [use], 'story', totals);
  await idle();
  return { game: gameOf(store.snapshot()), events: changes, log, runs };
}
