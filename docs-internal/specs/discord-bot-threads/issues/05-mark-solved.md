# 05: Mark Solved

Status: ready-for-agent
Blocked by: 04
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Repo: FormamorphServer
Spec: `docs-internal/specs/discord-bot-threads/spec.md` in formamorph (Q9, Q14, Q16, Q28, Q29, Q30, Q31; sections "Buttons" and "Solved and saved answers")

Model rationale: high by rule: concurrency. Her own ✅ removal and the operator's arrive as the same event.

## What to build

The asker presses **Mark solved**, and the question in #help gets a ✅. Anyone who scrolls the channel sees which questions have a fix.

- Only her newest post in a thread has the button, a hand-off and a decline included. It moves when she posts again.
- The asker and the operator can press it. It turns green and reads "Solved". A second press reopens the thread.
- Anyone else gets the private note, and nothing changes.
- She puts her ✅ on the question in #help. A thread with no such message gets it on its first post, or nowhere when the thread is archived.
- The operator's ✅ on the question or on any post in the thread also marks it solved. Removing her ✅ reopens the thread.
- Discord does not say who removed a reaction. The core records the new state before it removes its own ✅, and ignores the event that follows.
- She never reopens an archived thread only to change a button.

This ticket saves no answers, and no model judges a thread. 06 adds both.

Docs: the pinned note names Mark solved.

## Acceptance criteria

- [ ] The asker and the operator can each mark a thread solved and reopen it. The button and the ✅ agree after each press.
- [ ] Another member's press shows them the private note and changes no state.
- [ ] After a second answer, only the newer post has Mark solved, and both keep their ratings.
- [ ] A hand-off post has Mark solved and no ratings.
- [ ] The operator's ✅ on the question, and on a post in the thread, each mark it solved. Another member's ✅ does nothing.
- [ ] Removing her ✅ reopens the thread. Her own removal causes no second change.
- [ ] A thread with no message in #help gets the ✅ on its first post. An archived one gets none, with no error.
- [ ] The solved state survives a restart.

For you: In the testing channel, remove her ✅ as a server admin and check that the button goes back to "Mark solved".
For you: Press a button in an archived thread. If Discord refuses it, tell the spec session, since that becomes a known limit.
