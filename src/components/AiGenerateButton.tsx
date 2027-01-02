import { useEffect, useRef, useState, type ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2, Pencil, SlidersHorizontal, Sparkles } from 'lucide-react';
import { useSettings } from '@/contexts/SettingsContext';
import { summarizeDescription } from '@/lib/summarize';
import { useAiSettingsSnapshot } from '@/lib/aiRequest/useAiSettingsSnapshot';
import { bridgeDescription } from '@/lib/bridgeDescription';
import { useEditorMode } from '@/lib/editorMode';
import { HELPER_PROMPT_KEYS, type DescribedKind } from '@/lib/helperPrompts';
import { buildImagePrompt, type ImageSubjectKind } from '@/lib/imagePrompt';
import type { HelperPromptPage } from '@/components/prompt/HelperPromptDialog';
import { DescriptionPromptDialog } from '@/components/DescriptionPromptDialog';
import { ImageTagPromptDialog, type TagPromptPreview } from '@/components/ImageTagPrompt';
import { ToolbarFace, ToolbarSplitButton } from '@/components/prompt/ToolbarSplitButton';
import { toastError } from '@/lib/linkToast';
import { isCantFit } from '@/lib/aiRequest/aiStream';
import { showCantFitNotice } from '@/components/modals/hostedNotices';
import { useEndpointTip, withEndpointLine } from '@/lib/useEndpointTip';
import { REQUEST_LABELS } from '@/lib/promptGroups';
import type { HelperRequestType } from '@/types';

type GenerateMode = 'summary' | 'tags' | 'playerDesc' | 'aiDesc';

/** The request kind each mode sends as, which names its endpoint. */
const REQUEST = {
  summary: 'descriptionSummary',
  tags: 'imageTags',
  playerDesc: 'playerDescription',
  aiDesc: 'aiDescription',
} as const satisfies Record<GenerateMode, HelperRequestType | 'imageTags'>;

/** The four sentences of one mode, each written out whole. */
const useModeCopy = (mode: GenerateMode) => {
  const { t } = useTranslation('game');
  switch (mode) {
    case 'summary': return {
      failed: t(($) => $.game.aiGenerate.summary.failed),
      generating: t(($) => $.game.aiGenerate.summary.generating),
      generateFrom: t(($) => $.game.aiGenerate.summary.generateFrom),
      generate: t(($) => $.game.aiGenerate.summary.generate),
    };
    case 'tags': return {
      failed: t(($) => $.game.aiGenerate.tags.failed),
      generating: t(($) => $.game.aiGenerate.tags.generating),
      generateFrom: t(($) => $.game.aiGenerate.tags.generateFrom),
      generate: t(($) => $.game.aiGenerate.tags.generate),
    };
    case 'playerDesc': return {
      failed: t(($) => $.game.aiGenerate.playerDesc.failed),
      generating: t(($) => $.game.aiGenerate.playerDesc.generating),
      generateFrom: t(($) => $.game.aiGenerate.playerDesc.generateFrom),
      generate: t(($) => $.game.aiGenerate.playerDesc.generate),
    };
    case 'aiDesc': return {
      failed: t(($) => $.game.aiGenerate.aiDesc.failed),
      generating: t(($) => $.game.aiGenerate.aiDesc.generating),
      generateFrom: t(($) => $.game.aiGenerate.aiDesc.generateFrom),
      generate: t(($) => $.game.aiGenerate.aiDesc.generate),
    };
  }
};

/** The image tags button with an arrow that opens its prompt. */
function TaggedFace({ preview, face }: { preview: TagPromptPreview; face: ComponentProps<typeof ToolbarFace> }) {
  const { t } = useTranslation('game');
  const [open, setOpen] = useState(false);
  const arrowRef = useRef<HTMLButtonElement | null>(null);
  return (
    <>
      <ToolbarSplitButton
        {...face} arrowRef={arrowRef}
        menuLabel={t(($) => $.game.helperPrompt.imageTagPrompt)}
        menu={[{ label: t(($) => $.game.helperPrompt.editPrompt), icon: <Pencil className="h-4 w-4" aria-hidden />, onSelect: () => setOpen(true) }]}
      />
      <ImageTagPromptDialog preview={preview} open={open} onOpenChange={setOpen} returnFocusRef={arrowRef} />
    </>
  );
}

