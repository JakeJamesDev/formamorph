import { useTranslation } from 'react-i18next';
import { useEditingDraft } from '@/lib/useEditingDraft';
import { useStatEditorWorld } from '@/lib/useStatEditorWorld';
import { Label } from '@/components/ui/label';
import PlaceholderField, { PlaceholderNameField } from '@/components/prompt/PlaceholderField';
import { ListDetailFirstRow } from '@/components/ui/list-detail';
import { fieldFrame } from '@/lib/historyField';
import { GroupAiHeadingField } from '@/components/editor/GroupAiHeadingField';
import { Hint } from '@/components/ui/typography';
import type { StatGroup } from '@/types';

/** Right-panel editor for a stat group: a name and a description. The player's stats and each entity's own use
 *  the same panel; `write` says where the edit lands. A group sets no modes, pick counts or gates. The Blueprints
 *  group keeps its name and shows nothing else. */
const StatGroupManager = ({ group, write }: { group: StatGroup; write: (group: StatGroup) => void }) => {
  const { t } = useTranslation('editor');
  const { placeholders } = useStatEditorWorld();
  const { draft: editingGroup, setField } = useEditingDraft(group, write);

  if (!editingGroup) return null;
  const blueprints = editingGroup.system === 'blueprints';

  const nameRow = (
    <ListDetailFirstRow>
      {/* eslint-disable-next-line i18next/no-literal-string -- history field path, not text */}
      <div className="space-y-2" {...fieldFrame('name')}>
        <Label>{t(($) => $.editor.statGroupManager.groupName)}</Label>
        <PlaceholderNameField
          value={editingGroup.name || ''}
          // eslint-disable-next-line i18next/no-literal-string -- the group's field key, not text
          onChange={(v) => setField('name', v)}
          placeholders={placeholders}
          ariaLabel={t(($) => $.editor.statGroupManager.groupName)}
          readOnly={blueprints}
        />
      </div>
    </ListDetailFirstRow>
  );

  // Blueprints never reaches the AI, so only its name shows.
  if (blueprints) {
    return (
      <div className="space-y-4">
        {nameRow}
        <Hint>{t(($) => $.editor.statGroupManager.blueprintsHint)}</Hint>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {nameRow}
      <PlaceholderField
        label={t(($) => $.editor.statGroupManager.aiFacingDescription)}
        historyField="aiDescription"
        value={editingGroup.aiDescription || ''}
        onChange={(v) => setField('aiDescription', v)}
        placeholders={placeholders}
        resizable
      />
      <GroupAiHeadingField group={editingGroup} members="stats" onChange={(v) => setField('aiVisible', v)} />
    </div>
  );
};

export default StatGroupManager;
