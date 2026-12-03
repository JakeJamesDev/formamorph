import { HostRuleRows, useItemRuleHost } from '@/components/editor/ImageRuleCog';
import type { Item } from '@/types';

/** The ⓘ body beside Equip Requirements. */
export const EQUIP_REQUIREMENTS_INFO = `Lets its owner equip this item while any requirement is met

- An equipped item unequips once none is met
- A condition with no owner checks the item's owner
- The item's own effects never count`;

/** The item's equip Requirement Rows. A Condition with no owner reads the Item Instance's owner (Q67). */
export const ItemRequirementsField = ({ item, apply }: { item: Item; apply: (patch: Partial<Item>) => void }) => {
  const host = useItemRuleHost(item.id);
  return (
    <div className="space-y-2">
      <HostRuleRows
        host={host}
        label="Equip Requirements"
        info={EQUIP_REQUIREMENTS_INFO}
        emptyLabel="Always equippable"
        rows={item.equipRequires}
        onChange={(equipRequires) => apply({ equipRequires })}
      />
    </div>
  );
};
