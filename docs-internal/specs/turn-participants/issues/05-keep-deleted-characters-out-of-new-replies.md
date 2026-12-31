# 05: Keep Deleted Characters Out of New Replies

Status: ready-for-agent
Blocked by: 04 — Count an Old Name in a New Reply
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk: the save shape and the prompts do not change. The exclusion of names the player deleted is the in-repo example, and the spec settles the cases it misses.
Spec: `docs-internal/specs/turn-participants/spec.md` (Deleted characters; Q2, Q7, Q13)

## What to build

The author deleted Grumald, and the old story text still has him. When the AI writes him into a new reply, he gets no entry, no scene row and no diary.

- The reading of a reply leaves a deleted character out of the participants and the on-screen list. This includes the planner's cast and an edited story. The turn stores nothing for the name.
- A name that the player deleted gets the same treatment. Today a planner can still give it a scene row.
- A deleted name made only of everyday words counts only as the whole name.
- When a living character has the name now, or had it before, the name means that character.
- A re-roll of the narration still knows the names that the replaced turn held. Today they go away with the turn. If no other turn holds the name, a reply with it then adds a new character. This covers a renamed character and a deleted one. A character that the replaced turn introduced is not a deleted one.
- A script's `discover` with a deleted character's name does what it does today with a name the player deleted.

Find out whether v3.12.0 has the planner fault for names the player deleted. If it does, that fix gets its own Fixed line in the changelog.

## Acceptance criteria

- [ ] After a delete in the World Editor, a reply that names the character adds nobody, describes nobody and gives no scene row. The turn stores no participant for it. A stranger in the same reply is described.
- [ ] The same holds when the planner casts the deleted character, and for an edit of the story.
- [ ] The same holds for a character the player deleted, with and without a planner.
- [ ] After "Guard" is deleted, "Guard Vorn" is a new character.
- [ ] When the author builds the character again, the next reply counts it.
- [ ] When a living character had the deleted one's name before, a reply with that name counts the living one.
- [ ] Only turn 1 names a character. After a rename, a regenerate of turn 1 whose reply uses the old name counts that character and adds nobody. After a delete instead, the same regenerate adds nobody and describes nobody. Ticket 04 left the first case open.
- [ ] A regenerate that drops a new character does not make it a deleted one. The next reply can add it.
