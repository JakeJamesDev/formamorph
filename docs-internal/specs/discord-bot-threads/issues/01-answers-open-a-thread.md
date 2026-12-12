# 01: Answers Open a Thread

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Repo: FormamorphServer
Spec: `docs-internal/specs/discord-bot-threads/spec.md` in formamorph (Q1, Q6, Q7, Q8, Q13, the link shape; sections "Threads and who she answers" and "The check")

Model rationale: high by rule: prompt text (the check and the answer), new tables, and the order of two messages from one player.

## What to build

A player asks in #help. Morphie's answer arrives in a thread on that message, named after the problem. The player keeps typing in the thread, hours later too, and she still knows what it is about.

- Every post she makes about a channel message opens a thread on it: an answer, a hand-off, or an explicit decline. Silence opens nothing. A message that already has a thread gets the post there.
- The check returns the title. An explicit message or an unusable title gets the fixed name.
- The thread is the conversation, with no time limit. The answer model gets the question and the newest 20 posts.
- A question sent as two messages before her first post stays one thread. The spec's "One at a time" holds the rule.
- A thread opened by hand follows the same rules. The spec's "The asker" says who the asker is. With no asker, she stays silent here; 02 adds calls.
- When a thread cannot open, she replies inline and logs the error.
- The answer ends with the named link line instead of the bare link. The bot writes it.
- The bot stores each thread and its archive state from Discord's thread events. A deleted thread counts as the deletion of every logged post in it.
- The core's outputs stay a list of actions. Opening a thread is a new action that the posting layer performs.

The channel's current conversation rule stays for conversations with no thread. Other members and the operator in a thread keep today's behavior until 02.

Docs: the pinned note says that answers come in a thread. The server doc says which permissions she needs in #help.

## Acceptance criteria

- [ ] An answer, a hand-off and an explicit decline each open a thread on the message, and silence opens none.
- [ ] The thread takes the title from the check. An empty title, one with a mention or link, and an explicit message take the fixed name.
- [ ] A follow-up in the thread a day later gets an answer that saw the thread's earlier posts.
- [ ] A new question in the channel from the same player opens a second thread.
- [ ] Two messages sent before her first post open one thread, and the second message is in its conversation.
- [ ] A thread opened by hand on a player's message has that player as the asker. One the operator opened on their own message has no asker.
- [ ] A failed thread gives an inline reply, and the error is logged.
- [ ] Her first post in a new thread pings nobody.
- [ ] The answer ends with `📖 Read more: [section heading](<url>)`, also when the heading holds brackets. An answer with no section has no such line.
- [ ] A deleted thread removes its logged posts. A restart loses no thread state.

For you: After the deploy, ask a question in #help from a second account and read the thread name: does it say what the problem is?
For you: In the testing channel, post two messages quickly and see if Discord adds its own "started a thread" line to the channel.
