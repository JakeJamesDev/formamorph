import { useState, type ComponentType } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronRight, ChevronsDown, ChevronsUp, FilePlus, FolderPlus, Heart, HeartCrack, HeartPulse, Zap } from 'lucide-react';
import { ListMenuRow } from '@/components/ListToolbar';
import { useListAdd } from '@/components/listToolbarHooks';
import { MENU_ROW } from '@/components/menuRow';
import { DrillSlide, type SlideFrom } from '@/components/DrillSlide';
import PlaceholderText from '@/components/prompt/PlaceholderText';
import { useDerivedWorld } from '@/contexts/authoredWorldStore';
import { EFFECT_PRESETS, type EffectPreset } from '@/lib/effectPresets';
import { useStatOwners } from './ItemEffectsFields';
import { MENU_ROW_NAME, MenuLevel } from './OwnerPicker';

const PRESET_ICONS: Record<EffectPreset['id'], ComponentType<{ className?: string }>> = {
  damageOverTime: HeartCrack, healOverTime: HeartPulse, statBuff: ChevronsUp, statDebuff: ChevronsDown,
  instantDamage: Zap, instantHeal: Heart,
};

/**
 * The Effects tab's + menu: a group (Advanced), a blank Effect, then the presets, each a drill-in to the stat it
 * acts on. A world with no stats offers no presets. Lives inside a `ListSearchToolbar` menu.
 */
export function EffectsAddMenu({ onAddGroup, onAddEffect, onAddPreset }: {
  /** Absent in Simple mode. */
  onAddGroup?: (typed: string) => void;
  onAddEffect: (typed: string) => void;
  onAddPreset: (preset: EffectPreset, statId: string, typed: string) => void;
}) {
  const { t } = useTranslation('editor');
  const { add } = useListAdd();
  const placeholders = useDerivedWorld('allPlaceholders');
  const { owners } = useStatOwners();
  const [preset, setPreset] = useState<EffectPreset | null>(null);
  const [from, setFrom] = useState<SlideFrom>(null);
  const drill = (next: EffectPreset | null) => { setPreset(next); setFrom(next ? 'right' : 'left'); };
  const text = (name: string) => <PlaceholderText text={name} placeholders={placeholders} />;

  if (preset) {
    return (
      <MenuLevel levelKey={preset.id} from={from} label={t(($) => $.editor.effectsAddMenu.stats)} back={{ label: preset.name, onBack: () => drill(null) }}>
        {owners.map((owner) => (
          <div key={owner.id} role="group" aria-labelledby={`effect-preset-owner-${owner.id}`}>
            <div id={`effect-preset-owner-${owner.id}`} className="px-2 py-1.5 text-meta font-semibold text-muted-foreground">{text(owner.name)}</div>
            {owner.stats.map((stat) => (
              <button key={stat.id} type="button" className={MENU_ROW} onClick={() => add((typed) => onAddPreset(preset, stat.id, typed))}>
                <span className={MENU_ROW_NAME}>{text(stat.name)}</span>
              </button>
            ))}
          </div>
        ))}
      </MenuLevel>
    );
  }

  return (
    <DrillSlide key="" from={from}>
      {onAddGroup && <ListMenuRow icon={<FolderPlus className="h-4 w-4" />} label={t(($) => $.editor.effectsAddMenu.addGroup)} onAdd={onAddGroup} />}
      <ListMenuRow icon={<FilePlus className="h-4 w-4" />} label={t(($) => $.editor.effectsAddMenu.addEffect)} onAdd={onAddEffect} />
      {owners.length > 0 && EFFECT_PRESETS.map((entry) => {
        const Icon = PRESET_ICONS[entry.id];
        return (
          <button key={entry.id} type="button" className={MENU_ROW} onClick={() => drill(entry)}>
            <Icon className="h-4 w-4" /> <span className="flex-1">{entry.name}</span>
            <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden />
          </button>
        );
      })}
    </DrillSlide>
  );
}
