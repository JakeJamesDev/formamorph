// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { sentenceShapeViolation } from '@/test/copyShape';
import { BODIES_INFO } from './BodiesSection';
import { CURRENCIES_INFO } from './CurrenciesEditor';
import { ACTIVATION_INFO, ENTRY_NAME_INFO, KEYWORDS_INFO, SCAN_DEPTH_INFO, SECONDARY_KEYWORDS_INFO } from './DictionaryManager';
import { DICTIONARY_COVER_INFO } from './DictionaryOverviewManager';
import { EFFECT_DURATION_INFO, EFFECT_MAX_COPIES_INFO, EFFECT_MODIFIERS_INFO, EFFECT_PER_SOURCE_INFO, EFFECT_TAGS_INFO, EFFECT_TELL_AI_INFO } from './EffectManager';
import { ITEM_ICON_INFO } from './ItemIconField';
import { ITEM_BOUND_INFO, ITEM_STATE_INFO } from './ItemManager';
import { LOCKED_TEXT_INFO, STARTING_INFO } from './LocationManager';
import { KIND_INFO, SHARED_ROW_INFO } from './PlaceholderManager';
import { OWNER_PLACEHOLDERS_INFO } from './PlaceholderOwnerPanel';
import { AVAILABILITY_INFO } from './StatManager';
import { PUBLISH_SIZE_INFO } from '@/components/editor/IssuesInstrument';
import { ENTITY_ENABLED_INFO, LOCATION_ENABLED_INFO, LOCATION_UNLOCKED_INFO } from '@/components/editor/HostGateField';
import { VISIBILITY_RULE_INFO } from '@/components/editor/ImageRuleCog';
import { EQUIP_REQUIREMENTS_INFO } from './ItemRequirementsField';
import { ROUTINE_REQUIRES_INFO } from './routine/RoutineTab';
import { START_PERSONA_HINT } from './WorldOverviewManager';
import { AI_DESCRIPTION_INFO, PLAYER_DESCRIPTION_INFO } from './WorldDetailsManager';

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

describe('World Editor help lines', () => {
  const LINES = [START_PERSONA_HINT];
  it.each(LINES)('"%s" follows the help-line period rule', (line) => {
    expect(sentenceShapeViolation(line)).toBeNull();
  });
});
