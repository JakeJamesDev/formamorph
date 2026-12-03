// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { sentenceShapeViolation } from '@/test/copyShape';
import { ACTIVATION_INFO, KEYWORDS_INFO } from './DictionaryManager';
import { EFFECT_MODIFIERS_INFO } from './EffectManager';
import { LOCKED_TEXT_INFO, STARTING_INFO } from './LocationManager';
import { KIND_INFO } from './PlaceholderManager';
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
  'Starting Location': STARTING_INFO,
  Modifiers: EFFECT_MODIFIERS_INFO,
  Kind: KIND_INFO,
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
