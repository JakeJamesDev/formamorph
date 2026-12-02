/**
 * The Turn Landing (ADR-0019): lands one finished turn's results in one order, from the During AI Output
 * writes to the armed snapshot. The view passes one effects port; the order lives here.
 */
import { commitEntityMoves, withCodeWrites, type TurnCommit, type TurnCommitContext, type TurnDiscovery, type EffectTickCopy } from './computeTurnCommit';
import { choicesPatch, turnReply } from './storedTurn';
import { selectVisitorAdditions } from './narrationReading';
import { mergeWorldWrites } from '@/lib/worldWrites';
import { retimeCopies } from '@/lib/modifierSettle';
import { storyMinute } from '@/lib/gameClock';
import { landedWeatherChange, type WeatherChange } from '@/lib/weather';
import { placeAll, reseatForOpening, withPlayerAt, type PositionWorld } from '@/lib/positionPlay';
import type { EntityMoveOffer, FollowerState } from '@/lib/entityFollowing';
import type { NamedWrite } from '@/lib/namedMemories';
import type { SandboxTurn, StatClock, WorldWrites } from '@/lib/statCodeExecutor';
import type { ActionTotals, ScriptTrigger } from '@/lib/statCodeTurn';
import type { GateStats } from '@/lib/traitGates';
import type { ToldAction } from '@/lib/actionList';
import type { ItemScriptEvent } from '@/lib/inventory';
import type { StatResponse } from '@/lib/statRequest';
import type { AITurnResult, Effect, Entity, GameLocation, InventoryOwner, InventoryPassOp, ModifierLedger, WeatherKind } from '@/types';

/** What one stat-code run left for the landing. */
export interface StatCodeLanding {
  gateStats: GateStats;
  world?: WorldWrites;
  /** The choices an After the AI batch's scripts left; absent when none changed them. */
  choices?: readonly string[];
}

/** The book a running turn's scripts read, and the story minute it was placed at. */
export interface ScriptBook {
  book: FollowerState;
  now: number;
}

/**
 * The view's domain operations, as trusted callbacks with one production implementation. `S` is the code
 * state the view's runs pass along. Reads are entries too, because their values change across an await.
 */
export interface TurnLandingPort<S> {
  setEffectTime(at: number): void;
  readEffectCopies(): ModifierLedger | undefined;
  /** A script batch holds the choices back until it lands. */
  choicesHeldForScripts(): boolean;
  readTurnSeq(): number;
  showChoices(choices: string[]): void;
  patchTurnRead(patch: Partial<SandboxTurn>): void;
  seedOpeningHour(hour: number): void;
  landOutputRun(): Promise<{ written: S | null; world?: WorldWrites }>;
  readAfterTriggers(): readonly ScriptTrigger[];
  positionWorldAt(now: number, playerAt: string | undefined): PositionWorld;
  inventoryOwnersAt(location: GameLocation | null, discovered: readonly InventoryOwner[], standings?: FollowerState): InventoryOwner[];
  setScriptBook(book: ScriptBook | null): void;
  startActionTotals(): ActionTotals;
  landInventoryPass(
    ops: readonly InventoryPassOp[], location: GameLocation | null, owners: readonly InventoryOwner[], base: S | null,
    totals: ActionTotals, told: readonly ToldAction[],
  ): { kept: InventoryPassOp[]; landed: { state: S; events: ItemScriptEvent[] } | null };
  resetBarDeltas(): void;
  applyStatChanges(response: StatResponse, clock: StatClock, base: S | null, triggers: readonly ScriptTrigger[]): PromiseLike<StatCodeLanding | null>;
  /** Stat code over zero asks. */
  runStatCode(clock: StatClock, base: S | null, triggers: readonly ScriptTrigger[]): PromiseLike<StatCodeLanding | null>;
  /** Advances the clock and ticks regen. */
  passTime(hours: number): void;
  /** Moves the clock alone. */
  moveClock(hours: number): void;
  releaseHeldChoices(choices: string[], ready: boolean): void;
  clearMoveOffer(): void;
  setEffectCopies(copies: ModifierLedger): void;
  moveByCode(target: GameLocation): void;
  /** The Go taken during the turn, cleared as it is read. */
  takeEarlyGo(): GameLocation | undefined;
  readWeather(): WeatherKind;
  landWeather(change: WeatherChange | null, weather: WeatherKind): void;
  landMeets(ids: readonly string[]): void;
  offerEntityMoves(offer: EntityMoveOffer): void;
  placeFollowers(state: FollowerState): void;
  writeStoredTurn(turn: AITurnResult): void;
  landScriptPins(turnId: string, pins: readonly string[]): void;
  landNamedWrites(turnId: string, writes: readonly NamedWrite[]): void;
  landMemoryWrites(writes: WorldWrites | null): void;
  landDiscoveries(discoveries: readonly TurnDiscovery[]): void;
  landEffectExpiry(expiry: TurnCommit['effects'], now: number): void;
  runEffectTicks(ticks: readonly EffectTickCopy[], hours: number, now: number, totals: ActionTotals): Promise<void>;
  settle(gateStats: GateStats | null, totals: ActionTotals): Promise<void>;
  runItemEvents(events: readonly ItemScriptEvent[], totals: ActionTotals): Promise<void>;
  armSnapshot(): void;
  clearBeforeBoxUndo(): void;
}

