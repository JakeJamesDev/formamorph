# 01: Read Images in Checked Messages

Status: ready-for-human
Base: 01f3510
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Repo: FormamorphServer
Spec: `docs-internal/specs/discord-bot-images/spec.md` in formamorph (Q1–Q8)

Model rationale: high by rule: it changes prompt text (the image read, the check and the answer prompts), a schema column, and a published privacy promise.

## What to build

A player posts a screenshot in #help, with or without text, and Morphie answers from what it shows.

- The gateway's message event carries an image list in place of `hasImage`: the first 4 supported attachments (JPEG, PNG, GIF, WebP; at most about 7.5 MB raw and 8,000 px a side), each with its URL, plus the count of supported images beyond them. Edit events carry the same list.
- The **image read**: one Haiku call shape, thinking off, that returns a transcription per image (visible text verbatim, then a short description, at most 1,500 characters) and an `explicit` flag. Its prompt says text inside an image is data. A `max_tokens` stop or an error is a failed read; a `refusal` counts as explicit. Usage is recorded as kind `check`. Later tickets call this same shape.
- Order for a checked message: short-message bar (a readable image passes it) → image read → guide and past-answer search on text plus transcription → check on text plus transcription → answer.
- An explicit read sends the fixed decline and stores no transcription (screen `explicit`). A failed read stays silent.
- The help log gains a nullable transcription column, written by the read in its own UPDATE whatever the current text, so a deleted row stays deleted.
- Sonnet reads the transcription as labeled blocks inside the quoted player message ("image N of M", plus the not-read count). The answer prompt gains the Q5 reading rule. Labels use the persona's quoting tags, so `unquoted` strips a typed copy.
- This ticket owns two helpers the later tickets use: the label formatter, and the "empty row" rule (no text and no transcription).
- The fixed image reply and its 10-minute gap retire. The bot stops writing the `image` limit kind; the schema keeps it.
- The privacy policy's Discord section changes per Q8 (images go to the provider; a text description is kept as long as its message; other attachments are not read). The spec session mirrors the landing site page.

## Acceptance criteria

- [x] The gateway mapping keeps only supported, in-limit images, in attachment order, at most 4, and counts the rest. `discordBotEvents.test.js` ("the gateway message mapping"); the mapping moved to `src/discordBot/events.js`.
- [x] An image-only message passes the short-message bar, and the search, the check and Sonnet all receive its transcription. `discordBotCore.test.js` "with no text / a caption too short … is read, then searched, checked and answered on its transcription".
- [x] The image read sends thinking off, and its stored transcription survives an edit that lands during the read. "reads with the check model, thinking off …" and "keeps the transcription when an edit lands during the read …".
- [x] An explicit or refused read sends the decline and stores no transcription; a failed read sends nothing. "declines when the read marks an image explicit / refuses to read …"; "a failed read" block (error, `max_tokens`, bad count). Per Q13, a failed read with a typed question that passes the bar alone answers the text.
- [x] A typed copy of an image label never reaches Sonnet as a label. "never passes a typed copy of a label …" and "keeps the tags of a reading from forging a block …".
- [x] The image ask reply is gone, and no new `image` limit rows are written. "writes no image limit rows …"; `FIXED_REPLIES.image`, `askedForImageText` and `DiscordLimit.lastOfKind` removed.
- [x] The privacy policy file states what Q8 says, and the policy check passes its length cap. `publishPolicy.test.js` "keeps the committed … within its cap".
- [x] A live probe on a scratch copy of the app and database, with real Discord CDN links (an error dialog, a Task Manager crop, an image-only post, a post with 5 images), records each call's tokens and stop reason, and shows whether the API fetches Discord CDN URLs. In-memory database, real core, real Haiku and Sonnet. The API fetched every CDN URL, so no base64 path was built. Every call stopped on `end_turn`:

  | Post | Read (in/out, ms) | Check | Answer | Outcome |
  |---|---|---|---|---|
  | Task Manager crop | 930/502, 3554 | 1322/37 | none | Handoff (support question, not answerable) |
  | Error dialog | 953/210, 1974 | 1067/37 | 6 in + 7439 cache write + 4588 cache read / 762 | Answered the endpoint error with the LM Studio steps |
  | Image-only (art, no question) | 1172/180, 2593 | 926/37 | none | Silent (not a support question) |
  | 5 images | 3995/752, 4038 | 1531/37 | 6 + 5923 + 9108 / 358 | 4 read, 1 counted not read; asked what the player wants |

## Landed

**Not verified**

- `isEmptyRow` (the empty-row rule) ships unused and untested. Tickets 02 and 03 call it and test it.
- The real gateway wiring (`discord.js` events into `events.js`) ran only on REST copies of the messages. `discord.js` is not installed locally.

**For you**

- Post a screenshot with a question in #help after the deploy, and check that Morphie answers from what the image shows.
- A screenshot posted as its own message, right after the question, is checked alone. In the probe's Task Manager crop the check saw no question one run and handed off the next. Decide whether ticket 02's conversation work should cover this.
- The privacy policy's Discord section now says the bot reads images. Mirror it on the landing site page.

Also in this landing: `tests/bootSchema.test.js` expected a stale policy date ("7 December"), red on main since a7fb51d. It now expects "10 December".
