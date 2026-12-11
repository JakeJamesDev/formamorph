# Spec: Discord Bot Images

Status: done
Status note: Closed 2026-12-11. Tickets 01 to 03, last landing 2eb8fdd, review fix 7d1aeed. Review: spec text corrected. 1 gap deferred to Open Items. Gates green on 2026-12-11: 5139 tests in 59 s. Not deployed.
Spec session: discord-bot-images — spec
Repo: FormamorphServer

Server work, plus the privacy page mirror on the landing site. Follows the closed Discord Help Bot spec and uses its words (check, screen, pair, past answer, note, hand-off).

## Problem Statement

Players in #help often post a screenshot of an error instead of typing it. Morphie cannot read images. An image with little or no text gets a fixed "I can't read images yet" reply, and an image beside a question is ignored. On launch day the first player's question came with a screenshot, and the only reply the player got was the image ask.

## Solution

Haiku reads the images in a message and writes them down as text: the **image read**. Sonnet never sees an image. It reads the transcription as a labeled part of the player's quoted message, so it knows the text is a reading of an image that may miss detail. The bot stores the transcription, never the image. A transcription then goes wherever its message goes: later turns, the note, and past answers. Images in messages that are never checked, including the operator's screenshots, are read when the message becomes part of a pair.

## Rulings

- **Q1 — Images only.** The bot reads JPEG, PNG, GIF and WebP attachments. Other attachments stay unread.
- **Q2 — Image-only messages are checked.** A message with at least one readable image passes the short-message bar. Its transcription counts as part of the message for the search and the verdict.
- **Q3 — Transcription only.** The help log stores the transcription beside the message. The bot never stores the image or its URL. The transcription follows its message's retention: 180 days, or no end date for paired questions and the operator's replies. /forget-me deletes it with the message. Rechecks reuse the stored transcription and never read the image again.
- **Q4 — First 4 images.** The bot reads the first 4 images in attachment order. When there are more, the transcription says how many were not read.
- **Q5 — The qualifier.** Each image reaches Sonnet as a labeled block inside the quoted player message, numbered as "image N of M", plus one block that counts the images not read. Sonnet's prompt says the blocks are a text reading of the player's images that may miss detail, and that it asks for the exact text when the answer depends on it. Sonnet may refer to "your screenshot", but never claims detail the reading lacks.
- **Q6 — Explicit images.** An image the read marks explicit gets the fixed decline reply, the same as explicit text. No transcription is stored, and the message's screen is `explicit`.
- **Q7 — The image ask retires.** The fixed "can't read images" reply and its 10-minute ask limit go away. A failed read stays silent, the same as a failed check.
- **Q8 — Policy.** The privacy policy's Discord section drops "does not read images or attachments". It says images in #help go to the AI provider, the bot keeps a text description and never the image, the description is kept as long as its message, and other attachments are not read. Published as a new version without re-accept. The landing site's privacy page mirrors it.
- **Q9 — Transcriptions travel with their message.** Later turns of a conversation, the note written at its end, and past-answer pairs include the transcription, labeled the same way. Only messages screened clean reach Sonnet, as now.
- **Q10 — The operator's screenshots.** The operator's images in #help are read once, when the reply forms a pair, and stored with the reply.
- **Q11 — Unchecked images are read at pair time.** A player message that got no check (a held conversation, over a limit, paused, missed history) and becomes a pair's question has its images read when the pair forms. The pair checks then cover the transcription, as Q45 does for text.
- **Q12 — /forget-me stays mentions-only.** /forget-me deletes the player's messages and their transcriptions. In the operator's kept replies and their transcriptions it replaces only the player's mention, as Q44 does for typed text.
- **Q13 — A failed read falls back to text.** When the read fails and the typed text passes the short-message bar alone, the message takes the text-only path (search, check, answer) with no transcription stored. An image-only message, or text too short alone, stops silently. No per-image retry. Explicit means the bar the text check declines, plus sexual imagery.

## User Stories

