import { useMemo } from 'react';
import { Copy, X } from 'lucide-react';
import { arrayMove } from '@dnd-kit/sortable';
import { Hint } from '@/components/ui/typography';
import type { ListEditorAdapter } from '@/components/listEditorHooks';
import { useGameData } from '@/contexts/GameDataContext';
import { blankEffect, duplicateEffect } from '@/lib/effects';
import { formatTimeLeft } from '@/lib/gameClock';
import type { EffectPanelTab } from '@/views/effectPanelTabs';
import { focusFieldForItem } from '@/views/findFocus';
import type { Effect, FocusFieldHint } from '@/types';
import EffectManager from './EffectManager';

const durationOf = (effect: Effect) => (effect.duration.kind === 'time' ? formatTimeLeft(effect.duration.hours) : 'Permanent');

/**
 * The World Editor's Effects tab as a List Editor adapter: a flat sortable list of Effects and the Effect panel.
 * The panel's tab is held by the host, so it survives a switch between Effects.
 */
export function useWorldEffectsAdapter({ selectedId, onSelect, tab, onTabChange, focusField }: {
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  tab: EffectPanelTab;
  onTabChange: (tab: EffectPanelTab) => void;
  /** The search target the find bar just navigated to. */
  focusField?: FocusFieldHint | null;
}): ListEditorAdapter {
  const { effects, setEffects, removeEffect, placeholders, placementLetters, placeholderOwners } = useGameData();
  const byId = useMemo(() => new Map(effects.map((effect) => [effect.id, effect])), [effects]);

  const add = (typed: string) => {
    const effect = blankEffect(typed || undefined);
    setEffects([...effects, effect]);
    onSelect(effect.id);
  };
  const duplicate = (id: string) => {
    const next = duplicateEffect(effects, id);
    if (!next) return;
    setEffects(next.effects);
    onSelect(next.newId);
  };
  const remove = (id: string) => {
    removeEffect(id);
    if (selectedId === id) onSelect(null);
  };

  const detail = (id: string | null) => {
    const effect = id ? byId.get(id) : undefined;
    if (effect) {
      return <EffectManager key={effect.id} effect={effect} tab={tab} onTabChange={onTabChange} focusField={focusFieldForItem(focusField ?? null, effect.id)} />;
    }
    return (
      <div className="space-y-2">
        <span className="font-medium">Effects</span>
        <Hint>Lists conditions that change stats or give traits for a while</Hint>
      </div>
    );
  };

  return {
    rows: () => effects.map((effect) => ({
      id: effect.id,
      name: effect.name,
      meta: <span className="block truncate max-sm:max-w-20">{durationOf(effect)}</span>,
      sortable: true,
      actions: [
        { icon: <Copy className="h-4 w-4" />, title: 'Duplicate', onClick: () => duplicate(effect.id) },
        { icon: <X className="h-4 w-4" />, destructive: true, title: 'Delete', onClick: () => remove(effect.id) },
      ],
    })),
    names: { placeholders, letters: placementLetters, owners: placeholderOwners },
    noun: 'Effects',
    detail,
    // The tabbed Effect panel keeps its strip above a body that scrolls itself.
    fills: (id) => byId.has(id),
    onReorder: (activeId, overId) => {
      const from = effects.findIndex((e) => e.id === activeId);
      const to = effects.findIndex((e) => e.id === overId);
      if (from !== -1 && to !== -1 && from !== to) setEffects(arrayMove(effects, from, to));
    },
    add: { label: 'Add Effect', onAdd: add },
    placeholder: 'Filter Effects',
    holds: (id) => byId.has(id),
    isEmpty: effects.length === 0,
    emptyHint: <Hint className="p-3">Add an Effect an item can apply</Hint>,
  };
}
