import { useEffect } from 'react';
import { useGameData } from '@/contexts/GameDataContext';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { InfoLabel } from '@/components/editor/InfoLabel';
import { PanelTabContent, PanelTabs } from '@/components/ui/panel-tabs';
import { Hint } from '@/components/ui/typography';
import { WorldInput, WorldTextarea } from '@/components/editor/WorldField';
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
export const EFFECT_TAGS_INFO = 'Lets a script end every Effect with the same tag at once';

/** The ⓘ body beside Tell the AI. */
export const EFFECT_TELL_AI_INFO = "Sends the Effect's name and description to the AI that writes the narration";

/** The ⓘ body beside Duration. */
export const EFFECT_DURATION_INFO = 'Sets how long the Effect lasts when whatever applies it sets no duration';

/** The ⓘ body beside Max Copies. */
export const EFFECT_MAX_COPIES_INFO = 'Sets how many copies one holder keeps. A new copy past this count replaces the oldest.';

/** The ⓘ body beside Separate by Source. */
export const EFFECT_PER_SOURCE_INFO = `Keeps a separate copy for each entity that applies it, so two snakes' venom runs side by side

A script with no source counts as the world`;

const STACK_MODES: readonly { value: EffectStackMode; label: string; hint: string }[] = [
  { value: 'refresh', label: 'Refresh', hint: 'Restarts its time unless the new power is lower' },
  { value: 'extend', label: 'Extend', hint: 'Adds the new time unless the new power is lower' },
  { value: 'stack', label: 'Stack', hint: 'Adds another copy with its own time and modifiers' },
];

/** Apply Effect rows stay out, so no Effect applies another in a loop. */
const ROW_KINDS: readonly EffectRow['kind'][] = ['stat', 'trait', 'body'];

export const EFFECT_MODIFIERS_INFO = `**Modifiers** change the entity that has this Effect until it ends

- An **Instant** Effect's modifiers stay for good
- Each trait comes from that entity's own traits`;

/**
 * Right-panel editor for one Effect: Profile, Modifiers and, in Advanced mode, Scripts. The panel remounts per
 * Effect, so the tab arrives as a prop.
 */
const EffectManager = ({ effect, tab, onTabChange, focusField }: {
  effect: Effect;
  tab: EffectPanelTab;
  onTabChange: (tab: EffectPanelTab) => void;
  /** The search target the find bar just navigated to; its field's tab opens. */
  focusField?: FocusFieldHint | null;
}) => {
  const { effects, updateEffect: onChange, placeholders } = useGameData();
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
  const title = labelPlaceholders(effect.name, placeholders) || 'Effect';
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
      stripLabel="Effect Fields"
      surfaceTabs="worldEditorEffect"
    >
      <PanelTabContent value="profile">
        <div className="grid gap-5">
          <div className="space-y-2" {...fieldFrame('name')}>
            <Label htmlFor={id('name')}>Name</Label>
            <WorldInput
              id={id('name')} className="h-8 w-60" value={effect.name} onChange={(e) => onChange({ ...effect, name: e.target.value })}
              onFocus={rename.onFocus} onBlur={rename.onBlur} onKeyDown={(e) => { if (e.key === 'Enter') rename.onSubmit(); }}
            />
          </div>
          <div className="space-y-2" {...fieldFrame('description')}>
            <Label htmlFor={id('description')}>Description</Label>
            <WorldTextarea id={id('description')} rows={2} value={effect.description} onChange={(e) => onChange({ ...effect, description: e.target.value })} />
          </div>
          <div className="space-y-2" {...fieldFrame('tags')}>
            <InfoLabel field="Tags" info={EFFECT_TAGS_INFO} />
            <KeywordChips
              keywords={effect.tags ?? []}
              placeholder="Press Enter after each tag"
              addPlaceholder="Add tag"
              onChange={(tags) => {
                const { tags: _old, ...rest } = effect;
                onChange({ ...rest, ...withTags(tags) });
              }}
            />
          </div>
          <div className="space-y-2">
            <label className="flex w-fit cursor-pointer items-center space-x-2" {...fieldFrame('hidden')}>
              <Checkbox
                checked={effect.hidden === true}
                onCheckedChange={(checked) => {
                  const { hidden: _was, ...rest } = effect;
                  onChange(checked === true ? { ...rest, hidden: true } : rest);
                }}
              />
              <span>Hidden</span>
            </label>
            <Hint>Hides it from the player. Its modifiers still apply.</Hint>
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
                <span>Tell the AI</span>
              </label>
              <HintInfo field="Tell the AI">{EFFECT_TELL_AI_INFO}</HintInfo>
            </div>
          </div>
          <div className="space-y-2">
            <InfoLabel field="Duration" info={EFFECT_DURATION_INFO} />
            <div className="flex flex-wrap items-center gap-2">
              <DurationField value={effect.duration} frame={fieldFrame('duration')} onChange={(next) => next && onChange({ ...effect, duration: next })} />
            </div>
          </div>
          <div className="space-y-2" {...fieldFrame('stackMode')}>
            <Label>When Applied Again</Label>
            <OptionSwitcher
              ariaLabel="When Applied Again" value={stackMode} options={STACK_MODES}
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
            <InfoLabel htmlFor={id('max-copies')} field="Max Copies" info={EFFECT_MAX_COPIES_INFO} />
            <WorldInput
              id={id('max-copies')} type="number" min={1} className="h-8 w-32" placeholder="No limit" value={effect.maxCopies ?? ''}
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
                <span>Separate by Source</span>
              </label>
              <HintInfo field="Separate by Source">{EFFECT_PER_SOURCE_INFO}</HintInfo>
            </div>
          </div>
        </div>
      </PanelTabContent>

      <PanelTabContent value="changes">
        <div className="space-y-2">
          <InfoLabel field="Modifiers" info={EFFECT_MODIFIERS_INFO} />
          <ModifiersField rows={effect.modifiers} kinds={ROW_KINDS} onChange={(modifiers) => onChange({ ...effect, modifiers })} />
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
