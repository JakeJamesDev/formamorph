# 08: Dictionary Matching And Book Page

Status: ready-for-agent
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

- [ ] The entry page shows every matching setting in the editor's words, with exact-text tests
- [ ] The book page shows its description, placeholders and entry names, with "none" and cut counts
- [ ] With a book open, a question that does not name it has its page in the body and the sources
- [ ] With an entry open inside the book, the entry is the focus and its page names the book
- [ ] A book source opens that book
- [ ] The GLOSSARY's World Index lists the book page
- [ ] The temporary skips for ticket 08 are gone
- [ ] A changelog fragment with the topic Formaquestion says what an author can now ask
