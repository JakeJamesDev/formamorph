import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { useGameData } from '@/contexts/GameDataContext';
import { backingStatNames, lostStatIds } from '@/lib/currencyDeletes';
import { labelPlaceholders } from '@/lib/placementLetters';
import { usedByText } from '@/lib/usedByText';
import type { Entity } from '@/types';

type Removal = (entity: Entity) => Entity;
type Pending = { entityId: string; remove: Removal; name: string; text: string };

/**
 * An entity's own stat or stat group delete. One that leaves a Currency without its stat asks first, naming the
 * Currency it makes name only; any other goes at once. The cleanup rides the entity edit.
 */
export function useOwnedStatDelete(): { ask: (entityId: string, remove: Removal, name?: string) => void; dialog: ReactNode } {
  const { stats, entities, currencies, placeholders, editEntity } = useGameData();
  const { t } = useTranslation(['editor', 'shared']);
  const [pending, setPending] = useState<Pending | null>(null);
  const ask = (entityId: string, remove: Removal, name = '') => {
    const before = entities.find((entity) => entity.id === entityId);
    if (!before) return;
    const next = entities.map((entity) => (entity === before ? remove(before) : entity));
    const gone = lostStatIds({ stats, entities }, { stats, entities: next });
    const text = usedByText({ kind: 'nameOnly', names: backingStatNames(currencies, gone, (label) => labelPlaceholders(label, placeholders)) });
    if (text) setPending({ entityId, remove, name, text });
    else editEntity(entityId, remove);
  };
  const shownName = labelPlaceholders(pending?.name ?? '', placeholders);
  const dialog = (
    <ConfirmDialog
      open={!!pending}
      onOpenChange={(open) => { if (!open) setPending(null); }}
      title={shownName
        ? t(($) => $.editor.useOwnedStatDelete.deleteNamed, { name: shownName })
        : t(($) => $.editor.useOwnedStatDelete.deleteUnnamed)}
      description={pending?.text ?? ''}
      confirmLabel={t(($) => $.shared.buttons.delete)}
      destructive
      onConfirm={() => {
        if (pending) editEntity(pending.entityId, pending.remove);
        setPending(null);
      }}
    />
  );
  return { ask, dialog };
}
