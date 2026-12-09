# 07: Conversations

Status: ready-for-agent
Blocked by: 06
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Repo: FormamorphServer
Spec: `docs-internal/specs/discord-help-bot/spec.md` in formamorph (Q13, Q26, Discord behavior, state and storage)

Model rationale: state that must survive restarts and reconnects, with several players talking in one channel at once.

## What to build

Players can keep talking without pressing Reply. A Discord reply to the bot, and the same player's next messages within 10 minutes of the bot's last reply to them, belong to that conversation, and the bot sends the recent conversation with each answer. Once the user replies to that player, replies to the bot in that conversation, or mentions the player, the bot stays out of it. Conversations are derived from stored rows, so they survive a restart. Edits, deletes and threads follow the spec's Discord rules.

## Acceptance criteria

- [ ] A follow-up within 10 minutes counts; one after it does not; a Discord reply to the bot always counts.
- [ ] Two players talking at once keep separate conversations.
- [ ] The user's reply to the player, reply to the bot in that conversation, or mention of the player ends the bot's part.
- [ ] After a simulated restart, conversations are rebuilt from stored rows with the same results.
- [ ] An edit before the bot replies is read as the new text; an edit after it is ignored; a deleted player message deletes its log row and the bot's reply stays.
- [ ] A thread inside #help counts as #help, and a conversation never spans a thread and its parent.
