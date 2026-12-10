# 09: Privacy Policy Section

Status: ready-for-human
Base: b8e2096
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Repo: FormamorphServer
Spec: `docs-internal/specs/discord-help-bot/spec.md` in formamorph (Q7, Q32)

Model rationale: user-facing legal copy written from settled rulings; the review checks it against the spec.

## What to build

The site privacy policy gains a "Discord bot" section. It says that the bot reads #help messages, what it stores and for how long, that an AI provider writes the replies, that the user's own messages are kept without a time limit, and how `/forget-me` works. It follows the policy's existing voice. The ticket also writes the pinned #help note and the bot bio text that link to the section.

## Acceptance criteria

- [x] The policy has a Discord bot section covering every point in Q32, and "Who else handles your data" lists the bot's AI provider for Discord messages. ✅ Read against Q32, Q36 and Q38 by the spec review: "The Discord bot" section, a new recipient line, and two retention lines in FormamorphServer `src/assets/policies/privacy-policy.md`.
- [x] The section names no model or provider the policy does not already name. ✅ It says "a third-party AI provider" (Q36); a read of the file finds no model or provider name.
- [x] The pinned note and bio text are written, say the bot is AI, name `/forget-me`, and link to the section. ✅ FormamorphServer `docs-internal/discord-bot-texts.md`; both link `https://formamorph.ai/privacy#discord-bot`.

For you: read the section and the pinned note, then post the note and set the bio once the bot is live.

## Landed

**Not verified**

- None. The `#discord-bot` link resolves only after the spec session adds the anchor to the site page (Q36).

**Also changed**

- The privacy body cap rose from 20,000 to 40,000 characters (Q37). Main's text was already at 19,735. `tests/publishPolicy.test.js` now holds each committed policy file to its cap.
- The policy text promises 180 days. The `discord_bot` log retention setting must stay at 180, or the policy changes first.
- "Last updated" is left for the publish.

**For you**

- For you: read the section and the pinned note, then post the note and set the bio once the bot is live.
- Read "The Discord bot" section and its two retention lines in FormamorphServer `src/assets/policies/privacy-policy.md`, then publish the policy before `enabled` turns on. Decide whether this version needs a re-accept.
