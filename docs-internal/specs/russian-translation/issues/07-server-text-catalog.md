# 07: Server Text Catalog For Mail And Notices

Status: ready-for-agent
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

- [ ] English mail and notice output is equal to the output before the move, for every moved text.
- [ ] Request tests with a test language: the account language wins, then the request language, then English; a missing key falls back to English.
- [ ] Each test fails when its behavior is reverted.
