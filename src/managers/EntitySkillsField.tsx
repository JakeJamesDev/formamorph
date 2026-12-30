import { useMemo } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { SelectOptions } from '@/components/SelectOptions';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { QuietTrashButton } from '@/components/ui/quiet-trash-button';
import { Select, SelectContent, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Hint } from '@/components/ui/typography';
import { useAuthoredWorld, useDerivedWorld } from '@/contexts/authoredWorldStore';
import { fieldFrame } from '@/lib/historyField';
import { labelPlaceholders } from '@/lib/placementLetters';
import { skillsInTabOrder } from '@/lib/skillGroupTree';
import { skillIdsField } from '@/lib/skills';
import type { Entity } from '@/types';

/** An entity's own Skills: one row per Skill with its remove button, and a select that adds one it doesn't have. A
 *  row whose Skill the world lacks shows as unknown, so it can be removed. */
export function EntitySkillsField({ entity, onChange, onOpenSkills }: {
  entity: Entity;
  onChange: (entity: Entity) => void;
  /** Opens the World Editor's Skills tab; absent, the line for a world with no Skills names it without a link. */
  onOpenSkills?: () => void;
}) {
  const { t } = useTranslation('editor');
  const skills = useAuthoredWorld('skills');
  const skillGroups = useAuthoredWorld('skillGroups');
  const placeholders = useDerivedWorld('allPlaceholders');
  const placeholderOwners = useDerivedWorld('placeholderOwners');
  const placementLetters = useDerivedWorld('placementLetters');
  const options = useMemo(() => skillsInTabOrder(skillGroups, skills).map((skill) => ({
    value: skill.id,
    label: labelPlaceholders(skill.name, placeholders, { letters: placementLetters, owners: placeholderOwners }) || t(($) => $.editor.skillManager.unnamedSkill),
  })), [skillGroups, skills, placeholders, placementLetters, placeholderOwners, t]);
  const nameOf = useMemo(() => new Map(options.map((option) => [option.value, option.label])), [options]);
  const held = entity.skills ?? [];
  const addable = options.filter((option) => !held.includes(option.value));
  const write = (ids: string[]) => {
    const { skills: _old, ...rest } = entity;
    onChange({ ...rest, ...skillIdsField(ids) });
  };

  return (
    // eslint-disable-next-line i18next/no-literal-string -- history field path, not text
    <div className="space-y-2" {...fieldFrame('skills')}>
      <Label>{t(($) => $.editor.entitySkillsField.skills)}</Label>
      <Hint>{t(($) => $.editor.entitySkillsField.hint)}</Hint>
      {held.length > 0 && (
        <ul className="space-y-0.5">
          {held.map((id) => {
            const name = nameOf.get(id) ?? t(($) => $.editor.entitySkillsField.unknownSkill);
            return (
              // eslint-disable-next-line i18next/no-literal-string -- history field path, not text
              <li key={id} className="flex h-8 items-center justify-between gap-2" {...fieldFrame('skills', id)}>
                <span className={nameOf.has(id) ? 'min-w-0 truncate' : 'min-w-0 truncate text-destructive'}>{name}</span>
                <QuietTrashButton label={t(($) => $.editor.entitySkillsField.removeSkill, { name })} onClick={() => write(held.filter((other) => other !== id))} />
              </li>
            );
          })}
        </ul>
      )}
      {options.length ? (
        <Select value="" onValueChange={(id) => { if (nameOf.has(id)) write([...held, id]); }} disabled={!addable.length}>
          <SelectTrigger className="w-auto gap-1" aria-label={t(($) => $.editor.entitySkillsField.addSkillLabel)}>
            <SelectValue placeholder={t(($) => $.editor.entitySkillsField.addSkillPlaceholder)} />
          </SelectTrigger>
          <SelectContent><SelectOptions options={addable} /></SelectContent>
        </Select>
      ) : (
        <Hint>
          <Trans
            t={t} i18nKey={($) => $.editor.entitySkillsField.addSkillsOnTab}
            components={{
              skills: onOpenSkills ? <Button variant="link" className="h-auto p-0 text-meta font-semibold" onClick={onOpenSkills} /> : <b />,
              b: <b />,
            }}
          />
        </Hint>
      )}
    </div>
  );
}
