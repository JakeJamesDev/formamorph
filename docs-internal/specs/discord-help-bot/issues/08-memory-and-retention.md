# 08: Memory and Retention

Status: ready-for-human
Base: 3ce72d7
Blocked by: 07
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Repo: FormamorphServer
Spec: `docs-internal/specs/discord-help-bot/spec.md` in formamorph (Q4, Q17, Q18, Q19, Q29, Q31)

Model rationale: retention and erasure promises the privacy policy makes, plus new prompt text for the player note.

## What to build

The bot remembers a short note per player, written by Haiku when a conversation ends and used in their next answer. Past answers become a search source: the user's #help replies and bot answers that got a 👍, paired with the player message they answer; the guide wins on conflict. 👍 and 👎 on bot replies are stored. A daily sweep deletes rows older than 180 days, except the user's own messages and the pairs built on them. `/forget-me` deletes every row about the player who runs it and keeps the user's replies without the player's question.

## Acceptance criteria

- [x] A note is written when a conversation ends (10 minutes quiet), from a timer rebuilt at start, and its call counts toward the ceiling. *(`discordBotMemory.test.js` › the player note: quiet wait incl. unanswered and user messages, two restart cases, usage row and ceiling alert, no note over the ceiling)*
- [x] Pairs form from a Discord reply to the player's message or the user's next message in that conversation; bot answers join only with a 👍. *(› past answers: reply, next message once, mention, quiet mention, no reply/mention; › a bot answer as a past answer: player or user 👍 only (Q43), 👍 removed, handoff never)*
- [x] Past-answer search returns pairs by vector, and a guide section outranks a conflicting pair. *(› "reach the check and the answer by vector, below the guide sections…", "do not reach an unrelated question", the `search_past_answers` tool. The outranking is prompt order plus the rule "follow the guide"; no code drops a conflicting pair.)*
- [x] 👍 and 👎 are stored on the right reply, including on replies older than the gateway cache. *(› reactions: per reply and person, a 120-day-old reply after a restart from ids alone, clears. The gateway half is untested, see below.)*
- [x] The sweep removes rows older than the setting's retention and keeps the user's own rows and pairs. *(› the retention sweep: 181 vs 179 days, `retentionDays` from the setting, user rows and pair questions kept, a late 👍 goes with its post)*
- [x] `/forget-me` removes the note, log rows, the bot's replies to that player, reactions, usage rows, limit counters and pairs built on their messages, and keeps the user's replies. *(› /forget-me: every table checked, usage rows kept with null player and message id and the same total cost (Q43), user reply still found without the question, a note in flight is not written)*
- [x] A deleted player message also leaves every pair built on it; the user's reply stays without the question (Q38). *(› a deleted player message (Q38))*

## Landed

Rulings: Q43 (the spec session, 2026-12-10; the user ruled 1 and 3). Tests: `tests/discordBotMemory.test.js`, 45 tests; the bot suites run 179 tests in 1.05 s. 58 mutations, each one killed. Coverage: `pastAnswers.js` 99% lines, `notes.js` 91%, `core.js` 96%, new models 100%.

**Policy change (Q43, mirror on the site page):** the `/forget-me` paragraph in FormamorphServer `src/assets/policies/privacy-policy.md` now reads "It deletes your note, your messages in the log, the bot's replies to you, their reactions, and your reply counts. The records of what each reply cost stay, with nothing that links them to you."

**Not verified**

- The gateway half: `MessageReactionAdd`/`Remove`/`RemoveAll`/`RemoveEmoji` wiring, `Partials.User`, the `/forget-me` registration and `getSubcommand(false)`. discord.js is not installed locally, and the bot has never connected.
- No live Haiku note call: no local Anthropic key. The note prompt's output quality is the For-you check.
- Full `npm test` under the gate lock: `tests/watermark.test.js` timed out once at 5 s and `tests/supporterWorldImages.test.js` ran past its 30 s bound once, both under load. Both pass alone (143 tests in 59 s).

**For you**

- After a real conversation in the test channel, wait 10 minutes, then read the note: `sqlite3 /srv/formamorph/data/<db> "SELECT note FROM discord_notes"`. Judge whether it holds the setup and what was tried, and nothing personal.
- Reply to a player's question yourself, then ask the same question from another account. Check that the bot's answer uses your reply.
- Run `/forget-me` from a test account and check its ephemeral reply.

**Notes for later tickets**

- A note skipped while the bot is disabled, paused, unpriced or over the ceiling is not retried by itself. The next conversation's note reads those messages too, since the coverage did not move, and a restart retries it.
- Follow-up `25218bb` (Q44): `/forget-me` swaps the player's `<@id>`/`<@!id>` mentions in the user's kept replies for "@player" and clears their `reply_to` links, in the same transaction; other mentions stay. Test "takes the player's mentions and reply links out…", 6 mutations killed, `npm test` 5,044 passed. Past-answer vectors are not recomputed.
- A user's Discord reply to a bot post pairs at any age, as Q13 lets a reply to the bot join its conversation at any age.
- A question the bot never checked (a user-held conversation) can pair even when it is explicit text; only a message declined as explicit is kept out (Q16).
- Only the plain 👍 counts. A skin-tone 👍 is a different emoji name and is ignored.
- Two scope additions: `/forget-me` from the user's own account deletes nothing, and new reactions are not stored while `enabled` is off (removals always are).