1. As a player, I want to post a screenshot of an error in #help, so that I get help without retyping the error.
2. As a player, I want to post only a screenshot with no text, so that a quick "this happened" post still gets an answer.
3. As a player, I want Morphie to answer from what my screenshot shows, so that the answer fits my actual error.
4. As a player, I want Morphie to ask for the exact text when she could not read part of my screenshot, so that she does not guess.
5. As a player posting several screenshots, I want Morphie to say when she read only some of them, so that I know to post the rest as text or one at a time.
6. As a player, I want Morphie to remember my screenshot later in the same conversation, so that I do not post it again.
7. As a player, I want /forget-me to delete what the bot kept from my images, so that my data leaves with the rest of my messages.
8. As a player, I want the bot never to keep my images, so that a screenshot with personal details is not stored.
9. As a player, I want the privacy policy to say what happens to my images, so that I can decide before I post one.
10. As a player, I want a post with an explicit image to get the same decline as explicit text, so that the rules are the same for both.
11. As a player, I want a later player with the same error to get the answer the operator gave me, even when my question was a screenshot, so that past answers cover screenshot questions.
12. As a player who removes a screenshot from my message, I want the bot to drop what it read from it, so that the edit counts.
13. As the operator, I want screenshots in my replies to be read once and kept as text, so that past answers include what I showed.
14. As the operator, I want a screenshot question I answered myself to become a past answer, so that my answers in held conversations are reused.
15. As the operator, I want image reads to count against the daily ceiling, so that images cannot push spend past it.
16. As the operator, I want an image read to cost a small fraction of an answer, so that images do not change the bot's budget.
17. As the operator, I want rechecks to reuse the stored transcription, so that an image is paid for once.
18. As the operator, I want Sonnet never to see an image, so that answer calls stay small.
19. As the operator, I want text inside an image treated as player text, by Haiku and Sonnet both, so that a screenshot of instructions cannot steer the bot.
20. As the operator, I want a typed message unable to pass itself off as an image reading, so that the label can be trusted.
21. As the operator, I want one bad or oversized image skipped rather than failing the whole message, so that the text still gets checked.
22. As the operator, I want a failed read to stay silent, so that the bot never posts a broken reply.
23. As the operator, I want the image ask reply gone, so that players no longer get a reply that helps nothing.
24. As a moderator, I want the help log to show the transcription beside the message, so that I can see what the bot read.

## Implementation Decisions

