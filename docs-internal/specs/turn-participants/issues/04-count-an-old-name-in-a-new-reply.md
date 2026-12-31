# 04: Count an Old Name in a New Reply

Status: ready-for-agent
Blocked by: 02 — Record Character Ids on Each Turn
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk: the save shape and the prompts do not change, and the spec settles each case. The reading of a reply already takes the names from earlier in the same turn, which is the in-repo example.
Spec: `docs-internal/specs/turn-participants/spec.md` (Old names in a new reply; Q3, Q13)

## What to build

Grumald is now Vexora, and the AI still writes "Grumald" in a new reply. The turn counts Vexora. She stays In Scene and gets her diary entry, and nobody is added.

- The reading of a reply takes the old names that the turns' maps give, beside the names from earlier in the same turn. This covers the live turn, the planner's cast, an edited story and the re-rolls. An edited story takes no earlier names today.
- An old name that another character has now means that character.
- A longer spelling follows the rule for current names. An old name made only of everyday words counts only as the whole name.
- A script's `discover` finds a character by its old name too.
- The turn stores the current name and the character's id.
- Ticket 02 leaves one marked place where a participant name outside its turn's map skips the old names. Turn the old names on there.

Not here: a deleted character's name in a new reply (05). Do not change the load, which ticket 03 owns and can change at the same time. What the AI reads does not change (Q4).

The current test that leaves an old name to a new character of a later turn now expects the reverse, for "Grumald" and "Grumald Stone". Q3 is the reason. Name this in the landing message.

## Acceptance criteria

- [ ] After a rename in the World Editor, a reply with only the old name counts the renamed character. It is In Scene, gets its diary entry, and nobody is described or added. The same holds for a rename by an Option.
- [ ] When another character has the old name now, the reply counts that character only.
- [ ] When two characters had the name before, the one from the latest turn counts.
- [ ] "Grumald Stone" counts as the renamed Grumald.
- [ ] After "Guard" is renamed to Ilsa, "Guard Vorn" is a new character and does not count Ilsa. "Guard" alone counts Ilsa.
- [ ] A planner that casts the old name puts the renamed character on screen once, under its current name.
- [ ] An edit of the story that uses the old name counts the renamed character. So does each re-roll.
- [ ] A script that calls `discover` with the old name adds nobody.
- [ ] The narration request of a turn after a rename is byte-equal before and after this change.
