import { useMemo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'react-toastify';
import { WholeRequestView } from '@/components/game/WholeRequestView';
import { useAnatomyHubInputs } from '@/components/modals/useAnatomyHubInputs';
import { useSettings } from '@/contexts/SettingsContext';
import { buildAnatomyHub, type AnatomyConditions } from '@/lib/anatomyPreview';
import { PROMPT_LABELS, SURFACE_LABELS, type PromptTab } from '@/lib/promptGroups';
import type { PromptJumpTarget } from '@/lib/promptJump';
import type { PreviewTurn } from '@/lib/previewValuePool';
import type { TokenValues } from '@/lib/promptValues';
import type { WorldPromptKind } from '@/lib/worldPrompt';

/** The Settings prompt that a world's prompt of each kind stands in for. */
// eslint-disable-next-line no-restricted-syntax -- prompt tab ids, not text
const ANATOMY_TAB: Record<WorldPromptKind, PromptTab> = { narration: 'narration', choices: 'choices', statUpdates: 'statupdates' };

/** The example turn at its fullest, so every part the settings allow is shown. */
const ALL_CONDITIONS: AnatomyConditions = { recap: true, recall: true, brackets: true, listedActions: true, heldEffects: true };

/**
 * The whole request of one world prompt, from this world's text and opening scene, with the active preset for
 * the rest. `text` is the world's own prompt; absent, the preset's is what play sends.
 */
export function WorldWholeRequest({ kind, text, untouched, values, turn, editor, onShowPrompt }: {
  kind: WorldPromptKind;
  /** Placeholders already resolved. */
  text?: string;
  /** The world stores no prompt, so the editor holds the preset's. */
  untouched: boolean;
  values: TokenValues;
  turn: PreviewTurn;
  /** The field's editor for the world's card. Absent draws the filled request. */
  editor?: ReactNode;
  /** Go to the world's prompt in the field. */
  onShowPrompt: () => void;
}) {
  const { t } = useTranslation('editor');
  const { hubPrompts, hubSettings } = useAnatomyHubInputs();
  const { builtinPresets, promptPresets, activePresetId } = useSettings();
  const tab = ANATOMY_TAB[kind];
  const preset = [...builtinPresets, ...promptPresets].find((p) => p.id === activePresetId)?.name ?? '';

  const prompts = useMemo(() => {
    if (text === undefined) return hubPrompts;
    if (kind === 'narration') return { ...hubPrompts, system: text };
    // A world's stat prompt takes no built-in system text, as in play.
    const statText = kind === 'statUpdates' ? { ...hubPrompts.turn.statText, system: null } : hubPrompts.turn.statText;
    return { ...hubPrompts, turn: { ...hubPrompts.turn, [kind]: text, statText } };
  }, [hubPrompts, kind, text]);
  // Each of the three kinds is one request.
  const [request] = useMemo(
    () => buildAnatomyHub(tab, prompts, values, ALL_CONDITIONS, hubSettings, turn),
    [tab, prompts, values, hubSettings, turn],
  );

  const jump = (target: PromptJumpTarget) => {
    if (text !== undefined && target.tab === tab && target.surface === 'system') {
      onShowPrompt();
      return;
    }
    const prompt = [PROMPT_LABELS[target.tab], target.surface && SURFACE_LABELS[target.surface]].filter(Boolean).join(', ');
    toast.info(t(($) => $.editor.worldDetailsManager.presetRun, { preset, prompt }));
  };

  return (
    <WholeRequestView
      blocks={request.blocks}
      responseSchema={request.responseSchema}
      type={request.type}
      mode={editor ? 'chips' : 'resolved'}
      onJump={jump}
      presetName={preset}
      // The editor holds the preset's text until the first change; the filled request shows it while blank too.
      presetSystem={editor ? untouched : text === undefined}
      editor={editor}
    />
  );
}
