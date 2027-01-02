import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { i18n } from '@/i18n/instance';
import { useAuthoredWorld, useDerivedWorld } from '@/contexts/authoredWorldStore';
import { useGameDataActions } from '@/contexts/GameDataContext';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { InfoLabel } from '@/components/editor/InfoLabel';
import { PanelTabContent, PanelTabs } from '@/components/ui/panel-tabs';
import { Hint } from '@/components/ui/typography';
import { WorldInput, WorldTextarea } from '@/components/editor/WorldField';
import { focusOn } from '@/lib/formaquestion/helpFocus';
import { useCodeUseReveal } from '@/lib/codeUseReveal';
import { KeywordChips } from '@/components/KeywordChips';
import { HintInfo, OptionSwitcher } from '@/components/SettingsRows';
import { stackFields, withTags } from '@/lib/effects';
import { useEditorMode } from '@/lib/editorMode';
import { wholeCount } from '@/lib/items';
import { fieldFrame } from '@/lib/historyField';
import { labelPlaceholders } from '@/lib/placementLetters';
import { statCodeName } from '@/lib/statCodeNames';
import { useRenameField } from '@/lib/useCodeRename';
import { effectPanelTabsFor, effectTabForField, type EffectPanelTab } from '@/views/effectPanelTabs';
import type { Effect, EffectRow, EffectStackMode, FocusFieldHint } from '@/types';
import { DurationField } from './ItemEffectsFields';
import { EffectScripts } from './EffectScripts';
import { ModifiersField } from './ModifiersField';

/** The ⓘ body beside Tags. */
// eslint-disable-next-line react-refresh/only-export-components -- the ⓘ copy stays beside its fields; a reload costs nothing here
export const effectTagsInfo = (): string => i18n.t(($) => $.editor.effectManager.tagsInfo);

/** The ⓘ body beside Tell the AI. */
// eslint-disable-next-line react-refresh/only-export-components -- the ⓘ copy stays beside its fields; a reload costs nothing here
export const effectTellAiInfo = (): string => i18n.t(($) => $.editor.effectManager.tellAiInfo);

/** The ⓘ body beside Duration. */
// eslint-disable-next-line react-refresh/only-export-components -- the ⓘ copy stays beside its fields; a reload costs nothing here
export const effectDurationInfo = (): string => i18n.t(($) => $.editor.effectManager.durationInfo);

/** The ⓘ body beside Max Copies. */
// eslint-disable-next-line react-refresh/only-export-components -- the ⓘ copy stays beside its fields; a reload costs nothing here
export const effectMaxCopiesInfo = (): string => i18n.t(($) => $.editor.effectManager.maxCopiesInfo);

/** The ⓘ body beside Separate by Source. */
// eslint-disable-next-line react-refresh/only-export-components -- the ⓘ copy stays beside its fields; a reload costs nothing here
export const effectPerSourceInfo = (): string => i18n.t(($) => $.editor.effectManager.perSourceInfo);

const STACK_MODES: readonly { value: EffectStackMode; readonly label: string; readonly hint: string }[] = [
  {
    value: 'refresh',
    get label() { return i18n.t(($) => $.editor.effectManager.stackModes.refresh); },
    get hint() { return i18n.t(($) => $.editor.effectManager.stackModes.refreshHint); },
  },
  {
    value: 'extend',
    get label() { return i18n.t(($) => $.editor.effectManager.stackModes.extend); },
    get hint() { return i18n.t(($) => $.editor.effectManager.stackModes.extendHint); },
  },
  {
    value: 'stack',
    get label() { return i18n.t(($) => $.editor.effectManager.stackModes.stack); },
    get hint() { return i18n.t(($) => $.editor.effectManager.stackModes.stackHint); },
  },
];

/** Apply Effect rows stay out, so no Effect applies another in a loop. */
const rowKinds: readonly EffectRow['kind'][] = ['stat', 'trait', 'body', 'skill'];

// eslint-disable-next-line react-refresh/only-export-components -- the ⓘ copy stays beside its fields; a reload costs nothing here
export const effectModifiersInfo = (): string => i18n.t(($) => $.editor.effectManager.modifiersInfo);

/**
 * Right-panel editor for one Effect: Profile, Modifiers and, in Advanced mode, Scripts. The panel remounts per
 * Effect, so the tab arrives as a prop.
 */
