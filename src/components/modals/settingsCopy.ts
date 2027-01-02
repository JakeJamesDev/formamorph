/**
 * Every user-facing string the Settings modal shows for a setting: the row label, the one-line
 * description beside its control, the optional `ⓘ` body, and the confirmation dialogs its buttons open.
 *
 * It exists so the modal reads as though it were written in one sitting. The rules the copy follows are
 * asserted in `settingsCopy.test.ts` against this table rather than trusted to review, so a new setting
 * cannot arrive without a description, with a period on one sentence, or with a sentence-case label.
 *
 * Out of scope: the setup guides (`LlmSetupGuide`, `ImageSetupGuide`), which are multi-paragraph
 * tutorials rather than settings, and dynamic status lines, which report what just happened rather than
 * describing a control.
 */
import { i18n } from '@/i18n/instance';

/** One setting row's copy. */
export type SettingCopy = {
  label: string;
  /** The line beside the control. Verb-first or second person, ≤ 12 words, no period on one sentence. */
  description: string;
  /** Markdown shown behind the `ⓘ`. Carries cost, tradeoff, or mechanism — never a restatement. */
  info?: string;
  /** Narration-message fields only: when this message is sent, in terms of app features and the turn —
   *  the timing is runtime-conditional, so it can't be inferred from the field being visible. */
  sentWhen?: string;
  /** Renders the badge. The word itself never appears in `description`. */
  experimental?: true;
};

/** A confirmation dialog's copy. The body is a real sentence, so only the title is length-ruled. */
export type ConfirmCopy = { title: string; description: string };

/** One option inside a segmented row. `help` follows the same rules as a row `description`. */
export type SettingOptionCopy<V extends string = string> = {
  value: V;
  label: string;
  /** The line shown beneath the control while this option is picked. Same rules as a `description`. */
  help: string;
  /** Markdown appended to the row's `ⓘ` while this option is picked, so the cost or mechanism that
   *  doesn't fit `help` is a click away. Authored only where the option has more to say. */
  detail?: string;
  /** Renders the marker on the item itself. The word never appears in `help`. */
  recommended?: true;
};

