// Probes whose numbers predate Layout H render the narration prompt with its four entity rosters,
// so their arms stay comparable with their earlier runs.
import { defaultSystemPrompt } from '@/components/game/GamePrompts';

/** The shipped roster chip of the default narration prompt (Layout H, ticket 09). */
const SHIPPED_ROSTER_CHIP = /<ENTITIES\|roster\.[^>]*header="Entities">/;
const FOREGROUND_LORE_CHIP = '<DICTIONARY|format=markdown|header="Foreground Lore">';
/** The four roster chips the narration prompt carried before Layout H shipped. */
const OLD_HERE_CHIP = '<ENTITIES|norange.nodescription.markdown|pre="An entity is a character, creature, or object. These entries describe entities that may appear in the current location.\n\n"|header="Entities in the Current Location">';
const OLD_OUTER_CHIPS = '<ENTITIES|sublocations.markdown|pre="Entries for entities associated with sublocations.\n\n"|header="Entities in Sublocations">'
  + '<ENTITIES|reachable.summary.markdown|pre="Entries for entities associated with reachable locations.\n\n"|header="Entities in Reachable Locations">'
  + '<ENTITIES|known.summary.markdown|pre="Entries for entities the player may know of here. Each is elsewhere right now: people here may speak of it.\n\n"|header="Entities Known Here">';

/** The default narration prompt's roster chip as it ships. */
export function shippedRosterChip(template: string = defaultSystemPrompt): string {
  const chip = SHIPPED_ROSTER_CHIP.exec(template)?.[0];
  if (!chip) throw new Error('The narration template has no Layout H roster chip');
  return chip;
}

/** Control's template: the shipped narration prompt with the four roster chips it carried before Layout H. */
export function controlTemplate(template: string = defaultSystemPrompt): string {
  const chip = shippedRosterChip(template);
  if (!template.includes(FOREGROUND_LORE_CHIP)) throw new Error('The narration template has no foreground lore chip');
  return template.replace(chip, OLD_HERE_CHIP).replace(FOREGROUND_LORE_CHIP, OLD_OUTER_CHIPS + FOREGROUND_LORE_CHIP);
}

/** The live narration prompt with the four pre-H entity rosters in place of the roster chip; not the shipped prompt. */
export const preHSystemPrompt = controlTemplate();