/** One turn to land. Every value here is fixed for the whole landing. */
export interface TurnLandingInput {
  mode: 'live';
  commit: TurnCommit;
  /** A Stop raised during the landing gates the choices only. */
  signal: AbortSignal;
  location: GameLocation | null;
  /** What the commit was computed from, which the later code writes lay over. */
  context: TurnCommitContext;
  /** Where tracked entities stood and who followed when the turn began, where the player stood, and what the turn
   *  already applied when its move committed. */
  entityMove: { start: FollowerState; from: string | undefined; applied: FollowerState };
  /** The narration outside its dialogue, which pulls the characters it names into the final place. */
  prose: string;
  /** The shown Listed Actions the turn was sent with, which the Inventory pass must not repeat (Q7). */
  told: readonly ToldAction[];
  entities: Entity[];
  allEntities: Entity[];
  locations: readonly GameLocation[];
  worldEffects: readonly Effect[] | undefined;
}

/** What the view's edges read after the landing. */
export interface TurnLanded {
  final: TurnCommit;
  /** Where the player ends the turn. */
  location: GameLocation | null | undefined;
}

export async function landTurn<S>(input: TurnLandingInput, port: TurnLandingPort<S>): Promise<TurnLanded> {
  const { commit, signal, context, entities, allEntities } = input;
  // From here every Effect application starts at the turn's end (R31), retimed once the final end is known (R32).
  const provisionalEnd = context.gameTime + commit.turnHours;
  const copiesAtNarration = port.readEffectCopies();
  port.setEffectTime(provisionalEnd);

  const holdForScripts = port.choicesHeldForScripts();
  const turnSeq = port.readTurnSeq();
  if (!holdForScripts) port.showChoices(commit.turn.choices);
  // The After the AI batch and later runs of the turn read the finished page and its choices.
  port.patchTurnRead(turnReply(commit.turn));

  // Only ever written on the opening turn; an authored hour was set when the opening was drawn.
  if (commit.isOpeningTurn && commit.openingHour !== null) port.seedOpeningHour(commit.openingHour);

  // What the narration's During AI Output scripts wrote lands now, so the After batch starts from it.
  const { written: outputWritten, world: outputWorld } = await port.landOutputRun();
  const afterTriggers = port.readAfterTriggers();
  // The story's item changes land before the stat deltas, which then read their effects (Q53).
  const discovered = commit.discoveries.map((d) => ({ id: d.entity.id, name: d.entity.name }));
  const { start: moveStart, from: moveFrom, applied: moveApplied } = input.entityMove;
  /** The engine's view at the turn's end, `hours` after it began. */
  const endWorld = (hours: number) => port.positionWorldAt(storyMinute(context.gameTime + hours, commit.clock.calendar), moveFrom);
  /** The book the turn's moves start from: on the opening turn, placed again for the hour it measured. */
  const startBook = (book: FollowerState, hours: number) => (commit.isOpeningTurn ? reseatForOpening(book, endWorld(hours)) : book);
  /** `book` with the characters the prose names called over to `location`. */
  const calledOver = (book: FollowerState, location: GameLocation | null | undefined, world: PositionWorld) =>
    (location && input.prose ? selectVisitorAdditions({ prose: input.prose, entities, allEntities, location, book, world }) : book);
  /** Where everyone stands for the pass: after the turn's moves, with the characters the prose calls over (Q100). */
  const ownerPositions = () => {
    const world = endWorld(commit.turnHours);
    const moved = moveFrom
      ? commitEntityMoves(startBook(moveStart, commit.turnHours), commit, { from: moveFrom, to: input.location?.id }, world).state
      : undefined;
    // Without a move the pass reads where everyone stood this turn, so only a pull changes it.
    const book = moved ?? moveApplied;
    const pulled = calledOver(book, input.location, world);
    return moved || pulled !== book ? pulled : undefined;
  };
  const passBook = ownerPositions();
  const inventoryOwners = commit.inventoryOps.length ? port.inventoryOwnersAt(input.location, discovered, passBook) : [];
  // The After batch and item scripts read the Inventory pass's cast at the minute it was placed for (Q218, Q227, Q234).
  port.setScriptBook({ book: passBook ?? moveApplied, now: endWorld(moveFrom ? commit.turnHours : 0).scene.now });
  const totals = port.startActionTotals();
  const { kept: inventoryKept, landed: inventory } = port.landInventoryPass(
    commit.inventoryOps, input.location, inventoryOwners, outputWritten, totals, input.told,
  );
  // What the pass landed and validated against, which the turn keeps for its re-roll.
  const inventoryRecord: Pick<AITurnResult, 'inventoryOps' | 'inventoryOwners' | 'inventoryLocationId'> = commit.inventoryOps.length ? {
    inventoryOps: inventoryKept,
    inventoryOwners,
    ...(input.location ? { inventoryLocationId: input.location.id } : {}),
  } : {};
  const outputBase = inventory?.state ?? outputWritten;

  // Stat changes and regen below re-fill the bar deltas; the before box's share is laid straight back.
  port.resetBarDeltas();

  // Stat code runs inside and is awaited after time passes, so the snapshot holds its writes. A turn with no
  // stat response still runs code, over zero asks.
  const statCode = commit.statResponse
    ? port.applyStatChanges(commit.statResponse, commit.clock, outputBase, afterTriggers)
    : port.runStatCode(commit.clock, outputBase, afterTriggers);

  // Advance the clock by what this turn actually took (the flat hour when unmeasured).
  port.passTime(commit.turnHours);

  const run = await statCode;

  // The output and After the AI code writes beat the passes too, so the stored turn waits for them.
  const final = withCodeWrites(commit, mergeWorldWrites(outputWorld, run?.world), context);
  // The scripts' list replaces the AI's once the batch lands, and the turn keeps both (Q7, Q18). A Stop during
  // a held batch keeps the AI's own list (Q30).
  const scriptedChoices = holdForScripts && signal.aborted ? undefined : run?.choices;
  if (scriptedChoices) port.patchTurnRead({ choices: scriptedChoices });
  if (port.readTurnSeq() === turnSeq) {
    // Held choices show once, with the input box unlocking behind them.
    if (holdForScripts) port.releaseHeldChoices([...(scriptedChoices ?? commit.turn.choices)], !signal.aborted);
    else if (scriptedChoices) port.showChoices([...scriptedChoices]);
  }
  const storedTurn: AITurnResult = { ...final.turn, ...choicesPatch(final.turn.choices, scriptedChoices), ...inventoryRecord };
  if (commit.suggestedLocation && !final.suggestedLocation) port.clearMoveOffer();
  // Regen already ticked at the commit's hours: a longer code duration ticks the extra, a shorter one moves the clock alone.
  const extraHours = final.turnHours - commit.turnHours;
  if (extraHours > 0) port.passTime(extraHours);
  else if (extraHours < 0) port.moveClock(extraHours);
  const turnEnd = final.clock.elapsedHours ?? context.gameTime + final.turnHours;
  port.setEffectTime(turnEnd);
  const heldCopies = port.readEffectCopies();
  const retimed = heldCopies && retimeCopies(heldCopies, copiesAtNarration, provisionalEnd, turnEnd, input.worldEffects);
  if (retimed && retimed !== heldCopies) port.setEffectCopies(retimed);

  const codeTarget = final.codeMove && final.codeMove !== input.location?.id ? input.locations.find((loc) => loc.id === final.codeMove) : undefined;
  if (codeTarget) port.moveByCode(codeTarget);
  // A Go taken before this point is the turn's move, so "come along" joins it below.
  const earlyGo = port.takeEarlyGo();
  const location = codeTarget ?? earlyGo ?? input.location;
  // The move up to here already reported its own Weather Change, so this one compares from where the code move started.
  if (final.weather !== null) {
    const change = landedWeatherChange({
      before: port.readWeather(), after: final.weather, from: earlyGo ?? input.location, to: location,
      isOpeningTurn: commit.isOpeningTurn, nightfall: final.nightfall,
    });
    port.landWeather(change, final.weather);
  }
  const meets = final.codeWrites?.entities?.flatMap((write) => (write.kind === 'meet' ? [write.entity] : []));
  if (meets?.length) port.landMeets(meets);
  // Every Unique entity is placed for the turn's end, after the replies and the code moved who they name.
  const world = endWorld(final.turnHours);
  let afterMoves: FollowerState;
  if (moveFrom) {
    const moves = commitEntityMoves(startBook(moveStart, final.turnHours), final, { from: moveFrom, to: location?.id }, world);
    afterMoves = moves.state;
    port.offerEntityMoves(moves.offer);
  } else afterMoves = placeAll(startBook(moveApplied, final.turnHours), withPlayerAt(world, location?.id));
  // The characters the prose names join the place where the player ends the turn, after every move.
  afterMoves = calledOver(afterMoves, location, world);
  port.placeFollowers(afterMoves);

  port.writeStoredTurn(storedTurn);
  // Pins become notes anchored after this turn, so they leave with it.
  const committedTurnId = final.turn.turnId;
  const pins = final.codeWrites?.pins;
  if (committedTurnId && pins?.length) port.landScriptPins(committedTurnId, pins);
  const namedWrites = final.codeWrites?.namedWrites;
  if (committedTurnId && namedWrites?.length) port.landNamedWrites(committedTurnId, namedWrites);
  port.landMemoryWrites(final.codeWrites);

  // Characters this turn discovered, anchored to its location and turn so they roll back with it.
  if (final.discoveries.length > 0) port.landDiscoveries(final.discoveries);

  // The Effect step over the landed turn, its moves included, as a re-roll finds it: expiry, then Each Turn.
  port.landEffectExpiry(final.effects, turnEnd);
  await port.runEffectTicks(final.effectTicks, final.turnHours, turnEnd, totals);
  await port.settle(run?.gateStats ?? null, totals);
  // The pass's item scripts run over the committed turn, and the snapshot holds their writes.
  await port.runItemEvents(inventory?.events ?? [], totals);
  // The end-of-turn placement is live for every later run.
  port.setScriptBook(null);
  port.armSnapshot();
  // The turn committed, so the before box's writes stand.
  port.clearBeforeBoxUndo();
  return { final, location };
}
