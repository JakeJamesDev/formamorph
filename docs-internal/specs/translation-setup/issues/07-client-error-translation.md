# 07: Client Error Translation

Status: ready-for-agent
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

- [ ] A body with a proof code gives the catalog sentence with its values, in English and in the test-only language.
- [ ] A body with an unknown code gives the server's English sentence.
- [ ] A body with no code gives the same text as before this ticket, for each of the three response fields the module reads today.
- [ ] A validation body gives one translated message per item that has a code, and the server's message for an item without one.
- [ ] A known code whose `params` lacks a value shows the server's English sentence, not a sentence with a gap.
- [ ] The account site shows a translated proof error through the same module, shown by a site test.
- [ ] The developer guide says how to add a server error code to the catalog.
