# 15: Unnamed Content Report Notice Reads Correctly

Status: ready-for-human
Base: a63df55
Source: backlog line 2026-12-08 (ticket 07, "English output stays byte-equal"; also ticket 13 Landed), picked as a hold on release 3.11.0 on 2026-12-08.
Blocks: release 3.11.0
Blocked by: none
Repo: FormamorphServer
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: low

## What to build

The English report notice for unnamed content reads "Thank you for reporting a content." in both outcomes: `reportNotice.<outcome>.unnamed.content` in `locales/en/server.json` (lines 30 and 45). Fix the English text by the Writing Guide. The Russian text is already correct. The fix ships with a server deploy, not in the client build.

## Acceptance criteria

- [x] Both unnamed content notices read as correct English. Wording from the Writing Guide. Both now read "Thank you for reporting content." "Content" is uncountable, so it takes no article.
- [x] The English pins in `tests/serverTextEnglish.test.js` change only for these two strings. The actioned pin changed to `['world', null, 'content']`. A new test, "names an unnamed world target in a dismissed notice", pins the dismissed string; it went red with the old wording.
- [x] Other languages' `unnamed.content` strings are checked against the new English meaning. German "einen Inhalt", Spanish "un contenido" and Russian "материал" are countable and correct. No change.
- [x] The user is told the server has a change to deploy. Said in the landing report.

## Landed

**Not verified**

- None.

**For you**

- Deploy the server. The fix reaches players only after a server deploy, not with the client build.
