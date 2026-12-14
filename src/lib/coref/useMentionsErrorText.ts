import { useTranslation } from 'react-i18next';
import { useCharacterMentionsState } from './characterMentionsApp';

/** The last failure of the Character Mentions model in words, or null. A model that does not start is not a failed download. */
export function useMentionsErrorText(): string | null {
  const { t } = useTranslation('game');
  const { error, failed } = useCharacterMentionsState();
  if (error === null) return null;
  return failed === 'start'
    ? t(($) => $.game.characterMentionsRows.startFailed, { error })
    : t(($) => $.game.characterMentionsRows.downloadFailed, { error });
}
