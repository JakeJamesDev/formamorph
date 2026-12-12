# 07: Staff Channel

Status: ready-for-agent
Blocked by: 06
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Repo: FormamorphServer
Spec: `docs-internal/specs/discord-bot-threads/spec.md` in formamorph (Q12, Q15, Q20, Q23; section "Staff channel")

Model rationale: high by rule: concurrency (the operator's decision against a rewrite that is running) and new stored state.

## What to build

Each saved answer is one post in a private staff channel. The operator goes down the list and presses ✅ or ❌.

- The setting gains the staff channel id, or null. With null, nothing is posted there and drafts wait. Stored settings from before the field stay valid.
- A post holds the state, the question, the answer, a link to the thread, and the ratings of the answers that used it. It pings nobody.
- It has two emoji-only buttons. The current decision is green for ✅ and red for ❌, and the other button stays gray.
- ✅ puts a draft in use, or marks one in use as reviewed. ❌ rejects it and removes her ✅ from the question. The other button undoes either.
- Only the operator's press counts. Anyone else gets a private note.
- A decision lasts. Later posts from players add "New posts since your decision" with no model call. An operator post in the thread writes a new answer, in use.
- The post changes when its answer changes. A failed edit or delete is stored and tried again hourly.

Docs: the server doc explains the setting and the buttons. The privacy policy says that a copy is in a private staff channel.

## Acceptance criteria

- [ ] An answer in use and a draft each make one post that names its state and links to the thread.
- [ ] ✅ on a draft makes search return it. ❌ stops that and removes her ✅ from the question.
- [ ] After ❌, pressing ✅ puts it back in use, with her ✅ back on the question.
- [ ] Another member's press shows a private note and changes nothing.
- [ ] After a rejection, a "thanks" from the player and 24 quiet hours change nothing. After an approval, neither does "doesn't work". Both add the note to the post and make no model call.
- [ ] An operator post after a rejection gives a new answer in use, in the same staff post.
- [ ] A decision made while a rewrite runs is not overwritten by it.
- [ ] A null channel posts nothing, and saved answers still work. A setting stored before this field passes validation.
- [ ] The ratings line shows the 👍 and 👎 of the answers that used the saved answer, and a 👎 leaves it in use.
- [ ] A failed staff edit is tried again at the next hourly run. Answers over the length limit still fit one post.

For you: Go through a few posts in the staff channel: is it quick to read and mark them?
