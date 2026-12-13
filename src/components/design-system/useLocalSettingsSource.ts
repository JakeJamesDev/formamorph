import { useMemo, useState, type Dispatch, type SetStateAction } from 'react';
import type { SettingsSource } from '@/components/modals/settingsSource';
import { settingsOptions } from '@/components/modals/settingsCopy';
import {
  DEFAULT_CONTINUE_CHOICE, DEFAULT_IMAGE_ATTACHMENTS, DEFAULT_FONT, DEFAULT_FONT_TUNINGS, DEFAULT_NARRATION_FONT, DEFAULT_NARRATION_LAYOUT,
  DEFAULT_NARRATION_LINE_HEIGHT, DEFAULT_NARRATION_SCALE, DEFAULT_QUOTE_COLOR, DEFAULT_QUOTE_COLOR_DARK,
  DEFAULT_QUOTE_COLOR_LIGHT, DEFAULT_QUOTE_ITALIC, DEFAULT_CHARACTER_MENTIONS, DEFAULT_CHARACTER_MENTIONS_MODEL, DEFAULT_CONTRIBUTE_CORRECTIONS, DEFAULT_SCENE_IMAGE_AUTO, DEFAULT_WEATHER_BACKGROUND, DEFAULT_WEATHER_FOREGROUND, DEFAULT_SEASONAL_SCENES, DEFAULT_MUSIC_VOLUME, DEFAULT_THEME_COLOR,
} from '@/contexts/settingsDefaults';
import { IDLE_EMBEDDING_MODEL } from '@/lib/embeddingModelState';
import { HIDDEN_SETTING_DEFAULTS } from '@/lib/settingsAdvancedData';
import { FLAT_HOURS_PER_TURN } from '@/lib/gameClock';
import { DEFAULT_REASONING_SETTING, resolveReasoningSetting } from '@/lib/reasoningEffort';
import { withFontTuning } from '@/lib/fontTuning';
import { usePrefersReducedMotion } from '@/lib/usePrefersReducedMotion';
import {
  DEFAULT_REVEAL_BLUR, DEFAULT_REVEAL_BLUR_AMOUNT, DEFAULT_REVEAL_EASING, DEFAULT_REVEAL_FADE,
  DEFAULT_REVEAL_MIN_DURATION, DEFAULT_REVEAL_MIN_STAGGER, DEFAULT_REVEAL_MOVE, DEFAULT_REVEAL_MOVE_DIRECTION,
  DEFAULT_REVEAL_MOVE_DISTANCE, DEFAULT_REVEAL_SCALE, DEFAULT_REVEAL_SCALE_AMOUNT, DEFAULT_REVEAL_SCALE_DIRECTION,
  DEFAULT_REVEAL_SCALE_MODE,
} from '@/lib/narrationRevealConfig';

/** The stored values behind the local source: everything a section reads that is not derived. */
type LocalSettingsValues = Pick<SettingsSource,
  | 'theme' | 'themeColor' | 'fontFamily' | 'fontTunings'
  | 'bgmEnabled' | 'musicVolume' | 'locationBackground' | 'weatherBackground' | 'weatherForeground' | 'seasonalScenes' | 'backgroundOverlay' | 'sceneImageAuto'
  | 'narrationLayout' | 'language' | 'paragraphLimit' | 'markdownOutput' | 'stripLinksAndImages'
  | 'narrationFont' | 'narrationScale' | 'narrationLineHeight' | 'quoteColor' | 'quoteItalic'
  | 'characterMentions' | 'characterMentionsModel' | 'contributeCorrections'
  | 'showReasoning' | 'showSilentRequests'
  | 'revealFade' | 'revealMove' | 'revealMoveDirection' | 'revealMoveDistance'
  | 'revealScale' | 'revealScaleMode' | 'revealScaleDirection' | 'revealScaleAmount'
  | 'revealBlur' | 'revealBlurAmount' | 'revealEasing' | 'revealMinDuration' | 'revealMinStagger'
  | 'choicesEnabled' | 'statUpdatesEnabled' | 'locationChangeEnabled' | 'locationAutoApply' | 'entityMovement'
  | 'thinkingMode' | 'limitActiveCharacters' | 'activeCharacterLimit' | 'nativeReasoning' | 'toolsEnabled'
  | 'memoryDigests' | 'semanticMemory' | 'semanticBandCap' | 'semanticRehydration'
  | 'timeContext' | 'aiClock' | 'fixedTurnHours' | 'semanticLore' | 'describeCharacters' | 'characterDiaries'
  | 'limitNewestDiaryEntries' | 'newestDiaryEntries' | 'relevantDiaryEntries'
  | 'continueChoiceMode' | 'concurrentTurnRequests' | 'imageAttachments'
