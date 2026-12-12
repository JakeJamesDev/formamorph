# 04: Rating Buttons

Status: ready-for-agent
Blocked by: 03
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Repo: FormamorphServer
Spec: `docs-internal/specs/discord-bot-threads/spec.md` in formamorph (Q22, Q23, Q25, Q28, Q30, the button shape; sections "Buttons" and "Search and ratings")

Model rationale: high by rule: prompt and output text (the ids an answer used), and Discord's 3-second limit on a press.

## What to build

Every answer shows 👍 and 👎 buttons with counts. A player presses one, and the count changes at once.

- The buttons sit on the last part of each answer. A hand-off and a decline have none. The shape is in the spec's "Buttons" section, from the prototype.
- A press is a new core event. The row updates first, and any other work comes after.
- A second press takes a rating back. The other button moves it. One member has one rating per answer.
- Buttons work after a restart, since each id holds only its action.
- Emoji reactions on her posts no longer count as ratings.
- A 👎 from the asker, when the operator is not in the thread, posts the fixed hand-off line once per thread. It shares 02's one hand-off.
- A rating does nothing else by itself. A 👍 from the asker or the operator makes a bot pair, as the emoji does today, until 06 replaces that in threads.
- Each answer stores which past answers it used and which guide section it linked. The answer model returns the ids it used. Ids it was not given are dropped.
- An edit event for one of her own posts is ignored.

Docs: the privacy policy says that ratings are stored by button. The pinned note names the buttons.

## Acceptance criteria

- [ ] An answer in three parts has the row on the last part only, and its rating belongs to the whole answer.
- [ ] A press shows the new count. A count of zero shows only the emoji.
- [ ] A second press takes the rating back, and the other button moves it.
- [ ] A press on an answer from before a restart counts.
- [ ] A 👍 reaction changes nothing.
- [ ] The asker's 👎 pings the operator once per thread. It pings nobody when the operator is in the thread, when the thread had a hand-off, or when another member presses.
- [ ] An answer stores the past answers it used and its guide section. An invented id is not stored.
- [ ] A button update leaves the logged answer text unchanged.
- [ ] `/forget-me` and retention remove ratings as they remove reactions today.

For you: After the deploy, press both buttons on a real answer, on a phone and on a computer.
