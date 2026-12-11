# 02: Transcriptions in Conversations

Status: ready-for-human
Base: 6d5296a
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Repo: FormamorphServer
Spec: `docs-internal/specs/discord-bot-images/spec.md` in formamorph (Q3, Q9, Q38 of the help-bot spec)

Model rationale: high by rule: concurrency (edits racing reads and rechecks) and prompt text (the note input).

## What to build

A player posts a screenshot, then keeps talking. Morphie still knows what the screenshot said, and so does the note written at the end.

- Earlier messages in a conversation carry their transcription blocks into Sonnet's input, labeled with 01's formatter. Only messages screened clean are included, as now.
- The note input carries transcriptions the same way.
- The conversation and note filters use 01's empty-row rule, so an image-only message is no longer dropped. Every query that feeds them selects the transcription.
- A recheck (after an edit, or the hourly screen) uses the stored transcription and never reads the images again.
- An edit that removes images clears the transcription and rechecks on text. An edit cannot add images.

## Acceptance criteria

- [x] An image-only message earlier in a conversation reaches Sonnet's next answer as labeled transcription blocks. Test: "reaches the next answer, check and search as labeled blocks of the image-only message".
- [x] The note input holds the conversation's transcriptions. Test: "goes into the note input after the member line".
- [x] A recheck sends no image blocks to any model. Tests: "a recheck > after a text edit during the check…" and "…of a pair question reads its stored transcription, and no image".
- [x] An edit that removes the images clears the stored transcription. Tests: the "an edit that removes the images" and "…removes some of the images" groups, including races with the read, the search and the check.
- [x] A message screened `explicit` or `failed` contributes no transcription to later turns or the note. Test: "of a message screened %s reaches no later turn and no note".

All tests are in `tests/discordBotTranscriptions.test.js` (FormamorphServer). Each guard was mutation-checked: reverting it fails a named test.

## Landed

**Not verified**

- Nothing in the acceptance list. Live Discord behavior (a real attachment-removing edit) was not exercised; the gateway mapping is unit-tested for attachment ids.
- Known limit (ruling B): a message screened explicit from its images, left unreplied because the ceiling paused right after the read, stays `explicit` after an edit removes its images. It stays withheld, which is the safe side.

**For you**

- After the deploy, post a screenshot in #help, then a text follow-up: Morphie's second answer should use what the screenshot showed.
- Post two screenshots, remove one by an edit before Morphie replies, then ask a follow-up: Morphie should use only the screenshot that stayed.
