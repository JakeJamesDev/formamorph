import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Sparkles, Loader2 } from 'lucide-react';
import { useSettings } from '@/contexts/SettingsContext';
import { summarizeDescription } from '@/lib/summarize';
import { useAiSettingsSnapshot } from '@/lib/aiRequest/useAiSettingsSnapshot';
import { bridgeDescription, type BridgeKind } from '@/lib/bridgeDescription';
import { buildImagePrompt, type ImageSubjectKind } from '@/lib/imagePrompt';
import { TOOLBAR_BTN } from '@/components/prompt/toolbarStyles';
import { Tip } from '@/components/ui/tooltip';
import { toastError } from '@/lib/linkToast';
import { isCantFit } from '@/lib/aiRequest/aiStream';
import { showCantFitNotice } from '@/components/modals/hostedNotices';
import { useEndpointTip, withEndpointLine } from '@/lib/useEndpointTip';
import type { EditorRequestType } from '@/types';

type GenerateMode = 'summary' | 'tags' | 'playerDesc' | 'aiDesc';

/** The request kind each mode sends as, which names its endpoint. */
const REQUEST: Record<GenerateMode, EditorRequestType> = {
  summary: 'descriptionSummary',
  tags: 'imageTags',
  playerDesc: 'descriptionBridge',
  aiDesc: 'descriptionBridge',
};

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

/**
 * Fills a text field from the connected LLM. `mode` picks the generator — 'summary' condenses the
 * AI-Facing Description, 'tags' writes booru image tags from a description, and 'playerDesc'/'aiDesc'
 * rewrite one description into the other. `source` is the text fed in; the result goes out through
 * `onChange`, so undo belongs to whatever field owns the value.
 */
const AiGenerateButton = ({ mode, source, onChange, kind }: {
  mode: GenerateMode;
  source: string | undefined;
  onChange: (v: string) => void;
  kind?: ImageSubjectKind; // tags/playerDesc/aiDesc: subject kind
}) => {
  const { imageTagPrompt, imageCleanTags } = useSettings();
  const snapshot = useAiSettingsSnapshot();
  const [loading, setLoading] = useState(false);
  const endpointTip = useEndpointTip();
  const abortRef = useRef<AbortController | null>(null);

  // Cancel any in-flight request if the editor switches items (managers remount per id).
  useEffect(() => () => abortRef.current?.abort(), []);

  const copy = useModeCopy(mode);

  const generate = async () => {
    const text = source?.trim();
    if (!text || loading) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    try {
      const opts = { snapshot, signal: controller.signal };
      const bridgeKind: BridgeKind = kind === 'location' ? 'location' : 'character';
      const result = mode === 'tags'
        // The subject's name is deliberately not sent: models answer with it as a tag, and no image model
        // knows a person's name. An author who wants one in the tags can type it.
        ? await buildImagePrompt({ description: text, kind: kind ?? 'character' }, { ...opts, tagPrompt: imageTagPrompt, cleanTags: imageCleanTags })
        : mode === 'summary'
          ? await summarizeDescription(text, opts)
          : await bridgeDescription(text, mode, bridgeKind, opts);
      onChange(result);
    } catch (error) {
      if ((error as Error).name === 'AbortError') return;
      if (isCantFit(error)) showCantFitNotice(error.cantFit.largerTier);
      else toastError(error, { headline: copy.failed });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Tip tip={loading ? copy.generating : withEndpointLine(copy.generateFrom, endpointTip(REQUEST[mode]))}>
      <button
        type="button"
        className={TOOLBAR_BTN}
        onClick={generate}
        disabled={loading || !source?.trim()}
        aria-label={copy.generate}
      >
        {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
      </button>
    </Tip>
  );
};

export default AiGenerateButton;
