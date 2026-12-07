import { useTranslation } from 'react-i18next';
import { Fragment } from 'react';
import type { BubbleAction } from '@/lib/bubbleActions';
import { CONTINUE_CHOICE, choiceWordCount } from '@/lib/choices';
import { BubbleActionButton } from './BubbleMenu';
import { ChoiceText, type ChoicePress } from './ChatChoices';
import { useRowReveal } from '@/lib/useRowReveal';

const ROW = [
  'flex min-w-0 flex-1 items-start px-3 py-2 text-left text-foreground transition-colors',
  'hover:bg-primary/10',
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary',
  'aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:focus-visible:ring-primary-foreground',
  'disabled:pointer-events-none',
].join(' ');

/** Choice rows, a separated continue action, and the block's action icons. */
export function ChoiceRows({ choices, showContinue, disabled, isSelected, continueSelected, choicePress, actions, stream = false }: {
  choices: string[];
  /** Stream new choices in word by word, as after a live turn's narration. */
  stream?: boolean;
  showContinue: boolean;
  disabled: boolean;
  /** Whether a generated choice shows as picked: staged in the input, or taken on a past page. */
  isSelected: (choice: string, index: number) => boolean;
  /** Whether the continue row shows as picked. */
  continueSelected: boolean;
  choicePress: ChoicePress;
  actions: BubbleAction[];
}) {
  const { t } = useTranslation('play');
  const rows = showContinue ? [...choices, CONTINUE_CHOICE] : choices;
  // What each row shows; Continue stages its prompt copy and shows its catalog label.
  const continueLabel = t(($) => $.play.choices.continueStory);
  const shown = showContinue ? [...choices, continueLabel] : choices;
  const reveal = useRowReveal(shown, choiceWordCount, stream);
  if (rows.length === 0 && actions.length === 0) return null;
  const actionButtons = actions.map((action) => (
    <BubbleActionButton key={action.key} action={action} className={showContinue ? 'h-auto w-10 rounded-none border-0' : undefined} />
  ));

  return (
    <div data-testid="choice-rows" className="mt-4">
      {rows.length > 0 && (
        // The box enters with its first row; each later row enters on its own.
        <div className="overflow-hidden rounded-md border border-border" style={reveal.row(0)}>
          {rows.map((choice, index) => {
            if (!reveal.shown(index)) return null;
            const isContinue = index === choices.length;
            const selected = isContinue ? continueSelected : isSelected(choice, index);
            return (
              <Fragment key={index}>
                {isContinue && choices.length > 0 && (
                  <div className="mx-3 mt-2 mb-1.5 flex items-center gap-3 text-muted-foreground" style={reveal.row(index)} aria-hidden>
                    <span className="h-hairline flex-1 bg-border" />
                    <span className="text-helper">{t(($) => $.play.choices.or)}</span>
                    <span className="h-hairline flex-1 bg-border" />
                  </div>
                )}
                <div className="flex items-stretch" style={index > 0 ? reveal.row(index) : undefined}>
                  <button
                    type="button"
                    className={`${ROW}${!isContinue && index > 0 ? ' border-t border-border' : ''}${disabled && !selected ? ' opacity-50' : ''}`}
                    aria-pressed={selected}
                    disabled={disabled}
                    {...choicePress(choice, index)}
                  >
                    {/* On the primary fill the dialogue color loses contrast, so a picked row's quotes inherit. */}
                    <span className="min-w-0 flex-1 break-words">
                      {!reveal.streaming && isContinue
                        ? continueLabel
                        : <ChoiceText choice={shown[index]} plainQuotes={selected} word={reveal.streaming ? (w) => reveal.word(index, w) : undefined} />}
                    </span>
                  </button>
                  {isContinue && actions.length > 0 && (
                    <>
                      <span aria-hidden className="my-2 w-hairline shrink-0 bg-border" />
                      <div className="flex shrink-0">{actionButtons}</div>
                    </>
                  )}
                </div>
              </Fragment>
            );
          })}
        </div>
      )}
      {!showContinue && actions.length > 0 && (
        <div className="flex justify-end">
          {actionButtons}
        </div>
      )}
    </div>
  );
}