/** The generate button with an arrow that opens its prompt. */
function PromptedFace({ request, subject, face }: {
  request: HelperRequestType;
  subject: DescribedKind;
  face: ComponentProps<typeof ToolbarFace>;
}) {
  const { t } = useTranslation('game');
  const [open, setOpen] = useState(false);
  // Kept apart from `open`, so the page holds still while the dialog animates out.
  const [page, setPage] = useState<HelperPromptPage>('prompt');
  const arrowRef = useRef<HTMLButtonElement | null>(null);
  const show = (next: HelperPromptPage) => () => { setPage(next); setOpen(true); };
  return (
    <>
      <ToolbarSplitButton
        {...face} arrowRef={arrowRef}
        menuLabel={t(($) => $.game.helperPrompt.title, { label: REQUEST_LABELS[request] })}
        menu={[
          { label: t(($) => $.game.helperPrompt.editPrompt), icon: <Pencil className="h-4 w-4" aria-hidden />, onSelect: show('prompt') },
          { label: t(($) => $.game.promptGroups.surfaces.options), icon: <SlidersHorizontal className="h-4 w-4" aria-hidden />, onSelect: show('options') },
        ]}
      />
      <DescriptionPromptDialog
        request={request} subject={subject} open={open} onOpenChange={setOpen}
        page={page} onPageChange={setPage} returnFocusRef={arrowRef}
      />
    </>
  );
}

/**
 * Fills a text field from the connected LLM. `mode` picks the generator — 'summary' condenses the
 * AI-Facing Description, 'tags' writes booru image tags from a description, and 'playerDesc'/'aiDesc'
 * rewrite one description into the other. `source` is the text fed in; the result goes out through
 * `onChange`, so undo belongs to whatever field owns the value. Advanced mode adds the arrow.
 */
const AiGenerateButton = ({ mode, source, onChange, kind }: {
  mode: GenerateMode;
  source: string | undefined;
  onChange: (v: string) => void;
  kind?: ImageSubjectKind; // tags/playerDesc/aiDesc: subject kind
}) => {
  const { t } = useTranslation('game');
  const settings = useSettings();
  const { advanced } = useEditorMode();
  const snapshot = useAiSettingsSnapshot();
  const [loading, setLoading] = useState(false);
  const endpointTip = useEndpointTip();
  const abortRef = useRef<AbortController | null>(null);

  // Cancel any in-flight request if the editor switches items (managers remount per id).
  useEffect(() => () => abortRef.current?.abort(), []);

  const copy = useModeCopy(mode);
  const request = REQUEST[mode];
  const subject: DescribedKind = kind === 'location' ? 'location' : 'character';
  const prompt = request === 'imageTags' ? settings.imageTagPrompt : settings[HELPER_PROMPT_KEYS[request]];
  const promptEmpty = prompt === '';

  const run = (text: string, signal: AbortSignal) => {
    const opts = { snapshot, signal };
    switch (mode) {
      // The subject's name is deliberately not sent: models answer with it as a tag, and no image model
      // knows a person's name. An author who wants one in the tags can type it.
      case 'tags': return buildImagePrompt({ description: text, kind: kind ?? 'character' }, { ...opts, tagPrompt: prompt, userPrompt: settings.imageTagUserPrompt, cleanTags: settings.imageCleanTags });
      case 'summary': return summarizeDescription(text, { ...opts, prompt });
      case 'playerDesc':
      case 'aiDesc': return bridgeDescription(text, REQUEST[mode], subject, { ...opts, prompt });
    }
  };

  const generate = async () => {
    const text = source?.trim();
    if (!text || loading || promptEmpty) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    try {
      onChange(await run(text, controller.signal));
    } catch (error) {
      if ((error as Error).name === 'AbortError') return;
      if (isCantFit(error)) showCantFitNotice(error.cantFit);
      else toastError(error, { headline: copy.failed });
    } finally {
      setLoading(false);
    }
  };

  const emptyReason = advanced ? t(($) => $.game.helperPrompt.empty) : t(($) => $.game.helperPrompt.emptySimple);
  const face = {
    label: copy.generate,
    icon: loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />,
    tip: loading ? copy.generating : withEndpointLine(copy.generateFrom, endpointTip(request)),
    onClick: () => void generate(),
    disabled: loading || (!promptEmpty && !source?.trim()),
    blockedReason: promptEmpty && !loading ? emptyReason : undefined,
  };
  if (!advanced) return <ToolbarFace {...face} />;
  return request === 'imageTags'
    ? <TaggedFace preview={{ kind: kind ?? 'character', description: source?.trim() ?? '' }} face={face} />
    : <PromptedFace request={request} subject={subject} face={face} />;
};

export default AiGenerateButton;
