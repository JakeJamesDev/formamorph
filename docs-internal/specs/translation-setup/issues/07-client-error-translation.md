# 07: Client Error Translation

Status: ready-for-human
Blocked by: 04, 06
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: Clear scope at one existing module, with tests that state each outcome. Both the app and the account site read the result, so it is not a low ticket.

## What to build

A server error shows in the player's language when the client knows its code (Q16).

- The client's response-error module reads `code` and `params`. A known code gives the sentence from the server-error namespace, with the values filled in.
- An unknown code, or no code, gives the server's English sentence, as today.
- A validation item with a code is translated per item.
- The client never parses the English sentence.
- Add the two proof codes that ticket 06 names to the server-error namespace.
- The game app and the account site both get the behavior, because both use the module.

## Acceptance criteria

- [x] A body with a proof code gives the catalog sentence with its values, in English and in the test-only language. `responseError.test.ts`: "gives the catalog sentence for each proof code, equal to the server sentence in English" (ticket 06's sentences, count 6) and "…in the test-only language" (count 8); a plural test covers `_one`.
- [x] A body with an unknown code gives the server's English sentence. `responseError.test.ts`: "gives the server sentence for a code the catalog does not hold" (`USERNAME_TAKEN`, `constructor`, `quota_exceeded`).
- [x] A body with no code gives the same text as before this ticket, for each of the three response fields the module reads today. The four pre-existing tests pass unchanged, and "gives the same text as before when no code is sent" covers `error`, `message` and `errors[]` in the test-only language.
- [x] A validation body gives one translated message per item that has a code, and the server's message for an item without one. `responseError.test.ts`: "translates each validation item that has a code and keeps the msg of one without".
- [x] A known code whose `params` lacks a value shows the server's English sentence, not a sentence with a gap. `responseError.test.ts`: missing, null, empty, string, NaN and misnamed `count`; with no server sentence, the caller's fallback shows. The check was disabled once and both tests went red.
- [x] The account site shows a translated proof error through the same module, shown by a site test. `site/pages/AccountPage.test.tsx`: "shows a coded refusal in the UI Language" (change-password, `qaa`). It goes red when the module skips translation.
- [x] The developer guide says how to add a server error code to the catalog. "Server error codes" section in `src/i18n/README.md`.

## Landed

**Not verified**

- None.

**For you**

- Nothing to judge by play. English players see the same sentences; a translated one appears only once a second language ships.

Notes for later tickets:

- An edit to one `errors` key reaches `src/services/responseError.ts` in the test selector (`node scripts/affectedTests.mjs HEAD --list` after a throwaway edit), so the module's tests run.
- The site now reaches `src/i18n/instance.ts` through the module: the bundle-boundary cap went from 84 to 85, and the file joined `tailwind.site.content.cjs`.
