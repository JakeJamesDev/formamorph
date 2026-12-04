// Fixture: strings a player never reads, in a listed area.
import { useTranslation } from 'react-i18next';

export function NotUserFacing() {
  const { t } = useTranslation('game');
  return (
    <div className="flex items-center gap-2" data-testid="greeting-row" id="greeting">
      <span>{t('game.library.enterGroupName')}</span>
    </div>
  );
}
