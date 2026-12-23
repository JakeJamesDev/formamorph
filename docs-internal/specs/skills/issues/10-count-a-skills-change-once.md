# 10: Count a Skill's Change Once

Status: ready-for-human
Blocked by: 04
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: the default: one engine rule where the stat-pass changes land, with no new saved field, prompt text or world shape.
Spec: `docs-internal/specs/skills/spec.md` (Turn Pipeline, Probe gate; R47, R51)

## What to build

A character hits with an attack Skill, and its target loses the health the Skill says, once. Today the stat pass often reads the wound in the story and takes the health again. Ticket 04 tried several wordings of the stat-pass line, and none of them stopped it for attack wounds.

The engine settles it: when a story use moved a stat this turn, a stat-pass change to that same stat in the same direction does not land.

## Acceptance criteria

- [x] A stat-pass change lands nothing when a story use moved the same stat of the same holder in the same direction this turn. This holds for the player's stats and for a present character's. (`turnActions.skillUses.test.tsx`: persona and character cases)
- [x] A change in the other direction lands. So does a change to another stat, to the same stat of another holder, and to a stat no use moved. (`skillRepeats.test.ts`)
- [x] The movement compared is the net change the turn's uses made: cost, stat rows and the stat rows of applied Effects. A use that moved nothing, such as a wound at the stat's min, drops nothing. A miss drops only what repeats its cost. (`skillRepeats.test.ts` net and unmoved cases; `skillUseLanding.test.ts` miss case)
- [x] Regen, trait and Effect changes over time, item changes and script writes land as before. (the filter reads only the stat response; affected tests green)
- [x] A stat re-roll follows the same rule from the stored uses. A turn with no Skill use lands its stat pass unchanged. (re-roll cases; no moves returns the same response)
- [x] The log, the stat bar deltas and the turn's saved stat changes show the Skill's change once, and nothing for the dropped one. The AI Context viewer still shows the reply as the model sent it. (saved asks and readings asserted; the deltas come from the filtered response; the request record is untouched; the last two by reading the code)
- [x] Ticket 04's saved stat-pass replies for the attack cases, put through the landing, change each stat once. No new model run is needed. (`turnActions.skillUses.test.tsx`, Bram and Odette)
- [x] The rule sits in one function that takes the changes already made this turn, so ticket 08 can pass panel uses to it. (`withoutRepeats`)
- [x] A changelog fragment is written. (`changelog.d/skills-10.md`)

- For you: use an attack Skill a few times, and check that the target loses only what the Skill says.

## Landed

Reviewed by two agents against `eb6aae80b`.

**Not verified**

- Every criterion is ticked. The log and the AI Context viewer were checked by reading the code, not by a test.

**For you**

- Use an attack Skill a few times, and check that the target loses only what the Skill says.
