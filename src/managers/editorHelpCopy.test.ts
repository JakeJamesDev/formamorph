// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { KNOWN_IN_INFO } from '@/lib/entityPresenceCopy';
import { ON_MAP_INFO } from '@/lib/onMap';
import { sentenceShapeViolation } from '@/test/copyShape';
import { BODIES_INFO } from './BodiesSection';
import { CURRENCIES_INFO } from './CurrenciesEditor';
import { ACTIVATION_INFO, ENTRY_NAME_INFO, KEYWORDS_INFO, SCAN_DEPTH_INFO, SECONDARY_KEYWORDS_INFO } from './DictionaryManager';
import { DICTIONARY_COVER_INFO } from './DictionaryOverviewManager';
import { EFFECT_DURATION_INFO, EFFECT_MAX_COPIES_INFO, EFFECT_MODIFIERS_INFO, EFFECT_PER_SOURCE_INFO, EFFECT_TAGS_INFO, EFFECT_TELL_AI_INFO } from './EffectManager';
import { ITEM_ICON_INFO } from './ItemIconField';
import { ITEM_BOUND_INFO, ITEM_STATE_INFO } from './ItemManager';
import { BODY_INFO, CUSTOM_PERSONA_BODY_INFO } from './EntityBodyField';
import { AI_SUMMARY_INFO } from './EntityFields';
import { PICK_COUNT_INFO } from './GroupManager';
import { AUTOMATIC_LINKS_INFO } from './LocationConnections';
import { KNOWN_HERE_INFO } from './LocationKnownHere';
import { LOCKED_TEXT_INFO, SHELTERED_INFO, STARTING_INFO } from './LocationManager';
import { KIND_INFO, SHARED_ROW_INFO } from './PlaceholderManager';
import { OWNER_PLACEHOLDERS_INFO } from './PlaceholderOwnerPanel';
import { AVAILABILITY_INFO, STAT_COLORS_INFO, STAT_SLIDERS_INFO } from './StatManager';
import { OWNED_BY_INFO } from './TraitManager';
import { PUBLISH_SIZE_INFO } from '@/components/editor/IssuesInstrument';
import { ENTITY_ENABLED_INFO, LOCATION_ENABLED_INFO, LOCATION_UNLOCKED_INFO } from '@/components/editor/HostGateField';
import { DISTANCE_INFO } from '@/components/editor/ConnectionFields';
import { VISIBILITY_RULE_INFO } from '@/components/editor/ImageRuleCog';
import { EQUIP_REQUIREMENTS_INFO } from './ItemRequirementsField';
import { CAN_ALSO_GO_INFO, PLACEMENT_INFO, ROUTINE_REQUIRES_INFO, START_LOCATIONS_INFO } from './routine/RoutineTab';
import { DEFAULT_TIME_INFO, ENTITY_OPENINGS_INFO, LOCATION_OPENINGS_INFO, WORLD_OPENINGS_INFO } from './OpeningsPanel';
import { OPTIONS_INFO, OTHER_CHOICES_INFO } from './useWorldOptionsAdapter';
import { TOOLS_INFO } from './useWorldToolsAdapter';
import { START_PERSONA_INFO } from './WorldOverviewManager';
import { DEFAULT_WEATHER_INFO, WEATHER_INFO } from './WorldWeatherFields';
import { BLEND_INFO, LAYER_TRANSITION_COPY } from './LayeredImageParts';
import { STAT_PREVIEW_INFO } from '@/components/editor/AppearancePreviewDialog';
import { DESTINATIONS_INFO, TURN_TOKENS_INFO } from '@/components/editor/AiContextInstrument';
import { ENTITIES_PRESENT_INFO } from '@/components/editor/TriggersInstrument';
import { FIRST_PROMPT_INFO } from '@/components/editor/OpeningInstrument';
import { SCRIPT_SLOTS_INFO, TOOL_SLOTS_INFO } from '@/components/modals/StatCodeTemplateDialog';
import { AI_DESCRIPTION_INFO, PLAYER_DESCRIPTION_INFO, README_INFO, WORLD_PROMPT_INFO } from './WorldDetailsManager';

