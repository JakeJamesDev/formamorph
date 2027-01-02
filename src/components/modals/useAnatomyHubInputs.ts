import { useMemo } from 'react';
import { useSettings } from '@/contexts/SettingsContext';
import { OPENING_SCENE_CUE } from '../game/GamePrompts';
import { statTextFor } from '@/lib/statTextPrompts';

/** The prompts and generation settings the Anatomy hub draws from. Settings and the World Editor share
 *  them, so both draw one request. */
export function useAnatomyHubInputs() {
  const {
    thinkingMode, activeSectionStyle, markdownOutput, paragraphLimit, language, memoryDigests, sceneRecall,
    timeContext, locationAutoApply, systemPrompt, recapUserPrompt, nowLinePrompt, rehydrateUserPrompt,
    locationChangePromptText, locationChangeUserPrompt, moveCheckPrompt, moveCheckUserPrompt,
    narratedMovePrompt, narratedMoveUserPrompt, entityLocationPrompt, entityLocationUserPrompt, thinkingPrompt,
    thinkingUserPrompt, directorPrompt, directorUserPrompt, characterPrompt, characterUserPrompt,
    storyboardPrompt, storyboardUserPrompt, narrationUserPrompt, oocDirectivePrompt, actionListPrompt,
    effectsPrompt, skillsMessagePrompt, inlinePlanPrompt, turnPlanPrompt, discoverEntityPrompt,
    discoverEntityUserPrompt, choicesPrompt, choicesUserPrompt, statPickPrompt, statPickUserPrompt,
    statUpdatesPrompt, statUpdatesUserPrompt, statTextPrompts, summaryPrompt, summaryUserPrompt,
    timePassedPrompt, timePassedUserPrompt, openingTimePrompt, openingTimeUserPrompt, weatherPrompt,
    weatherUserPrompt, diaryPrompt, diaryUserPrompt, sceneTagsPrompt, sceneTagsUserPrompt, inventoryPrompt,
    inventoryUserPrompt, skillUsesPrompt, skillUsesUserPrompt, itemDescriptionPrompt, itemDescriptionUserPrompt, itemPickPrompt,
    itemPickUserPrompt,
    resolveEndpointForKind,
  } = useSettings();
  const maxTokens = resolveEndpointForKind('narration').maxTokens;

  // The hub re-runs a turn's assembly, so all three of its inputs stay stable.
  const hubSettings = useMemo(() => ({
    thinkingMode, sectionStyle: activeSectionStyle, markdownOutput, paragraphLimit,
    language, maxTokens, memoryDigests, sceneRecall, timeContext,
    locationAutoApply,
  }), [
    thinkingMode, activeSectionStyle, markdownOutput, paragraphLimit, language, maxTokens,
    memoryDigests, sceneRecall, timeContext, locationAutoApply,
  ]);

  // Every prompt the Anatomy hub renders a request from, as authored.
  const hubPrompts = useMemo(() => ({
    system: systemPrompt,
    recap: recapUserPrompt,
    now: nowLinePrompt,
    recall: rehydrateUserPrompt,
    turn: {
      locationChange: locationChangePromptText || '',
      locationChangeUser: locationChangeUserPrompt,
      moveCheck: moveCheckPrompt,
      moveCheckUser: moveCheckUserPrompt,
      narratedMove: narratedMovePrompt,
      narratedMoveUser: narratedMoveUserPrompt,
      entityLocation: entityLocationPrompt,
      entityLocationUser: entityLocationUserPrompt,
      thinking: thinkingPrompt,
      thinkingUser: thinkingUserPrompt,
      director: directorPrompt,
      directorUser: directorUserPrompt,
      character: characterPrompt,
      characterUser: characterUserPrompt,
      storyboard: storyboardPrompt,
      storyboardUser: storyboardUserPrompt,
      narrationUser: narrationUserPrompt,
      oocDirective: oocDirectivePrompt,
      actionList: actionListPrompt,
      effects: effectsPrompt,
      skills: skillsMessagePrompt,
      inlinePlan: inlinePlanPrompt,
      turnPlan: turnPlanPrompt,
      // The hub draws a mid-story turn, so the opening cue is along for the shape only.
      openingCue: OPENING_SCENE_CUE,
      discoverEntity: discoverEntityPrompt,
      discoverEntityUser: discoverEntityUserPrompt,
      choices: choicesPrompt,
      choicesUser: choicesUserPrompt,
      statPick: statPickPrompt,
      statPickUser: statPickUserPrompt,
      statUpdates: statUpdatesPrompt,
      statUpdatesUser: statUpdatesUserPrompt,
      statText: statTextFor(statTextPrompts, { worldPrompt: false }),
      summary: summaryPrompt,
      summaryUser: summaryUserPrompt,
      timePassed: timePassedPrompt,
      timePassedUser: timePassedUserPrompt,
      openingTime: openingTimePrompt,
      openingTimeUser: openingTimeUserPrompt,
      weather: weatherPrompt,
      weatherUser: weatherUserPrompt,
      diary: diaryPrompt,
      diaryUser: diaryUserPrompt,
      sceneTags: sceneTagsPrompt,
      sceneTagsUser: sceneTagsUserPrompt,
      inventory: inventoryPrompt,
      inventoryUser: inventoryUserPrompt,
      skillUses: skillUsesPrompt,
      skillUsesUser: skillUsesUserPrompt,
      itemDescription: itemDescriptionPrompt,
      itemDescriptionUser: itemDescriptionUserPrompt,
      itemPick: itemPickPrompt,
      itemPickUser: itemPickUserPrompt,
    },
  }), [
    systemPrompt, recapUserPrompt, nowLinePrompt, rehydrateUserPrompt,
    locationChangePromptText, locationChangeUserPrompt, moveCheckPrompt, moveCheckUserPrompt, narratedMovePrompt, narratedMoveUserPrompt, entityLocationPrompt, entityLocationUserPrompt, thinkingPrompt, thinkingUserPrompt, directorPrompt, directorUserPrompt,
    characterPrompt, characterUserPrompt, storyboardPrompt, storyboardUserPrompt, narrationUserPrompt, oocDirectivePrompt, actionListPrompt, effectsPrompt,
    skillsMessagePrompt, inlinePlanPrompt, turnPlanPrompt,
    choicesPrompt, choicesUserPrompt, statPickPrompt, statPickUserPrompt, statUpdatesPrompt, statUpdatesUserPrompt, statTextPrompts,
    summaryPrompt, summaryUserPrompt, timePassedPrompt, timePassedUserPrompt,
    openingTimePrompt, openingTimeUserPrompt, weatherPrompt, weatherUserPrompt, diaryPrompt, diaryUserPrompt, sceneTagsPrompt, sceneTagsUserPrompt,
    discoverEntityPrompt, discoverEntityUserPrompt, inventoryPrompt, inventoryUserPrompt, itemPickPrompt, itemPickUserPrompt,
    skillUsesPrompt, skillUsesUserPrompt, itemDescriptionPrompt, itemDescriptionUserPrompt,
  ]);

  return { hubPrompts, hubSettings };
}
