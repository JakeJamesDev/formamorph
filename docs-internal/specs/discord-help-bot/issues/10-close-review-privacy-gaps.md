# 10: Close Review Privacy Gaps

Status: ready-for-agent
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

- [ ] A declined or failed-check message never reaches the answer model as conversation context. A test pastes explicit text, sends a follow-up, and checks the model input.
- [ ] A user-held question gets the explicit check before its pair is searchable; an explicit one leaves the pair and keeps the user's reply. Its explicit mark outlives the 180-day sweep of limit counts.
- [ ] After a reconnect, a message deleted during the outage leaves the log and any pair.
- [ ] An empty-reply handoff posts the fixed handoff text with the mention.
- [ ] A bot pair is swept with its answer.
- [ ] The `/forget-me` reply matches the policy; the retention fallback is gone; the core test checks rule order.
