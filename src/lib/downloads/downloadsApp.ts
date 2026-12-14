/** The app's one downloads module, wired to its clients and the settings, and the hooks that read it. */
import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { useSettings } from '@/contexts/SettingsContext';
import { DEFAULT_CHARACTER_MENTIONS_MODEL } from '@/contexts/settingsDefaults';
import type { CharacterMentionsSettings, CorefModelChoice } from '@/lib/coref/characterMentions';
import { characterMentions } from '@/lib/coref/characterMentionsApp';
import { useDevRoute, type DevRoute } from '@/lib/devRouter';
import { isEnglishLanguage } from '@/lib/languages';
import { cachedImageBytes, clearCachedImages } from '@/lib/remoteImageCache';
import { voiceModel } from '@/lib/tts/voiceModelApp';
import { characterMentionsDownload } from './characterMentionsDownload';
import { createDownloads, type DownloadActivity, type DownloadItem, type Downloads } from './downloads';
import { downloadSampleOf, sampleDownloads } from './downloadSamples';
import { linkedImagesDownload } from './linkedImagesDownload';
import { nvidiaEngineDownload } from './nvidiaEngineDownload';
import { textToSpeechDownload } from './textToSpeechDownload';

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
    textToSpeechDownload(voiceModel()),
    nvidiaEngineDownload(window.formamorphDesktop),
    linkedImagesDownload({ bytes: cachedImageBytes, clear: clearCachedImages }),
  ]);
  return instance;
}

/** DEV: one sample module per route, so the circle and the list show the same items. */
const samples = new WeakMap<DevRoute, Downloads>();

/** The module a view reads. DEV dev-router: `downloads=<sample>` gives one over made-up items. */
export function useDownloadsSource(): Downloads {
  const route = useDevRoute();
  return useMemo(() => {
    const sample = import.meta.env.DEV && route ? downloadSampleOf(route) : undefined;
    if (!route || !sample) return downloads();
    const source = samples.get(route) ?? sampleDownloads(sample);
    samples.set(route, source);
    return source;
  }, [route]);
}

/** The items of `source`, live. */
export function useDownloadItems(source: Downloads): readonly DownloadItem[] {
  return useSyncExternalStore(source.subscribe, source.getItems);
}

/** What the circle shows of `source`, live. It draws again only when that changes. */
export function useDownloadActivity(source: Downloads): DownloadActivity {
  return useSyncExternalStore(source.subscribe, source.getActivity);
}

/** Opens Settings at the list of downloads, over any view. */
export function useOpenDownloads(): () => void {
  const { requestSurface } = useSettings();
  // eslint-disable-next-line i18next/no-literal-string -- a surface target
  return useCallback(() => requestSurface({ id: 'settings.data', target: 'downloads' }), [requestSurface]);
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