export const settingsCopy = () => ({
  // ── Display · Appearance ────────────────────────────────────────────────────
  uiLanguage: {
    get label() { return i18n.t(($) => $.settings.copy.uiLanguage.label); },
    get description() { return i18n.t(($) => $.settings.copy.uiLanguage.description); },
    get info() { return i18n.t(($) => $.settings.copy.uiLanguage.info); },
  },
  theme: {
    get label() { return i18n.t(($) => $.settings.copy.theme.label); },
    get description() { return i18n.t(($) => $.settings.copy.theme.description); },
  },
  themeColor: {
    get label() { return i18n.t(($) => $.settings.copy.themeColor.label); },
    get description() { return i18n.t(($) => $.settings.copy.themeColor.description); },
  },
  font: {
    get label() { return i18n.t(($) => $.settings.copy.font.label); },
    get description() { return i18n.t(($) => $.settings.copy.font.description); },
    get info() { return i18n.t(($) => $.settings.copy.font.info); },
  },

  // ── Display · Appearance ────────────────────────────────────────────────────
  seasonalScenes: {
    get label() { return i18n.t(($) => $.settings.copy.seasonalScenes.label); },
    get description() { return i18n.t(($) => $.settings.copy.seasonalScenes.description); },
  },

  // ── Display · Scene ─────────────────────────────────────────────────────────
  backgroundMusic: {
    get label() { return i18n.t(($) => $.settings.copy.backgroundMusic.label); },
    get description() { return i18n.t(($) => $.settings.copy.backgroundMusic.description); },
  },
  musicVolume: {
    get label() { return i18n.t(($) => $.settings.copy.musicVolume.label); },
    get description() { return i18n.t(($) => $.settings.copy.musicVolume.description); },
  },
  locationBackground: {
    get label() { return i18n.t(($) => $.settings.copy.locationBackground.label); },
    get description() { return i18n.t(($) => $.settings.copy.locationBackground.description); },
  },
  backgroundFade: {
    get label() { return i18n.t(($) => $.settings.copy.backgroundFade.label); },
    get description() { return i18n.t(($) => $.settings.copy.backgroundFade.description); },
  },

  // ── Display · Weather ───────────────────────────────────────────────────────
  weatherBackground: {
    get label() { return i18n.t(($) => $.settings.copy.weatherBackground.label); },
    get description() { return i18n.t(($) => $.settings.copy.weatherBackground.description); },
    get info() { return i18n.t(($) => $.settings.copy.weatherBackground.info); },
  },
  weatherForeground: {
    get label() { return i18n.t(($) => $.settings.copy.weatherForeground.label); },
    get description() { return i18n.t(($) => $.settings.copy.weatherForeground.description); },
    get info() { return i18n.t(($) => $.settings.copy.weatherForeground.info); },
  },

  // ── Display · Narration ─────────────────────────────────────────────────────
  narrationLayout: {
    get label() { return i18n.t(($) => $.settings.copy.narrationLayout.label); },
    get description() { return i18n.t(($) => $.settings.copy.narrationLayout.description); },
    get info() { return i18n.t(($) => $.settings.copy.narrationLayout.info); },
  },
  narrationReveal: {
    get label() { return i18n.t(($) => $.settings.copy.narrationReveal.label); },
    get description() { return i18n.t(($) => $.settings.copy.narrationReveal.description); },
  },
  aiLanguage: {
    get label() { return i18n.t(($) => $.settings.copy.aiLanguage.label); },
    get description() { return i18n.t(($) => $.settings.copy.aiLanguage.description); },
    get info() { return i18n.t(($) => $.settings.copy.aiLanguage.info); },
  },
  characterMentions: {
    get label() { return i18n.t(($) => $.game.settingsCopy.copy.characterMentions.label); },
    get description() { return i18n.t(($) => $.game.settingsCopy.copy.characterMentions.description); },
    experimental: true,
    get info() { return i18n.t(($) => $.game.settingsCopy.copy.characterMentions.info); },
  },
  characterMentionsModel: {
    get label() { return i18n.t(($) => $.game.settingsCopy.copy.characterMentionsModel.label); },
    get description() { return i18n.t(($) => $.game.settingsCopy.copy.characterMentionsModel.description); },
  },
  contributeCorrections: {
    get label() { return i18n.t(($) => $.game.settingsCopy.copy.contributeCorrections.label); },
    get description() { return i18n.t(($) => $.game.settingsCopy.copy.contributeCorrections.description); },
    get info() { return i18n.t(($) => $.game.settingsCopy.copy.contributeCorrections.info); },
  },
  paragraphLimit: {
    get label() { return i18n.t(($) => $.settings.copy.paragraphLimit.label); },
    get description() { return i18n.t(($) => $.settings.copy.paragraphLimit.description); },
  },
  markdownFormatting: {
    get label() { return i18n.t(($) => $.settings.copy.markdownFormatting.label); },
    get description() { return i18n.t(($) => $.settings.copy.markdownFormatting.description); },
  },
  stripLinksAndImages: {
    get label() { return i18n.t(($) => $.settings.copy.stripLinksAndImages.label); },
    get description() { return i18n.t(($) => $.settings.copy.stripLinksAndImages.description); },
    get info() { return i18n.t(($) => $.settings.copy.stripLinksAndImages.info); },
  },

  // ── Display · Accessibility ─────────────────────────────────────────────────
  narrationFont: {
    get label() { return i18n.t(($) => $.settings.copy.narrationFont.label); },
    get description() { return i18n.t(($) => $.settings.copy.narrationFont.description); },
    get info() { return i18n.t(($) => $.settings.copy.narrationFont.info); },
  },
  narrationTextSize: {
    get label() { return i18n.t(($) => $.settings.copy.narrationTextSize.label); },
    get description() { return i18n.t(($) => $.settings.copy.narrationTextSize.description); },
  },
  lineSpacing: {
    get label() { return i18n.t(($) => $.settings.copy.lineSpacing.label); },
    get description() { return i18n.t(($) => $.settings.copy.lineSpacing.description); },
  },
  quoteColor: {
    get label() { return i18n.t(($) => $.settings.copy.quoteColor.label); },
    get description() { return i18n.t(($) => $.settings.copy.quoteColor.description); },
    get info() { return i18n.t(($) => $.settings.copy.quoteColor.info); },
  },
  quoteColorLight: {
    get label() { return i18n.t(($) => $.settings.copy.quoteColorLight.label); },
    get description() { return i18n.t(($) => $.settings.copy.quoteColorLight.description); },
    get info() { return i18n.t(($) => $.settings.copy.quoteColorLight.info); },
  },
  quoteColorDark: {
    get label() { return i18n.t(($) => $.settings.copy.quoteColorDark.label); },
    get description() { return i18n.t(($) => $.settings.copy.quoteColorDark.description); },
    get info() { return i18n.t(($) => $.settings.copy.quoteColorDark.info); },
  },
  quoteItalic: {
    get label() { return i18n.t(($) => $.settings.copy.quoteItalic.label); },
    get description() { return i18n.t(($) => $.settings.copy.quoteItalic.description); },
    get info() { return i18n.t(($) => $.settings.copy.quoteItalic.info); },
  },

  // ── Display · Inspection ────────────────────────────────────────────────────
  showReasoning: {
    get label() { return i18n.t(($) => $.settings.copy.showReasoning.label); },
    get description() { return i18n.t(($) => $.settings.copy.showReasoning.description); },
    get info() { return i18n.t(($) => $.settings.copy.showReasoning.info); },
  },
  showSilentRequests: {
    get label() { return i18n.t(($) => $.settings.copy.showSilentRequests.label); },
    get description() { return i18n.t(($) => $.settings.copy.showSilentRequests.description); },
    get info() { return i18n.t(($) => $.settings.copy.showSilentRequests.info); },
  },

  // ── Output · Turn Extras ────────────────────────────────────────────────────
  systemPrompts: {
    get label() { return i18n.t(($) => $.settings.copy.systemPrompts.label); },
    get description() { return i18n.t(($) => $.settings.copy.systemPrompts.description); },
    get info() { return i18n.t(($) => $.settings.copy.systemPrompts.info); },
  },
  moveAutomatically: {
    get label() { return i18n.t(($) => $.settings.copy.moveAutomatically.label); },
    get description() { return i18n.t(($) => $.settings.copy.moveAutomatically.description); },
    get info() { return i18n.t(($) => $.settings.copy.moveAutomatically.info); },
  },
  entityMovement: {
    get label() { return i18n.t(($) => $.settings.copy.entityMovement.label); },
    get description() { return i18n.t(($) => $.settings.copy.entityMovement.description); },
    get info() { return i18n.t(($) => $.settings.copy.entityMovement.info); },
  },

  // ── Output · Reasoning ──────────────────────────────────────────────────────
  thinking: {
    get label() { return i18n.t(($) => $.settings.copy.thinking.label); },
    get description() { return i18n.t(($) => $.settings.copy.thinking.description); },
  },
  limitActiveCharacters: {
    get label() { return i18n.t(($) => $.settings.copy.limitActiveCharacters.label); },
    get description() { return i18n.t(($) => $.settings.copy.limitActiveCharacters.description); },
    get info() { return i18n.t(($) => $.settings.copy.limitActiveCharacters.info); },
  },
  nativeReasoning: {
    get label() { return i18n.t(($) => $.settings.copy.nativeReasoning.label); },
    get description() { return i18n.t(($) => $.settings.copy.nativeReasoning.description); },
    // The reasoning-model caveat for every effort level, said once for the whole control.
    get info() { return i18n.t(($) => $.settings.copy.nativeReasoning.info); },
  },

  // ── Output · Tools ──────────────────────────────────────────────────────────
  tools: {
    get label() { return i18n.t(($) => $.settings.copy.tools.label); },
    get description() { return i18n.t(($) => $.settings.copy.tools.description); },
    experimental: true,
    get info() { return i18n.t(($) => $.settings.copy.tools.info); },
  },

  // ── Output · Memory ─────────────────────────────────────────────────────────
  memorySummaries: {
    get label() { return i18n.t(($) => $.settings.copy.memorySummaries.label); },
    get description() { return i18n.t(($) => $.settings.copy.memorySummaries.description); },
    get info() { return i18n.t(($) => $.settings.copy.memorySummaries.info); },
  },
  limitMemories: {
    get label() { return i18n.t(($) => $.settings.copy.limitMemories.label); },
    get description() { return i18n.t(($) => $.settings.copy.limitMemories.description); },
    get info() { return i18n.t(($) => $.settings.copy.limitMemories.info); },
  },
  memoryPriority: {
    get label() { return i18n.t(($) => $.game.settingsCopy.copy.memoryPriority.label); },
    get description() { return i18n.t(($) => $.settings.copy.memoryPriority.description); },
    get info() { return i18n.t(($) => $.settings.copy.memoryPriority.info); },
  },
  sceneRecall: {
    get label() { return i18n.t(($) => $.game.settingsCopy.copy.sceneRecall.label); },
    get description() { return i18n.t(($) => $.settings.copy.sceneRecall.description); },
    get info() { return i18n.t(($) => $.settings.copy.sceneRecall.info); },
  },
  timeInMemory: {
    get label() { return i18n.t(($) => $.settings.copy.timeInMemory.label); },
    get description() { return i18n.t(($) => $.settings.copy.timeInMemory.description); },
    experimental: true,
    get info() { return i18n.t(($) => $.settings.copy.timeInMemory.info); },
  },
  measuredClock: {
    get label() { return i18n.t(($) => $.settings.copy.measuredClock.label); },
    get description() { return i18n.t(($) => $.settings.copy.measuredClock.description); },
    get info() { return i18n.t(($) => $.settings.copy.measuredClock.info); },
  },
  timePerTurn: {
    get label() { return i18n.t(($) => $.settings.copy.timePerTurn.label); },
    get description() { return i18n.t(($) => $.settings.copy.timePerTurn.description); },
    get info() { return i18n.t(($) => $.settings.copy.timePerTurn.info); },
  },
  semanticLore: {
    get label() { return i18n.t(($) => $.game.settingsCopy.copy.semanticLore.label); },
    get description() { return i18n.t(($) => $.settings.copy.semanticLore.description); },
    get info() { return i18n.t(($) => $.settings.copy.semanticLore.info); },
  },

  // ── Output · Characters ─────────────────────────────────────────────────────
  describeNewCharacters: {
    get label() { return i18n.t(($) => $.settings.copy.describeNewCharacters.label); },
    get description() { return i18n.t(($) => $.settings.copy.describeNewCharacters.description); },
    get info() { return i18n.t(($) => $.settings.copy.describeNewCharacters.info); },
  },
  characterDiaries: {
    get label() { return i18n.t(($) => $.settings.copy.characterDiaries.label); },
    get description() { return i18n.t(($) => $.settings.copy.characterDiaries.description); },
    get info() { return i18n.t(($) => $.settings.copy.characterDiaries.info); },
  },
  limitDiaryEntries: {
    get label() { return i18n.t(($) => $.settings.copy.limitDiaryEntries.label); },
    get description() { return i18n.t(($) => $.settings.copy.limitDiaryEntries.description); },
    get info() { return i18n.t(($) => $.settings.copy.limitDiaryEntries.info); },
  },
  diaryPriority: {
    get label() { return i18n.t(($) => $.game.settingsCopy.copy.diaryPriority.label); },
    get description() { return i18n.t(($) => $.settings.copy.diaryPriority.description); },
    get info() { return i18n.t(($) => $.settings.copy.diaryPriority.info); },
  },

  // ── Output · Choices ────────────────────────────────────────────────────────
  continueTheStory: {
    get label() { return i18n.t(($) => $.settings.copy.continueTheStory.label); },
    get description() { return i18n.t(($) => $.settings.copy.continueTheStory.description); },
    get info() { return i18n.t(($) => $.settings.copy.continueTheStory.info); },
  },

  // ── Output · Attachments ────────────────────────────────────────────────────
  imageAttachments: {
    get label() { return i18n.t(($) => $.settings.copy.imageAttachments.label); },
    get description() { return i18n.t(($) => $.settings.copy.imageAttachments.description); },
    get info() { return i18n.t(($) => $.settings.copy.imageAttachments.info); },
  },

  // ── Output · Performance ────────────────────────────────────────────────────
  concurrentRequests: {
    get label() { return i18n.t(($) => $.settings.copy.concurrentRequests.label); },
    get description() { return i18n.t(($) => $.settings.copy.concurrentRequests.description); },
    get info() { return i18n.t(($) => $.settings.copy.concurrentRequests.info); },
  },

  // ── Endpoints · Text ────────────────────────────────────────────────────────
  textPreset: {
    get label() { return i18n.t(($) => $.settings.copy.textPreset.label); },
    get description() { return i18n.t(($) => $.settings.copy.textPreset.description); },
  },
  endpointUrl: {
    get label() { return i18n.t(($) => $.settings.copy.endpointUrl.label); },
    get description() { return i18n.t(($) => $.settings.copy.endpointUrl.description); },
  },
  apiToken: {
    get label() { return i18n.t(($) => $.settings.copy.apiToken.label); },
    get description() { return i18n.t(($) => $.settings.copy.apiToken.description); },
  },
  modelName: {
    get label() { return i18n.t(($) => $.settings.copy.modelName.label); },
    get description() { return i18n.t(($) => $.settings.copy.modelName.description); },
  },
  contextWindow: {
    get label() { return i18n.t(($) => $.settings.copy.contextWindow.label); },
    get description() { return i18n.t(($) => $.settings.copy.contextWindow.description); },
  },
  maxOutputTokens: {
    get label() { return i18n.t(($) => $.settings.copy.maxOutputTokens.label); },
    get description() { return i18n.t(($) => $.settings.copy.maxOutputTokens.description); },
  },
  endpointTemperature: { get label() { return i18n.t(($) => $.settings.copy.endpointTemperature.label); }, get description() { return i18n.t(($) => $.settings.copy.endpointTemperature.description); } },
  endpointRepetitionPenalty: { get label() { return i18n.t(($) => $.settings.copy.endpointRepetitionPenalty.label); }, get description() { return i18n.t(($) => $.settings.copy.endpointRepetitionPenalty.description); } },
  endpointTopP: { get label() { return i18n.t(($) => $.settings.copy.endpointTopP.label); }, get description() { return i18n.t(($) => $.settings.copy.endpointTopP.description); } },
  endpointTopK: { get label() { return i18n.t(($) => $.settings.copy.endpointTopK.label); }, get description() { return i18n.t(($) => $.settings.copy.endpointTopK.description); } },
  endpointMinP: { get label() { return i18n.t(($) => $.settings.copy.endpointMinP.label); }, get description() { return i18n.t(($) => $.settings.copy.endpointMinP.description); } },
  extraParams: {
    get label() { return i18n.t(($) => $.settings.copy.extraParams.label); },
    get description() { return i18n.t(($) => $.settings.copy.extraParams.description); },
    get info() { return i18n.t(($) => $.settings.copy.extraParams.info); },
  },

  // ── Endpoints · Image ───────────────────────────────────────────────────────
  enableImageGeneration: {
    get label() { return i18n.t(($) => $.settings.copy.enableImageGeneration.label); },
    get description() { return i18n.t(($) => $.settings.copy.enableImageGeneration.description); },
  },
  sceneImages: {
    get label() { return i18n.t(($) => $.settings.copy.sceneImages.label); },
    get description() { return i18n.t(($) => $.settings.copy.sceneImages.description); },
    get info() { return i18n.t(($) => $.settings.copy.sceneImages.info); },
  },
  imageProvider: {
    get label() { return i18n.t(($) => $.settings.copy.imageProvider.label); },
    get description() { return i18n.t(($) => $.settings.copy.imageProvider.description); },
    get info() { return i18n.t(($) => $.settings.copy.imageProvider.info); },
  },
  imageEndpointUrl: {
    get label() { return i18n.t(($) => $.settings.copy.imageEndpointUrl.label); },
    get description() { return i18n.t(($) => $.settings.copy.imageEndpointUrl.description); },
  },
  imageApiToken: {
    get label() { return i18n.t(($) => $.settings.copy.imageApiToken.label); },
    get description() { return i18n.t(($) => $.settings.copy.imageApiToken.description); },
  },
  imageModel: {
    get label() { return i18n.t(($) => $.settings.copy.imageModel.label); },
    get description() { return i18n.t(($) => $.settings.copy.imageModel.description); },
  },
  promptPrefix: {
    get label() { return i18n.t(($) => $.settings.copy.promptPrefix.label); },
    get description() { return i18n.t(($) => $.settings.copy.promptPrefix.description); },
  },
  negativePrompt: {
    get label() { return i18n.t(($) => $.settings.copy.negativePrompt.label); },
    get description() { return i18n.t(($) => $.settings.copy.negativePrompt.description); },
  },
  portraitSize: {
    get label() { return i18n.t(($) => $.settings.copy.portraitSize.label); },
    get description() { return i18n.t(($) => $.settings.copy.portraitSize.description); },
  },
  landscapeSize: {
    get label() { return i18n.t(($) => $.settings.copy.landscapeSize.label); },
    get description() { return i18n.t(($) => $.settings.copy.landscapeSize.description); },
  },
  stepsCfg: {
    get label() { return i18n.t(($) => $.settings.copy.stepsCfg.label); },
    get description() { return i18n.t(($) => $.settings.copy.stepsCfg.description); },
  },
  imageSampler: {
    get label() { return i18n.t(($) => $.settings.copy.imageSampler.label); },
    get description() { return i18n.t(($) => $.settings.copy.imageSampler.description); },
  },
  cleanTags: {
    get label() { return i18n.t(($) => $.settings.copy.cleanTags.label); },
    get description() { return i18n.t(($) => $.settings.copy.cleanTags.description); },
    get info() { return i18n.t(($) => $.settings.copy.cleanTags.info); },
  },
  faceFix: {
    get label() { return i18n.t(($) => $.settings.copy.faceFix.label); },
    get description() { return i18n.t(($) => $.settings.copy.faceFix.description); },
  },
  imageFileName: {
    get label() { return i18n.t(($) => $.settings.copy.imageFileName.label); },
    get description() { return i18n.t(($) => $.settings.copy.imageFileName.description); },
    get info() { return i18n.t(($) => $.settings.copy.imageFileName.info); },
  },
  imageWorkflow: {
    get label() { return i18n.t(($) => $.settings.copy.imageWorkflow.label); },
    get description() { return i18n.t(($) => $.settings.copy.imageWorkflow.description); },
  },
  invokeBoard: {
    get label() { return i18n.t(($) => $.settings.copy.invokeBoard.label); },
    get description() { return i18n.t(($) => $.settings.copy.invokeBoard.description); },
    get info() { return i18n.t(($) => $.settings.copy.invokeBoard.info); },
  },
  invokeEncoder: {
    get label() { return i18n.t(($) => $.settings.copy.invokeEncoder.label); },
    get description() { return i18n.t(($) => $.settings.copy.invokeEncoder.description); },
  },
  // One row, but the label names the base it belongs to — so both spellings are guarded rather than one
  // of them being a literal at the call site.
  invokeVaeZImage: {
    get label() { return i18n.t(($) => $.settings.copy.invokeVaeZImage.label); },
    get description() { return i18n.t(($) => $.settings.copy.invokeVaeZImage.description); },
  },
  invokeVaeAnima: {
    get label() { return i18n.t(($) => $.settings.copy.invokeVaeAnima.label); },
    get description() { return i18n.t(($) => $.settings.copy.invokeVaeAnima.description); },
  },

  // ── Endpoints · Local engine ────────────────────────────────────────────────
  localModel: {
    get label() { return i18n.t(($) => $.settings.copy.localModel.label); },
    get description() { return i18n.t(($) => $.settings.copy.localModel.description); },
  },
  localContextSize: {
    get label() { return i18n.t(($) => $.settings.copy.localContextSize.label); },
    get description() { return i18n.t(($) => $.settings.copy.localContextSize.description); },
    get info() { return i18n.t(($) => $.settings.copy.localContextSize.info); },
  },
  localGpuLayers: {
    get label() { return i18n.t(($) => $.settings.copy.localGpuLayers.label); },
    get description() { return i18n.t(($) => $.settings.copy.localGpuLayers.description); },
    get info() { return i18n.t(($) => $.settings.copy.localGpuLayers.info); },
  },
  localLayers: {
    get label() { return i18n.t(($) => $.settings.copy.localLayers.label); },
    get description() { return i18n.t(($) => $.settings.copy.localLayers.description); },
  },
  localGpu: {
    get label() { return i18n.t(($) => $.settings.copy.localGpu.label); },
    get description() { return i18n.t(($) => $.settings.copy.localGpu.description); },
    get info() { return i18n.t(($) => $.settings.copy.localGpu.info); },
  },
  localGpuDevice: {
    get label() { return i18n.t(($) => $.settings.copy.localGpuDevice.label); },
    get description() { return i18n.t(($) => $.settings.copy.localGpuDevice.description); },
    get info() { return i18n.t(($) => $.settings.copy.localGpuDevice.info); },
  },
  localEngineBackend: {
    get label() { return i18n.t(($) => $.settings.copy.localEngineBackend.label); },
    get description() { return i18n.t(($) => $.settings.copy.localEngineBackend.description); },
    get info() { return i18n.t(($) => $.settings.copy.localEngineBackend.info); },
  },
  localCuda: {
    get label() { return i18n.t(($) => $.game.settingsCopy.copy.localCuda.label); },
    get description() { return i18n.t(($) => $.game.settingsCopy.copy.localCuda.description); },
  },
  localFlashAttention: {
    get label() { return i18n.t(($) => $.settings.copy.localFlashAttention.label); },
    get description() { return i18n.t(($) => $.settings.copy.localFlashAttention.description); },
    get info() { return i18n.t(($) => $.settings.copy.localFlashAttention.info); },
  },
  localParallelRequests: {
    get label() { return i18n.t(($) => $.settings.copy.localParallelRequests.label); },
    get description() { return i18n.t(($) => $.settings.copy.localParallelRequests.description); },
    get info() { return i18n.t(($) => $.settings.copy.localParallelRequests.info); },
  },
  localUnifiedKvCache: {
    get label() { return i18n.t(($) => $.settings.copy.localUnifiedKvCache.label); },
    get description() { return i18n.t(($) => $.settings.copy.localUnifiedKvCache.description); },
    get info() { return i18n.t(($) => $.settings.copy.localUnifiedKvCache.info); },
  },
  localKCacheType: {
    get label() { return i18n.t(($) => $.settings.copy.localKCacheType.label); },
    get description() { return i18n.t(($) => $.settings.copy.localKCacheType.description); },
    get info() { return i18n.t(($) => $.settings.copy.localKCacheType.info); },
  },
  localVCacheType: {
    get label() { return i18n.t(($) => $.settings.copy.localVCacheType.label); },
    get description() { return i18n.t(($) => $.settings.copy.localVCacheType.description); },
    get info() { return i18n.t(($) => $.settings.copy.localVCacheType.info); },
  },
  localKvCacheInRam: {
    get label() { return i18n.t(($) => $.settings.copy.localKvCacheInRam.label); },
    get description() { return i18n.t(($) => $.settings.copy.localKvCacheInRam.description); },
    get info() { return i18n.t(($) => $.settings.copy.localKvCacheInRam.info); },
  },
  localContextOverflow: {
    get label() { return i18n.t(($) => $.settings.copy.localContextOverflow.label); },
    get description() { return i18n.t(($) => $.settings.copy.localContextOverflow.description); },
    get info() { return i18n.t(($) => $.settings.copy.localContextOverflow.info); },
  },
  localAutoLoad: {
    get label() { return i18n.t(($) => $.settings.copy.localAutoLoad.label); },
    get description() { return i18n.t(($) => $.settings.copy.localAutoLoad.description); },
    get info() { return i18n.t(($) => $.settings.copy.localAutoLoad.info); },
  },
  localTemperature: {
    get label() { return i18n.t(($) => $.settings.copy.localTemperature.label); },
    get description() { return i18n.t(($) => $.settings.copy.localTemperature.description); },
    get info() { return i18n.t(($) => $.settings.copy.localTemperature.info); },
  },
  localMaxTokens: {
    get label() { return i18n.t(($) => $.settings.copy.localMaxTokens.label); },
    get description() { return i18n.t(($) => $.settings.copy.localMaxTokens.description); },
    get info() { return i18n.t(($) => $.settings.copy.localMaxTokens.info); },
  },
  localTopP: {
    get label() { return i18n.t(($) => $.settings.copy.localTopP.label); },
    get description() { return i18n.t(($) => $.settings.copy.localTopP.description); },
    get info() { return i18n.t(($) => $.settings.copy.localTopP.info); },
  },
  localTopK: {
    get label() { return i18n.t(($) => $.settings.copy.localTopK.label); },
    get description() { return i18n.t(($) => $.settings.copy.localTopK.description); },
    get info() { return i18n.t(($) => $.settings.copy.localTopK.info); },
  },
  localMinP: {
    get label() { return i18n.t(($) => $.settings.copy.localMinP.label); },
    get description() { return i18n.t(($) => $.settings.copy.localMinP.description); },
    get info() { return i18n.t(($) => $.settings.copy.localMinP.info); },
  },
  localRepetitionPenalty: {
    get label() { return i18n.t(($) => $.settings.copy.localRepetitionPenalty.label); },
    get description() { return i18n.t(($) => $.settings.copy.localRepetitionPenalty.description); },
    get info() { return i18n.t(($) => $.settings.copy.localRepetitionPenalty.info); },
  },

  // ── Prompts · Options ───────────────────────────────────────────────────────
  verbatimTurns: {
    get label() { return i18n.t(($) => $.settings.copy.verbatimTurns.label); },
    get description() { return i18n.t(($) => $.settings.copy.verbatimTurns.description); },
    get info() { return i18n.t(($) => $.settings.copy.verbatimTurns.info); },
  },
  customTemperature: {
    get label() { return i18n.t(($) => $.settings.copy.customTemperature.label); },
    get description() { return i18n.t(($) => $.settings.copy.customTemperature.description); },
  },
  customRepetitionPenalty: {
    get label() { return i18n.t(($) => $.settings.copy.customRepetitionPenalty.label); },
    get description() { return i18n.t(($) => $.settings.copy.customRepetitionPenalty.description); },
  },
  reasoningBudget: {
    get label() { return i18n.t(($) => $.settings.copy.reasoningBudget.label); },
    get description() { return i18n.t(($) => $.settings.copy.reasoningBudget.description); },
    get info() { return i18n.t(($) => $.settings.copy.reasoningBudget.info); },
  },
  promptNativeReasoning: {
    get label() { return i18n.t(($) => $.settings.copy.promptNativeReasoning.label); },
    get description() { return i18n.t(($) => $.settings.copy.promptNativeReasoning.description); },
    get info() { return i18n.t(($) => $.settings.copy.promptNativeReasoning.info); },
  },
  promptEndpoint: {
    get label() { return i18n.t(($) => $.settings.copy.promptEndpoint.label); },
    get description() { return i18n.t(($) => $.settings.copy.promptEndpoint.description); },
  },
  promptAttachments: {
    get label() { return i18n.t(($) => $.settings.copy.promptAttachments.label); },
    get description() { return i18n.t(($) => $.settings.copy.promptAttachments.description); },
  },
  promptMaxOutput: {
    get label() { return i18n.t(($) => $.settings.copy.promptMaxOutput.label); },
    get description() { return i18n.t(($) => $.settings.copy.promptMaxOutput.description); },
  },

  // ── Prompts · Narration messages ────────────────────────────────────────────
  recapMessage: {
    get label() { return i18n.t(($) => $.settings.copy.recapMessage.label); },
    get description() { return i18n.t(($) => $.settings.copy.recapMessage.description); },
    get sentWhen() { return i18n.t(($) => $.settings.copy.recapMessage.sentWhen); },
    get info() { return i18n.t(($) => $.settings.copy.recapMessage.info); },
  },
  nowMessage: {
    get label() { return i18n.t(($) => $.settings.copy.nowMessage.label); },
    get description() { return i18n.t(($) => $.settings.copy.nowMessage.description); },
    get sentWhen() { return i18n.t(($) => $.settings.copy.nowMessage.sentWhen); },
    get info() { return i18n.t(($) => $.settings.copy.nowMessage.info); },
  },
  recallMessage: {
    get label() { return i18n.t(($) => $.settings.copy.recallMessage.label); },
    get description() { return i18n.t(($) => $.settings.copy.recallMessage.description); },
    get sentWhen() { return i18n.t(($) => $.settings.copy.recallMessage.sentWhen); },
    get info() { return i18n.t(($) => $.settings.copy.recallMessage.info); },
  },
  actionListMessage: {
    get label() { return i18n.t(($) => $.settings.copy.actionListMessage.label); },
    get description() { return i18n.t(($) => $.settings.copy.actionListMessage.description); },
    get sentWhen() { return i18n.t(($) => $.settings.copy.actionListMessage.sentWhen); },
    get info() { return i18n.t(($) => $.settings.copy.actionListMessage.info); },
  },
  effectsMessage: {
    get label() { return i18n.t(($) => $.settings.copy.effectsMessage.label); },
    get description() { return i18n.t(($) => $.settings.copy.effectsMessage.description); },
    get sentWhen() { return i18n.t(($) => $.settings.copy.effectsMessage.sentWhen); },
    get info() { return i18n.t(($) => $.settings.copy.effectsMessage.info); },
  },
  skillsMessage: {
    get label() { return i18n.t(($) => $.settings.copy.skillsMessage.label); },
    get description() { return i18n.t(($) => $.settings.copy.skillsMessage.description); },
    get sentWhen() { return i18n.t(($) => $.settings.copy.skillsMessage.sentWhen); },
    get info() { return i18n.t(($) => $.settings.copy.skillsMessage.info); },
  },
  inlinePlanMessage: {
    get label() { return i18n.t(($) => $.settings.copy.inlinePlanMessage.label); },
    get description() { return i18n.t(($) => $.settings.copy.inlinePlanMessage.description); },
    get sentWhen() { return i18n.t(($) => $.settings.copy.inlinePlanMessage.sentWhen); },
    get info() { return i18n.t(($) => $.settings.copy.inlinePlanMessage.info); },
  },
  turnPlanMessage: {
    get label() { return i18n.t(($) => $.settings.copy.turnPlanMessage.label); },
    get description() { return i18n.t(($) => $.settings.copy.turnPlanMessage.description); },
    get sentWhen() { return i18n.t(($) => $.settings.copy.turnPlanMessage.sentWhen); },
    get info() { return i18n.t(($) => $.settings.copy.turnPlanMessage.info); },
  },
  directionMessage: {
    get label() { return i18n.t(($) => $.settings.copy.directionMessage.label); },
    get description() { return i18n.t(($) => $.settings.copy.directionMessage.description); },
    get sentWhen() { return i18n.t(($) => $.settings.copy.directionMessage.sentWhen); },
    get info() { return i18n.t(($) => $.settings.copy.directionMessage.info); },
  },

  // ── Prompts · Overview ──────────────────────────────────────────────────────
  presetAuthor: {
    get label() { return i18n.t(($) => $.settings.copy.presetAuthor.label); },
    get description() { return i18n.t(($) => $.settings.copy.presetAuthor.description); },
  },
  presetDescription: {
    get label() { return i18n.t(($) => $.settings.copy.presetDescription.label); },
    get description() { return i18n.t(($) => $.settings.copy.presetDescription.description); },
  },
  presetTags: {
    get label() { return i18n.t(($) => $.settings.copy.presetTags.label); },
    get description() { return i18n.t(($) => $.settings.copy.presetTags.description); },
  },
  presetModels: {
    get label() { return i18n.t(($) => $.settings.copy.presetModels.label); },
    get description() { return i18n.t(($) => $.settings.copy.presetModels.description); },
  },

  // ── Data · Saves ────────────────────────────────────────────────────────────
  autosave: {
    get label() { return i18n.t(($) => $.settings.copy.autosave.label); },
    get description() { return i18n.t(($) => $.settings.copy.autosave.description); },
    get info() { return i18n.t(($) => $.settings.copy.autosave.info); },
  },
  autosaveSlots: {
    get label() { return i18n.t(($) => $.settings.copy.autosaveSlots.label); },
    get description() { return i18n.t(($) => $.settings.copy.autosaveSlots.description); },
  },

  // ── Data · Authoring ────────────────────────────────────────────────────────
  editorAutoSave: {
    get label() { return i18n.t(($) => $.settings.copy.editorAutoSave.label); },
    get description() { return i18n.t(($) => $.settings.copy.editorAutoSave.description); },
    get info() { return i18n.t(($) => $.settings.copy.editorAutoSave.info); },
  },
  editorAutoSavePause: {
    get label() { return i18n.t(($) => $.settings.copy.editorAutoSavePause.label); },
    get description() { return i18n.t(($) => $.settings.copy.editorAutoSavePause.description); },
    get info() { return i18n.t(($) => $.settings.copy.editorAutoSavePause.info); },
  },
  backupRestore: {
    get label() { return i18n.t(($) => $.settings.copy.backupRestore.label); },
    get description() { return i18n.t(($) => $.settings.copy.backupRestore.description); },
    get info() { return i18n.t(($) => $.settings.copy.backupRestore.info); },
  },
  autoBackupsKept: {
    get label() { return i18n.t(($) => $.settings.copy.autoBackupsKept.label); },
    get description() { return i18n.t(($) => $.settings.copy.autoBackupsKept.description); },
    get info() { return i18n.t(($) => $.settings.copy.autoBackupsKept.info); },
  },
  /** Android 10 and older, where the reminder runs beside the auto backups. */
  autoBackupsKeptWithReminder: {
    get label() { return i18n.t(($) => $.settings.copy.autoBackupsKept.label); },
    get description() { return i18n.t(($) => $.settings.copy.autoBackupsKept.description); },
    get info() { return i18n.t(($) => $.settings.copy.autoBackupsKeptWithReminder.info); },
  },
  /** The web's form of the same setting, where no auto backups run. */
  backupReminder: {
    get label() { return i18n.t(($) => $.settings.copy.backupReminder.label); },
    get description() { return i18n.t(($) => $.settings.copy.backupReminder.description); },
    get info() { return i18n.t(($) => $.settings.copy.backupReminder.info); },
  },
  authoringTour: {
    get label() { return i18n.t(($) => $.settings.copy.authoringTour.label); },
    get description() { return i18n.t(($) => $.settings.copy.authoringTour.description); },
    get info() { return i18n.t(($) => $.settings.copy.authoringTour.info); },
  },

  // ── Data · Privacy ──────────────────────────────────────────────────────────
  dailySendEnabled: {
    get label() { return i18n.t(($) => $.settings.copy.dailySendEnabled.label); },
    get description() { return i18n.t(($) => $.settings.copy.dailySendEnabled.description); },
    get info() { return i18n.t(($) => $.settings.copy.dailySendEnabled.info); },
  },
} as const satisfies Record<string, SettingCopy>);

