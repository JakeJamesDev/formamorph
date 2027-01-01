# 15: Connect the App to Steam

Status: ready-for-agent
Blocked by: 01 — Build the App From One Steam Switch; 05 — Choose the Steam Library With a Working Spike
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The fake covers each answer, and the spike chose the package.
Spec: `docs-internal/specs/steam-build/spec.md` ("Steam connection" and its row in "Testing Decisions")

## What to build

The desktop app can talk to Steam through one small bridge.

- The bridge can:
  - report the Steam account and whether Steam is running
  - get a sign-in ticket for our server
  - open an overlay page, and report whether the overlay works. It gives the overlay time to start before it says no.
  - report the player's answer to a payment request
  - list subscribed Workshop items with their folders, say whether one item is still subscribed, and report changes
  - create and update a Workshop item, and list the author's own items
- Every answer separates "no" from "can't tell". A closed Steam never looks like an empty list.
- Nothing else in the app talks to Steam.
- The app starts without Steam, and says so only where a Steam feature is used.
- The packaged Steam app holds the package's native files. Other builds don't hold the package at all.

This ticket owns the whole bridge and its fake. Tickets 16 to 18, 21 and 24 only use them.

## Acceptance criteria

- [ ] Tests cover each call against the fake, with success, refusal and "can't tell".
- [ ] The app starts and plays with Steam closed.
- [ ] A late overlay is reported as working, and a missing one as not working.
- [ ] The packaged Steam app starts with the package inside, and another build holds none of its files.

For you: start the packaged app from Steam, and check that the overlay opens.
