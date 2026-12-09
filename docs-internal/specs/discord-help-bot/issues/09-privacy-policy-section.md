# 09: Privacy Policy Section

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Repo: FormamorphServer
Spec: `docs-internal/specs/discord-help-bot/spec.md` in formamorph (Q7, Q32)

Model rationale: user-facing legal copy written from settled rulings; the review checks it against the spec.

## What to build

The site privacy policy gains a "Discord bot" section. It says that the bot reads #help messages, what it stores and for how long, that an AI provider writes the replies, that the user's own messages are kept without a time limit, and how `/forget-me` works. It follows the policy's existing voice. The ticket also writes the pinned #help note and the bot bio text that link to the section.

## Acceptance criteria

- [ ] The policy has a Discord bot section covering every point in Q32, and "Who else handles your data" lists the bot's AI provider for Discord messages.
- [ ] The section names no model or provider the policy does not already name.
- [ ] The pinned note and bio text are written, say the bot is AI, name `/forget-me`, and link to the section.

For you: read the section and the pinned note, then post the note and set the bio once the bot is live.
