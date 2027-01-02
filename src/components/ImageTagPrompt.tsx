import type { ComponentProps, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { HelperPromptDialog, HelperPromptEditor } from '@/components/prompt/HelperPromptDialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useSettings } from '@/contexts/SettingsContext';
import { DEFAULT_TAG_PROMPT, DEFAULT_TAG_USER_PROMPT, SUBJECT_GUIDANCE, type ImageSubjectKind } from '@/lib/imagePrompt';
import { SURFACE_LABELS } from '@/lib/promptGroups';
import { SUBJECT, SUBJECT_DESCRIPTION } from '@/lib/promptVariables';
import type { TokenValues } from '@/lib/promptValues';

const firstText: keyof typeof SURFACE_LABELS = 'system';

/** What the Preview of each text puts in its chip. */
export interface TagPromptPreview { kind: ImageSubjectKind; description: string }

/** The image tag prompt and its user message, one at a time. Neither belongs to a preset. */
export function ImageTagPromptEditors({ preview, chipReads, promptHint }: {
  preview?: TagPromptPreview; chipReads?: TokenValues;
  /** Explains the prompt's chip, so it shows with the prompt alone. */
  promptHint?: ReactNode;
}) {
  const { t } = useTranslation('game');
  const { imageTagPrompt, setImageTagPrompt, imageTagUserPrompt, setImageTagUserPrompt } = useSettings();
  return (
    <Tabs defaultValue={firstText} className="flex min-h-0 flex-1 flex-col">
      <TabsList className="shrink-0 self-start">
        <TabsTrigger value="system">{SURFACE_LABELS.system}</TabsTrigger>
        <TabsTrigger value="user">{SURFACE_LABELS.user}</TabsTrigger>
      </TabsList>
      <TabsContent value="system" className="min-h-0 flex-1 flex-col gap-2 data-[state=active]:flex">
        {promptHint}
        <HelperPromptEditor
          presetBound={false} name={t(($) => $.game.helperPrompt.imageTagPrompt)}
          value={imageTagPrompt} defaultValue={DEFAULT_TAG_PROMPT} onChange={setImageTagPrompt}
          variables={[SUBJECT]} chipReads={chipReads}
          previewValues={preview && { [SUBJECT.token]: SUBJECT_GUIDANCE[preview.kind] }}
        />
      </TabsContent>
      <TabsContent value="user" className="min-h-0 flex-1 flex-col data-[state=active]:flex">
        <HelperPromptEditor
          presetBound={false} name={t(($) => $.game.helperPrompt.imageTagUserMessage)}
          value={imageTagUserPrompt} defaultValue={DEFAULT_TAG_USER_PROMPT} onChange={setImageTagUserPrompt}
          variables={[SUBJECT_DESCRIPTION]} chipReads={chipReads}
          previewValues={preview && { [SUBJECT_DESCRIPTION.token]: preview.description }}
        />
      </TabsContent>
    </Tabs>
  );
}

/** The dialog behind the image tags button. The prompt has no options, so it has no Options page. */
export function ImageTagPromptDialog({ preview, ...dialog }: {
  preview: TagPromptPreview;
} & Pick<ComponentProps<typeof HelperPromptDialog>, 'open' | 'onOpenChange' | 'returnFocusRef'>) {
  const { t } = useTranslation('game');
  return (
    <HelperPromptDialog
      {...dialog} title={t(($) => $.game.helperPrompt.imageTagPrompt)} page="prompt" onPageChange={() => {}}
      savedNote={t(($) => $.game.helperPrompt.savedForAll)}
    >
      <ImageTagPromptEditors preview={preview} />
    </HelperPromptDialog>
  );
}
