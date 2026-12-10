# 01: Read Images in Checked Messages

Status: ready-for-agent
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

- [ ] The gateway mapping keeps only supported, in-limit images, in attachment order, at most 4, and counts the rest.
- [ ] An image-only message passes the short-message bar, and the search, the check and Sonnet all receive its transcription.
- [ ] The image read sends thinking off, and its stored transcription survives an edit that lands during the read.
- [ ] An explicit or refused read sends the decline and stores no transcription; a failed read sends nothing.
- [ ] A typed copy of an image label never reaches Sonnet as a label.
- [ ] The image ask reply is gone, and no new `image` limit rows are written.
- [ ] The privacy policy file states what Q8 says, and the policy check passes its length cap.
- [ ] A live probe on a scratch copy of the app and database, with real Discord CDN links (an error dialog, a Task Manager crop, an image-only post, a post with 5 images), records each call's tokens and stop reason, and shows whether the API fetches Discord CDN URLs. If it cannot, images are downloaded into memory and sent as base64, never written to disk.
