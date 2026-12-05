import { useTranslation } from 'react-i18next';
import type { PublicCorrection } from '@/types';
import { CorrectionEntryText } from '@/components/corrections/CorrectionEntryText';
import { CorrectionVoteButton } from '@/components/corrections/CorrectionVoteButton';

interface OtherCorrectionsListProps {
  corrections: PublicCorrection[];
  onVote: (correction: PublicCorrection, voted: boolean) => void;
  /** The correction whose vote is on its way. */
  busyId?: string | null;
}

/** Pending corrections of one string, most votes first, each with its vote button. */
export function OtherCorrectionsList({ corrections, onVote, busyId = null }: OtherCorrectionsListProps) {
  const { t } = useTranslation('shared');

  if (corrections.length === 0) {
    return <p className="text-label text-muted-foreground">{t(($) => $.shared.corrections.others.none)}</p>;
  }

  return (
    <ul className="space-y-2" aria-label={t(($) => $.shared.corrections.others.title)}>
      {corrections.map((correction) => (
        <li key={correction.id} data-correction-id={correction.id} className="flex items-start gap-2 text-label">
          <CorrectionVoteButton
            correction={correction}
            busy={busyId === correction.id}
            onVote={(voted) => onVote(correction, voted)}
          />
          <div className="min-w-0 flex-1">
            <CorrectionEntryText entry={correction.proposed} />
            {correction.mine && <span className="block text-meta text-muted-foreground">{t(($) => $.shared.corrections.others.yours)}</span>}
            {correction.writtenAgainst && (
              <span className="block text-meta text-muted-foreground">
                {t(($) => $.shared.corrections.others.olderEnglish)} <CorrectionEntryText entry={correction.writtenAgainst} />
              </span>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
