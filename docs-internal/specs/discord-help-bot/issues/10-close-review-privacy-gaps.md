# 10: Close Review Privacy Gaps

Status: done
Base: 25218bb
Source: close review 2026-12-10: explicit text reaches Sonnet through conversation context and past answers; deletions during an outage stay in the log
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Repo: FormamorphServer
Spec: `docs-internal/specs/discord-help-bot/spec.md` in formamorph (Q16, Q29, Q38, Q45)

Model rationale: privacy promises in the published policy, across the core, the models and the gateway.

## What to build

The close review found three paths that break a privacy promise, plus small fixes. The user ruled the pair check (Q45). The bot stays disabled until this lands.

1. **Declined text in conversation context.** A player pastes explicit text and gets the decline. Their next message within 10 minutes sends the conversation run, with the pasted text, to Sonnet. The conversation's player messages (`DiscordHelpLog.playerSide` / `conversationOf`) must leave out declined messages. A message whose check failed is left out too.
2. **Explicit text through past answers.** A question in a user-held conversation is never checked, so it can pair and reach Sonnet through `search_past_answers` or the check's past-answer hits. Per Q45, the question gets Haiku's explicit check before the pair is searchable; an explicit question leaves the pair, and the user's reply stays. The explicit mark must last as long as any row that holds the message, not expire with `discord_limit_counts` at 180 days.
3. **Deletions while offline.** The missed-history read after a reconnect logs new messages but never removes deleted ones. For the window it reads, it also removes log rows (and pair questions, per Q38) for messages that no longer exist.

Small fixes from the same review:

- A Sonnet handoff with an empty reply and no section posts nothing (`core.js` `if (!reply && !link)` before the handoff branch). Fall back to the fixed handoff text.
- A bot pair is swept by the 👍 time, not the answer time, so it can outlive the answer. Sweep it with the bot's answer.
- The `/forget-me` confirmation does not say that the player's messages leave the pairs. Make it match the policy's `/forget-me` paragraph.
- `sweepDiscordBot.js` reads `config.retentionDays ?? default` with a comment about rows stored before the field existed. No such row can exist; remove the fallback and comment.
- `discordBotCore.test.js` "adds the Discord rules … after the pack prompt" checks only presence. Make it check the order.

## Acceptance criteria

- [x] A declined or failed-check message never reaches the answer model as conversation context. A test pastes explicit text, sends a follow-up, and checks the model input. Verified by the `withheld text (Q45) > in a conversation` tests: declined, failed and unchecked messages, edits during and after the check, and the note.
- [x] A user-held question gets the explicit check before its pair is searchable; an explicit one leaves the pair and keeps the user's reply. Its explicit mark outlives the 180-day sweep of limit counts. Verified by the `in a past answer` tests: explicit, failing, paused, edited, and "keeps its clean mark past the 180-day sweep".
- [x] After a reconnect, a message deleted during the outage leaves the log and any pair. Verified at the core by the `after a fresh connect` tests (deleted message and pair question, span bounds, deleted thread). The gateway read is not unit-tested (see Landed).
- [x] An empty-reply handoff posts the fixed handoff text with the mention. Verified by `a handoff > with no reply and no section posts the fixed handoff with the mention`.
- [x] A bot pair is swept with its answer. The pair already carried the answer's time; the sweep now keys on the answer's reply row. Verified by `the retention sweep` tests.
- [x] The `/forget-me` reply matches the policy; the retention fallback is gone; the core test checks rule order. Verified by `/forget-me > deletes every row…` (policy phrases) and the reordered `adds the Discord rules… after the pack prompt`.

## Landed

The check's verdict is a `screen` column on `discord_help_log` (Q46): null means no check read it; the other values are `clean`, `explicit` and `failed`. Sonnet's context holds only `clean` player messages. Haiku sees unchecked ones, never `explicit` or `failed`. An accepted edit clears the screen. An edit made during the check gets one recheck (Q46). User-held pair questions are checked at pairing, at bot start and hourly. A fresh gateway session reads each logged channel and thread back to its oldest row, with a cap of **50 pages (5,000 messages) per channel or thread**. A log line names the channel when the cap cuts the span. Mutation-tested: 20 mutations of the new guards, all killed. The full suite passed in the gate run (54 s).

**Not verified**

- The gateway side of the reconnect read (`readBack`, `reconcileMissed`, the `live(fresh)` order, the page cap and its log line) has no unit test. The spec keeps the Discord adapter untested, and discord.js is not installed locally. The core's `reconcile` event carries the behavior and is tested.
- Unchecked messages in a user-held conversation still reach the note writer (Haiku). The note then reaches Sonnet. This follows Q46 (only explicit and failed stay out of the note).

**For you**

- After the first deploy with the bot enabled, restart it once and read the journal for `read #help history after a fresh connect`. A `read 50 pages of …` line means a channel hit the cap.