const EffectManager = ({ effect, tab, onTabChange, onOpenSkills, focusField }: {
  effect: Effect;
  tab: EffectPanelTab;
  onTabChange: (tab: EffectPanelTab) => void;
  /** Opens the World Editor's Skills tab. */
  onOpenSkills?: () => void;
  /** The search target the find bar just navigated to; its field's tab opens. */
  focusField?: FocusFieldHint | null;
}) => {
  const { t } = useTranslation('editor');
  const effects = useAuthoredWorld('effects');
  const placeholders = useDerivedWorld('allPlaceholders');
  const { updateEffect: onChange } = useGameDataActions();
  const { advanced } = useEditorMode();

  // Before the reveal, which is a timer behind this render: the field it looks for has to be mounting by then.
  useEffect(() => {
    const owning = focusField ? effectTabForField(focusField.fieldKey) : null;
    if (owning) onTabChange(owning);
  }, [focusField, onTabChange]);

  // A Find All Uses row bound for one of this Effect's scripts shows it on the Scripts tab.
  const reveal = useCodeUseReveal(effect.id, null, 'effect');
  useEffect(() => {
    if (reveal) onTabChange('scripts');
  }, [reveal, onTabChange]);

  const rename = useRenameField({
    root: 'effects', value: effect.name, siblings: effects, ownId: effect.id, codeNameOf: (name) => statCodeName(name, placeholders),
  });
  const title = labelPlaceholders(effect.name, placeholders) || t(($) => $.editor.effectManager.unnamedEffect);
  const id = (field: string) => `effect-${field}-${effect.id}`;
  const stackMode: EffectStackMode = effect.stackMode ?? 'refresh';
  const writeStack = (mode: EffectStackMode, maxCopies: number | undefined) => {
    const { stackMode: _mode, maxCopies: _max, ...rest } = effect;
    onChange({ ...rest, ...stackFields(mode, maxCopies) });
  };

  return (
    <PanelTabs
      tabs={effectPanelTabsFor(advanced)}
      value={tab}
      onValueChange={onTabChange}
      stripLabel={t(($) => $.editor.effectManager.fieldsStrip)}
      surfaceTabs="worldEditorEffect"
      focus={focusOn('effect', effect, placeholders)}
    >
      <PanelTabContent value="profile">
        <div className="grid gap-5">
          {/* eslint-disable-next-line i18next/no-literal-string -- history field path, not text */}
          <div className="space-y-2" {...fieldFrame('name')}>
            <Label htmlFor={id('name')}>{t(($) => $.editor.effectManager.name)}</Label>
            <WorldInput
              id={id('name')} className="h-8 w-60" value={effect.name} onChange={(e) => onChange({ ...effect, name: e.target.value })}
              onFocus={rename.onFocus} onBlur={rename.onBlur} onKeyDown={(e) => { if (e.key === 'Enter') rename.onSubmit(); }}
            />
          </div>
          {/* eslint-disable-next-line i18next/no-literal-string -- history field path, not text */}
          <div className="space-y-2" {...fieldFrame('description')}>
            <Label htmlFor={id('description')}>{t(($) => $.editor.effectManager.description)}</Label>
            <WorldTextarea id={id('description')} rows={2} value={effect.description} onChange={(e) => onChange({ ...effect, description: e.target.value })} />
          </div>
          {/* eslint-disable-next-line i18next/no-literal-string -- history field path, not text */}
          <div className="space-y-2" {...fieldFrame('tags')}>
            <InfoLabel field={t(($) => $.editor.effectManager.tags)} info={effectTagsInfo()} />
            <KeywordChips
              keywords={effect.tags ?? []}
              placeholder={t(($) => $.editor.effectManager.tagsPlaceholder)}
              addPlaceholder={t(($) => $.editor.effectManager.addTag)}
              onChange={(tags) => {
                const { tags: _old, ...rest } = effect;
                onChange({ ...rest, ...withTags(tags) });
              }}
            />
          </div>
          <div className="space-y-2">
            {/* eslint-disable-next-line i18next/no-literal-string -- history field path, not text */}
            <label className="flex w-fit cursor-pointer items-center space-x-2" {...fieldFrame('hidden')}>
              <Checkbox
                checked={effect.hidden === true}
                onCheckedChange={(checked) => {
                  const { hidden: _was, ...rest } = effect;
                  onChange(checked === true ? { ...rest, hidden: true } : rest);
                }}
              />
              <span>{t(($) => $.editor.effectManager.hidden)}</span>
            </label>
            <Hint>{t(($) => $.editor.effectManager.hiddenHint)}</Hint>
          </div>
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <label className="flex w-fit cursor-pointer items-center space-x-2" {...fieldFrame('tellNarrator')}>
                <Checkbox
                  checked={effect.tellNarrator !== false}
                  onCheckedChange={(checked) => {
                    const { tellNarrator: _was, ...rest } = effect;
                    onChange(checked === true ? rest : { ...rest, tellNarrator: false });
                  }}
                />
                <span>{t(($) => $.editor.effectManager.tellAi)}</span>
              </label>
              <HintInfo field={t(($) => $.editor.effectManager.tellAi)}>{effectTellAiInfo()}</HintInfo>
            </div>
          </div>
          <div className="space-y-2">
            <InfoLabel field={t(($) => $.editor.effectManager.duration)} info={effectDurationInfo()} />
            <div className="flex flex-wrap items-center gap-2">
              {/* eslint-disable-next-line i18next/no-literal-string -- history field path, not text */}
              <DurationField value={effect.duration} frame={fieldFrame('duration')} onChange={(next) => next && onChange({ ...effect, duration: next })} />
            </div>
          </div>
          <div className="space-y-2" {...fieldFrame('stackMode')}>
            <Label>{t(($) => $.editor.effectManager.whenAppliedAgain)}</Label>
            <OptionSwitcher
              ariaLabel={t(($) => $.editor.effectManager.whenAppliedAgain)} value={stackMode} options={STACK_MODES}
              onChange={(next) => writeStack(next, effect.maxCopies)}
            />
            {/* Hints stacked in one cell so switching modes doesn't move the fields below. */}
            <div className="grid">
              {STACK_MODES.map((mode) => (
                <Hint key={mode.value} className={`col-start-1 row-start-1${mode.value === stackMode ? '' : ' invisible'}`}>{mode.hint}</Hint>
              ))}
            </div>
          </div>
          {/* Hidden outside Stack, and still holding its space. */}
          <div className={`space-y-2${stackMode === 'stack' ? '' : ' invisible'}`} data-testid="effect-max-copies" {...fieldFrame('maxCopies')}>
            <InfoLabel htmlFor={id('max-copies')} field={t(($) => $.editor.effectManager.maxCopies)} info={effectMaxCopiesInfo()} />
            <WorldInput
              id={id('max-copies')} type="number" min={1} className="h-8 w-32" placeholder={t(($) => $.editor.effectManager.noLimit)} value={effect.maxCopies ?? ''}
              onChange={(e) => {
                const typed = wholeCount(e.target.value);
                writeStack('stack', typed === undefined ? undefined : Math.max(1, typed));
              }}
            />
          </div>
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <label className="flex w-fit cursor-pointer items-center space-x-2" {...fieldFrame('perSource')}>
                <Checkbox
                  checked={effect.perSource === true}
                  onCheckedChange={(checked) => {
                    const { perSource: _was, ...rest } = effect;
                    onChange(checked === true ? { ...rest, perSource: true } : rest);
                  }}
                />
                <span>{t(($) => $.editor.effectManager.separateBySource)}</span>
              </label>
              <HintInfo field={t(($) => $.editor.effectManager.separateBySource)}>{effectPerSourceInfo()}</HintInfo>
            </div>
          </div>
        </div>
      </PanelTabContent>

      <PanelTabContent value="changes">
        <div className="space-y-2">
          <InfoLabel field={t(($) => $.editor.effectManager.modifiers)} info={effectModifiersInfo()} />
          <ModifiersField rows={effect.modifiers} kinds={rowKinds} onOpenSkills={onOpenSkills} onChange={(modifiers) => onChange({ ...effect, modifiers })} />
        </div>
      </PanelTabContent>

      {advanced && (
        <PanelTabContent value="scripts">
          <EffectScripts
            effect={effect} ownerName={title} reveal={reveal}
            onChange={(scripts) => {
              const { scripts: _old, ...rest } = effect;
              onChange(scripts?.length ? { ...rest, scripts } : rest);
            }}
          />
        </PanelTabContent>
      )}
    </PanelTabs>
  );
};

export default EffectManager;
