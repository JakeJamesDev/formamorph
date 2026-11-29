import { useEditingDraft } from '@/lib/useEditingDraft';
import { useGameDataActions } from '@/contexts/GameDataContext';
import { Label } from '@/components/ui/label';
import type { EffectGroup } from '@/types';
import { ListDetailFirstRow } from '@/components/ui/list-detail';
import { WorldInput } from '@/components/editor/WorldField';
import { fieldFrame } from '@/lib/historyField';
import { Hint } from '@/components/ui/typography';
import GroupFooterActions, { type GroupFooterProps } from './GroupFooterActions';

/** Right-panel editor for an Effect group: a name only. */
const EffectGroupManager = ({ group, onDelete, onDuplicate }: { group: EffectGroup } & Required<GroupFooterProps>) => {
  const { updateEffectGroup } = useGameDataActions();
  const { draft: editingGroup, setField } = useEditingDraft(group, updateEffectGroup);

  if (!editingGroup) return null;

  return (
    <div className="space-y-4">
      <ListDetailFirstRow>
        <div className="space-y-2" {...fieldFrame('name')}>
          <Label>Group Name</Label>
          <WorldInput value={editingGroup.name || ''} onChange={(e) => setField('name', e.target.value)} />
        </div>
      </ListDetailFirstRow>
      <Hint>Organizes Effects in the editor only. The AI and the player never see groups.</Hint>
      <GroupFooterActions onDelete={onDelete} onDuplicate={onDuplicate} />
    </div>
  );
};

export default EffectGroupManager;
