import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { i18n } from '@/i18n/instance';
import { useAuthoredWorld, useDerivedWorld, useWorldActions } from '@/contexts/authoredWorldStore';
import { HostRuleRequirements, SKILL_RULE_HOST } from '@/components/editor/ImageRuleCog';
import { InfoLabel } from '@/components/editor/InfoLabel';
import { WorldInput, WorldTextarea } from '@/components/editor/WorldField';
import { OptionSwitcher, ValueSlider } from '@/components/SettingsRows';
import { Label } from '@/components/ui/label';
import { PanelTabContent, PanelTabs } from '@/components/ui/panel-tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Hint } from '@/components/ui/typography';
import { useCodeUseReveal } from '@/lib/codeUseReveal';
import { useEditorMode } from '@/lib/editorMode';
import { focusOn } from '@/lib/formaquestion/helpFocus';
import { fieldFrame } from '@/lib/historyField';
import { labelPlaceholders } from '@/lib/placementLetters';
import { SKILL_TARGETS, SKILL_WHERES, chanceField, reachesManyTargets, skillChance, skillWhere, whereField } from '@/lib/skills';
import { statCodeName } from '@/lib/statCodeNames';
import { useRenameField } from '@/lib/useCodeRename';
import { skillPanelTabsFor, skillTabForField, type SkillPanelTab } from '@/views/skillPanelTabs';
import type { FocusFieldHint, Skill, SkillTargetKind } from '@/types';
import { AmountInput, DurationField, StatSelect } from './ItemEffectsFields';
import { SkillResultsField } from './SkillResultsField';
import { SkillScripts } from './SkillScripts';
import { skillTargetLabel, skillWhereLabel } from './skillLabels';

/* eslint-disable react-refresh/only-export-components -- the ⓘ copy stays beside its fields; a reload costs nothing here */
/** The ⓘ body beside Cost. */
export const skillCostInfo = (): string => i18n.t(($) => $.editor.skillManager.costInfo);
/** The ⓘ body beside Cooldown. */
export const skillCooldownInfo = (): string => i18n.t(($) => $.editor.skillManager.cooldownInfo);
/** The ⓘ body beside Target. */
export const skillTargetInfo = (): string => i18n.t(($) => $.editor.skillManager.targetInfo);
/** The ⓘ body beside Where. */
export const skillWhereInfo = (): string => i18n.t(($) => $.editor.skillManager.whereInfo);
/** The ⓘ body beside Success Chance. */
export const skillSuccessChanceInfo = (): string => i18n.t(($) => $.editor.skillManager.successChanceInfo);
/** The ⓘ body beside Requirements. */
export const skillRequirementsInfo = (): string => i18n.t(($) => $.editor.skillManager.requirementsInfo);
/** The ⓘ body beside Results. */
export const skillResultsInfo = (): string => i18n.t(($) => $.editor.skillManager.resultsInfo);
/* eslint-enable react-refresh/only-export-components */

const NO_REQUIREMENTS: NonNullable<Skill['requires']> = [];

/** `skill` with the optional `field` replaced by `next`, which is empty when the field reads its default. */
const withField = <K extends keyof Skill>(skill: Skill, field: K, next: Partial<Pick<Skill, K>>): Skill => {
  const { [field]: _old, ...rest } = skill;
  // TS cannot see that only an optional field leaves.
  return { ...rest, ...next } as unknown as Skill;
};