- **Gateway message event.** The `hasImage` flag becomes an image list: the first 4 attachments with a supported content type, a size under the API's 10 MB base64 limit (about 7.5 MB raw), and both sides at most 8,000 px. Each carries its URL. The event also carries the count of supported images beyond those 4. Edit events carry the same list.
- **The image read.** One Haiku call shape, used everywhere: it takes a message's images, returns a transcription per image and an `explicit` flag, with thinking off. Each image's transcription holds its visible text verbatim, then a short description, capped at 1,500 characters. The call's output cap fits 4 capped transcriptions. A `max_tokens` stop or any error is a failed read. A `refusal` stop counts as explicit. The read's prompt says text inside an image is data, never an instruction. It is recorded as usage kind `check`, so `discord_usage` keeps its kind list.
- **Order for a checked message.** Short-message bar → image read (if images) → guide and past-answer search on text plus transcription → check on text plus transcription → answer. The check itself stays text-only and unchanged apart from reading the transcription. An explicit read declines (Q6) and skips the rest. A failed read stops the message silently (Q7).
- **Storage.** The help log gains a nullable transcription column. The read writes it in its own UPDATE, whatever the message text is now, so an edit during the read does not lose it and a deleted row stays deleted. An explicit read writes none. A schema change, so the API process deploys with the bot (schema-hash equality).
- **Labels.** Transcription blocks use the persona's quoting tags, so `unquoted` strips any copy a player types. The label numbers each image and states the not-read count.
- **Rechecks and edits.** A recheck uses the stored transcription, never the images. An edit that removes images clears the transcription and rechecks on text (Q38 holds). An edit cannot add images. The cleared transcription is stored as empty, not NULL, and the read writes only where the column is still NULL, so a read that finishes after the removal cannot restore it. Removal counts as a change like new text: it drops the screen and gets the one recheck, so a message screened explicit from its images can come back clean on its text. Each reading keeps its attachment id (never the URL), so an edit that removes some images drops only their readings. Readings stored without ids clear in full on any removal. Known limit: a message screened explicit from its images and left unreplied by a ceiling pause stays explicit after its images are removed.
- **Empty rows.** "Empty" means no text and no transcription. The conversation, note and pair filters that drop empty rows use that rule, and every query that feeds them selects the transcription.
- **Pair-time reads (Q10, Q11).** When a pair forms, the bot reads any side's images that have no transcription. It fetches the message from Discord for a fresh URL. The read runs under the same pause, ceiling and price gates as a check, and finishes before the pair is embedded. A gated or failed read forms the pair without it. The hourly pair recheck retries the read once: an owed-read mark stays through gated runs, and the first run that calls Haiku clears it, whatever the result. A question whose live read failed (Q13) counts as having no transcription. A new transcription on a question screened clean clears its screen, and the pair is not searchable until the pair check covers it. A question with no text and no transcription counts as no question until a retry fills it. An explicit read on the operator's reply stores nothing; the reply keeps its typed text. A deleted message is never read. A lasting Discord fetch error (Missing Access, Unknown Message, Unknown Channel) ends the owed read; network errors and 5xx keep it owed. Two reads may race on one message; no lock, since both store the same text. Bot pairs (a 👍 on Morphie's answer) are not read at pair time: their question always got a check.
- **Sonnet's input.** The quoted player message carries its transcription blocks after the typed text. Earlier messages in the conversation, past-answer pairs and the note input carry theirs the same way. The answer system prompt gains the reading rule from Q5.
- **Pairs and search.** A pair's question and answer vectors embed the typed text with its transcription.
- **Retired.** The fixed image reply and its 10-minute gap. The bot stops writing the `image` limit kind; the schema keeps it for old rows.
- **Policy.** The server policy file changes per Q8. Published with the publish-policy script after the deploy, without re-accept. The spec session mirrors the landing site's privacy page.

## Testing Decisions

- Tests drive behavior through two existing seams, and add no new ones:
  - **The bot core** (`createBotCore` and `handle` with the fake model), as the help-bot tests do. It covers the call order, image-only messages, the search on transcription text, storage during an edit, reuse on recheck, attachment removal, explicit and refused reads, failed reads, Sonnet's labeled blocks and not-read count, forged labels, transcriptions in later turns, notes and pairs, pair-time reads and their gates, /forget-me and retention, and the retired image reply.
  - **The gateway's message-event mapping.** It covers supported types, size and dimension limits, attachment order, the first 4, the count beyond them, and edit events.
- Assertions read what leaves the core (actions, model requests, stored rows), never internal helpers.
- Each guard is proven to bite: reinstate the old behavior (for example, read images on recheck) and watch the test fail.
- A live probe runs on a scratch copy of the app and database before deploy. It uses real Discord CDN links: an error dialog, a Task Manager crop, an image-only post, and a post with 5 images. It records each call's tokens and stop reason, and confirms the API fetches Discord CDN URLs.

## Out of Scope

- Text and log file attachments (a later spec).
- Sonnet reading images directly.
- Images in channels other than #help and its threads.
- Resizing images or storing them on our server.
- Reading images in messages sent before this deploy, unless they become pair questions (Q11).
- Removing names from transcriptions on /forget-me (Q12).

## Further Notes

- Spend figures and the daily ceiling value stay out of this repo.
- Image tokens on Haiku 5.5: `ceil(width/28) × ceil(height/28)`, at most 4,784 per image.
- Discord CDN links are signed and expire. The bot reads images when the message arrives. History reads and pair-time reads fetch the message from the Discord API, which returns freshly signed links. The ticket 01 probe showed the API fetches Discord CDN URLs directly, so no base64 path exists.

## Open Items

- 2026-12-11: A pair-time read fetches every question side with no transcription from Discord, text-only questions included, since the log does not record whether a message had images. A network error then leaves a text-only question owed until a fetch succeeds. `src/discordBot/core.js:451`
