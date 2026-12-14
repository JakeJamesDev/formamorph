# 18: Keep Long Paragraphs

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Sonnet, because no named risk. The bug has a known cause and a test can reproduce it, and exact-text tests check the fix.

## What to build

An author or a player asks about text that holds one very long paragraph, and Formaquestion reads the paragraph. Today, a paragraph over the section limit (6,000 characters) with no line break reaches the AI as only the "Cut for length" note. The cut goes to the last line break, which is the one above the paragraph.

- **Split, do not cut:** a paragraph over the limit splits into parts, as other long blocks do. It splits at the last sentence end inside the limit, else at the last space, else at the limit. So search can find each part.
- **Same for one long line** in a list item.
- **Code blocks and table rows** that do not fit are still cut. The cut never drops the whole block while part of it fits.
- **Cut note:** it names the wiki page, which is wrong for world text. World text gets a note that names no wiki page. Guide text keeps its note.
- This changes in-game requests too, but only where a block was cut before. The user approved that.

Spec: Long paragraphs.

## Acceptance criteria

- [x] A test first shows the bug: one long paragraph under a heading gives only the note. After the fix, the parts together hold every word of the paragraph (`sectionParts.test.ts`, red on the old code)
- [x] Each part stays inside the limit and keeps its heading line (`expectWhole` in `sectionParts.test.ts`)
- [x] Text with no spaces, a long list line, a long code block and a long table row each have a test (`sectionParts.test.ts`)
- [x] With an item open whose description is one long paragraph, the request body holds the start of that paragraph (`helpSession.openItem.test.ts`)
- [x] A cut block of world text has a note that names no wiki page (`helpSession.openItem.test.ts`, `worldIndex.test.ts`)
- [x] The bundled guide's sections do not change, and request bodies with no cut block stay byte-equal, in game and in the editor (`bundledDocsIndex.test.ts` cuts no section; request parity tests; the review ran old against new on all `docs/*.md` sections with 0 differences)
- [x] A changelog fragment with the topic Formaquestion says what was fixed (`formaquestion-editor-gaps-18.md`)

## Landed

Spec-session rulings:

- A line break counts as a sentence end. No part ends on heading lines only.
- World text ends a cut block with `*[Cut for length.]*`.
- The pinned page takes the first piece and names the rest of its tab. Smaller tabs that fit still follow it.

Also:

- A list item whose lead lines fill a part no longer repeats them. It splits as text.
- A short line directly above a code block or table stays with it.

**Not verified**

- No live AI call. The request-body tests are the check.

**For you**

- Nothing to judge.

Known limit, unchanged: a table directly under a line of text, with no blank line, is cut as one block. An indented code block splits as text.
