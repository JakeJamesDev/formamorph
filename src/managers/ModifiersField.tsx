import { useTranslation } from 'react-i18next';
import { Hint } from '@/components/ui/typography';
import type { ModifierRow } from '@/types';
import { AddModifierMenu } from './AddModifierMenu';
import { ModifierSentence, blankModifierRow, type StatTokenOverride } from './ModifierSentence';
import { useModifierWorld } from './modifierWorld';

/** A trait's or an Effect's rows as sentences with no When or duration, since they last as long as their source;
 *  "Add a modifier…" ends the list. */
export function ModifiersField<T extends ModifierRow>({ rows, onChange, kinds, statToken, traitOwnerId, onOpenEffects, onOpenSkills }: {
  rows: readonly T[];
  onChange: (rows: T[]) => void;
  /** The kinds the Add menu offers. */
  kinds: readonly T['kind'][];
  /** A trait host's stat token, which routes a row to the owner's stats or the global ones. */
  statToken?: StatTokenOverride<T>;
  /** Limits trait rows to that owner's tree. */
  traitOwnerId?: string;
  /** Opens the World Editor's Effects tab; absent, the Add menu names it without a link. */
  onOpenEffects?: () => void;
  /** Opens the World Editor's Skills tab; absent, the Add menu names it without a link. */
  onOpenSkills?: () => void;
}) {
  const { t } = useTranslation('editor');
  const { effects } = useModifierWorld();
  const replace = (id: string, next: T | null) => onChange(rows.flatMap((row) => (row.id === id ? (next ? [next] : []) : [row])));

  return (
    <div className="space-y-1">
      {!rows.length && <Hint>{t(($) => $.editor.modifiersField.noModifiersYet)}</Hint>}
      {rows.length > 0 && (
        <div className="space-y-0.5">
          {rows.map((row) => (
            <ModifierSentence<T>
              key={row.id} row={row} once={false} statToken={statToken} traitOwnerId={traitOwnerId}
              onChange={(next) => replace(row.id, next)} onRemove={() => replace(row.id, null)}
            />
          ))}
        </div>
      )}
      <AddModifierMenu
        kinds={kinds}
        onOpenEffects={onOpenEffects}
        onOpenSkills={onOpenSkills}
        hasBody={() => rows.some((row) => row.kind === 'body')}
        onAdd={(kind) => onChange([...rows, blankModifierRow(kind, effects[0]?.id ?? '') as T])}
      />
    </div>
  );
}