> & { quoteColorLight: string | null; quoteColorDark: string | null };

/** First-run values. Guarded against a fresh SettingsProvider in this module's test. */
export const LOCAL_SETTINGS_DEFAULTS: LocalSettingsValues = {
  theme: 'system',
  themeColor: DEFAULT_THEME_COLOR,
  fontFamily: DEFAULT_FONT,
  fontTunings: DEFAULT_FONT_TUNINGS,
  bgmEnabled: true,
  musicVolume: DEFAULT_MUSIC_VOLUME,
  locationBackground: true,
  weatherBackground: DEFAULT_WEATHER_BACKGROUND,
  weatherForeground: DEFAULT_WEATHER_FOREGROUND,
  seasonalScenes: DEFAULT_SEASONAL_SCENES,
  backgroundOverlay: 0,
  sceneImageAuto: DEFAULT_SCENE_IMAGE_AUTO,
  narrationLayout: DEFAULT_NARRATION_LAYOUT,
  language: 'English',
  paragraphLimit: HIDDEN_SETTING_DEFAULTS.paragraphLimit,
  markdownOutput: HIDDEN_SETTING_DEFAULTS.markdownOutput,
  stripLinksAndImages: HIDDEN_SETTING_DEFAULTS.stripLinksAndImages,
  narrationFont: DEFAULT_NARRATION_FONT,
  narrationScale: DEFAULT_NARRATION_SCALE,
  narrationLineHeight: DEFAULT_NARRATION_LINE_HEIGHT,
  quoteColor: DEFAULT_QUOTE_COLOR,
  quoteColorLight: DEFAULT_QUOTE_COLOR_LIGHT,
  quoteColorDark: DEFAULT_QUOTE_COLOR_DARK,
  quoteItalic: DEFAULT_QUOTE_ITALIC,
  characterMentions: DEFAULT_CHARACTER_MENTIONS,
  characterMentionsModel: DEFAULT_CHARACTER_MENTIONS_MODEL,
  contributeCorrections: DEFAULT_CONTRIBUTE_CORRECTIONS,
  showReasoning: HIDDEN_SETTING_DEFAULTS.showReasoning,
  showSilentRequests: HIDDEN_SETTING_DEFAULTS.showSilentRequests,
  revealFade: DEFAULT_REVEAL_FADE,
  revealMove: DEFAULT_REVEAL_MOVE,
  revealMoveDirection: DEFAULT_REVEAL_MOVE_DIRECTION,
  revealMoveDistance: DEFAULT_REVEAL_MOVE_DISTANCE,
  revealScale: DEFAULT_REVEAL_SCALE,
  revealScaleMode: DEFAULT_REVEAL_SCALE_MODE,
  revealScaleDirection: DEFAULT_REVEAL_SCALE_DIRECTION,
  revealScaleAmount: DEFAULT_REVEAL_SCALE_AMOUNT,
  revealBlur: DEFAULT_REVEAL_BLUR,
  revealBlurAmount: DEFAULT_REVEAL_BLUR_AMOUNT,
  revealEasing: DEFAULT_REVEAL_EASING,
  revealMinDuration: DEFAULT_REVEAL_MIN_DURATION,
  revealMinStagger: DEFAULT_REVEAL_MIN_STAGGER,
  choicesEnabled: true,
  statUpdatesEnabled: true,
  locationChangeEnabled: true,
  locationAutoApply: false,
  entityMovement: true,
  thinkingMode: 'off',
  limitActiveCharacters: HIDDEN_SETTING_DEFAULTS.limitActiveCharacters,
  activeCharacterLimit: HIDDEN_SETTING_DEFAULTS.activeCharacterLimit,
  nativeReasoning: DEFAULT_REASONING_SETTING,
  toolsEnabled: HIDDEN_SETTING_DEFAULTS.toolsEnabled,
  memoryDigests: HIDDEN_SETTING_DEFAULTS.memoryDigests,
  semanticMemory: HIDDEN_SETTING_DEFAULTS.semanticMemory,
  semanticBandCap: HIDDEN_SETTING_DEFAULTS.semanticBandCap,
  semanticRehydration: HIDDEN_SETTING_DEFAULTS.semanticRehydration,
  timeContext: HIDDEN_SETTING_DEFAULTS.timeContext,
  aiClock: HIDDEN_SETTING_DEFAULTS.aiClock,
  fixedTurnHours: FLAT_HOURS_PER_TURN,
  semanticLore: HIDDEN_SETTING_DEFAULTS.semanticLore,
  describeCharacters: HIDDEN_SETTING_DEFAULTS.describeCharacters,
  characterDiaries: HIDDEN_SETTING_DEFAULTS.characterDiaries,
  limitNewestDiaryEntries: HIDDEN_SETTING_DEFAULTS.limitNewestDiaryEntries,
  newestDiaryEntries: HIDDEN_SETTING_DEFAULTS.newestDiaryEntries,
  relevantDiaryEntries: HIDDEN_SETTING_DEFAULTS.relevantDiaryEntries,
  continueChoiceMode: DEFAULT_CONTINUE_CHOICE,
  concurrentTurnRequests: HIDDEN_SETTING_DEFAULTS.concurrentTurnRequests,
  imageAttachments: DEFAULT_IMAGE_ATTACHMENTS,
};

