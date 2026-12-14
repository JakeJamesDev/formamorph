/** The app's one downloads module, wired to its clients and the settings, and the hooks that read it. */
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { useSettings } from '@/contexts/SettingsContext';
import { DEFAULT_CHARACTER_MENTIONS_MODEL } from '@/contexts/settingsDefaults';
import type { CharacterMentionsSettings, CorefModelChoice } from '@/lib/coref/characterMentions';
import { characterMentions } from '@/lib/coref/characterMentionsApp';
import { useDevRoute } from '@/lib/devRouter';
import { isEnglishLanguage } from '@/lib/languages';
import { cachedImageBytes, clearCachedImages } from '@/lib/remoteImageCache';
import { characterMentionsDownload } from './characterMentionsDownload';
import { createDownloads, type Downloads, type DownloadItem } from './downloads';
import { downloadSampleOf, sampleDownloads } from './downloadSamples';
import { linkedImagesDownload } from './linkedImagesDownload';

/** The settings the items read, as the app root last published them. */
interface PublishedSettings extends CharacterMentionsSettings {
  setEnabled: (enabled: boolean) => void;
  setChoice: (choice: CorefModelChoice) => void;
}

let published: PublishedSettings = {
  enabled: false, choice: DEFAULT_CHARACTER_MENTIONS_MODEL, blocked: false, setEnabled: () => {}, setChoice: () => {},
};
const settingsListeners = new Set<() => void>();

let instance: Downloads | null = null;

export function downloads(): Downloads {
  // The order of the list.
  instance ??= createDownloads([
    characterMentionsDownload({
      controller: characterMentions(),
      settings: {
        get: () => published,
        setEnabled: (enabled) => published.setEnabled(enabled),
        setChoice: (choice) => published.setChoice(choice),
        subscribe: (listener) => { settingsListeners.add(listener); },
      },
    }),
    linkedImagesDownload({ bytes: cachedImageBytes, clear: clearCachedImages }),
  ]);
  return instance;
}

/** The module a view reads. DEV dev-router: `fixture=downloads-<sample>` gives one over made-up items. */
export function useDownloadsSource(): Downloads {
  const route = useDevRoute();
  const sample = import.meta.env.DEV ? downloadSampleOf(route?.fixture) : undefined;
  return useMemo(() => (sample ? sampleDownloads(sample) : downloads()), [sample]);
}

/** The items of `source`, live. */
export function useDownloadItems(source: Downloads): readonly DownloadItem[] {
  return useSyncExternalStore(source.subscribe, source.getItems);
}

/** Gives the module the settings its items read and set. Mounted once, at the app root. */
export function useDownloadsSync(): void {
  const { characterMentions: enabled, setCharacterMentions, characterMentionsModel: choice, setCharacterMentionsModel, language } = useSettings();
  const { i18n } = useTranslation('game');
  const blocked = !isEnglishLanguage(language);
  useEffect(() => {
    published = { enabled, choice, blocked, setEnabled: setCharacterMentions, setChoice: setCharacterMentionsModel };
    // The items hold setting names, so a UI Language change reads them again too.
    settingsListeners.forEach((listener) => listener());
  }, [enabled, choice, blocked, setCharacterMentions, setCharacterMentionsModel, i18n.language]);
}
