import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { i18n } from '@/i18n/instance';
import { useEditingDraft } from '@/lib/useEditingDraft';
import { useTraitStore } from '@/contexts/TraitStoreContext';
import { InfoLabel } from '@/components/editor/InfoLabel';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import PlaceholderField, { PlaceholderNameField } from '@/components/prompt/PlaceholderField';
import { updateOwnedGroup } from '@/lib/ownedTraits';
import type { TraitGroup } from '@/types';
import { ListDetailFirstRow } from '@/components/ui/list-detail';
import { Hint } from '@/components/ui/typography';
import { WorldInput } from '@/components/editor/WorldField';
import { fieldFrame } from '@/lib/historyField';
import { GroupAiHeadingField } from '@/components/editor/GroupAiHeadingField';

/** The ⓘ body beside Pick Count. */
// eslint-disable-next-line react-refresh/only-export-components -- the ⓘ copy stays beside its field; a reload costs nothing here
export const pickCountInfo = (): string => i18n.t(($) => $.editor.groupManager.pickCountInfo);

type PickPreset = 'any' | 'exactlyOne' | 'upToOne' | 'custom';

const PRESETS: Record<Exclude<PickPreset, 'custom'>, Pick<TraitGroup, 'minPicks' | 'maxPicks'>> = {
  any: { minPicks: undefined, maxPicks: undefined },
  exactlyOne: { minPicks: 1, maxPicks: 1 },
  upToOne: { minPicks: undefined, maxPicks: 1 },
};

/** The preset a group's counts match; custom when none does. */
function presetOf({ minPicks, maxPicks }: TraitGroup): PickPreset {
  const min = minPicks ?? 0;
  if (maxPicks === undefined) return min === 0 ? 'any' : 'custom';
  if (maxPicks === 1) return min === 0 ? 'upToOne' : min === 1 ? 'exactlyOne' : 'custom';
  return 'custom';
}

/** A count field's value: blank is absent, anything else a whole number of at least 0. */
const countOf = (text: string): number | undefined =>
  (text.trim() === '' ? undefined : Math.max(0, Math.round(Number(text) || 0)));

/** Right-panel editor for a trait group: name + audience-split descriptions (blank-friendly). An `ownerId`
 *  makes it that entity's group, and edits write to the entity. The Blueprints group keeps its name and shows
 *  nothing else. A link shows its original here `readOnly`,
 *  with its own lines in `detailsHeader` and `detailsFooter`. */