/** Buttons inside the modal, kept here so their casing is guarded alongside the row labels. */
export const settingsButtons = () => ({
  get resetSizeSpacing() { return i18n.t(($) => $.settings.buttons.resetSizeSpacing); },
  get resetToTheme() { return i18n.t(($) => $.settings.buttons.resetToTheme); },
  get restoreDefaultWorlds() { return i18n.t(($) => $.settings.buttons.restoreDefaultWorlds); },
  get resetTutorials() { return i18n.t(($) => $.settings.buttons.resetTutorials); },
  get startAuthoringTour() { return i18n.t(($) => $.settings.buttons.startAuthoringTour); },
  get backUp() { return i18n.t(($) => $.settings.buttons.backUp); },
  get restoreBackup() { return i18n.t(($) => $.settings.buttons.restoreBackup); },
  get resetAiEndpoint() { return i18n.t(($) => $.settings.buttons.resetAiEndpoint); },
  get troubleConnecting() { return i18n.t(($) => $.settings.buttons.troubleConnecting); },
  get howToSetUp() { return i18n.t(($) => $.settings.buttons.howToSetUp); },
  get howToGetThis() { return i18n.t(($) => $.settings.buttons.howToGetThis); },
  get resetToDefaults() { return i18n.t(($) => $.settings.buttons.resetToDefaults); },
  get manageModels() { return i18n.t(($) => $.settings.buttons.manageModels); },
  get saveReloadModel() { return i18n.t(($) => $.settings.buttons.saveReloadModel); },
  get retryWithSettings() { return i18n.t(($) => $.settings.buttons.retryWithSettings); },
} as const);

