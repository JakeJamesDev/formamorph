import { useTranslation } from 'react-i18next';
import { useEditingDraft } from '@/lib/useEditingDraft';
import { useGameDataActions } from '@/contexts/GameDataContext';
import { Label } from '@/components/ui/label';
import type { EntityGroup } from '@/types';
import { ListDetailFirstRow } from '@/components/ui/list-detail';
import { WorldInput } from '@/components/editor/WorldField';
import { fieldFrame } from '@/lib/historyField';
import { Hint } from '@/components/ui/typography';
import GroupFooterActions, { type GroupFooterProps } from './GroupFooterActions';

const nameField: keyof EntityGroup = 'name';

/** Right-panel editor for an entity group: just a name — groups are editor-only folders with no AI fields. */
const EntityGroupManager = ({ group, onDelete, onDuplicate }: { group: EntityGroup } & Required<GroupFooterProps>) => {
  const { t } = useTranslation('editor');
  const { updateEntityGroup } = useGameDataActions();
  const { draft: editingGroup, setField } = useEditingDraft(group, updateEntityGroup);

  if (!editingGroup) return null;

  return (
    <div className="space-y-4">
      <ListDetailFirstRow>
        <div className="space-y-2" {...fieldFrame(nameField)}>
          <Label>{t(($) => $.editor.entityGroupManager.groupName)}</Label>
          <WorldInput value={editingGroup.name || ''} onChange={(e) => setField(nameField, e.target.value)} />
        </div>
      </ListDetailFirstRow>
      <Hint>{t(($) => $.editor.entityGroupManager.editorOnlyHint)}</Hint>
      <GroupFooterActions onDelete={onDelete} onDuplicate={onDuplicate} />
    </div>
  );
};

export default EntityGroupManager;
