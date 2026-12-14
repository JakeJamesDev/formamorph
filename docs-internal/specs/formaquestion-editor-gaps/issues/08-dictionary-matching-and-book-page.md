# 08: Dictionary Matching And Book Page

Status: ready-for-human
Blocked by: 06
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: medium, because a medium ticket that copies the field tables of tickets 05 and 06. Exact-text tests check the result.

## What to build

An author asks why a dictionary entry does not fire, or what a book holds.

- **Entry page:** secondary keyword mode, regex, whole words, case, recursion, position and scan depth, on the Matching tab.
- **Book page (new):** description, owned placeholders and entry names. Long lists are cut with a count. It reuses the placeholder lines from ticket 03.
- **Open book:** the book panel reports its focus, and a book source opens the book.

Spec: Q5; New pages; stories 3, 10, 36, 37.

## Acceptance criteria

- [x] The entry page shows every matching setting in the editor's words, with exact-text tests (tablePages "a filled dictionary entry"; Whole Words and Case-Sensitive read under Details, as the spec session ruled)
- [x] The book page shows its description, placeholders and entry names, with "none" and cut counts (tablePages "a filled dictionary"; cuts at 50, 51 and 53 entries)
- [x] With a book open, a question that does not name it has its page in the body and the sources (openItem "sends its page next to the question", case book)
- [x] With an entry open inside the book, the entry is the focus and its page names the book (openItem "is the entry open inside a dictionary")
- [x] A book source opens that book (worldSourceOpen, case book)
- [x] The GLOSSARY's World Index lists the book page (read GLOSSARY.md, World Index)
- [x] The temporary skips for ticket 08 are gone (no "08" left in GapTicket, so typecheck rejects a leftover skip)
- [x] A changelog fragment with the topic Formaquestion says what an author can now ask (docs-internal/changelog.d/formaquestion-editor-gaps-08.md)

## Landed

- A dictionary page is the kind `book`, shown to the player as "Dictionary".
- The review was two Opus agents. Neither found a hard breach.

**Not verified**

- No live AI answered from the new pages. The tests read the page text and the request body only.

**For you**

- In the World Editor, open a dictionary entry that does not activate. Ask Formaquestion "Why doesn't this fire?". Judge whether the answer names the right setting.