/** Status text the modal draws where a group of controls would be. */
export const settingsNotes = () => ({
  get characterMentionsEnglishOnly() { return i18n.t(($) => $.game.settingsCopy.notes.characterMentionsEnglishOnly); },
  get contributeAgeGate() { return i18n.t(($) => $.game.settingsCopy.notes.contributeAgeGate); },
  get imageGenerationOff() { return i18n.t(($) => $.settings.notes.imageGenerationOff); },
  get imageModelFromWorkflow() { return i18n.t(($) => $.settings.notes.imageModelFromWorkflow, { workflow: settingsCopy().imageWorkflow.label }); },
  get imageFileNameNoPrefix() { return i18n.t(($) => $.settings.notes.imageFileNameNoPrefix, { workflow: settingsCopy().imageWorkflow.label }); },
} as const);

/** Every confirmation the modal raises. Bodies are sentences and carry their own punctuation. */
export const settingsConfirms = () => ({
  resetSizeSpacing: {
    get title() { return i18n.t(($) => $.settings.confirms.resetSizeSpacing.title); },
    get description() { return i18n.t(($) => $.settings.confirms.resetSizeSpacing.description); },
  },
  restoreDefaultWorlds: {
    get title() { return i18n.t(($) => $.settings.confirms.restoreDefaultWorlds.title); },
    get description() { return i18n.t(($) => $.settings.confirms.restoreDefaultWorlds.description); },
  },
  resetTutorials: {
    get title() { return i18n.t(($) => $.settings.confirms.resetTutorials.title); },
    get description() { return i18n.t(($) => $.settings.confirms.resetTutorials.description); },
  },
  resetAiEndpoint: {
    get title() { return i18n.t(($) => $.settings.confirms.resetAiEndpoint.title); },
    get description() { return i18n.t(($) => $.settings.confirms.resetAiEndpoint.description); },
  },
  resetWorkflow: {
    get title() { return i18n.t(($) => $.settings.confirms.resetWorkflow.title); },
    get description() { return i18n.t(($) => $.settings.confirms.resetWorkflow.description); },
  },
  resetTagPrompt: {
    get title() { return i18n.t(($) => $.settings.confirms.resetTagPrompt.title); },
    get description() { return i18n.t(($) => $.settings.confirms.resetTagPrompt.description); },
  },
} as const satisfies Record<string, ConfirmCopy>);

