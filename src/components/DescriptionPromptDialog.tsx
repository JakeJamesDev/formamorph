import type { ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { PROMPT_TEXT_DEFAULTS } from '@/components/game/GamePrompts';
import { HelperPromptDialog, HelperPromptEditor } from '@/components/prompt/HelperPromptDialog';
import { useSettings } from '@/contexts/SettingsContext';
import { HELPER_PROMPT_KEYS, HELPER_PROMPT_VARIABLES, SUBJECT_VALUES, type DescribedKind } from '@/lib/helperPrompts';
import { REQUEST_LABELS } from '@/lib/promptGroups';
import type { HelperRequestType } from '@/types';

/** The saved text of one helper prompt, and how to change it. */
function useHelperPrompt(kind: HelperRequestType) {
  const settings = useSettings();
  const setters: Record<HelperRequestType, (text: string) => void> = {
    descriptionSummary: settings.setDescriptionSummaryPrompt,
    playerDescription: settings.setPlayerDescriptionPrompt,
    aiDescription: settings.setAiDescriptionPrompt,
  };
  const key = HELPER_PROMPT_KEYS[kind];
  return { value: settings[key], defaultValue: PROMPT_TEXT_DEFAULTS[key], onChange: setters[kind] };
}

/** A description prompt's dialog: its text, and its options on a page of their own. */
export function DescriptionPromptDialog({ request, subject, ...dialog }: {
  request: HelperRequestType;
  /** What the chips show in the Preview. */
  subject: DescribedKind;
} & Pick<ComponentProps<typeof HelperPromptDialog>, 'open' | 'onOpenChange' | 'page' | 'onPageChange' | 'returnFocusRef'>) {
  const { t } = useTranslation('game');
  const prompt = useHelperPrompt(request);
  const variables = HELPER_PROMPT_VARIABLES[request];
  const title = t(($) => $.game.helperPrompt.title, { label: REQUEST_LABELS[request] });
  return (
    <HelperPromptDialog {...dialog} title={title} optionsKind={request}>
      <HelperPromptEditor
        name={title}
        {...prompt}
        variables={variables}
        previewValues={variables.length ? SUBJECT_VALUES[subject] : undefined}
      />
    </HelperPromptDialog>
  );
}
