# 11: Draft Step

Status: ready-for-agent
Blocked by: 10
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: It has a `For you:` line, and its main output is text that no gate can judge.

## What to build

Before a release, a Claude Code session writes a draft for every string with no translation, and a back-translation for every exported change (Q13, Q14, Q16).

- **Missing list function** (in the tooling module): the strings of a language with no translation, each with its English text, its plural forms and the term list entries it contains.
- **Write drafts function:** take drafted text, check placeholders and plural forms, write the catalog and mark each string `draft`. A draft that fails a check is not written and is reported.
- **A project skill** for the release steps. The session:
  1. Reads the missing list of each open language.
  2. Writes the drafts through the write function, following the term list.
  3. Fills the back-translation field of the export's change report (ticket 10).
  4. Reports the counts and every draft that failed a check.
- The skill needs no API key. It never calls a hosted model on its own.
- **Prove it on the test language:** remove some of its entries in a fixture copy, run the functions, and see the drafts written and marked.
- **The Q14 check:** draft one namespace into one real language with the session and with the local testing model, back-translate both, and record the comparison in the Landed section. Use the local model only in a window the user agrees to. The check does not block the landing; when no window is agreed, record it under Not verified.
- The translation guide for developers gains the draft step and how to open a language (a folder, an empty term list, a status file).

From ticket 01's landing: the term function and the language summary read the folders on each call. Read the term list one time when the missing list loops over strings.

No real language is added to the catalogs by this ticket.

## Acceptance criteria

- [ ] The missing list of a fixture language names exactly the keys with no translation, with their plural forms and terms.
- [ ] A draft write stores the text and marks the string `draft`.
- [ ] A draft that drops a placeholder, or lacks a plural form that the language needs, is not written and is in the report.
- [ ] A string that already has a translation is never in the missing list and is never overwritten by a draft write.
- [ ] After the skill runs on the fixture copy of the test language, its missing list is empty.
- [ ] The change report from ticket 10 has a back-translation on every entry after the skill's step 3.
- [ ] Reinstating a bug (the "already translated" guard removed) turns its test red.
- [ ] The Landed section holds the Q14 comparison, or names it as not verified with the reason.

For you: read the back-translations of one export report and the drafts of one namespace. Judge whether the report is enough for you to approve text in a language you do not read.