export type SettingCopyKey = keyof ReturnType<typeof settingsCopy>;

/**
 * The options of the segmented rows. These rows show the picked option's `help` in place of the row
 * description, which moves to the label's `ⓘ` — two lines in the same column read as one confused block.
 */
export const settingsOptions = () => ({
  theme: [
    { value: 'light', get label() { return i18n.t(($) => $.settings.options.theme.light.label); }, get help() { return i18n.t(($) => $.settings.options.theme.light.help); } },
    { value: 'dark', get label() { return i18n.t(($) => $.settings.options.theme.dark.label); }, get help() { return i18n.t(($) => $.settings.options.theme.dark.help); } },
    { value: 'system', get label() { return i18n.t(($) => $.settings.options.theme.system.label); }, recommended: true, get help() { return i18n.t(($) => $.settings.options.theme.system.help); } },
  ],
  characterMentionsModel: [
    { value: 'auto', get label() { return i18n.t(($) => $.game.settingsCopy.options.characterMentionsModel.auto.label); }, recommended: true, get help() { return i18n.t(($) => $.game.settingsCopy.options.characterMentionsModel.auto.help); } },
    { value: 'big', get label() { return i18n.t(($) => $.game.settingsCopy.options.characterMentionsModel.big.label); }, get help() { return i18n.t(($) => $.game.settingsCopy.options.characterMentionsModel.big.help); } },
    { value: 'small', get label() { return i18n.t(($) => $.game.settingsCopy.options.characterMentionsModel.small.label); }, get help() { return i18n.t(($) => $.game.settingsCopy.options.characterMentionsModel.small.help); } },
  ],
  paragraphLimit: [
    {
      value: 'none', get label() { return i18n.t(($) => $.settings.options.paragraphLimit.none.label); },
      get help() { return i18n.t(($) => $.settings.options.paragraphLimit.none.help); },
      get detail() { return i18n.t(($) => $.settings.options.paragraphLimit.none.detail); },
    },
    { value: 'single', get label() { return i18n.t(($) => $.settings.options.paragraphLimit.single.label); }, get help() { return i18n.t(($) => $.settings.options.paragraphLimit.single.help); } },
    {
      value: 'auto', get label() { return i18n.t(($) => $.settings.options.paragraphLimit.auto.label); }, recommended: true,
      get help() { return i18n.t(($) => $.settings.options.paragraphLimit.auto.help); },
      get detail() { return i18n.t(($) => $.settings.options.paragraphLimit.auto.detail); },
    },
  ],
  thinking: [
    {
      value: 'off', get label() { return i18n.t(($) => $.settings.options.thinking.off.label); },
      get help() { return i18n.t(($) => $.settings.options.thinking.off.help); },
      get detail() { return i18n.t(($) => $.settings.options.thinking.off.detail); },
    },
    {
      value: 'inline', get label() { return i18n.t(($) => $.settings.options.thinking.inline.label); },
      get help() { return i18n.t(($) => $.settings.options.thinking.inline.help); },
      get detail() { return i18n.t(($) => $.settings.options.thinking.inline.detail); },
    },
    {
      value: 'precall', get label() { return i18n.t(($) => $.settings.options.thinking.precall.label); }, recommended: true,
      get help() { return i18n.t(($) => $.settings.options.thinking.precall.help); },
      get detail() { return i18n.t(($) => $.settings.options.thinking.precall.detail); },
    },
    {
      value: 'staged', get label() { return i18n.t(($) => $.settings.options.thinking.staged.label); },
      get help() { return i18n.t(($) => $.settings.options.thinking.staged.help); },
      get detail() { return i18n.t(($) => $.settings.options.thinking.staged.detail); },
    },
  ],
} as const satisfies Record<string, readonly SettingOptionCopy[]>);

