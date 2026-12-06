import { useTranslation } from 'react-i18next';
import { useEditingDraft } from '@/lib/useEditingDraft';
import { useGameDataActions } from '@/contexts/GameDataContext';
import { Label } from '@/components/ui/label';
import type { PlaceholderGroup } from '@/types';
import { ListDetailFirstRow } from '@/components/ui/list-detail';
import { WorldInput } from '@/components/editor/WorldField';
import { fieldFrame } from '@/lib/historyField';
import { Hint } from '@/components/ui/typography';
import GroupFooterActions, { type GroupFooterProps } from './GroupFooterActions';

/** Right-panel editor for a placeholder folder: just a name. Folders are editor-only and take no chips, so
 *  the name is a plain input rather than a chip field. The Blueprints group keeps its name and has no footer
 *  actions. A folder has no duplicate: its copy would need every placeholder inside re-minted. */
const PlaceholderGroupManager = ({ group, onDelete }: { group: PlaceholderGroup } & Pick<GroupFooterProps, 'onDelete'>) => {
  const { t } = useTranslation('editor');
  const { updatePlaceholderGroup } = useGameDataActions();
  const { draft: editingGroup, setField } = useEditingDraft(group, updatePlaceholderGroup);

  if (!editingGroup) return null;
  const blueprints = editingGroup.system === 'blueprints';

  return (
    <div className="space-y-4">
      <ListDetailFirstRow>
        {/* eslint-disable-next-line i18next/no-literal-string -- history field path, not text */}
        <div className="space-y-2" {...fieldFrame('name')}>
          <Label htmlFor={`group-name-${editingGroup.id}`}>{t(($) => $.editor.placeholderGroupManager.groupName)}</Label>
          <WorldInput
            id={`group-name-${editingGroup.id}`}
            value={editingGroup.name || ''}
            // eslint-disable-next-line i18next/no-literal-string -- draft field key, not text
            onChange={(e) => setField('name', e.target.value)}
            disabled={blueprints}
          />
        </div>
      </ListDetailFirstRow>
      <Hint>
        {blueprints
          ? t(($) => $.editor.placeholderGroupManager.holdsBlueprints)
          : t(($) => $.editor.placeholderGroupManager.organizesShared)}
      </Hint>
      {!blueprints && <GroupFooterActions onDelete={onDelete} />}
    </div>
  );
};

export default PlaceholderGroupManager;
