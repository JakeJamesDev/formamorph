import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { i18n } from '@/i18n/instance';
import { Button } from '@/components/ui/button';
import { HelpButton } from '@/components/HelpButton';
import { Label } from '@/components/ui/label';
import { Hint } from '@/components/ui/typography';
import { Select, SelectContent, SelectTrigger, SelectValue } from '@/components/ui/select';
import { SelectOptions } from '@/components/SelectOptions';
import { Tip } from '@/components/ui/tooltip';
import { PlaceholderNameField } from '@/components/prompt/PlaceholderField';
import type { ChipFocusHandle } from '@/components/prompt/ChipInput';
import { fieldFrame } from '@/lib/historyField';
import { personaTargetLabel, unknownTargetLabel, YOU_TARGET, playsOnlyWhenPicked } from '@/lib/entityRelationships';
import type { Entity, EntityRelationship, Placeholder } from '@/types';

const PERSONA_ROW = { value: YOU_TARGET, get label() { return personaTargetLabel(); }, get role() { return i18n.t(($) => $.editor.entityRelationshipsField.personaRole); } };
const UNKNOWN_ROW = { value: '', get label() { return unknownTargetLabel(); }, get role() { return i18n.t(($) => $.editor.entityRelationshipsField.unknownRole); } };

/** The Relationships list of an entity's Profile tab: one row per target with its role label and **Remove**,
 *  and a select that adds a target the entity doesn't use yet, Persona first. The Persona row isn't offered to
 *  an entity that plays only when picked. A row whose target the world lacks shows as an unknown entity, so it
 *  can be removed. */
export default function EntityRelationshipsField({ entity, entities, labelOf, onChange, placeholders }: {
  entity: Entity;
  /** The world's entities, in the order the select lists them. */
  entities: Entity[];
  labelOf: (entity: Entity) => string;
  /** The placeholders a label can take; the menu offers the entity's own. */
  placeholders: Placeholder[];
  onChange: (relationships: EntityRelationship[]) => void;
}) {
  const { t } = useTranslation('editor');
  const relationships = useMemo(() => entity.relationships ?? [], [entity.relationships]);
  // Every target the owner can hold, Persona first, each with its row's input name.
  const targets = useMemo(() => [
    ...(playsOnlyWhenPicked(entity) ? [] : [PERSONA_ROW]),
    ...entities.filter((e) => e.id !== entity.id).map((e) => ({ value: e.id, label: labelOf(e), role: t(($) => $.editor.entityRelationshipsField.roleOf, { target: labelOf(e) }) })),
  ], [entities, entity, labelOf, t]);
  const targetOf = useMemo(() => new Map(targets.map((t) => [t.value, t])), [targets]);
  // A stored row the select can't offer still shows, so the author can remove it.
  const rowOf = (targetId: string) => targetOf.get(targetId) ?? (targetId === YOU_TARGET ? PERSONA_ROW : UNKNOWN_ROW);
  const addable = useMemo(() => {
    const used = new Set(relationships.map((r) => r.targetId));
    return targets.filter((t) => !used.has(t.value));
  }, [targets, relationships]);
  // The row just added takes focus, so the author types its label next.
  const [added, setAdded] = useState<string | null>(null);
  const addedRef = useRef<ChipFocusHandle>(null);
  const focusNewRow = useRef(false);

  const setLabel = (targetId: string, label: string) =>
    onChange(relationships.map((r) => (r.targetId === targetId ? { ...r, label } : r)));

  return (
    // eslint-disable-next-line i18next/no-literal-string -- history field path, not text
    <div className="space-y-2" {...fieldFrame('relationships')}>
      <div className="flex items-center gap-2">
        <Label>{t(($) => $.editor.entityRelationshipsField.relationships)}</Label>
        <HelpButton topicId="worldEditor.relationships" className="h-6 w-6" />
      </div>
      <Hint>{t(($) => $.editor.entityRelationshipsField.hint)}</Hint>
      {relationships.map(({ targetId, label }) => {
        const target = rowOf(targetId);
        return (
          // eslint-disable-next-line i18next/no-literal-string -- history field path, not text
          <div key={targetId} className="flex items-center gap-2" {...fieldFrame('relationships', targetId, 'label')}>
            <span className="w-1/3 min-w-0 shrink-0 truncate font-medium">{target.label}</span>
            <div className="min-w-0 flex-1">
              <PlaceholderNameField
                focusRef={targetId === added ? addedRef : undefined}
                ariaLabel={target.role}
                value={label}
                onChange={(v) => setLabel(targetId, v)}
                placeholders={placeholders}
                ownerId={entity.id}
                placeholder={t(($) => $.editor.entityRelationshipsField.labelPlaceholder)}
              />
            </div>
            <Tip tip={t(($) => $.editor.entityRelationshipsField.removeTip)}>
              <Button variant="ghost" size="sm" className="shrink-0" onClick={() => onChange(relationships.filter((r) => r.targetId !== targetId))}>
                {t(($) => $.editor.entityRelationshipsField.remove)}
              </Button>
            </Tip>
          </div>
        );
      })}
      <Select
        value=""
        onValueChange={(targetId) => {
          if (!targetOf.has(targetId)) return;
          onChange([...relationships, { targetId, label: '' }]);
          setAdded(targetId);
          focusNewRow.current = true;
        }}
        disabled={addable.length === 0}
      >
        <SelectTrigger aria-label={t(($) => $.editor.entityRelationshipsField.addRelationshipLabel)}>
          <SelectValue placeholder={t(($) => $.editor.entityRelationshipsField.addRelationshipPlaceholder)} />
        </SelectTrigger>
        {/* A pick hands focus to the new row's label, so the select doesn't take it back on close. */}
        <SelectContent onCloseAutoFocus={(e) => { if (focusNewRow.current) { e.preventDefault(); focusNewRow.current = false; addedRef.current?.focus(); } }}>
          <SelectOptions options={addable} />
        </SelectContent>
      </Select>
    </div>
  );
}
