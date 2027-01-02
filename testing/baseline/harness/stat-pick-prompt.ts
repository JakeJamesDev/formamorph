// The stat picker: one call that names the stats a turn moved, so a later pass sets only their amounts. The prompt is
// the app's own (GamePrompts.ts). Forms are the reply's shapes: `list` (schema array of stat ids), `flags` (schema
// true/false per stat), `text` (lines).
import { defaultStatPickPrompt, defaultStatPickUserPrompt, STAT_PICK_FORMAT } from '@/components/game/GamePrompts';

export type PickForm = 'list' | 'flags' | 'text';
export const PICK_FORMS: readonly PickForm[] = ['list', 'flags', 'text'];

/** Stat ids as the reply writes them: `Owner/Stat`. */
export const statIds = (owners: Record<string, string[]>) => Object.entries(owners).flatMap(([owner, stats]) => stats.map((stat) => `${owner}/${stat}`));

// `list` is the app's own reply format; `flags` and `text` are probe-only.
const FORMAT: Record<PickForm, string> = {
  list: `\n${STAT_PICK_FORMAT}`,
  flags: '\n- Reply with one JSON object: one key per character as the blocks show it, "Player Character" for the player\'s character and "Global Stats" for the Global Stats block. Under it, each of that character\'s stats is true when this turn moved it and false when it did not.',
  text: '\n- Reply with one line per moved stat: its owner, a slash, and the stat\'s exact name. The owner is "Player Character", "Global Stats", or the In Scene character\'s name as the block shows it. Reply NONE when no stat moved. Nothing else.',
};

/** The readings chips in the app's prompt, which a case's rendered readings replace. */
const READINGS_CHIPS = /<STATS DESCRIPTION[^>]*>[\s\S]*<NOTES[^>]*>/;

/** The app's Stat Pick prompt over a case's readings, the world block after its opening paragraph when given. */
export function pickSystemPrompt(form: PickForm, world: string, readings: string, tail = ''): string {
  if (!READINGS_CHIPS.test(defaultStatPickPrompt)) throw new Error('the app prompt no longer holds the readings chips');
  const system = defaultStatPickPrompt.replace(READINGS_CHIPS, () => readings.replace(/\n+$/, '')).replace('amounts.\n\n## Stats', () => `amounts.\n${world}\n## Stats`);
  return `${system}${FORMAT[form]}${tail}`;
}

export const pickUserPrompt = (narration: string) => defaultStatPickUserPrompt.replace('<NARRATION>', () => narration);

/** JSON Schema as the probe sends it; the app's schema type has no boolean. */
type Node = Record<string, unknown>;
const fixed = (properties: Record<string, Node>): Node => ({ type: 'object', additionalProperties: false, required: Object.keys(properties), properties });

/** The `response_format` a JSON form sends; `text` sends none. */
export function pickFormat(form: PickForm, owners: Record<string, string[]>): object | undefined {
  const schema = form === 'list'
    ? fixed({ stats: { type: 'array', items: { type: 'string', enum: statIds(owners) } } })
    : form === 'flags'
      ? fixed(Object.fromEntries(Object.entries(owners).map(([owner, stats]) => [owner, fixed(Object.fromEntries(stats.map((stat) => [stat, { type: 'boolean' }])))])))
      : undefined;
  return schema && { type: 'json_schema', json_schema: { name: 'stat_pick', strict: true, schema } };
}
