import { useTranslation } from 'react-i18next';
import { ModelDownloadBar, toMegabytes } from '@/components/formaquestion/ModelDownloadBar';
import { ContributeQuestion } from '@/components/game/ContributeQuestion';
import { Button } from '@/components/ui/button';
import { FieldError } from '@/components/ui/typography';
import { useSettings } from '@/contexts/SettingsContext';
import { characterMentions, useCharacterMentionsState } from '@/lib/coref/characterMentionsApp';
import { useMentionsErrorText } from '@/lib/coref/useMentionsErrorText';
import { usePlannedDownloadSize } from '@/lib/coref/usePlannedDownloadSize';
import { MentionsPreviewButton } from './MentionsPreview';
import { StoryCard } from './StoryCard';

/** The Character Mentions offer: Show Me in Morphie's place opens a preview of the feature (Q65). Turn On starts the Settings toggle's
 *  download, which then shows in the card, with the Contribute Corrections question when `asking`. */
export function MentionsStoryCard({ accepted, onTurnOn, onNotNow, asking = false, onAnswer, previewOpen, className }: {
  accepted: boolean;
  onTurnOn: () => void;
  onNotNow: () => void;
  asking?: boolean;
  onAnswer?: (yes: boolean) => void;
  /** Opens the larger preview at mount (DEV dev-router). */
  previewOpen?: boolean;
  className?: string;
}) {
  const { t } = useTranslation('game');
  const { characterMentionsModel: choice } = useSettings();
  const { status, progress } = useCharacterMentionsState();
  const error = useMentionsErrorText();
  const size = usePlannedDownloadSize(choice, true);

  return (
    <StoryCard
      className={className}
      testId="mentions-story-card"
      ariaLabel={t(($) => $.game.road.mentions.title)}
      title={t(($) => $.game.road.mentions.cardTitle)}
      body={size === null
        ? t(($) => $.game.road.mentions.cardBody)
        : t(($) => $.game.road.mentions.cardBodySized, { megabytes: toMegabytes(size) })}
      media={<MentionsPreviewButton defaultOpen={previewOpen} />}
      actionLabel={t(($) => $.game.road.mentions.turnOn)}
      onAction={accepted ? undefined : onTurnOn}
      onNotNow={accepted && status !== 'error' ? undefined : onNotNow}
    >
      {accepted && (
        <div className="mt-2 space-y-3">
          {status === 'error' ? (
            <div className="flex items-center gap-2">
              <FieldError as="span">{error}</FieldError>
              <Button variant="outline" size="sm" onClick={() => characterMentions().retry()}>{t(($) => $.game.characterMentionsRows.retry)}</Button>
            </div>
          ) : status !== 'ready' && <ModelDownloadBar progress={progress} />}
          {/* A failed download offers Not Now instead; the first correction asks then. */}
          {asking && onAnswer && status !== 'error' && <ContributeQuestion onAnswer={onAnswer} />}
        </div>
      )}
    </StoryCard>
  );
}
