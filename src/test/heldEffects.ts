import { effectRows } from '@/lib/modifierBreakdown';
import { lookupOf } from '@/lib/modifierSettle';
import type { ChangeView, ModifierTime } from '@/components/game/modifiers/types';
import type { Effect, Item, ModifierLedger } from '@/types';

/** One Effects tab row in plain values: the hours left (null = Permanent or held), and each change as one string. */
export interface HeldEffect { name: string; copies: number; hoursLeft: number | null; changes: string[] }

const hoursOf = (time: ModifierTime): number | null => (time.kind === 'timed' ? time.hoursLeft : null);
const changeText = (change: ChangeView): string => {
  if (change.kind === 'trait') return `Trait ${change.traitName}`;
  if (change.kind === 'body') return `Body ${change.bodyName}`;
  if (change.kind === 'skill') return `Skill ${change.skillName}`;
  return `${change.facet === 'value' ? '' : `${change.facet} `}${change.statName} ${change.amount}`;
};

/** The Effects tab rows `holderIds` show, with each stat and trait named by its id. */
export function heldEffects(
  ledger: ModifierLedger | undefined, effects: readonly Effect[], holderIds: readonly string[], now: number, items: readonly Item[] = [],
): HeldEffect[] {
  return effectRows(ledger, holderIds, lookupOf({ effects, items }), now, {
    stat: (_holder, statId) => statId, trait: (_holder, traitId) => traitId, body: (bodyId) => bodyId, skill: (skillId) => skillId, text: (text) => text,
  }).map((row) => ({ name: row.name, copies: row.copies, hoursLeft: hoursOf(row.time), changes: row.changes.map(changeText) }));
}
