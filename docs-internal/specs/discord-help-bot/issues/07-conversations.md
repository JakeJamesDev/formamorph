# 07: Conversations

Status: ready-for-human
Base: a4d6b73
Blocked by: 06
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Repo: FormamorphServer
Spec: `docs-internal/specs/discord-help-bot/spec.md` in formamorph (Q13, Q26, Discord behavior, state and storage)

Model rationale: state that must survive restarts and reconnects, with several players talking in one channel at once.

## What to build

Players can keep talking without pressing Reply. A Discord reply to the bot, and the same player's next messages within 10 minutes of the bot's last reply to them, belong to that conversation, and the bot sends the recent conversation with each answer. Once the user replies to that player, replies to the bot in that conversation, or mentions the player, the bot stays out of it. Conversations are derived from stored rows, so they survive a restart. Edits, deletes and threads follow the spec's Discord rules.

## Acceptance criteria

- [x] A follow-up within 10 minutes counts; one after it does not; a Discord reply to the bot always counts. *(`discordBotConversations.test.js` › a follow-up: within, after 10 quiet minutes, reply at 90 minutes)*
- [x] Two players talking at once keep separate conversations. *(› two players at once)*
- [x] The user's reply to the player, reply to the bot in that conversation, or mention of the player ends the bot's part. *(› the user in a conversation: all four forms, plus the Q42 edges)*
- [x] After a simulated restart, conversations are rebuilt from stored rows with the same results. *(› after a restart: a fresh core gives the same silence and the same context)*
- [x] An edit before the bot replies is read as the new text; an edit after it is ignored; a deleted player message deletes its log row and the bot's reply stays. *(› edits, › deletes, incl. an edit or delete that lands while the models run)*
- [x] A thread inside #help counts as #help, and a conversation never spans a thread and its parent. *(› threads)*

## Landed

Rulings: Q42 (the spec session, 2026-12-10). Tests: `tests/discordBotConversations.test.js`, 36 tests; the three bot suites run 129 tests in 1.3 s. Every new guard was mutation-tested (26 mutations, each one killed). Coverage: `conversations.js` 100% lines.

The privacy policy sentence about the #help log now reads "your Discord user id, the text, which message it replies to, and when you sent it." (`src/assets/policies/privacy-policy.md`). The site page needs the same change.

**Not verified**

- None of the boxes is open. The gateway half is untested, like the rest of the adapter: `MessageUpdate`, `MessageDelete` and `MessageBulkDelete` wiring, the forward-vs-reply check, and the missed-history read after a reconnect. discord.js is not installed locally, and the bot has never connected.

**For you**

- With the bot enabled in a test channel, ask a question, then a follow-up without pressing Reply. Check that the bot answers the follow-up in context.
- Reply to a player's question yourself, then let the player post again. Check that the bot stays quiet.
- Restart the bot during a conversation (`systemctl restart formamorph-discord-bot`). Check that the journal shows `read missed #help history` and that nothing posted during the restart gets a late answer.

**Notes for later tickets**

- New table `discord_help_log`: human #help messages and the bot's own posts (author = bot id), with `reply_to`. Ticket 08's sweep and `/forget-me` must cover it. A player's rows are `author_id = player`; the bot's posts to them join through `discord_replies`.
- `conversationOf` in `src/discordBot/conversations.js` derives a conversation from rows; `CONVERSATION_GAP_MS` (10 minutes) is exported for 08's note timer.
- Nothing is logged while `enabled` is off, so missed history is read only for an enabled bot.
- The history read takes at most 10 pages of 100 messages per channel or thread. A longer outage leaves the rest unlogged.
- An image-request reply counts as "the bot replied". A text edit to an image-only message is therefore not stored (Q42 ruling 4, read literally).
- The guide search query uses the text as it arrived. The check and the answer read the stored text, so an edit during the search still reaches both models.