/**
 * The two short notes a Native Reasoning control shows in place of, or under, its switch. Which one applies
 * is the capability record's answer: a model that cannot reason, or an endpoint that refuses to switch
 * reasoning off.
 */
export const reasoningNotes = () => ({
  get never() { return i18n.t(($) => $.settings.reasoningNotes.never); },
  get always() { return i18n.t(($) => $.settings.reasoningNotes.always); },
  get globalOff() { return i18n.t(($) => $.settings.reasoningNotes.globalOff); },
} as const);

export const toolsNotes = () => ({
  get unsupported() { return i18n.t(($) => $.settings.toolsNotes.unsupported); },
} as const);

/** The Recheck control on the muted Native Reasoning and Tools rows. */
export const capabilityRecheck = () => ({
  checkedFor: (model: string) => i18n.t(($) => $.settings.capabilityRecheck.checkedFor, { model }),
  get recheck() { return i18n.t(($) => $.settings.capabilityRecheck.recheck); },
  get checking() { return i18n.t(($) => $.settings.capabilityRecheck.checking); },
} as const);

/**
 * Help for the native-reasoning levels, keyed by value rather than listed as options: which levels appear
 * is decided per endpoint by `reasoningTabs`, which owns their short tab labels. Held to the same rules as
 * an option's `help`. The caveat that any of this needs a reasoning model is a property of the control, so
 * it lives once in the row's `ⓘ` rather than closing all eight of these.
 */
export const reasoningEffortHelp = () => ({
  get auto() { return i18n.t(($) => $.settings.reasoningEffortHelp.auto); },
  get none() { return i18n.t(($) => $.settings.reasoningEffortHelp.none); },
  get minimal() { return i18n.t(($) => $.settings.reasoningEffortHelp.minimal); },
  get low() { return i18n.t(($) => $.settings.reasoningEffortHelp.low); },
  get medium() { return i18n.t(($) => $.settings.reasoningEffortHelp.medium); },
  get high() { return i18n.t(($) => $.settings.reasoningEffortHelp.high); },
  get xhigh() { return i18n.t(($) => $.settings.reasoningEffortHelp.xhigh); },
  get max() { return i18n.t(($) => $.settings.reasoningEffortHelp.max); },
} as const satisfies Record<string, string>);
