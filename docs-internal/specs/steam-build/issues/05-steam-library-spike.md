# 05: Choose the Steam Library With a Working Spike

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The spike prints what worked.
Spec: `docs-internal/specs/steam-build/spec.md` ("Steam connection"; the two named packages)

## What to build

We know which npm package connects our desktop app to Steam.

- Two candidates: `steamworks.js` and `steamworks-ffi-node`. Read their current state from npm and their repos first.
- A small Electron app, on the Electron version in use, tries each call and prints the result:
  - the Steam account, and whether Steam is running
  - a sign-in ticket for a web server
  - the overlay, and whether it works
  - the player's answer to a payment request, or proof that the package receives that callback
  - the list of subscribed Workshop items, one item's subscribed state, and the author's own items
  - a Workshop upload
  - a start with Steam closed
- Test the packaged form too, because native files can fail only there.
- The owner runs it on the Steam client and sends back the output. Never drive the Steam client yourself. Give the owner PowerShell commands.
- The owner first sets up the Workshop, a Cloud quota and the app id for the test.

The result is a short note in the spec folder: the choice, what each package did, and how a failed call looks. The spike code stays out of the app.

## Acceptance criteria

- [ ] The note has a result for each call and each package that was tried, from real output.
- [ ] The chosen package works in a packaged app, and the note names its license.
- [ ] The note says what the package returns with Steam closed, because a closed Steam can look like an empty list.
- [ ] A call that did not work has a named way around it, or an open question for the owner.

For you: run the spike on your Steam client and send the output.
