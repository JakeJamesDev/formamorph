# 02: Transcriptions in Conversations

Status: ready-for-agent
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

- [ ] An image-only message earlier in a conversation reaches Sonnet's next answer as labeled transcription blocks.
- [ ] The note input holds the conversation's transcriptions.
- [ ] A recheck sends no image blocks to any model.
- [ ] An edit that removes the images clears the stored transcription.
- [ ] A message screened `explicit` or `failed` contributes no transcription to later turns or the note.
