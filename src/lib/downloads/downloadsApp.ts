/** The app's one downloads module, wired to its clients and the settings, and the hooks that read it. */
import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { changeHelpSettings, currentHelpSettings, subscribeHelpSettings } from '@/components/formaquestion/useHelpSettings';
import { useSettings } from '@/contexts/SettingsContext';
import { DEFAULT_CHARACTER_MENTIONS_MODEL } from '@/contexts/settingsDefaults';
import type { CharacterMentionsSettings, CorefModelChoice } from '@/lib/coref/characterMentions';
import { characterMentions } from '@/lib/coref/characterMentionsApp';
import { useDevRoute, type DevRoute } from '@/lib/devRouter';
import { embeddingModelNeeds, needsEmbeddingModel, type EmbeddingModelSettings, type EmbeddingModelUseValues } from '@/lib/embeddingModelNeeds';
import { isEmbeddingModelReady } from '@/lib/embeddingWorkerClient';
import { semanticDownloadMayStart } from '@/lib/firstTimeFlow';
import { isSemanticModelTold } from '@/lib/firstTimeFlowStore';
import { isEnglishLanguage } from '@/lib/languages';
import { cachedImageBytes, clearCachedImages } from '@/lib/remoteImageCache';
import { voiceModel } from '@/lib/tts/voiceModelApp';
import { characterMentionsDownload } from './characterMentionsDownload';
import { createDownloads, type DownloadActivity, type DownloadItem, type Downloads } from './downloads';
import { downloadSampleOf, sampleDownloads } from './downloadSamples';
import { linkedImagesDownload } from './linkedImagesDownload';
import { nvidiaEngineDownload } from './nvidiaEngineDownload';
import { semanticModelDownload } from './semanticModelDownload';
import { textToSpeechDownload } from './textToSpeechDownload';

/** The settings the items read, as the app root last published them. */
interface PublishedSettings extends CharacterMentionsSettings {
  setEnabled: (enabled: boolean) => void;
  setChoice: (choice: CorefModelChoice) => void;
  semantic: EmbeddingModelSettings;
  changeSemantic: (values: EmbeddingModelUseValues) => void;
}

/** One setter for each setting that uses the model, so a new one does not compile without it. */
type UseValues = Required<EmbeddingModelUseValues>;
type UseSetters = { [K in keyof UseValues]: (value: UseValues[K]) => void };

let published: PublishedSettings = {
  enabled: false, choice: DEFAULT_CHARACTER_MENTIONS_MODEL, blocked: false, setEnabled: () => {}, setChoice: () => {},
  semantic: {
    memoryDigests: false, limitMemories: false, memoryLimit: 0, memoryPriority: 0, sceneRecall: false, semanticLore: false,
    // eslint-disable-next-line i18next/no-literal-string -- a mode id
    thinkingMode: 'off', characterDiaries: false, limitDiaryEntries: false, diaryEntryLimit: 0, diaryPriority: 0,
  },
  changeSemantic: () => {},
};
const settingsListeners = new Set<() => void>();
const onSettings = (listener: () => void) => { settingsListeners.add(listener); };

let instance: Downloads | null = null;

export function downloads(): Downloads {
  // The order of the list.
  instance ??= createDownloads([
    semanticModelDownload({
      settings: { get: () => published.semantic, change: (values) => published.changeSemantic(values), subscribe: onSettings },
      search: {
        isOn: () => currentHelpSettings().sources.semantic,
        turnOff: () => changeHelpSettings({ semanticOffer: 'decided', sources: { semantic: false } }),
        remember: () => {
          const { semanticOffer, sources: { semantic } } = currentHelpSettings();
          return () => changeHelpSettings({ semanticOffer, sources: { semantic } });
        },
        subscribe: (listener) => { subscribeHelpSettings(listener); },
      },
    }),
    characterMentionsDownload({
      controller: characterMentions(),
      settings: {
        get: () => published,
        setEnabled: (enabled) => published.setEnabled(enabled),
        setChoice: (choice) => published.setChoice(choice),
        subscribe: onSettings,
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
  const {
    characterMentions: enabled, setCharacterMentions, characterMentionsModel: choice, setCharacterMentionsModel, language,
    memoryDigests, limitMemories, memoryLimit, memoryPriority, sceneRecall, semanticLore, thinkingMode, characterDiaries, limitDiaryEntries,
    diaryEntryLimit, diaryPriority, setMemoryPriority, setSceneRecall, setSemanticLore, setDiaryPriority,
  } = useSettings();
  const { i18n } = useTranslation('game');
  const blocked = !isEnglishLanguage(language);
  const semantic = useMemo((): EmbeddingModelSettings => ({
    memoryDigests, limitMemories, memoryLimit, memoryPriority, sceneRecall, semanticLore, thinkingMode, characterDiaries, limitDiaryEntries,
    diaryEntryLimit, diaryPriority,
  }), [memoryDigests, limitMemories, memoryLimit, memoryPriority, sceneRecall, semanticLore, thinkingMode, characterDiaries, limitDiaryEntries,
    diaryEntryLimit, diaryPriority]);
  const changeSemantic = useCallback((values: EmbeddingModelUseValues) => {
    const setters: UseSetters = {
      memoryPriority: setMemoryPriority, sceneRecall: setSceneRecall, semanticLore: setSemanticLore, diaryPriority: setDiaryPriority,
    };
    const set = <K extends keyof UseValues>(key: K) => setters[key]((values as UseValues)[key]);
    (Object.keys(values) as (keyof UseValues)[]).forEach(set);
  }, [setMemoryPriority, setSceneRecall, setSemanticLore, setDiaryPriority]);
  useEffect(() => {
    published = {
      enabled, choice, blocked, setEnabled: setCharacterMentions, setChoice: setCharacterMentionsModel, semantic, changeSemantic,
    };
    // The items hold setting names, so a UI Language change reads them again too.
    settingsListeners.forEach((listener) => listener());
  }, [enabled, choice, blocked, setCharacterMentions, setCharacterMentionsModel, semantic, changeSemantic, i18n.language]);
}

/** Tries a missing Semantic Model again, for a player who was told of it and whose settings need it. */
async function retrySemanticModel(): Promise<void> {
  const wanted = () => semanticDownloadMayStart({
    told: isSemanticModelTold(), needed: needsEmbeddingModel(embeddingModelNeeds(published.semantic)), onDevice: isEmbeddingModelReady(),
  });
  if (!wanted()) return;
  // The browser can clear its cache after the last look. The settings can go off while it answers.
  await downloads().look('semanticModel');
  if (wanted()) downloads().download('semanticModel');
}

/** One try each time the connection returns. Mounted once, at the app root. */
export function useSemanticModelRetry(): void {
  useEffect(() => {
    const retry = () => { void retrySemanticModel(); };
    window.addEventListener('online', retry);
    return () => window.removeEventListener('online', retry);
  }, []);
}
