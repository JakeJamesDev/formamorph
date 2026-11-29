import { useEditingDraft } from '@/lib/useEditingDraft';
import { useGameDataActions } from '@/contexts/GameDataContext';
import { Label } from '@/components/ui/label';
import type { EntityGroup } from '@/types';
import { ListDetailFirstRow } from '@/components/ui/list-detail';
import { WorldInput } from '@/components/editor/WorldField';
import { fieldFrame } from '@/lib/historyField';
import { Hint } from '@/components/ui/typography';
import GroupFooterActions, { type GroupFooterProps } from './GroupFooterActions';

/** Right-panel editor for an entity group: just a name — groups are editor-only folders with no AI fields. */
const EntityGroupManager = ({ group, onDelete, onDuplicate }: { group: EntityGroup } & Required<GroupFooterProps>) => {
  const { updateEntityGroup } = useGameDataActions();
  const { draft: editingGroup, setField } = useEditingDraft(group, updateEntityGroup);

  if (!editingGroup) return null;

  return (
    <div className="space-y-4">
      <ListDetailFirstRow>
        <div className="space-y-2" {...fieldFrame('name')}>
          <Label>Group Name</Label>
          <WorldInput value={editingGroup.name || ''} onChange={(e) => setField('name', e.target.value)} />
        </div>
      </ListDetailFirstRow>
      <Hint>Organizes entities in the editor only. The AI never sees groups.</Hint>
      <GroupFooterActions onDelete={onDelete} onDuplicate={onDuplicate} />
    </div>
  );
};

export default EntityGroupManager;
