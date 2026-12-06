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
import { KIND_INFO, SHARED_ROW_INFO } from './PlaceholderManager';
import { OWNER_PLACEHOLDERS_INFO } from './PlaceholderOwnerPanel';
import { AVAILABILITY_INFO, STAT_COLORS_INFO, STAT_SLIDERS_INFO } from './StatManager';
import { OWNED_BY_INFO } from './TraitManager';
import { publishSizeInfo } from '@/components/editor/IssuesInstrument';
import { entityEnabledInfo, locationEnabledInfo, locationUnlockedInfo } from '@/components/editor/HostGateField';
import { distanceInfo } from '@/components/editor/ConnectionFields';
import { visibilityRuleInfo } from '@/components/editor/ImageRuleCog';
import { equipRequirementsInfo } from './ItemRequirementsField';
import { CAN_ALSO_GO_INFO, PLACEMENT_INFO, ROUTINE_REQUIRES_INFO, START_LOCATIONS_INFO } from './routine/RoutineTab';
import { DEFAULT_TIME_INFO, ENTITY_OPENINGS_INFO, LOCATION_OPENINGS_INFO, WORLD_OPENINGS_INFO } from './OpeningsPanel';
import { OPTIONS_INFO, OTHER_CHOICES_INFO } from './useWorldOptionsAdapter';
import { TOOLS_INFO } from './useWorldToolsAdapter';
import { START_PERSONA_INFO } from './WorldOverviewManager';
import { DEFAULT_WEATHER_INFO, WEATHER_INFO } from './WorldWeatherFields';
import { blendInfo, layerTransitionCopy } from './LayeredImageParts';
import { statPreviewInfo } from '@/components/editor/AppearancePreviewDialog';
import { destinationsInfo, turnTokensInfo } from '@/components/editor/AiContextInstrument';
import { entitiesPresentInfo } from '@/components/editor/TriggersInstrument';
import { firstPromptInfo } from '@/components/editor/OpeningInstrument';
import { scriptSlotsInfo, toolSlotsInfo } from '@/components/modals/StatCodeTemplateDialog';
import { AI_DESCRIPTION_INFO, PLAYER_DESCRIPTION_INFO, README_INFO, WORLD_PROMPT_INFO } from './WorldDetailsManager';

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
  Kind: KIND_INFO,
  'Shared Row': SHARED_ROW_INFO,
  'Owner Placeholders': OWNER_PLACEHOLDERS_INFO,
  Availability: AVAILABILITY_INFO,
  'Stat Sliders': STAT_SLIDERS_INFO,
  'Stat Colors': STAT_COLORS_INFO,
  'Owned By': OWNED_BY_INFO,
  'Pick Count': pickCountInfo(),
  'AI-Facing Summary': aiSummaryInfo(),
  Body: bodyInfo(),
  'Custom Persona Body': customPersonaBodyInfo(),
  Placement: PLACEMENT_INFO,
  'On Map': ON_MAP_INFO,
  'Known In': KNOWN_IN_INFO,
  'Can Also Go': CAN_ALSO_GO_INFO,
  'Start Locations': START_LOCATIONS_INFO,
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
  'Routine Requires': ROUTINE_REQUIRES_INFO,
  'Equip Requirements': equipRequirementsInfo(),
  'Player-Facing Description': PLAYER_DESCRIPTION_INFO,
  'AI-Facing Description': AI_DESCRIPTION_INFO,
  Readme: README_INFO,
  'World Prompt': WORLD_PROMPT_INFO,
  'Starting Persona': START_PERSONA_INFO,
  Weather: WEATHER_INFO,
  'Default Weather': DEFAULT_WEATHER_INFO,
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
  Tools: TOOLS_INFO,
  Options: OPTIONS_INFO,
  'Other Choices': OTHER_CHOICES_INFO,
  'Default Time': DEFAULT_TIME_INFO,
  'World Openings': WORLD_OPENINGS_INFO,
  'Location Openings': LOCATION_OPENINGS_INFO,
  'Entity Openings': ENTITY_OPENINGS_INFO,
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
