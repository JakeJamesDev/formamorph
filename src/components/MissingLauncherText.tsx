import { Trans, useTranslation } from 'react-i18next';

/** Why a Windows copy with no launcher can't install an update, and how to replace it with the full version. */
export function MissingLauncherText() {
  const { t } = useTranslation('game');
  return <Trans t={t} i18nKey={($) => $.game.updates.missingLauncher} components={{ strong: <strong /> }} />;
}
