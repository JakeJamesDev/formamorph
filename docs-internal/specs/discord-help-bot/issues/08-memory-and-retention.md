# 08: Memory and Retention

Status: ready-for-agent
Blocked by: 07
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Repo: FormamorphServer
Spec: `docs-internal/specs/discord-help-bot/spec.md` in formamorph (Q4, Q17, Q18, Q19, Q29, Q31)

Model rationale: retention and erasure promises the privacy policy makes, plus new prompt text for the player note.

## What to build

The bot remembers a short note per player, written by Haiku when a conversation ends and used in their next answer. Past answers become a search source: the user's #help replies and bot answers that got a 👍, paired with the player message they answer; the guide wins on conflict. 👍 and 👎 on bot replies are stored. A daily sweep deletes rows older than 180 days, except the user's own messages and the pairs built on them. `/forget-me` deletes every row about the player who runs it and keeps the user's replies without the player's question.

## Acceptance criteria

- [ ] A note is written when a conversation ends (10 minutes quiet), from a timer rebuilt at start, and its call counts toward the ceiling.
- [ ] Pairs form from a Discord reply to the player's message or the user's next message in that conversation; bot answers join only with a 👍.
- [ ] Past-answer search returns pairs by vector, and a guide section outranks a conflicting pair.
- [ ] 👍 and 👎 are stored on the right reply, including on replies older than the gateway cache.
- [ ] The sweep removes rows older than the setting's retention and keeps the user's own rows and pairs.
- [ ] `/forget-me` removes the note, log rows, the bot's replies to that player, reactions, usage rows, limit counters and pairs built on their messages, and keeps the user's replies.
- [ ] A deleted player message also leaves every pair built on it; the user's reply stays without the question (Q38).
