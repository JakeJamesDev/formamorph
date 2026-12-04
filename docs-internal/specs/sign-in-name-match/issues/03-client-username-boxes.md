# 03: Client Username Boxes

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Sonnet rule. The site sign-in page's username box is the in-repo example for input attributes, and the rendered-attribute tests check the whole result. No decision is open.
Spec: ../spec.md (Q7, Q8)

## What to build

A mobile keyboard no longer changes a username while the player types it. The username box in the game's sign-in dialog, in both its sign-in and register modes, and the username boxes on the site's sign-in and register pages turn off auto-capitalize, autocorrect and spell check. The game's box also declares itself a username field, as the site pages do.

Sign-in sends the name exactly as typed. The client never trims or collapses it at sign-in, because flagged accounts with odd spacing sign in only by the exact stored text. Registration keeps its existing tidy step.

The changelog gains one Fixed entry for the player: signing in no longer depends on capitals or stray spaces in the username. Write it as a changelog fragment.

## Acceptance criteria

- [ ] The username box in the game's sign-in dialog renders with auto-capitalize off, autocorrect off, spell check off and the username autocomplete hint, in sign-in mode and in register mode.
- [ ] The username box on the site's sign-in page and on the site's register page renders with auto-capitalize off, autocorrect off and spell check off.
- [ ] A sign-in from the game's dialog with a name that has a space at the end sends that name unchanged in the request.
- [ ] A sign-in from the site's sign-in page with a name that has a space at the end sends that name unchanged in the request.
- [ ] Switching the dialog between sign-in and register mode does not move or resize the username box.
- [ ] A changelog fragment holds the Fixed entry.
