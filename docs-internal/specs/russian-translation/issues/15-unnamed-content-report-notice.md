# 15: Unnamed Content Report Notice Reads Correctly

Status: needs-triage
Source: backlog line 2026-12-08 (ticket 07, "English output stays byte-equal"; also ticket 13 Landed), picked as a hold on release 3.11.0 on 2026-12-08.
Blocks: release 3.11.0
Blocked by: none
Repo: FormamorphServer
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: low

## What to build

The English report notice for unnamed content reads "Thank you for reporting a content." in both outcomes: `reportNotice.<outcome>.unnamed.content` in `locales/en/server.json` (lines 30 and 45). Fix the English text by the Writing Guide. The Russian text is already correct. The fix ships with a server deploy, not in the client build.

## Acceptance criteria

- [ ] Both unnamed content notices read as correct English. Wording from the Writing Guide.
- [ ] The English pins in `tests/serverTextEnglish.test.js` change only for these two strings.
- [ ] Other languages' `unnamed.content` strings are checked against the new English meaning.
- [ ] The user is told the server has a change to deploy.
