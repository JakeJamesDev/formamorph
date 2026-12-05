import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import type { SendOutcome } from '@/components/corrections/useStringCorrection';

interface CorrectionOutcomeProps {
  outcome: SendOutcome | null;
  sending: boolean;
  voting: boolean;
  onReplace: (correctionId: string) => void;
  onVote: (correctionId: string) => void;
}

/** The line under Send: sent, a refusal in words, or the offer to replace or vote. */
export function CorrectionOutcome({ outcome, sending, voting, onReplace, onVote }: CorrectionOutcomeProps) {
  const { t } = useTranslation('shared');
  if (!outcome) return null;
  if (outcome.kind === 'sent') return <span role="status">{t(($) => $.shared.corrections.detail.sent)}</span>;
  if (outcome.kind === 'error') return <span role="alert" className="text-destructive">{outcome.message}</span>;
  if (outcome.kind === 'replace') {
    return (
      <span role="alert" className="flex flex-wrap items-center gap-2">
        <span>
          {t(($) => $.shared.corrections.detail.alreadyPending)}
          {outcome.votes > 0 && <> {t(($) => $.shared.corrections.detail.votesStay, { count: outcome.votes })}</>}
        </span>
        <Button type="button" size="xs" variant="outline" disabled={sending} onClick={() => onReplace(outcome.correctionId)}>
          {t(($) => $.shared.corrections.detail.replace)}
        </Button>
      </span>
    );
  }
  return (
    <span role="alert" className="flex flex-wrap items-center gap-2">
      <span>
        {outcome.withdrew && <>{t(($) => $.shared.corrections.detail.replaceWithdrew)} </>}
        {t(($) => $.shared.corrections.detail.duplicate)}
      </span>
      <Button type="button" size="xs" variant="outline" disabled={voting} onClick={() => onVote(outcome.correctionId)}>
        {t(($) => $.shared.corrections.detail.voteForIt)}
      </Button>
    </span>
  );
}
