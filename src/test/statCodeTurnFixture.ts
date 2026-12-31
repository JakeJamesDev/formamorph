import {
  splitOwnerTurns, stateInventory, type OwnerCodeTurn, type SandboxState, type StatCodeTurn,
} from '@/lib/statCodeTurn';
import { pendingLossOf } from '@/lib/gateWorld';

/** A turn as a test writes it: the board's fields beside the turn's own, each owner as one row. */
export type FlatStatCodeTurn = Omit<StatCodeTurn, 'state' | 'ownerTurns' | 'switchRowOrder' | 'inventory'> & Omit<SandboxState, 'owners'> & {
  /** The turn's starvation losses, taken into the Gate World from the stats here. */
  penalties?: Readonly<Record<string, number>>;
  ownerPenalties?: Readonly<Record<string, Readonly<Record<string, number>>>>;
  owners?: readonly OwnerCodeTurn[];
  /** Absent ⇒ no row, so switch runs keep owner order. */
  switchRowOrder?: StatCodeTurn['switchRowOrder'];
  /** Absent ⇒ the Inventory module over `items` and `slots`, with no settle. */
  inventory?: StatCodeTurn['inventory'];
};

/** `flat` as the turn module takes it. A field left out stays out. */
export function statCodeTurnOf({
  stats, enabled, owners, gateStats, ownerTraits, placeholders, places, positions, genericPositions, hides, followers, waiting, routineNow, resolveText, ignoresDiscover, clock, memories, notes, turn, opening, loreToggles, media, mediaAfter, weather, itemInstances, items, runtimeItems, slots, money, bodies, effects, skills, switchRowOrder = [], inventory, penalties, ownerPenalties, ...rest
}: FlatStatCodeTurn): StatCodeTurn {
  // A state field missing from the list above would stay on the turn; this fails to compile then.
  const onlyTurnFields: [Exclude<keyof typeof rest, keyof StatCodeTurn>] extends [never] ? true : false = true;
  void onlyTurnFields;
  const split = owners && splitOwnerTurns(owners);
  const pendingLoss = pendingLossOf(penalties, ownerPenalties, { stats, owners: split?.owners });
  return {
    ...rest,
    switchRowOrder,
    inventory: inventory ?? stateInventory({ items, slots, bodies }),
    state: {
      stats, enabled, clock,
      ...(ignoresDiscover ? { ignoresDiscover } : {}),
      ownerTraits: pendingLoss ? { ...ownerTraits, world: { ...ownerTraits.world, pendingLoss } } : ownerTraits,
      ...(split ? { owners: split.owners } : {}),
      ...(gateStats ? { gateStats } : {}),
      ...(placeholders ? { placeholders } : {}),
      ...(places ? { places } : {}),
      ...(positions ? { positions } : {}),
      ...(genericPositions ? { genericPositions } : {}),
      ...(hides ? { hides } : {}),
      ...(followers ? { followers } : {}),
      ...(waiting ? { waiting } : {}),
      ...(routineNow ? { routineNow } : {}),
      ...(resolveText ? { resolveText } : {}),
      ...(memories ? { memories } : {}),
      ...(notes ? { notes } : {}),
      ...(loreToggles ? { loreToggles } : {}),
      ...(media ? { media } : {}),
      ...(mediaAfter ? { mediaAfter } : {}),
      ...(weather ? { weather } : {}),
      ...(itemInstances ? { itemInstances } : {}),
      ...(items ? { items } : {}),
      ...(runtimeItems ? { runtimeItems } : {}),
      ...(slots ? { slots } : {}),
      ...(money ? { money } : {}),
      ...(effects ? { effects } : {}),
      ...(skills ? { skills } : {}),
      ...(bodies ? { bodies } : {}),
      ...(turn ? { turn } : {}),
      ...(opening ? { opening } : {}),
    },
    ...(split ? { ownerTurns: split.ownerTurns } : {}),
  };
}