const systemTheme = (): 'light' | 'dark' =>
  window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';

/**
 * A settings source held in component state. It writes no storage and no root styles; theme persistence
 * and the embedding download report through `report` instead.
 */
export function useLocalSettingsSource(report: (status: string) => void): SettingsSource {
  const [values, setValues] = useState(LOCAL_SETTINGS_DEFAULTS);
  const prefersReducedMotion = usePrefersReducedMotion();

  // Stable setters, so memoized rows skip re-renders the same way they do against the context.
  const setters = useMemo(() => {
    const set = <K extends keyof LocalSettingsValues>(key: K): Dispatch<SetStateAction<LocalSettingsValues[K]>> =>
      (action) => setValues((prev) => ({
        ...prev,
        [key]: typeof action === 'function' ? (action as (p: LocalSettingsValues[K]) => LocalSettingsValues[K])(prev[key]) : action,
      }));
    return {
      setTheme: (theme: LocalSettingsValues['theme']) => {
        set('theme')(theme);
        const label = settingsOptions().theme.find((o) => o.value === theme)?.label ?? theme;
        report(`Settings saves the ${label} theme at this step. The reference kept the app theme.`);
      },
      setThemeColor: set('themeColor'),
      setFontFamily: set('fontFamily'),
      setFontTuning: (font: LocalSettingsValues['fontFamily'], tuning: Parameters<SettingsSource['setFontTuning']>[1]) =>
        set('fontTunings')((prev) => withFontTuning(prev, font, tuning)),
      setBgmEnabled: set('bgmEnabled'),
      setMusicVolume: set('musicVolume'),
      setLocationBackground: set('locationBackground'),
      setWeatherBackground: set('weatherBackground'),
      setWeatherForeground: set('weatherForeground'),
      setSeasonalScenes: set('seasonalScenes'),
      setBackgroundOverlay: set('backgroundOverlay'),
      setSceneImageAuto: set('sceneImageAuto'),
      setNarrationLayout: set('narrationLayout'),
      setLanguage: set('language'),
      setParagraphLimit: set('paragraphLimit'),
      setMarkdownOutput: set('markdownOutput'),
      setStripLinksAndImages: set('stripLinksAndImages'),
      setNarrationFont: set('narrationFont'),
      setNarrationScale: set('narrationScale'),
      setNarrationLineHeight: set('narrationLineHeight'),
      setQuoteColor: set('quoteColor'),
      setQuoteColorLight: set('quoteColorLight'),
      setQuoteColorDark: set('quoteColorDark'),
      setQuoteItalic: set('quoteItalic'),
      setCharacterMentions: set('characterMentions'),
      setCharacterMentionsModel: set('characterMentionsModel'),
      setContributeCorrections: set('contributeCorrections'),
      setShowReasoning: set('showReasoning'),
      setShowSilentRequests: set('showSilentRequests'),
      setRevealFade: set('revealFade'),
      setRevealMove: set('revealMove'),
      setRevealMoveDirection: set('revealMoveDirection'),
      setRevealMoveDistance: set('revealMoveDistance'),
      setRevealScale: set('revealScale'),
      setRevealScaleMode: set('revealScaleMode'),
      setRevealScaleDirection: set('revealScaleDirection'),
      setRevealScaleAmount: set('revealScaleAmount'),
      setRevealBlur: set('revealBlur'),
      setRevealBlurAmount: set('revealBlurAmount'),
      setRevealEasing: set('revealEasing'),
      setRevealMinDuration: set('revealMinDuration'),
      setRevealMinStagger: set('revealMinStagger'),
      setChoicesEnabled: set('choicesEnabled'),
      setStatUpdatesEnabled: set('statUpdatesEnabled'),
      setLocationChangeEnabled: set('locationChangeEnabled'),
      setLocationAutoApply: set('locationAutoApply'),
      setEntityMovement: set('entityMovement'),
      setThinkingMode: set('thinkingMode'),
      setLimitActiveCharacters: set('limitActiveCharacters'),
      setActiveCharacterLimit: set('activeCharacterLimit'),
      setNativeReasoning: set('nativeReasoning'),
      setToolsEnabled: set('toolsEnabled'),
      setMemoryDigests: set('memoryDigests'),
      setSemanticMemory: set('semanticMemory'),
      setSemanticBandCap: set('semanticBandCap'),
      setSemanticRehydration: set('semanticRehydration'),
      setTimeContext: set('timeContext'),
      setAiClock: set('aiClock'),
      setFixedTurnHours: set('fixedTurnHours'),
      setSemanticLore: set('semanticLore'),
      setDescribeCharacters: set('describeCharacters'),
      setCharacterDiaries: set('characterDiaries'),
      setLimitNewestDiaryEntries: set('limitNewestDiaryEntries'),
      setNewestDiaryEntries: set('newestDiaryEntries'),
      setRelevantDiaryEntries: set('relevantDiaryEntries'),
      setContinueChoiceMode: set('continueChoiceMode'),
      setConcurrentTurnRequests: set('concurrentTurnRequests'),
      setImageAttachments: set('imageAttachments'),
      embeddingModel: {
        ...IDLE_EMBEDDING_MODEL,
        missing: true,
        leave: () => {},
        start: () => report('The reference skipped the embedding model download. Settings downloads it at this step.'),
        dispose: () => report('The reference skipped the embedding model unload. Settings unloads it at this step.'),
      },
    };
  }, [report]);

  const resolvedTheme = values.theme === 'system' ? systemTheme() : values.theme;
  const {
    revealFade, revealMove, revealMoveDirection, revealMoveDistance, revealScale, revealScaleMode,
    revealScaleDirection, revealScaleAmount, revealBlur, revealBlurAmount,
  } = values;
  const revealSpec = useMemo(() => ({
    fade: revealFade,
    move: prefersReducedMotion ? false : revealMove, moveDirection: revealMoveDirection, moveDistance: revealMoveDistance,
    scale: prefersReducedMotion ? false : revealScale, scaleMode: revealScaleMode, scaleDirection: revealScaleDirection, scaleAmount: revealScaleAmount,
    blur: revealBlur, blurAmount: revealBlurAmount,
  }), [prefersReducedMotion, revealFade, revealMove, revealMoveDirection, revealMoveDistance, revealScale, revealScaleMode, revealScaleDirection, revealScaleAmount, revealBlur, revealBlurAmount]);

  return {
    ...values,
    ...setters,
    resolvedTheme,
    // The quote color follows the reference theme, since the page's root keeps the app theme.
    quoteColorMode: resolvedTheme,
    activeQuoteColor: resolvedTheme === 'dark' ? values.quoteColorDark : values.quoteColorLight,
    setActiveQuoteColor: resolvedTheme === 'dark' ? setters.setQuoteColorDark : setters.setQuoteColorLight,
    revealSpec,
    prefersReducedMotion,
    reasoningEffort: resolveReasoningSetting(values.nativeReasoning),
    reasoningCapability: null,
    capabilityModelName: null,
    recheckCapability: async () => {},
    imageGenDisabled: false,
  };
}
