# 03: Image Reads at Pair Time

Status: ready-for-agent
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Repo: FormamorphServer
Spec: `docs-internal/specs/discord-bot-images/spec.md` in formamorph (Q10, Q11, Q12; Q45 of the help-bot spec)

Model rationale: high by rule: concurrency (the read must finish before the pair is embedded) and spend gates.

## What to build

The operator answers a screenshot question, maybe with a screenshot of their own. The pair becomes a past answer that later players' questions can match.

- When a pair forms, the bot reads the images of any side that has no transcription: the operator's reply (Q10), and a player question that never got a check (Q11). It fetches the message from Discord for a fresh URL, and calls 01's image read.
- The read runs under the same pause, ceiling and price gates as a check, and finishes before the pair is embedded.
- A gated or failed read forms the pair without it. The hourly pair recheck retries the read once. A deleted message is never read.
- An explicit read on the question side leaves the pair, as Q45 does for text.
- Pair vectors embed the typed text with its transcription. Past-answer search results and the past-answer tool show transcriptions with 01's labels.
- The pair filters use 01's empty-row rule, so a screenshot-only question or reply can pair.
- /forget-me replaces the player's mention in the operator's transcriptions the same way as in their text (Q12), and deletes the player's own transcriptions.

## Acceptance criteria

- [ ] The operator's screenshot-only reply forms a pair whose answer side holds the transcription.
- [ ] A held-conversation screenshot question forms a pair whose question side holds the transcription.
- [ ] Under a pause, the ceiling, or a missing price, no read runs, and the pair forms without it; the hourly recheck reads it once later.
- [ ] An explicit question image leaves the pair, and the operator's reply stays.
- [ ] Pair vectors and past-answer results include the transcription.
- [ ] /forget-me leaves no player transcription and no player mention in the operator's transcriptions.
