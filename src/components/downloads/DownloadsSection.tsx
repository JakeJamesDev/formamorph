import { useTranslation } from 'react-i18next';
import { Section } from '@/components/SettingsRows';
import { useDownloadsSource } from '@/lib/downloads/downloadsApp';
import { DownloadsList } from './DownloadsList';

/** Settings › Data › Downloads. It reads the module itself, so progress never draws the rest of Settings again. */
export function DownloadsSection() {
  const { t } = useTranslation('game');
  return (
    <Section title={t(($) => $.game.downloads.title)}>
      <DownloadsList source={useDownloadsSource()} />
    </Section>
  );
}
