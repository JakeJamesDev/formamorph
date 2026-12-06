import { useTranslation } from 'react-i18next';
import { useEditingDraft } from '@/lib/useEditingDraft';
import { useGameDataActions } from '@/contexts/GameDataContext';
import { Label } from '@/components/ui/label';
import type { ItemGroup } from '@/types';
import { ListDetailFirstRow } from '@/components/ui/list-detail';
import { WorldInput } from '@/components/editor/WorldField';
import { fieldFrame } from '@/lib/historyField';
import { Hint } from '@/components/ui/typography';
import GroupFooterActions, { type GroupFooterProps } from './GroupFooterActions';

/** Right-panel editor for an item group: a name only. */
const ItemGroupManager = ({ group, onDelete, onDuplicate }: { group: ItemGroup } & Required<GroupFooterProps>) => {
  const { t } = useTranslation('editor');
  const { updateItemGroup } = useGameDataActions();
  const { draft: editingGroup, setField } = useEditingDraft(group, updateItemGroup);

  if (!editingGroup) return null;

  return (
    <div className="space-y-4">
      <ListDetailFirstRow>
        {/* eslint-disable-next-line i18next/no-literal-string -- history field path, not text */}
        <div className="space-y-2" {...fieldFrame('name')}>
          <Label>{t(($) => $.editor.itemGroupManager.groupName)}</Label>
          {/* eslint-disable-next-line i18next/no-literal-string -- an ItemGroup field key, not text */}
          <WorldInput value={editingGroup.name || ''} onChange={(e) => setField('name', e.target.value)} />
        </div>
      </ListDetailFirstRow>
      <Hint>{t(($) => $.editor.itemGroupManager.organizesHint)}</Hint>
      <GroupFooterActions onDelete={onDelete} onDuplicate={onDuplicate} />
    </div>
  );
};

export default ItemGroupManager;
