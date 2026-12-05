import type { AiToolRound, AiToolRoundFailure } from '@/lib/aiRequest/toolLoop';
import { ToolText } from '@/components/prompt/ToolText';
import { cn } from '@/lib/utils';
import { useTranslation } from 'react-i18next';
import { i18n } from '@/i18n/instance';

function failureLabel(failure: AiToolRoundFailure): string {
  switch (failure) {
    case 'arguments': return i18n.t(($) => $.game.toolRounds.failure.arguments);
    case 'handler': return i18n.t(($) => $.game.toolRounds.failure.handler);
    case 'script': return i18n.t(($) => $.game.toolRounds.failure.script);
    case 'timeout': return i18n.t(($) => $.game.toolRounds.failure.timeout);
    case 'unknown': return i18n.t(($) => $.game.toolRounds.failure.unknown);
    case 'limit': return i18n.t(($) => $.game.toolRounds.failure.limit);
  }
}

const PART_TITLE = 'text-helper text-muted-foreground';

/** The tool rounds one request ran before its reply, as the AI Context viewer shows them. */
export function ToolRoundsView({ rounds }: { rounds: readonly AiToolRound[] }) {
  const { t } = useTranslation('game');
  return (
    <div className="flex flex-col gap-2">
      {rounds.map((round) => (
        <div key={round.index} role="group" aria-label={t(($) => $.game.toolRounds.round, { index: round.index })} className="flex flex-col gap-2 rounded-lg border border-border p-3">
          <h5 className="text-label font-semibold">{t(($) => $.game.toolRounds.round, { index: round.index })}</h5>
          {round.reasoning.trim() && (
            <div>
              <p className={PART_TITLE}>{t(($) => $.game.toolRounds.reasoning)}</p>
              <p className="whitespace-pre-wrap break-words text-label">{round.reasoning}</p>
            </div>
          )}
          {round.content.trim() && (
            <div>
              <p className={PART_TITLE}>{t(($) => $.game.toolRounds.content)}</p>
              <p className="whitespace-pre-wrap break-words text-label">{round.content}</p>
            </div>
          )}
          {round.calls.map((call) => (
            // A call later rounds leave out reads struck through.
            <div key={call.id} className={cn('flex flex-col gap-1 min-w-0', call.unseen && 'line-through')}>
              <p className="flex flex-wrap items-baseline gap-2">
                {call.unseen ? <del className="font-mono text-label">{call.name}</del> : <span className="font-mono text-label">{call.name}</span>}
                {call.failure && (
                  <span className="rounded bg-destructive/15 px-1.5 py-0.5 text-meta text-destructive">{failureLabel(call.failure)}</span>
                )}
              </p>
              <p className={PART_TITLE}>{t(($) => $.game.toolRounds.arguments)}</p>
              <ToolText text={call.arguments} testId="tool-call-arguments" />
              <p className={PART_TITLE}>{t(($) => $.game.toolRounds.result)}</p>
              <ToolText text={call.result} testId="tool-call-result" />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
