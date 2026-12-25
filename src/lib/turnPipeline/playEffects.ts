/**
 * The effect capabilities every landing port composes (Q13, Q14), and what a landing lands through: a target, the
 * derived reads over a state, the play inputs it reads and an effects port.
 */
import type { InventorySettleWorld } from '@/lib/inventory/settle';
import type { EffectEvent } from '@/lib/modifierSettle';
import type { PlayState } from '@/lib/playReads';
import type { ActionTotals } from '@/lib/statCodeTurn';
import type { ChainPace } from '@/lib/scriptChainPace';
import type { HoldStop } from '@/lib/gameActions/outsideActions';
import type { TraitRuntimeState, TraitWorld } from '@/lib/traitRuntime';
import type { RecordOwned } from '@/lib/ownedTraitState';
import type { LandTarget } from './landTarget';
import type { StatOwner } from '@/lib/statOwners';
import type { EntityStatValues, OwnedTraitStates, Trait } from '@/types';
import type { HeldItems, InventoryReads } from './scriptLanding';

/** Effects outside the playthrough that every landing has. */
export interface PlayEffects {
  /** A story log line. */
  log(line: string): void;
  /** The stat callouts of a Modifier settle. */
  callouts(events: readonly EffectEvent[]): void;
  /** The totals of one action, which report its item lines once. */
  startTotals(): ActionTotals;
}

/** The stop inputs every landing reads. */
export interface LandingStops {
  /** False once the game view unmounted. */
  mounted(): boolean;
  /** Aborts when play stops. */
  playSignal(): { readonly aborted: boolean };
}

/** How a Script Landing's chain shares the main thread with the player. */
export interface ChainControls {
  /** The chain's yield port. Absent ⇒ the browser's. */
  chainPace?: () => ChainPace;
  /** Holds the player's panel actions until the call it returns (Q6). Absent ⇒ nothing holds them. */
  holdActions?: (stops?: readonly HoldStop[]) => () => void;
}

/** The derived reads a land step takes over one state (Q9). */
export interface LandReads {
  traitState(): TraitRuntimeState;
  liveItems(): HeldItems;
  gatedWorld(): TraitWorld;
  settleWorldOf(world: TraitWorld): InventorySettleWorld;
  recordOwned: RecordOwned;
  /** What a run's inventory step reads; `effectTime` is the story time an Effect application starts at. */
  inventoryReads(effectTime: () => number | null): InventoryReads;
  /** Each entity's stat traits in force under `owned`, in `gated` (absent ⇒ the gated world). */
  entityInForceUnder(owned: OwnedTraitStates, gated?: TraitWorld): (ownerId: string) => Trait[];
  /** The entity owners whose regen and code run over `values`, in `gated` (absent ⇒ the gated world). */
  entityOwnersOf(values: EntityStatValues, gated?: TraitWorld): readonly StatOwner[];
}

/** What a landing lands through. */
export interface PlayLanding<P extends PlayEffects, C extends LandingStops = LandingStops> {
  target: LandTarget;
  reads: (state: PlayState) => LandReads;
  /** The play inputs outside the playthrough that a run reads. */
  context: C;
  port: P;
}
