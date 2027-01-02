import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';
import type { AIRequestType } from '@/types';
import type { ResponseSchema } from '@/lib/aiRequest/responseSchema';
import type { PromptJumpTarget } from '@/lib/promptJump';
import type { AnatomyBlock } from '@/lib/requestAnatomy';
import { BlockBody, SchemaText, useAnatomyJumps, type AnatomyViewMode } from '@/components/game/RequestAnatomyView';
import { REQUEST_PART_ATTR } from '@/components/prompt/previewScrollSync';
import { Hint } from '@/components/ui/typography';

/** One card of the request. Its header stays one line, so a change of text never moves the body. */
function Part({ title, hint, own, children }: { title: string; hint: string; own?: boolean; children: ReactNode }) {
  return (
    <section {...{ [REQUEST_PART_ATTR]: '' }} className={cn('rounded-lg border bg-background', own ? 'border-muted-foreground/60' : 'border-border')}>
      <header className="flex items-baseline gap-x-2 rounded-t-lg border-b border-border bg-muted/40 px-3 py-1.5">
        <h3 className="shrink-0 text-label font-semibold">{title}</h3>
        <Hint as="span" className="min-w-0 truncate">{hint}</Hint>
      </header>
      {children}
    </section>
  );
}

/**
 * One request around the prompt field that is part of it: a card for each message in send order, then the
 * JSON shape. The field's editor takes the place of the system message's text.
 */
export function WholeRequestView({ blocks, responseSchema, type, mode, onJump, presetName, presetSystem, editor }: {
  blocks: AnatomyBlock[];
  responseSchema?: ResponseSchema;
  type: AIRequestType;
  mode: AnatomyViewMode;
  onJump: (target: PromptJumpTarget) => void;
  /** The preset that fills what the field's text does not. */
  presetName: string;
  /** The system card shows that preset's prompt, not the field's own text. */
  presetSystem: boolean;
  editor?: ReactNode;
}) {
  const { t } = useTranslation('game');
  const { jumpTo, chipJumpTo } = useAnatomyJumps(type, onJump);
  const title = (role: AnatomyBlock['role']) => {
    switch (role) {
      case 'system': return t(($) => $.game.requestAnatomy.systemPrompt);
      case 'user': return t(($) => $.game.requestAnatomy.userMessage);
      case 'assistant': return t(($) => $.game.requestAnatomy.aiMessage);
    }
  };
  /** Whose text a message's card shows. */
  const source = (block: AnatomyBlock) => {
    const fromPreset = t(($) => $.game.requestAnatomy.fromPreset, { preset: presetName });
    if (block.role === 'system') return presetSystem ? fromPreset : t(($) => $.game.requestAnatomy.worldsPrompt);
    // A message that no prompt wrote into comes from the example turns.
    return block.runs.some((run) => run.source) ? fromPreset : t(($) => $.game.requestAnatomy.exampleStory);
  };
  return (
    <div className="flex flex-col gap-2">
      {blocks.map((block, i) => (
        <Part key={i} title={title(block.role)} hint={source(block)} own={block.role === 'system'}>
          {block.role === 'system' && editor ? editor : (
            <div className="px-3 py-2">
              <BlockBody asField block={block} blockIndex={i} mode={mode} jumpTo={jumpTo} chipJumpTo={chipJumpTo} />
            </div>
          )}
        </Part>
      ))}
      {responseSchema && (
        <Part title={t(($) => $.game.requestAnatomy.jsonShape)} hint={t(($) => $.game.requestAnatomy.jsonShapeHint)}>
          <SchemaText responseSchema={responseSchema} className="px-3 py-2" />
        </Part>
      )}
    </div>
  );
}
