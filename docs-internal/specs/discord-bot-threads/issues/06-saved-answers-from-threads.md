# 06: Saved Answers from Threads

Status: ready-for-agent
Blocked by: 05
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Repo: FormamorphServer
Spec: `docs-internal/specs/discord-bot-threads/spec.md` in formamorph (Q4, Q10, Q11, Q16, Q19; sections "Solved and saved answers", "Search and ratings" and "Screening")

Model rationale: high by rule: new prompt text whose result is reused as fact, new tables, spend, and timing.

## What to build

The operator fixes a problem in a thread with a few plain messages. A day later Morphie marks it solved and can give that fix to the next player who asks.

- The hourly run judges each thread that is due, after 24 quiet hours. The spec's "Judging" says which ones. An operator's answer with no later objection counts as solved.
- Forcing solved (05) writes the answer at once and skips the judgment.
- The summary call reads the question and the newest 100 posts and returns the shape in the spec. The operator's word is final, and no member is named.
- Build the three states in the spec's table. Only "in use" is searchable. A thread with an operator post gives one in use. Any other thread gives a draft.
- Build what later posts do when the operator has not decided yet: the answer is written again, and an unsolved verdict makes it a draft.
- Marking solved again with nothing new costs no call. A thread gets at most one summary call an hour.
- The asker's reopening makes it a draft. The operator's reopening rejects it, and the asker cannot bring it back.
- A summary runs under the check's gates, and a gated or failed one waits.
- Search covers pairs and saved answers in use. In a thread, an operator post and a 👍 no longer make a pair. Existing pairs stay.

The operator cannot approve a draft before 07. Deploy 06, 07 and 08 together.

Docs: the server doc describes the states and the hourly run. The privacy policy covers answers saved from threads and how long they stay.

## Acceptance criteria

- [ ] Two plain operator messages become one answer in use, and a later similar question gets it in its answer request.
- [ ] A thread where only the player posted a "fix" and pressed Mark solved gives a draft that no search returns.
- [ ] A thread with no operator post, no 👍 and no forced solve is never judged.
- [ ] Nothing is written at 23 hours, and it is written at the first run after 24. A 👍 after the last judgment makes the thread due again.
- [ ] An operator fix with no reply from the asker is judged with the rule that it counts as solved.
- [ ] Ten presses of Mark solved with no new posts make one model call.
- [ ] A new post that ends in an unsolved verdict makes the answer a draft and removes her ✅.
- [ ] After the operator removes her ✅, the asker's Mark solved and later posts do not put the answer back in use. A new operator post does.
- [ ] A paused bot, a reached ceiling and a failed call each write nothing, and the next hourly run writes it.
- [ ] An explicit post in the thread never reaches the summary call.
- [ ] In a thread, neither an operator Reply nor a 👍 makes a pair. Existing pairs are still found.

For you: In the testing setup, run the summary on two or three real threads and read the answers: do they hold the fix and leave out the questions?
