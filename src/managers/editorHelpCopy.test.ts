// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { KNOWN_IN_INFO } from '@/lib/entityPresenceCopy';
import { ON_MAP_INFO } from '@/lib/onMap';
import { sentenceShapeViolation } from '@/test/copyShape';
import { bodiesInfo } from './BodiesSection';
import { currenciesInfo } from './CurrenciesEditor';
import { activationInfo, entryNameInfo, keywordsInfo, scanDepthInfo, secondaryKeywordsInfo } from './DictionaryManager';
import { dictionaryCoverInfo } from './DictionaryOverviewManager';
import { effectDurationInfo, effectMaxCopiesInfo, effectModifiersInfo, effectPerSourceInfo, effectTagsInfo, effectTellAiInfo } from './EffectManager';
import { itemIconInfo } from './ItemIconField';
import { itemBoundInfo, itemStateInfo } from './ItemManager';
import { bodyInfo, customPersonaBodyInfo } from './EntityBodyField';
import { aiSummaryInfo } from './EntityFields';
import { pickCountInfo } from './GroupManager';
import { automaticLinksInfo } from './LocationConnections';
import { knownHereInfo } from './LocationKnownHere';
import { lockedTextInfo, shelteredInfo, startingInfo } from './LocationManager';
import { kindInfo, sharedRowInfo } from './PlaceholderManager';
import { ownerPlaceholdersInfo } from './PlaceholderOwnerPanel';
import { availabilityInfo, statColorsInfo, statSlidersInfo } from './StatManager';
import { ownedByInfo } from './TraitManager';
import { publishSizeInfo } from '@/components/editor/IssuesInstrument';
import { entityEnabledInfo, locationEnabledInfo, locationUnlockedInfo } from '@/components/editor/HostGateField';
import { distanceInfo } from '@/components/editor/ConnectionFields';
import { visibilityRuleInfo } from '@/components/editor/ImageRuleCog';
import { equipRequirementsInfo } from './ItemRequirementsField';
import { canAlsoGoInfo, placementInfo, routineRequiresInfo, startLocationsInfo } from './routine/RoutineTab';
import { defaultTimeInfo, entityOpeningsInfo, locationOpeningsInfo, worldOpeningsInfo } from './OpeningsPanel';
import { optionsInfo, otherChoicesInfo } from './useWorldOptionsAdapter';
import { toolsInfo } from './useWorldToolsAdapter';
import { startPersonaInfo } from './WorldOverviewManager';
import { defaultWeatherInfo, weatherInfo } from './WorldWeatherFields';
import { blendInfo, layerTransitionCopy } from './LayeredImageParts';
import { statPreviewInfo } from '@/components/editor/AppearancePreviewDialog';
import { destinationsInfo, turnTokensInfo } from '@/components/editor/AiContextInstrument';
import { entitiesPresentInfo } from '@/components/editor/TriggersInstrument';
import { firstPromptInfo } from '@/components/editor/OpeningInstrument';
import { scriptSlotsInfo, toolSlotsInfo } from '@/components/modals/StatCodeTemplateDialog';
import { aiDescriptionInfo, playerDescriptionInfo, readmeInfo, worldPromptInfo } from './WorldDetailsManager';

