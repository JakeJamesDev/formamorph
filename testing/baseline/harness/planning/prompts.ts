// The planning probe's own prompt text: the index block of arms 4 and 5, the new planner of arm 5, and what stands
// beside narration's last action. The app's prompts stay as they are.
import { defaultThinkingPrompt } from '@/components/game/GamePrompts';

/** The line of today's Planning prompt that ends its context blocks. The index goes right before it. */
export const FORMAT_LINE = 'Respond in exactly this format:';

/** The index as a context block of a planner's system prompt. */
export const indexBlock = (index: string) => `## World Records
Every place, character and piece of lore in this world, one line each. Brackets show where something is as this turn starts.

${index}

`;

const CONTEXT_BLOCKS = defaultThinkingPrompt.slice(defaultThinkingPrompt.indexOf('<WORLD DESCRIPTION'), defaultThinkingPrompt.indexOf(FORMAT_LINE));

/** Arm 5's system prompt, before the index goes in. Its context blocks are today's. */
export const NEW_PLANNER_PROMPT = `You are the story planner for an interactive story. Before the scene is written, you decide what happens next in the world around the player, and the narrator writes the scene from your plan. The narrator knows only the facts you put in it, so you hand over events, spoken words and facts. The player decides their own deeds, words and thoughts; you decide everyone else's.

${CONTEXT_BLOCKS}${FORMAT_LINE}
Moment: <one word: tense or settled>
Records: <one to three names from World Records that the beats use, spelled as the list spells them, separated by semicolons. Settled: the new one comes first. Tense: only names "What just happened" already holds, or the word none>
Cast:
- Player Character - <where the player character is and what posture they are in>
- <name> - <where they are and what they are physically doing>
Beats:
1. <the answer to the player's action: who gives it, what they do, and their exact words in quotation marks>
2. <settled: the first record enters the scene by name, with what it is or wants: somebody in the cast talks about it, in exact words in quotation marks, or, with nobody here to talk, it arrives or a sign of it turns up. Tense: the next step the danger or the need takes>
3. <what one of them does or says next, which leaves the player something to answer: an offer, a threat, a demand or a question>

## Rules
- The moment is tense only while somebody in the scene is being attacked, chased or threatened, or is hurt and not yet safe. A conversation is settled, however grave its subject: questions, bargains, warnings and talk of danger elsewhere included.
- A settled moment needs something new: a person, place or piece of lore from World Records that the story so far has not mentioned, and that someone in the cast has a reason of their own to talk about now. A tense moment stays with the people and things already in the scene.
- A beat is something a bystander could report afterwards: words spoken, a thing done, a thing that came, broke or changed hands. Each beat leaves the scene different from how it found it, and somebody other than the player does it.
- When the player's action names or addresses somebody, that person is the one who answers in beat 1, outright, with a fact from their own record or from the record of the thing asked about.
- In a tense moment the danger itself moves in beat 1 and comes closer.
- Brackets in World Records show where everyone is: only someone here or nearby can appear, and people here may speak of anyone.
- What the story has established stays true: what people hold and wear, and where they stand, carries into this turn unless the action changes it.
- The Cast lists every individual in the scene, the silent ones too, and only beings that can act or speak.
- Label each cast member with their real name from the entries above. When the story has not yet spoken that name to the player, put how the player knows them - by look, role, or manner - in parentheses after it.`;

/** The line that closes a planner's user message: today's, and arm 5's. */
export const TODAY_CLOSING = 'List the cast and lay out the beats now. Do not narrate.';
export const NEW_CLOSING = 'Decide what happens next. If the moment is settled, first pick one entry from World Records that has not come up in the story yet and that someone in the scene would talk about, and build beat 2 on it. Give the moment, the records, the cast and the three beats. Do not narrate.';

/** Arm 5's records, between the player's action and the plan. */
export const recordsDirective = (block: string) => `

World records behind this turn, in full (not words the player spoke). Let their facts decide how these people act and speak and what these things are:

${block}`;

/** Arm 3's records, after the player's action. */
export const offerDirective = (block: string) => `

World records this turn may draw on, in full (not words the player spoke). They are optional: where the moment has room, let one of them enter the scene in a way that fits; where it has none, write the scene without them:

${block}`;
