// The draft stat picker: one call that names the stats a turn moved, so a later pass sets only their amounts.
// Forms are the reply's shapes: `list` (schema array of stat ids), `flags` (schema true/false per stat), `text` (lines).

export type PickForm = 'list' | 'flags' | 'text';
export const PICK_FORMS: readonly PickForm[] = ['list', 'flags', 'text'];

/** Stat ids as the reply writes them: `Owner/Stat`. */
export const statIds = (owners: Record<string, string[]>) => Object.entries(owners).flatMap(([owner, stats]) => stats.map((stat) => `${owner}/${stat}`));

const FORMAT: Record<PickForm, string> = {
  list: '- Reply with one JSON object. Its "stats" array holds each moved stat as its owner, a slash, and the stat\'s exact name. The owner is "Player Character", "Global Stats", or the In Scene character\'s name as the block shows it.',
  flags: '- Reply with one JSON object: one key per character as the blocks show it, "Player Character" for the player\'s character and "Global Stats" for the Global Stats block. Under it, each of that character\'s stats is true when this turn moved it and false when it did not.',
  text: '- Reply with one line per moved stat: its owner, a slash, and the stat\'s exact name. The owner is "Player Character", "Global Stats", or the In Scene character\'s name as the block shows it. Reply NONE when no stat moved. Nothing else.',
};

export function pickSystemPrompt(form: PickForm, world: string, readings: string, tail = ''): string {
  return `You are the stat picker for an interactive roleplay. Each stat is a number that tracks one thing about one character, and it changes only when the story changes it. You read what happened this turn and name the stats it moved. A later step sets the amounts.
${world}
## Stats
Each character's stats sit under their name and belong to that character: the player's character in the Player Character block, each other character present this turn in the In Scene block. The Global Stats block holds the stats that belong to no character. Current readings, with what each stat means:
${readings}
## What to pick
- Pick a stat only for a change you can point to in the narration: a real exertion, injury, loss, or gain, or a clear shift in how an In Scene character regards the player, picked in that character's own block.
- A stat being relevant, on a character's mind, or thematically related is not a change.
- Many turns move no stat. An empty pick is a correct and common answer.
${FORMAT[form]}${tail}`;
}

export const pickUserPrompt = (narration: string) => `Narration: ${narration}\n\nName the stats this narration moved.`;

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