/** The Use tab: what a use costs, whom it reaches, when it's allowed and how often it hits. */
const SkillUseFields = ({ skill, onChange }: { skill: Skill; onChange: (skill: Skill) => void }) => {
  const { t } = useTranslation('editor');
  const { cost } = skill;
  const chanceId = `skill-chance-${skill.id}`;
  return (
    <div className="grid gap-5">
      <div className="space-y-2">
        <InfoLabel field={t(($) => $.editor.skillManager.cost)} info={skillCostInfo()} />
        <div className="flex flex-wrap items-center gap-2">
          <StatSelect
            statId={cost?.statId ?? ''} none={t(($) => $.editor.skillManager.free)} ariaLabel={t(($) => $.editor.skillManager.costStat)}
            // eslint-disable-next-line i18next/no-literal-string -- history field path, not text
            frame={fieldFrame('cost', 'statId')}
            onChange={(statId) => onChange(withField(skill, 'cost', statId ? { cost: { statId, amount: cost?.amount ?? 1 } } : {}))}
          />
          {cost && (
            // A cost is above 0; any other typed value stays in the field unsaved.
            <AmountInput
              // eslint-disable-next-line i18next/no-literal-string -- history field path, not text
              amount={cost.amount} frame={fieldFrame('cost', 'amount')}
              onChange={(amount) => { if (amount > 0) onChange({ ...skill, cost: { ...cost, amount } }); }}
            />
          )}
        </div>
      </div>
      <div className="space-y-2">
        <InfoLabel field={t(($) => $.editor.skillManager.cooldown)} info={skillCooldownInfo()} />
        <div className="flex flex-wrap items-center gap-2">
          <DurationField
            choices="time" inherit={t(($) => $.editor.skillManager.noCooldown)} label={t(($) => $.editor.skillManager.cooldown)}
            // eslint-disable-next-line i18next/no-literal-string -- history field path, not text
            value={skill.cooldown === undefined ? undefined : { kind: 'time', hours: skill.cooldown }} frame={fieldFrame('cooldown')}
            onChange={(next) => onChange(withField(skill, 'cooldown', next?.kind === 'time' ? { cooldown: next.hours } : {}))}
          />
        </div>
      </div>
      <div className="space-y-2">
        <InfoLabel field={t(($) => $.editor.skillManager.target)} info={skillTargetInfo()} />
        <Select value={skill.target} onValueChange={(v) => onChange({ ...skill, target: v as SkillTargetKind })}>
          {/* eslint-disable-next-line i18next/no-literal-string -- history field path, not text */}
          <SelectTrigger className="w-44" aria-label={t(($) => $.editor.skillManager.target)} {...fieldFrame('target')}><SelectValue /></SelectTrigger>
          <SelectContent>
            {SKILL_TARGETS.map((target) => <SelectItem key={target} value={target}>{skillTargetLabel(target)}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      {/* eslint-disable-next-line i18next/no-literal-string -- history field path, not text */}
      <div className="space-y-2" {...fieldFrame('where')}>
        <InfoLabel field={t(($) => $.editor.skillManager.where)} info={skillWhereInfo()} />
        <OptionSwitcher
          ariaLabel={t(($) => $.editor.skillManager.where)} value={skillWhere(skill)}
          options={SKILL_WHERES.map((value) => ({ value, label: skillWhereLabel(value) }))}
          onChange={(where) => onChange(withField(skill, 'where', whereField(where)))}
        />
      </div>
      <div className="space-y-2" {...fieldFrame('successChance')}>
        <InfoLabel htmlFor={chanceId} field={t(($) => $.editor.skillManager.successChance)} info={skillSuccessChanceInfo()} />
        <ValueSlider
          id={chanceId} ariaLabel={t(($) => $.editor.skillManager.successChance)} min={0} max={100} step={1} value={skillChance(skill)}
          format={(percent) => t(($) => $.editor.skillManager.chance, { percent })}
          onChange={(percent) => onChange(withField(skill, 'successChance', chanceField(percent)))}
        />
      </div>
      <div className="space-y-2">
        <HostRuleRequirements
          host={SKILL_RULE_HOST}
          label={t(($) => $.editor.skillManager.requirements)}
          info={skillRequirementsInfo()}
          emptyLabel={t(($) => $.editor.skillManager.alwaysUsable)}
          requirements={skill.requires ?? NO_REQUIREMENTS}
          onChange={(requires) => onChange(withField(skill, 'requires', requires.length ? { requires } : {}))}
        />
      </div>
    </div>
  );
};

/** Right-panel editor for one Skill: Profile, Use, Results and, in Advanced mode, Scripts. The panel remounts per
 *  Skill, so the tab arrives as a prop. */
const SkillManager = ({ skill, tab, onTabChange, onOpenEffects, focusField }: {
  skill: Skill;
  tab: SkillPanelTab;
  onTabChange: (tab: SkillPanelTab) => void;
  /** Opens the World Editor's Effects tab. */
  onOpenEffects?: () => void;
  /** The search target the find bar just navigated to; its field's tab opens. */
  focusField?: FocusFieldHint | null;
}) => {
  const { t } = useTranslation('editor');
  const skills = useAuthoredWorld('skills');
  const placeholders = useDerivedWorld('allPlaceholders');
  const { updateSkill: onChange } = useWorldActions();
  const { advanced } = useEditorMode();

  // Before the reveal, which is a timer behind this render: the field it looks for has to be mounting by then.
  useEffect(() => {
    const owning = focusField ? skillTabForField(focusField.fieldKey) : null;
    if (owning) onTabChange(owning);
  }, [focusField, onTabChange]);

  // A Find All Uses row bound for one of this Skill's scripts shows it on the Scripts tab.
  const reveal = useCodeUseReveal(skill.id, null, 'skill');
  useEffect(() => {
    if (reveal) onTabChange('scripts');
  }, [reveal, onTabChange]);

  const rename = useRenameField({
    root: 'skills', value: skill.name, siblings: skills, ownId: skill.id, codeNameOf: (name) => statCodeName(name, placeholders),
  });
  const title = labelPlaceholders(skill.name, placeholders) || t(($) => $.editor.skillManager.unnamedSkill);
  const id = (field: string) => `skill-${field}-${skill.id}`;

  return (
    <PanelTabs
      tabs={skillPanelTabsFor(advanced)}
      value={tab}
      onValueChange={onTabChange}
      stripLabel={t(($) => $.editor.skillManager.fieldsStrip)}
      surfaceTabs="worldEditorSkill"
      focus={focusOn('skill', skill, placeholders)}
    >
      <PanelTabContent value="profile">
        <div className="grid gap-5">
          {/* eslint-disable-next-line i18next/no-literal-string -- history field path, not text */}
          <div className="space-y-2" {...fieldFrame('name')}>
            <Label htmlFor={id('name')}>{t(($) => $.editor.skillManager.name)}</Label>
            <WorldInput
              id={id('name')} className="h-8 w-60" value={skill.name} onChange={(e) => onChange({ ...skill, name: e.target.value })}
              onFocus={rename.onFocus} onBlur={rename.onBlur} onKeyDown={(e) => { if (e.key === 'Enter') rename.onSubmit(); }}
            />
          </div>
          {/* eslint-disable-next-line i18next/no-literal-string -- history field path, not text */}
          <div className="space-y-2" {...fieldFrame('description')}>
            <Label htmlFor={id('description')}>{t(($) => $.editor.skillManager.description)}</Label>
            <Hint>{t(($) => $.editor.skillManager.descriptionHint)}</Hint>
            <WorldTextarea id={id('description')} rows={3} value={skill.description} onChange={(e) => onChange({ ...skill, description: e.target.value })} />
          </div>
          <div className="space-y-2" {...fieldFrame('aiDescription')}>
            <Label htmlFor={id('ai-description')}>{t(($) => $.editor.skillManager.aiDescription)}</Label>
            <Hint>{t(($) => $.editor.skillManager.aiDescriptionHint)}</Hint>
            <WorldTextarea
              id={id('ai-description')} rows={2} value={skill.aiDescription ?? ''}
              onChange={(e) => onChange(withField(skill, 'aiDescription', e.target.value ? { aiDescription: e.target.value } : {}))}
            />
          </div>
        </div>
      </PanelTabContent>

      <PanelTabContent value="use">
        <SkillUseFields skill={skill} onChange={onChange} />
      </PanelTabContent>

      <PanelTabContent value="results">
        <div className="space-y-2">
          <InfoLabel field={t(($) => $.editor.skillManager.results)} info={skillResultsInfo()} />
          <SkillResultsField
            rows={skill.rows} scaling={{ manyTargets: reachesManyTargets(skill.target) }} onOpenEffects={onOpenEffects}
            onChange={(rows) => onChange({ ...skill, rows })}
          />
        </div>
      </PanelTabContent>

      {advanced && (
        <PanelTabContent value="scripts">
          <SkillScripts
            skill={skill} ownerName={title} reveal={reveal}
            onChange={(scripts) => onChange(withField(skill, 'scripts', scripts?.length ? { scripts } : {}))}
          />
        </PanelTabContent>
      )}
    </PanelTabs>
  );
};

export default SkillManager;