/** Every World Editor ⓘ body that lives as a constant, by the field it sits beside. */
const TIPS: Record<string, string> = {
  'Trigger Keywords': KEYWORDS_INFO,
  Activation: ACTIVATION_INFO,
  'Entry Name': ENTRY_NAME_INFO,
  'Scan Depth': SCAN_DEPTH_INFO,
  'Secondary Keywords': SECONDARY_KEYWORDS_INFO,
  'Dictionary Cover Image': DICTIONARY_COVER_INFO,
  'Item State': ITEM_STATE_INFO,
  'Item Bound': ITEM_BOUND_INFO,
  'Item Icon': ITEM_ICON_INFO,
  Bodies: BODIES_INFO,
  Currencies: CURRENCIES_INFO,
  'Effect Tags': EFFECT_TAGS_INFO,
  'Tell the AI': EFFECT_TELL_AI_INFO,
  'Effect Duration': EFFECT_DURATION_INFO,
  'Max Copies': EFFECT_MAX_COPIES_INFO,
  'Separate by Source': EFFECT_PER_SOURCE_INFO,
  'Starting Location': STARTING_INFO,
  Modifiers: EFFECT_MODIFIERS_INFO,
  Kind: KIND_INFO,
  'Shared Row': SHARED_ROW_INFO,
  'Owner Placeholders': OWNER_PLACEHOLDERS_INFO,
  Availability: AVAILABILITY_INFO,
  'Stat Sliders': STAT_SLIDERS_INFO,
  'Stat Colors': STAT_COLORS_INFO,
  'Owned By': OWNED_BY_INFO,
  'Pick Count': PICK_COUNT_INFO,
  'AI-Facing Summary': AI_SUMMARY_INFO,
  Body: BODY_INFO,
  'Custom Persona Body': CUSTOM_PERSONA_BODY_INFO,
  Placement: PLACEMENT_INFO,
  'On Map': ON_MAP_INFO,
  'Known In': KNOWN_IN_INFO,
  'Can Also Go': CAN_ALSO_GO_INFO,
  'Start Locations': START_LOCATIONS_INFO,
  'Known Here': KNOWN_HERE_INFO,
  Sheltered: SHELTERED_INFO,
  Distance: DISTANCE_INFO,
  'Automatic Links': AUTOMATIC_LINKS_INFO,
  'Publish Size': PUBLISH_SIZE_INFO,
  'Entity Enabled': ENTITY_ENABLED_INFO,
  'Location Enabled': LOCATION_ENABLED_INFO,
  'Location Unlocked': LOCATION_UNLOCKED_INFO,
  'Locked Text': LOCKED_TEXT_INFO,
  'Visibility Rule': VISIBILITY_RULE_INFO,
  'Routine Requires': ROUTINE_REQUIRES_INFO,
  'Equip Requirements': EQUIP_REQUIREMENTS_INFO,
  'Player-Facing Description': PLAYER_DESCRIPTION_INFO,
  'AI-Facing Description': AI_DESCRIPTION_INFO,
  Readme: README_INFO,
  'World Prompt': WORLD_PROMPT_INFO,
  'Starting Persona': START_PERSONA_INFO,
  Weather: WEATHER_INFO,
  'Default Weather': DEFAULT_WEATHER_INFO,
  'Blend Mode': BLEND_INFO,
  Transition: LAYER_TRANSITION_COPY.mode.hint,
  'Dissolve Duration': LAYER_TRANSITION_COPY.dissolveDuration.hint,
  'Jelly Duration': LAYER_TRANSITION_COPY.jelly.durationMs.hint,
  Squash: LAYER_TRANSITION_COPY.jelly.squash.hint,
  Overshoot: LAYER_TRANSITION_COPY.jelly.overshoot.hint,
  'Settle Count': LAYER_TRANSITION_COPY.jelly.settle.hint,
  'Stat Preview': STAT_PREVIEW_INFO,
  'Turn Tokens': TURN_TOKENS_INFO,
  Destinations: DESTINATIONS_INFO,
  'Entities Present': ENTITIES_PRESENT_INFO,
  'First Prompt': FIRST_PROMPT_INFO,
  'Script Template Slots': SCRIPT_SLOTS_INFO,
  'Tool Template Slots': TOOL_SLOTS_INFO,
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
