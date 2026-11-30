import { useEffect } from 'react';
import { Trash2 } from 'lucide-react';
import { useGameData } from '@/contexts/GameDataContext';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { PanelTabContent, PanelTabs } from '@/components/ui/panel-tabs';
import { Hint } from '@/components/ui/typography';
import { WorldInput, WorldTextarea } from '@/components/editor/WorldField';
import { useCodeUseReveal } from '@/lib/codeUseReveal';
import { KeywordChips } from '@/components/KeywordChips';
import { OptionSwitcher } from '@/components/SettingsRows';
import { stackFields, withTags } from '@/lib/effects';
import { useEditorMode } from '@/lib/editorMode';
import { wholeCount } from '@/lib/items';
import { fieldFrame } from '@/lib/historyField';
import { labelPlaceholders } from '@/lib/placementLetters';
import { statCodeName } from '@/lib/statCodeNames';
import { useRenameField } from '@/lib/useCodeRename';
import { randomUUID } from '@/lib/uuid';
import { effectPanelTabsFor, effectTabForField, type EffectPanelTab } from '@/views/effectPanelTabs';
import type { Effect, EffectBodyRow, EffectStackMode, EffectStatRow, EffectTraitRow, FocusFieldHint } from '@/types';
import { AmountInput, BodySelect, DurationField, FacetSelect, StatSelect, TraitSelect } from './ItemEffectsFields';
import { EffectScripts } from './EffectScripts';

const STACK_MODES: readonly { value: EffectStackMode; label: string; hint: string }[] = [
  { value: 'refresh', label: 'Refresh', hint: 'Restarts its time unless the new power is lower' },
  { value: 'extend', label: 'Extend', hint: 'Adds the new time unless the new power is lower' },
  { value: 'stack', label: 'Stack', hint: 'Adds another copy with its own time and changes' },
];

/**
 * Right-panel editor for one Effect: Profile, Changes and, in Advanced mode, Scripts. The panel remounts per
 * Effect, so the tab arrives as a prop.
 */
const EffectManager = ({ effect, tab, onTabChange, focusField }: {
  effect: Effect;
  tab: EffectPanelTab;
  onTabChange: (tab: EffectPanelTab) => void;
  /** The search target the find bar just navigated to; its field's tab opens. */
  focusField?: FocusFieldHint | null;
}) => {
  const { effects, updateEffect: onChange, placeholders, bodies } = useGameData();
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
  const writeStats = (statRows: EffectStatRow[]) => onChange({ ...effect, statRows });
  const writeTraits = (traitRows: EffectTraitRow[]) => onChange({ ...effect, traitRows });
  const bodyRows = effect.bodyRows ?? [];
  const writeBodies = (next: EffectBodyRow[]) => {
    const { bodyRows: _was, ...rest } = effect;
    onChange(next.length ? { ...rest, bodyRows: next } : rest);
  };
  const updateStat = (index: number, patch: Partial<EffectStatRow>) => writeStats(effect.statRows.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  const updateTrait = (index: number, patch: Partial<EffectTraitRow>) => writeTraits(effect.traitRows.map((row, i) => (i === index ? { ...row, ...patch } : row)));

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
            <Label>Tags</Label>
            <Hint>Lets a script end every Effect with this tag at once</Hint>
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
            <Hint>Hides it from the player. Its changes still apply.</Hint>
          </div>
          <div className="space-y-2">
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
            <Hint>Sends its name and description to the AI that writes the narration</Hint>
          </div>
          <div className="space-y-2">
            <Label>Duration</Label>
            <Hint>Sets how long it lasts when the item sets no duration</Hint>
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
            <Label htmlFor={id('max-copies')}>Max Copies</Label>
            <Hint>Replaces the oldest copy at this count. Leave it blank for no limit.</Hint>
            <WorldInput
              id={id('max-copies')} type="number" min={1} className="h-8 w-32" value={effect.maxCopies ?? ''}
              onChange={(e) => {
                const typed = wholeCount(e.target.value);
                writeStack('stack', typed === undefined ? undefined : Math.max(1, typed));
              }}
            />
          </div>
          <div className="space-y-2">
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
            <Hint>Keeps a separate copy for each entity that applies it</Hint>
          </div>
        </div>
      </PanelTabContent>

      <PanelTabContent value="changes">
        <div className="grid gap-5">
          <div className="space-y-2">
            <Label>Stats</Label>
            <Hint>Changes the stats of whoever has it until it ends</Hint>
            {effect.statRows.map((row, index) => (
              <div key={row.id} className="flex flex-wrap items-center gap-2">
                <StatSelect statId={row.statId} onChange={(statId) => updateStat(index, { statId })} frame={fieldFrame('statRows', row.id, 'statId')} />
                <FacetSelect facet={row.facet} onChange={(facet) => updateStat(index, { facet })} frame={fieldFrame('statRows', row.id, 'facet')} />
                <AmountInput amount={row.amount} onChange={(amount) => updateStat(index, { amount })} frame={fieldFrame('statRows', row.id, 'amount')} />
                <Button variant="ghost" size="icon" aria-label="Remove Stat" onClick={() => writeStats(effect.statRows.filter((_, i) => i !== index))}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))}
            <Button size="sm" onClick={() => writeStats([...effect.statRows, { id: randomUUID(), statId: '', facet: 'value', amount: 0 }])}>Add Stat</Button>
          </div>
          <div className="space-y-2">
            <Label>Traits</Label>
            <Hint>Gives whoever has it a trait from their own list</Hint>
            {effect.traitRows.map((row, index) => (
              <div key={row.id} className="flex flex-wrap items-center gap-2">
                <TraitSelect
                  traitId={row.traitId} frame={fieldFrame('traitRows', row.id, 'traitId')}
                  onChange={(traitId) => updateTrait(index, { traitId })}
                />
                <Button variant="ghost" size="icon" aria-label="Remove Trait" onClick={() => writeTraits(effect.traitRows.filter((_, i) => i !== index))}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))}
            <Button size="sm" onClick={() => writeTraits([...effect.traitRows, { id: randomUUID(), traitId: '' }])}>Add Trait</Button>
          </div>
          {(bodies.length > 0 || bodyRows.length > 0) && (
            <div className="space-y-2">
              <Label>Body</Label>
              <Hint>Sets the Body of whoever has it until it ends</Hint>
              {bodyRows.map((row) => (
                <div key={row.id} className="flex flex-wrap items-center gap-2">
                  <BodySelect pick={row.pick} onChange={(pick) => writeBodies([{ ...row, pick }])} frame={fieldFrame('bodyRows', row.id, 'pick')} />
                  <Button variant="ghost" size="icon" aria-label="Remove Body" onClick={() => writeBodies([])}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}
              {!bodyRows.length && <Button size="sm" onClick={() => writeBodies([{ id: randomUUID() }])}>Add Body</Button>}
            </div>
          )}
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