/** Every World Editor ⓘ body that lives as a constant, by the field it sits beside. */
const TIPS: Record<string, string> = {
  'Trigger Keywords': keywordsInfo(),
  Activation: activationInfo(),
  'Entry Name': entryNameInfo(),
  'Scan Depth': scanDepthInfo(),
  'Secondary Keywords': secondaryKeywordsInfo(),
  'Dictionary Cover Image': dictionaryCoverInfo(),
  'Item State': itemStateInfo(),
  'Item Bound': itemBoundInfo(),
  'Item Icon': itemIconInfo(),
  Bodies: bodiesInfo(),
  Currencies: currenciesInfo(),
  'Effect Tags': effectTagsInfo(),
  'Tell the AI': effectTellAiInfo(),
  'Effect Duration': effectDurationInfo(),
  'Max Copies': effectMaxCopiesInfo(),
  'Separate by Source': effectPerSourceInfo(),
  'Starting Location': startingInfo(),
  Modifiers: effectModifiersInfo(),
  Kind: kindInfo(),
  'Shared Row': sharedRowInfo(),
  'Owner Placeholders': ownerPlaceholdersInfo(),
  Availability: availabilityInfo(),
  'Stat Sliders': statSlidersInfo(),
  'Stat Colors': statColorsInfo(),
  'Owned By': ownedByInfo(),
  'Pick Count': pickCountInfo(),
  'AI-Facing Summary': aiSummaryInfo(),
  Body: bodyInfo(),
  'Custom Persona Body': customPersonaBodyInfo(),
  Placement: placementInfo(),
  'On Map': ON_MAP_INFO,
  'Known In': KNOWN_IN_INFO,
  'Can Also Go': canAlsoGoInfo(),
  'Start Locations': startLocationsInfo(),
  'Known Here': knownHereInfo(),
  Sheltered: shelteredInfo(),
  Distance: distanceInfo(),
  'Automatic Links': automaticLinksInfo(),
  'Publish Size': publishSizeInfo(),
  'Entity Enabled': entityEnabledInfo(),
  'Location Enabled': locationEnabledInfo(),
  'Location Unlocked': locationUnlockedInfo(),
  'Locked Text': lockedTextInfo(),
  'Visibility Rule': visibilityRuleInfo(),
  'Routine Requires': routineRequiresInfo(),
  'Equip Requirements': equipRequirementsInfo(),
  'Player-Facing Description': playerDescriptionInfo(),
  'AI-Facing Description': aiDescriptionInfo(),
  Readme: readmeInfo(),
  'World Prompt': worldPromptInfo(),
  'Starting Persona': startPersonaInfo(),
  Weather: weatherInfo(),
  'Default Weather': defaultWeatherInfo(),
  'Blend Mode': blendInfo(),
  Transition: layerTransitionCopy().mode.hint,
  'Dissolve Duration': layerTransitionCopy().dissolveDuration.hint,
  'Jelly Duration': layerTransitionCopy().jelly.durationMs.hint,
  Squash: layerTransitionCopy().jelly.squash.hint,
  Overshoot: layerTransitionCopy().jelly.overshoot.hint,
  'Settle Count': layerTransitionCopy().jelly.settle.hint,
  'Stat Preview': statPreviewInfo(),
  'Turn Tokens': turnTokensInfo(),
  Destinations: destinationsInfo(),
  'Entities Present': entitiesPresentInfo(),
  'First Prompt': firstPromptInfo(),
  'Script Template Slots': scriptSlotsInfo(),
  'Tool Template Slots': toolSlotsInfo(),
  Tools: toolsInfo(),
  Options: optionsInfo(),
  'Other Choices': otherChoicesInfo(),
  'Default Time': defaultTimeInfo(),
  'World Openings': worldOpeningsInfo(),
  'Location Openings': locationOpeningsInfo(),
  'Entity Openings': entityOpeningsInfo(),
};

/** The lines a reader takes one at a time: each paragraph and each bullet, with the bullet mark dropped. */
const linesOf = (body: string): string[] =>
  body.split('\n').map((line) => line.replace(/^\s*-\s+/, '').trim()).filter(Boolean);

describe('World Editor ⓘ tips', () => {
  it.each(Object.entries(TIPS))('%s follows the help-line period rule on every line', (_field, body) => {
    const failures = linesOf(body)
      .map((line) => ({ line, why: sentenceShapeViolation(line) }))
      .filter(({ why }) => why !== null);
    expect(failures).toEqual([]);
  });

  it.each(Object.entries(TIPS))('%s has no em-dash aside', (_field, body) => {
    expect(body).not.toContain('—');
  });
});
