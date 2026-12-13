// The shipped choices prompt against the fuller world context it replaced, and what one reply shows.
// Arm A = the fuller context. Arm A2 = the same prompt again, so A against A2 is the noise. Arm D = as shipped.
import { defaultChoicesPrompt } from '@/components/game/GamePrompts';
import { parseChoices } from '@/lib/choices';
import { openRun } from './runRecord.mjs';

export const CHOICES_ARMS = ['A', 'A2', 'D'] as const;
export type ChoicesArm = typeof CHOICES_ARMS[number];

/** Arm A's place and people blocks, with a summary of each nearby place and four people lists. */
const FULLER_BLOCKS = `<LOCATION|sublocations.summary.markdown|header="Sublocations">\
<LOCATION|reachable.summary.markdown|header="Reachable Locations">\
<ENTITIES|summary.knownname.norange.nodescription.markdown|pre="An entity is a character, creature, or object. These entries describe entities that may appear in the current location.\n\n"|header="Entities in the Current Location">\
<ENTITIES|sublocations.summary.knownname.markdown|pre="Entries for entities associated with sublocations.\n\n"|header="Entities in Sublocations">\
<ENTITIES|reachable.summary.knownname.markdown|pre="Entries for entities associated with reachable locations.\n\n"|header="Entities in Reachable Locations">\
<ENTITIES|known.summary.knownname.markdown|pre="Entries for entities the player may know of here. Each is elsewhere right now: people here may speak of it.\n\n"|header="Entities Known Here">`;

/** The choices system prompt's template for one arm. Throws when the shipped prompt no longer has the blocks arm A replaces. */
export function choicesArmTemplate(arm: ChoicesArm): string {
  if (arm === 'D') return defaultChoicesPrompt;
  const shipped = /<LOCATION\|sublocations\.[^>]*>[^<]*<LOCATION\|reachable\.[^>]*>[^<]*<ENTITIES\|involved\.[^>]*>/;
  if (!shipped.test(defaultChoicesPrompt)) throw new Error('the choices prompt has no place and Involved blocks to replace');
  return defaultChoicesPrompt.replace(shipped, () => FULLER_BLOCKS);
}

const TALK = /^I (?:\w+ly )?(?:ask|tell|say|mention|explain|admit|suggest|inquire|press (?:her|him|them|further|for|my|on)|offer|thank|state|propose|insist|demand|confirm|declare|promise|agree|request|question|reply|answer)\b/i;
/** A gesture that leaves the scene where it was. */
const IDLE = /^I (?:\w+ly )?(?:nod|take a (?:slow|deep)|breathe|shift my weight|sigh|wait|pause|remain|stay|rub|smile|shrug|adjust|cough|stand)\b/i;

export interface ChoicesFacts { here: string[]; elsewhere: string[]; places: string[]; text: string }
export interface ChoicesScore { options: string[]; ok: boolean; words: number; talk: number; idle: number; here: number; travel: number; elsewhere: string[]; unknown: string[] }

const has = (line: string, name: string) => new RegExp(`(?<![\\w])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w])`, 'i').test(line);
const named = (line: string, names: readonly string[]) => names.filter((n) => has(line, n));
/** A character's name by any of its words, case-sensitive, since a reply says "Bram" for Bram Oakes. */
const called = (line: string, names: readonly string[]) => names.filter((n) => n.split(/\s+/).some((w) => /^[A-Z][a-z]{2,}$/.test(w) && new RegExp(`\\b${w}\\b`).test(line)));

/** One reply against the turn: the contract, who and where the options name, and names that neither the world nor the story holds. */
export function scoreChoices(reply: string, facts: ChoicesFacts): ChoicesScore {
  const options = parseChoices(reply);
  const lines = reply.split('\n').map((l) => l.trim()).filter(Boolean);
  const clean = lines.every((l) => /^I\b/.test(l) && !/:$/.test(l) && !/^["“]/.test(l));
  // A mid-line capital is a name; the first word of each option is always "I".
  const capitals = [...new Set(options.flatMap((o) => [...o.matchAll(/(?<=[a-z,'’] )[A-Z][a-z]{2,}/g)].map((m) => m[0])))];
  return {
    options,
    ok: clean && lines.length >= 3 && lines.length <= 5,
    words: options.reduce((n, o) => n + o.split(/\s+/).length, 0) / (options.length || 1),
    talk: options.filter((o) => TALK.test(o)).length,
    idle: options.filter((o) => IDLE.test(o)).length,
    here: options.filter((o) => called(o, facts.here).length).length,
    travel: options.filter((o) => named(o, facts.places).length).length,
    elsewhere: [...new Set(options.flatMap((o) => called(o, facts.elsewhere)))],
    unknown: capitals.filter((c) => !has(facts.text, c)),
  };
}

const ARM_NOTES: Record<ChoicesArm, string> = {
  A: 'The fuller context: each nearby place as a summary, and four people lists',
  A2: 'The fuller context again: A against A2 is the noise',
  D: 'As shipped: other places by name, and one people list of who is here, related or named',
};

const METRICS = [
  { id: 'talk', label: 'Talk %', explain: 'Share of the options that speak to someone: ask, tell, admit, offer and the like.', better: 'higher', primary: true },
  { id: 'idle', label: 'Idle %', explain: 'Share of the options that only gesture: nod, wait, breathe, rub and the like.', better: 'lower' },
  { id: 'contract', label: 'Contract', explain: '1 when the reply is 3 to 5 lines that each start with I, with no lead-in or quotation marks.', better: 'higher' },
  { id: 'here', label: 'Names someone here', explain: 'Options that name a person who is present.', better: 'higher' },
  { id: 'travel', label: 'Names another place', explain: 'Options that name a location other than the current one.', better: 'higher' },
  { id: 'elsewhere', label: 'Names someone elsewhere', explain: 'People named who are neither present nor in the passage.', better: 'lower' },
  { id: 'unknown', label: 'Unknown names', explain: 'Names found in neither the world nor the passage.', better: 'lower' },
  { id: 'endpointPromptTokens', label: 'Endpoint tokens', explain: 'Prompt tokens the endpoint reported.', better: 'lower' },
];

export interface ChoicesReply { id: string; arm: ChoicesArm; run: number; system: string; user: string; reply: string; input: number; output: number; ms: number; score: ChoicesScore }

/** Opens the run record the Probe Viewer reads. `write` appends one reply. */
export function openChoicesRun(header: { endpoint: string; model: string; runs: number }, arms: readonly ChoicesArm[], prompts: Record<string, string>, now?: Date) {
  const run = openRun({
    probe: 'choices-context', mode: 'ab', ...header, world: 'Emberwatch and Vane Hollow captures',
    arms: arms.map((id) => ({ id, description: ARM_NOTES[id] })), metrics: METRICS,
  }, { prompts, now });
  return {
    id: run.id,
    write({ id, arm, run: n, system, user, reply, input, output, ms, score }: ChoicesReply) {
      const share = (count: number) => Math.round((100 * count) / (score.options.length || 1));
      run.write({
        case: `${id} r${n + 1}`, arm, input: { case: id, run: n + 1 },
        request: { messages: [{ role: 'system', content: system }, { role: 'user', content: user }] }, output: reply,
        metrics: {
          talk: share(score.talk), idle: share(score.idle), contract: Number(score.ok), here: score.here, travel: score.travel,
          elsewhere: score.elsewhere.length, unknown: score.unknown.length, endpointPromptTokens: input, outputTokens: output, ms,
        },
        items: [], evidence: [],
      });
    },
  };
}
