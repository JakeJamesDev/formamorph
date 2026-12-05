import { ThumbsUp } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Tip } from '@/components/ui/tooltip';
import type { PublicCorrection } from '@/types';

interface CorrectionVoteButtonProps {
  correction: Pick<PublicCorrection, 'votes' | 'voted' | 'mine'>;
  /** Asks for the opposite of the current vote. */
  onVote: (voted: boolean) => void;
  busy?: boolean;
}

/** A vote for one correction, with its count. Pressed when the person voted; off on their own correction. */
export function CorrectionVoteButton({ correction, onVote, busy = false }: CorrectionVoteButtonProps) {
  const { t } = useTranslation('shared');
  const { votes, voted, mine } = correction;
  const tip = mine
    ? t(($) => $.shared.corrections.vote.own)
    : voted ? t(($) => $.shared.corrections.vote.takeBack) : t(($) => $.shared.corrections.vote.add);

  return (
    <Tip tip={tip} labelsChild={false}>
      {/* The span keeps the tip on a disabled button. Fixed width, so a count change moves nothing. */}
      <span className="inline-flex shrink-0">
        <Button
          type="button"
          size="xs"
          variant={voted ? 'default' : 'outline'}
          className="w-16 gap-1 tabular-nums"
          aria-pressed={voted}
          aria-label={t(($) => $.shared.corrections.vote.label, { count: votes })}
          disabled={mine || busy}
          onClick={() => onVote(!voted)}
        >
          <ThumbsUp aria-hidden className="h-3.5 w-3.5" />
          {votes}
        </Button>
      </span>
    </Tip>
  );
}
