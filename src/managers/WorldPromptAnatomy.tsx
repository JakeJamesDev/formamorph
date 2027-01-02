import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'react-toastify';
import { RequestAnatomyPanel } from '@/components/modals/RequestAnatomyPanel';
import { useAnatomyHubInputs } from '@/components/modals/useAnatomyHubInputs';
import { useSettings } from '@/contexts/SettingsContext';
import type { AnatomyViewMode } from '@/components/game/RequestAnatomyView';
import { PROMPT_DESCRIPTIONS, PROMPT_LABELS, SURFACE_LABELS, type PromptTab } from '@/lib/promptGroups';
import type { PromptJumpTarget } from '@/lib/promptJump';
import type { PreviewTurn } from '@/lib/previewValuePool';
import type { TokenValues } from '@/lib/promptValues';
import type { WorldPromptKind } from '@/lib/worldPrompt';

/** The Settings prompt that a world's prompt of each kind stands in for. */
// eslint-disable-next-line no-restricted-syntax -- prompt tab ids, not text
const ANATOMY_TAB: Record<WorldPromptKind, PromptTab> = { narration: 'narration', choices: 'choices', statUpdates: 'statupdates' };

/**
 * The Request Anatomy of one world prompt: the whole request, from this world's text and opening scene, with
 * the active preset for the rest. `text` is the world's own prompt; absent, the preset's is what play sends.
 */
export function WorldPromptAnatomy({ kind, text, values, turn, onShowPrompt }: {
  kind: WorldPromptKind;
  /** Placeholders already resolved. */
  text?: string;
  values: TokenValues;
  turn: PreviewTurn;
  /** Open the world's prompt, on `chip` when the clicked run is one. */
  onShowPrompt: (chip?: string) => void;
}) {
  const { t } = useTranslation('editor');
  const { hubPrompts, hubSettings } = useAnatomyHubInputs();
  const { builtinPresets, promptPresets, activePresetId } = useSettings();
  const [mode, setMode] = useState<AnatomyViewMode>('chips');
  const tab = ANATOMY_TAB[kind];

  const prompts = useMemo(() => {
    if (text === undefined) return hubPrompts;
    if (kind === 'narration') return { ...hubPrompts, system: text };
    // A world's stat prompt takes no built-in system text, as in play.
    const statText = kind === 'statUpdates' ? { ...hubPrompts.turn.statText, system: null } : hubPrompts.turn.statText;
    return { ...hubPrompts, turn: { ...hubPrompts.turn, [kind]: text, statText } };
  }, [hubPrompts, kind, text]);

  const jump = (target: PromptJumpTarget) => {
    if (text !== undefined && target.tab === tab && target.surface === 'system') {
      onShowPrompt(target.chip);
      return;
    }
    const preset = [...builtinPresets, ...promptPresets].find((p) => p.id === activePresetId)?.name ?? '';
    const prompt = [PROMPT_LABELS[target.tab], target.surface && SURFACE_LABELS[target.surface]].filter(Boolean).join(', ');
    toast.info(t(($) => $.editor.worldDetailsManager.presetRun, { preset, prompt }));
  };

  return (
    <div className="flex h-[32rem] flex-col">
      <RequestAnatomyPanel
        tab={tab}
        description={PROMPT_DESCRIPTIONS[tab]}
        prompts={prompts}
        values={values}
        turn={turn}
        settings={hubSettings}
        mode={mode}
        onModeChange={setMode}
        onJump={jump}
      />
    </div>
  );
}
