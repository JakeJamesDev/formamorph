import { Hint } from '@/components/ui/typography';
import type { TraitRow } from '@/types';
import { AddModifierMenu } from './AddModifierMenu';
import { ModifierSentence, blankModifierRow, type StatTokenOverride } from './ModifierSentence';
import { useModifierWorld } from './modifierWorld';

/** A trait's rows as sentences with no When, since they act while the trait is on; "Add a modifier…" ends the list. */
export function TraitModifiersField({ rows, onChange, statToken, traitOwnerId, onOpenEffects }: {
  rows: readonly TraitRow[];
  onChange: (rows: TraitRow[]) => void;
  /** The host's stat token, which routes a row to the owner's stats or the global ones. */
  statToken: StatTokenOverride<TraitRow>;
  /** Limits trait rows to that owner's tree. */
  traitOwnerId?: string;
  /** Opens the World Editor's Effects tab; absent, the Add menu names it without a link. */
  onOpenEffects?: () => void;
}) {
  const { effects } = useModifierWorld();
  const replace = (id: string, next: TraitRow | null) => onChange(rows.flatMap((row) => (row.id === id ? (next ? [next] : []) : [row])));

  return (
    <div className="space-y-1">
      {!rows.length && <Hint>No modifiers yet</Hint>}
      {rows.length > 0 && (
        <div className="space-y-0.5">
          {rows.map((row) => (
            <ModifierSentence<TraitRow>
              key={row.id} row={row} once={false} statToken={statToken} traitOwnerId={traitOwnerId}
              onChange={(next) => replace(row.id, next)} onRemove={() => replace(row.id, null)}
            />
          ))}
        </div>
      )}
      <AddModifierMenu
        onOpenEffects={onOpenEffects}
        hasBody={() => rows.some((row) => row.kind === 'body')}
        onAdd={(kind) => onChange([...rows, blankModifierRow(kind, effects[0]?.id ?? '') as TraitRow])}
      />
    </div>
  );
}
