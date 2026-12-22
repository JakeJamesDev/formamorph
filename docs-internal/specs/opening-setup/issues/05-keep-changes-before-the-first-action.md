# 05: Keep Changes Made Before the First Action

Status: ready-for-human
Blocked by: 03
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The spec says how to find the player's switches and which existing rule applies them, and each kind of change has its own case.

**What to build:** what the player changes before the first send stays on every page-one regenerate: a trait, the persona, a World Option and the location. The changes count for the list too (Q7, D3; spec, The regenerate).

- [x] The player's trait switches are found by comparing `before` with the start under the save's Drawn Opening. A disabled trait counts as switched off, and a held trait that the start did not give counts as switched on. Global and owned traits both work. Cases in `openingRecord.test.tsx`: global and owned, on and off.
- [x] When that Opening is gone from the world, the start under no Opening stands in, and the regenerate gives no error. Cases in `openingRecord.test.tsx`: "uses the start with no Opening".
- [x] A trait that a gate turned off is not a switch when the start holds it too. The gates decide it again under the new row. When the start does not hold it, it is a switch-on. Cases in `openingRecord.test.tsx`: "leaves a trait a gate turned off", "keeps a switch-on a gate turned off again".
- [x] A switch-on joins the new start as a held trait, and the settle decides it as for a setup pick. Under a closed gate it stays held and off. It returns when the gate opens, also after a send and a second regenerate. Cases in `openingRecord.test.tsx`: "keeps a switch-on whose gate the new row holds closed".
- [x] No script runs for the switches, and no log line is written for them. A switched-on trait has one line in the log, the one from play. Cases in `openingRecord.test.tsx`: same case counts one log line; the switches apply inside the opening fold, which runs no script.
- [x] A persona switched to before the first send keeps the default traits that the switch gave it, with or without Player Can Toggle. A default that the player removed at setup does not come back. Cases in `openingRecord.test.tsx`: the three default-trait cases.
- [x] A trait switched off before the first send stays off after a regenerate. One switched on stays on. An owner gated on that trait joins or leaves the list to match. Cases in `openingRecord.test.tsx`: the switched off and switched on cases with their gated owners.
- [x] A persona switched before the first send stays, and the start is settled for that persona. Its Self Openings make the list. Cases in `openingRecord.test.tsx`: "keeps a persona switched before the send".
- [x] A World Option changed before the first send stays, and the list follows it. Cases in `openingRecord.test.tsx`: "keeps a World Option and the location".
- [x] A location changed before the first send stays, and the list is still the one of the starting location. Cases in `openingRecord.test.tsx`: "keeps a World Option and the location".
- [x] Send, regenerate, switch a trait, send, regenerate: the switch stays, and so does a log line from between. Cases in `openingRecord.test.tsx`: "keeps a switch made after a regenerate".
- [x] Each case runs live, and through a save and a load. `it.each(HOWS)`; the gone-Opening case is loaded only, since a world changes between sessions.
- [x] A stat that a When a Trait Switches script wrote before the first send is settled again, as today. A case records it, since the spec leaves it out of scope. Cases in `openingRecord.test.tsx`: "settles a stat a switch script wrote".
- [x] Docs in this ticket: the Entities page's section on regenerating page one says what stays. One changelog fragment. `docs/Entities.md`, `docs-internal/changelog.d/opening-setup-05.md`.

Ticket 04 can run at the same time. This ticket puts its cases in the suite that ticket 01 made, and leaves the setup table to ticket 04.

For you: start a game, switch a trait off, send, and regenerate page one twice. The trait stays off.

## Landed

A page-one regenerate finds the player's trait switches and applies them inside the opening fold, so the cast, pins, log and Opening list follow them. No change to the export shape.

**Rulings added during the build** (spec session): a script's switch of a trait without Player Can Toggle is decided again. A switch-on under a closed gate is held and waits. A switched-to persona keeps its default traits.

**Review:** two reviewer agents (standards and spec). The findings are fixed.

**Not verified:**

- No browser check. No component changed.
- A real endpoint.
- The fixes after the review had no reviewer.
- No case reads the cast's places after a trait switch. The places come from the switched fold (ticket 04's placement).

**For you:** start a game, switch a trait off, send, and regenerate page one twice. The trait stays off.
