import { useTranslation } from 'react-i18next';
import { HostRuleRequirements, useItemRuleHost } from '@/components/editor/ImageRuleCog';
import { i18n } from '@/i18n/instance';
import type { Item } from '@/types';

/** The ⓘ body beside Equip Requirements. */
// eslint-disable-next-line react-refresh/only-export-components -- the ⓘ copy stays beside its field; a reload costs nothing here
export const equipRequirementsInfo = (): string => i18n.t(($) => $.editor.itemRequirementsField.equipRequirementsInfo);

/** The item's equip Requirements. A Condition with no owner reads the Item Instance's owner (Q67). */
export const ItemRequirementsField = ({ item, apply }: { item: Item; apply: (patch: Partial<Item>) => void }) => {
  const { t } = useTranslation('editor');
  const host = useItemRuleHost(item.id);
  return (
    <div className="space-y-2">
      <HostRuleRequirements
        host={host}
        label={t(($) => $.editor.itemRequirementsField.equipRequirements)}
        info={equipRequirementsInfo()}
        emptyLabel={t(($) => $.editor.itemRequirementsField.alwaysEquippable)}
        requirements={item.equipRequires}
        onChange={(equipRequires) => apply({ equipRequires })}
      />
    </div>
  );
};
