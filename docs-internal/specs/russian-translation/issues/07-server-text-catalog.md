# 07: Server Text Catalog For Mail And Notices

Status: ready-for-human
Base: f878ec9
Blocked by: 05
Repo: FormamorphServer
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: Default. A wide text move with a clear rule: English output stays byte-equal, which the tests check.

## What to build

The server writes its mail and inbox notices from a catalog in the recipient's language (Q12, Q13).

- A catalog in the server repo, one JSON file per language, with the client catalog's shape and plural rules.
- English text of the account mail (verification, password, security) and the inbox notices the server writes (moderation, reports, events, hosted-AI alerts) moves into the English catalog. Staff-only text stays English in code.
- **Pick order:** the recipient's account language, then the request language, then English. A key missing in the language falls back to English.
- The server's developer docs describe the catalog.

## Acceptance criteria

- [x] English mail and notice output is equal to the output before the move, for every moved text. `tests/serverTextEnglish.test.js` was written and run green on the base code first; it pins the verify and reset mail (subject, text, HTML), the report notices with every target noun, and the event closing, cancel and results notices, plus clamping.
- [x] Request tests with a test language: the account language wins, then the request language, then English; a missing key falls back to English. `tests/serverTextLanguage.test.js`, with the `qaa` and `qab` test catalogs: mail (resend, register, reset) and inbox notices (report, event broadcast per reader, admin edit becomes literal).
- [x] Each test fails when its behavior is reverted. 14 reverts were run against the language tests, including pick order, English fallback, base-tag match, first tag, plural choice, per-reader rendering, edit clearing and the schema step. Each one failed. Changing an English catalog string fails the pins.

## Landed

**Not verified:** none.

**For you:**
- Old inbox notices: an English catalog edit now rewrites the English of every stored notice that has a kind, because notices render on read (Q2). Rows from before this landing stay as written.
- The cancel notice keeps the English "has been cancelled" byte for byte. The new identifiers and the stored kind `eventCanceled` use the American spelling.
- `reportNotice.unnamedTarget.content` reads "a content", carried over unchanged. It is only reachable for an unknown target kind.
- A hand-written lookup stands in for i18next, because the ticket worktree cannot install packages. It uses the same dotted keys, `_<plural form>` suffixes and `{{name}}` values.