const GroupManager = ({ group, ownerId, readOnly = false, detailsHeader, detailsFooter }: {
  group: TraitGroup;
  ownerId?: string;
  readOnly?: boolean;
  detailsHeader?: ReactNode;
  detailsFooter?: ReactNode;
}) => {
  const { t } = useTranslation('editor');
  const { updateTraitGroup, editEntity, placeholders } = useTraitStore();
  const write = useCallback(
    (next: TraitGroup) => (ownerId ? editEntity(ownerId, (e) => updateOwnedGroup(e, next)) : updateTraitGroup(next)),
    [ownerId, editEntity, updateTraitGroup],
  );
  const { draft: editingGroup, setField: handleChange, apply } = useEditingDraft(group, write);
  const traitField = useMemo(() => ({ owned: !!ownerId }), [ownerId]);
  // Custom stays picked for this group even when its counts match a preset.
  const [customFor, setCustomFor] = useState<string | null>(null);

  if (!editingGroup) return null;
  const preset: PickPreset = customFor === editingGroup.id ? 'custom' : presetOf(editingGroup);
  const blueprints = editingGroup.system === 'blueprints';

  const nameField = (
    // eslint-disable-next-line i18next/no-literal-string -- history field path, not text
    <div className="space-y-2" {...fieldFrame('name')}>
      <Label>{t(($) => $.editor.groupManager.groupName)}</Label>
      <PlaceholderNameField
        trait={traitField}
        value={editingGroup.name || ''}
        // eslint-disable-next-line i18next/no-literal-string -- group field key, not text
        onChange={(v) => handleChange('name', v)}
        placeholders={placeholders}
        ariaLabel={t(($) => $.editor.groupManager.groupName)}
        readOnly={readOnly || blueprints}
      />
    </div>
  );

  // Blueprints is never picked or sent to the AI, so only its name shows.
  if (blueprints) {
    return (
      <div className="space-y-4">
        <ListDetailFirstRow>{nameField}</ListDetailFirstRow>
        <Hint>{t(($) => $.editor.groupManager.blueprintsHint)}</Hint>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {detailsHeader ? (
        <>
          <ListDetailFirstRow align="center">{detailsHeader}</ListDetailFirstRow>
          {nameField}
        </>
      ) : <ListDetailFirstRow>{nameField}</ListDetailFirstRow>}
      <PlaceholderField
        trait={traitField}
        label={t(($) => $.editor.groupManager.playerDescription)}
        historyField="playerDescription"
        value={editingGroup.playerDescription || ''}
        onChange={(v) => handleChange('playerDescription', v)}
        placeholders={placeholders}
        markdown
        readOnly={readOnly}
        resizable
      />
      <PlaceholderField
        trait={traitField}
        label={t(($) => $.editor.groupManager.aiDescription)}
        historyField="aiDescription"
        value={editingGroup.aiDescription || ''}
        onChange={(v) => handleChange('aiDescription', v)}
        placeholders={placeholders}
        readOnly={readOnly}
        resizable
      />
      <GroupAiHeadingField
        group={editingGroup}
        members="traits"
        onChange={(v) => handleChange('aiVisible', v)}
        disabled={readOnly}
      />
      <div className="space-y-2">
        <InfoLabel htmlFor={`pick-count-${editingGroup.id}`} field={t(($) => $.editor.groupManager.pickCount)} info={pickCountInfo()} />
        <Select
          disabled={readOnly}
          value={preset}
          onValueChange={(value) => {
            const next = value as PickPreset;
            setCustomFor(next === 'custom' ? editingGroup.id : null);
            if (next !== 'custom') apply(PRESETS[next]);
          }}
        >
          <SelectTrigger id={`pick-count-${editingGroup.id}`} {...fieldFrame('pickCount')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="any">{t(($) => $.editor.groupManager.any)}</SelectItem>
            <SelectItem value="exactlyOne">{t(($) => $.editor.groupManager.exactlyOne)}</SelectItem>
            <SelectItem value="upToOne">{t(($) => $.editor.groupManager.upToOne)}</SelectItem>
            <SelectItem value="custom">{t(($) => $.editor.groupManager.custom)}</SelectItem>
          </SelectContent>
        </Select>
        {preset === 'custom' && (
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1" {...fieldFrame('minPicks')}>
              <Label htmlFor={`pick-min-${editingGroup.id}`} className="text-meta text-muted-foreground">{t(($) => $.editor.groupManager.atLeast)}</Label>
              <WorldInput
                id={`pick-min-${editingGroup.id}`}
                type="number"
                min={0}
                step={1}
                placeholder="0"
                disabled={readOnly}
                value={editingGroup.minPicks ?? ''}
                onChange={(e) => handleChange('minPicks', countOf(e.target.value))}
              />
            </div>
            <div className="space-y-1" {...fieldFrame('maxPicks')}>
              <Label htmlFor={`pick-max-${editingGroup.id}`} className="text-meta text-muted-foreground">{t(($) => $.editor.groupManager.atMost)}</Label>
              <WorldInput
                id={`pick-max-${editingGroup.id}`}
                type="number"
                min={0}
                step={1}
                placeholder={t(($) => $.editor.groupManager.noLimit)}
                disabled={readOnly}
                value={editingGroup.maxPicks ?? ''}
                onChange={(e) => handleChange('maxPicks', countOf(e.target.value))}
              />
            </div>
          </div>
        )}
      </div>
      {detailsFooter}
    </div>
  );
};

export default GroupManager;
