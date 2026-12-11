# 03: Image Reads at Pair Time

Status: ready-for-human
Base: 6d5296a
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

- [x] The operator's screenshot-only reply forms a pair whose answer side holds the transcription. (`discordBotPairImages` › a screenshot-only reply forms a pair…)
- [x] A held-conversation screenshot question forms a pair whose question side holds the transcription. (› a held screenshot question is read when the operator answers it…)
- [x] Under a pause, the ceiling, or a missing price, no read runs, and the pair forms without it; the hourly recheck reads it once later. (› under %s runs no read…, one case per gate)
- [x] An explicit question image leaves the pair, and the operator's reply stays. (› an explicit image leaves the pair…)
- [x] Pair vectors and past-answer results include the transcription. (Ben's search matches only on reading words; › the past-answer tool returns readings with their labels)
- [x] /forget-me leaves no player transcription and no player mention in the operator's transcriptions. (› /forget-me (Q12))

## Landed

**Not verified**

- The gateway's `fetchImages` (`channel.messages.fetch({ message, force: true })`, null on Unknown Message or Unknown Channel) ran only through the core's fake fetch. `discord.js` is not installed locally. The live probe should confirm that a fetched message carries freshly signed CDN links.

**For you**

- After the deploy, answer a held screenshot question in #help with a reply of your own, then check the help log: the question row holds a transcription, and `image_read_owed` is null.
- A fetch error other than a deleted message or channel (for example Missing Access) keeps the read owed. The hourly recheck then fetches again every hour and logs `could not fetch a message to read its images`. Decide whether a lasting fetch error should end the owed read.
- Two reads can run on one message: two operator replies that pair the same question at almost the same time, or a pair that forms while the question's live read still runs. Both store the same text; the cost is one extra Haiku call. Decide whether that needs a lock.
- Bot pairs (a 👍 on Morphie's answer) never read at pair time. Their question always got a check. A question whose live read failed (Q13 text path) stays without a reading in that pair.
