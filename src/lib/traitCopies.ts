// A trait's held value records as Modifier copies. Live state keeps them by record key (lib/ownedTraitState); the
// save keeps them as trait copies in the one Modifier ledger.

import type { ModifierCopy, ModifierLedger, SavedAppliedValues } from '@/types';
import { ownStatsRecordKey, recordKey, recordKeyTrait } from './ownedTraitState';
import { scopeKey } from './scope';
import type { AppliedTraitValues } from './traitRuntime';

/** The holder the global stats' copies go under: global scope's key, which no entity id is. */
export const GLOBAL_STATS_HOLDER = scopeKey(null);

type TraitOrigin = Extract<ModifierCopy['origin'], { kind: 'trait' }>;

const isTraitCopy = (copy: ModifierCopy): copy is ModifierCopy & { origin: TraitOrigin } => copy.origin.kind === 'trait';

/** The record key a trait copy under `holderId` is kept by in live state. */
const keyOf = (holderId: string, { ownerId, traitId }: { ownerId: string | null; traitId: string }): string =>
  (holderId === GLOBAL_STATS_HOLDER ? recordKey(ownerId, traitId) : ownStatsRecordKey(holderId, traitId));

/** Live records as trait copies: global stats' under {@link GLOBAL_STATS_HOLDER}, an entity's own under its id. */
function copiesOf(records: Iterable<[holderId: string, ownerId: string | null, traitId: string, values: Record<string, number>]>): ModifierLedger {
  const ledger: ModifierLedger = {};
  for (const [holderId, ownerId, traitId, values] of records) {
    // A trait copy's start time is not kept: it holds while its trait does.
    (ledger[holderId] ??= []).push({
      // eslint-disable-next-line i18next/no-literal-string -- a copy id, code
      copyId: `trait:${keyOf(holderId, { ownerId, traitId })}`, origin: { kind: 'trait', ownerId, traitId }, startedAt: 0, values: { ...values },
    });
  }
  return ledger;
}

/** A `SavedAppliedValues` map as live state's records. */
function liveFromSaved(saved: SavedAppliedValues | undefined): AppliedTraitValues {
  const live: AppliedTraitValues = { ...saved?.global };
  for (const [owner, records] of Object.entries(saved?.owners ?? {})) {
    for (const [rest, values] of Object.entries(records)) live[recordKey(owner, rest)] = values;
  }
  return live;
}

/** A `SavedAppliedValues` map as trait copies. */
export const savedRecordCopies = (saved: SavedAppliedValues | undefined): ModifierLedger => copiesOf(liveRecords(liveFromSaved(saved)));

/** The ledger's trait copies as live state's records. */
export function appliedValuesOf(ledger: ModifierLedger | undefined): AppliedTraitValues {
  const out: AppliedTraitValues = {};
  for (const [holderId, copies] of Object.entries(ledger ?? {})) {
    for (const copy of copies) if (isTraitCopy(copy)) out[keyOf(holderId, copy.origin)] = { ...copy.values };
  }
  return out;
}

/** The ledger without the trait copies `drop` accepts, every one by default; absent once nothing is left. */
export function withoutTraitCopies(
  ledger: ModifierLedger | undefined, drop: (origin: TraitOrigin) => boolean = () => true,
): ModifierLedger | undefined {
  if (!ledger) return undefined;
  const out: ModifierLedger = {};
  for (const [holderId, copies] of Object.entries(ledger)) {
    const kept = copies.filter((copy) => !isTraitCopy(copy) || !drop(copy.origin));
    if (kept.length) out[holderId] = kept;
  }
  return Object.keys(out).length ? out : undefined;
}

/** `ledger`'s other copies with live `applied` as its trait copies; absent once the ledger holds nothing. */
export function withTraitCopies(ledger: ModifierLedger | undefined, applied: AppliedTraitValues): ModifierLedger | undefined {
  const out: ModifierLedger = { ...withoutTraitCopies(ledger) };
  for (const [holderId, copies] of Object.entries(copiesOf(liveRecords(applied)))) out[holderId] = [...(out[holderId] ?? []), ...copies];
  return Object.keys(out).length ? out : undefined;
}

/** Live records as the holder, owner and trait each one is of. */
function* liveRecords(applied: AppliedTraitValues): Generator<[string, string | null, string, Record<string, number>]> {
  for (const [key, values] of Object.entries(applied)) {
    const [ownerId, traitId] = recordKeyTrait(key);
    const own = ownerId !== null && key === ownStatsRecordKey(ownerId, traitId);
    yield [own ? ownerId : GLOBAL_STATS_HOLDER, ownerId, traitId, values];
  }
}
