import { useEffect } from 'react';
import { type DragEndEvent } from '@dnd-kit/core';
import { arrayMove, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { Plus, Trash2, X } from 'lucide-react';
import { useGameData } from '@/contexts/GameDataContext';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { EditorRow, EditorRowList } from '@/components/EditorRow';
import { EditorDndContext, StableSortableContext } from '@/components/dnd/EditorDndContext';
import { Hint } from '@/components/ui/typography';
import { WorldInput, WorldTextarea } from '@/components/editor/WorldField';
import { useCardCollapse } from '@/lib/cardCollapse';
import { useCodeUseReveal } from '@/lib/codeUseReveal';
import { KeywordChips } from '@/components/KeywordChips';
import { OptionSwitcher } from '@/components/SettingsRows';
import { blankEffect, stackFields, withTags } from '@/lib/effects';
import { formatTimeLeft } from '@/lib/gameClock';
import { wholeCount } from '@/lib/items';
import { fieldFrame } from '@/lib/historyField';
import { labelPlaceholders } from '@/lib/placementLetters';
import { dragStyle, droppedMove } from '@/lib/sortableDrag';
import { statCodeName } from '@/lib/statCodeNames';
import { useRenameField } from '@/lib/useCodeRename';
import { randomUUID } from '@/lib/uuid';
import type { Effect, EffectStackMode, EffectStatRow, EffectTraitRow } from '@/types';
import { AmountInput, DurationField, FacetSelect, StatSelect, TraitSelect } from './ItemEffectsFields';
import { EffectScripts } from './EffectScripts';

const STACK_MODES: readonly { value: EffectStackMode; label: string; hint: string }[] = [
  { value: 'refresh', label: 'Refresh', hint: 'Restarts its time' },
  { value: 'extend', label: 'Extend', hint: 'Adds the new time to the time left' },
  { value: 'stack', label: 'Stack', hint: 'Adds another copy with its own time and changes' },
];

/** The Items tab's Effects entry: the world's Effects, each a row that opens to its fields. */
const EffectsEditor = () => {
  const { effects, setEffects, updateEffect, removeEffect, placeholders } = useGameData();
  const collapse = useCardCollapse(effects.map((e) => e.id));
  const add = () => setEffects([...effects, blankEffect()]);
  const onDragEnd = (event: DragEndEvent) => {
    const move = droppedMove(effects, event);
    if (move) setEffects(arrayMove(effects, ...move));
  };

  return (
    <div className="space-y-6" data-testid="effects-editor">
      <div className="space-y-2">
        <h2 id="world-effects-label" className="font-medium">Effects</h2>
        <Hint>Lists conditions that change stats or give traits for a while</Hint>
      </div>
      <div className="space-y-2" {...fieldFrame('effects')}>
        {effects.length > 0 && (
          <EditorDndContext onDragEnd={onDragEnd}>
            <StableSortableContext items={effects} strategy={verticalListSortingStrategy}>
              <EditorRowList aria-labelledby="world-effects-label">
                {effects.map((effect) => (
                  <SortableEffect
                    key={effect.id}
                    effect={effect}
                    expanded={collapse.isOpen(effect.id)}
                    onToggle={() => collapse.toggle(effect.id)}
                    onOpen={() => collapse.open(effect.id)}
                    label={(name) => labelPlaceholders(name, placeholders)}
                    siblings={effects}
                    codeNameOf={(name) => statCodeName(name, placeholders)}
                    onChange={updateEffect}
                    onRemove={() => removeEffect(effect.id)}
                  />
                ))}
              </EditorRowList>
            </StableSortableContext>
          </EditorDndContext>
        )}
        <Button variant="outline" size="sm" onClick={add}>
          <Plus className="mr-1 h-4 w-4" aria-hidden />Add Effect
        </Button>
      </div>
    </div>
  );
};

/** An Effect's row: its name and duration, and its fields below while expanded. */
function SortableEffect({ effect, expanded, onToggle, onOpen, label, siblings, codeNameOf, onChange, onRemove }: {
  effect: Effect;
  siblings: readonly Effect[];
  codeNameOf: (name: string) => string;
  expanded: boolean;
  onToggle: () => void;
  /** Opens the row, leaving an open row as it is. */
  onOpen: () => void;
  label: (name: string) => string;
  onChange: (effect: Effect) => void;
  onRemove: () => void;
}) {
  const { attributes, listeners, setNodeRef, ...drag } = useSortable({ id: effect.id });
  // A Find All Uses row bound for one of this Effect's scripts opens the row, so its box can show the line.
  const reveal = useCodeUseReveal(effect.id, null, 'effect');
  useEffect(() => {
    if (reveal) onOpen();
  }, [reveal, onOpen]);
  const rename = useRenameField({ root: 'effects', value: effect.name, siblings, ownId: effect.id, codeNameOf });
  const title = label(effect.name) || 'Effect';
  const id = (field: string) => `effect-${field}-${effect.id}`;
  const frame = (...path: string[]) => fieldFrame('effects', effect.id, ...path);
  const duration = effect.duration.kind === 'time' ? formatTimeLeft(effect.duration.hours) : 'Permanent';
  const stackMode: EffectStackMode = effect.stackMode ?? 'refresh';
  const writeStack = (mode: EffectStackMode, maxCopies: number | undefined) => {
    const { stackMode: _mode, maxCopies: _max, ...rest } = effect;
    onChange({ ...rest, ...stackFields(mode, maxCopies) });
  };
  const writeStats = (statRows: EffectStatRow[]) => onChange({ ...effect, statRows });
  const writeTraits = (traitRows: EffectTraitRow[]) => onChange({ ...effect, traitRows });
  const updateStat = (index: number, patch: Partial<EffectStatRow>) => writeStats(effect.statRows.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  return (
    // The node wraps the row and its fields, so an expanded Effect moves as one piece.
    <div ref={setNodeRef} style={dragStyle(drag)}>
      <EditorRow
        gripProps={{ ...attributes, ...listeners }}
        selected={false}
        onSelect={onToggle}
        selectionLabel={`${expanded ? 'Collapse' : 'Expand'} ${title}`}
        lead="chevron"
        collapsed={!expanded}
        onToggleCollapse={onToggle}
        attached={expanded}
        label={title}
        meta={<span className="block truncate max-sm:max-w-20">{duration}</span>}
        actions={[{ icon: <X className="h-4 w-4" />, destructive: true, title: `Delete ${title}`, onClick: onRemove }]}
      />
      {expanded && (
        <div className="grid gap-5 rounded-b-md border border-t-0 border-border p-3">
          <div className="space-y-2" {...frame('name')}>
            <Label htmlFor={id('name')}>Name</Label>
            <WorldInput
              id={id('name')} className="h-8 w-60" value={effect.name} onChange={(e) => onChange({ ...effect, name: e.target.value })}
              onFocus={rename.onFocus} onBlur={rename.onBlur} onKeyDown={(e) => { if (e.key === 'Enter') rename.onSubmit(); }}
            />
          </div>
          <div className="space-y-2" {...frame('description')}>
            <Label htmlFor={id('description')}>Description</Label>
            <WorldTextarea id={id('description')} rows={2} value={effect.description} onChange={(e) => onChange({ ...effect, description: e.target.value })} />
          </div>
          <div className="space-y-2" {...frame('tags')}>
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
            <label className="flex w-fit cursor-pointer items-center space-x-2" {...frame('hidden')}>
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
            <label className="flex w-fit cursor-pointer items-center space-x-2" {...frame('tellNarrator')}>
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
              <DurationField value={effect.duration} frame={frame('duration')} onChange={(next) => next && onChange({ ...effect, duration: next })} />
            </div>
          </div>
          <div className="space-y-2" {...frame('stackMode')}>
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
          <div className={`space-y-2${stackMode === 'stack' ? '' : ' invisible'}`} data-testid="effect-max-copies" {...frame('maxCopies')}>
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
            <Label>Stats</Label>
            <Hint>Changes the stats of whoever has it until it ends</Hint>
            {effect.statRows.map((row, index) => (
              <div key={row.id} className="flex flex-wrap items-center gap-2">
                <StatSelect statId={row.statId} onChange={(statId) => updateStat(index, { statId })} frame={frame('statRows', row.id, 'statId')} />
                <FacetSelect facet={row.facet} onChange={(facet) => updateStat(index, { facet })} frame={frame('statRows', row.id, 'facet')} />
                <AmountInput amount={row.amount} onChange={(amount) => updateStat(index, { amount })} frame={frame('statRows', row.id, 'amount')} />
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
                  traitId={row.traitId} frame={frame('traitRows', row.id, 'traitId')}
                  onChange={(traitId) => writeTraits(effect.traitRows.map((r, i) => (i === index ? { ...r, traitId } : r)))}
                />
                <Button variant="ghost" size="icon" aria-label="Remove Trait" onClick={() => writeTraits(effect.traitRows.filter((_, i) => i !== index))}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))}
            <Button size="sm" onClick={() => writeTraits([...effect.traitRows, { id: randomUUID(), traitId: '' }])}>Add Trait</Button>
          </div>
          <EffectScripts
            effect={effect} ownerName={title} reveal={reveal}
            onChange={(scripts) => {
              const { scripts: _old, ...rest } = effect;
              onChange(scripts?.length ? { ...rest, scripts } : rest);
            }}
          />
        </div>
      )}
    </div>
  );
}

export default EffectsEditor;
