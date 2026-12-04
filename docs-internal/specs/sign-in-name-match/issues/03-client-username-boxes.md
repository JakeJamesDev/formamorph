# 03: Client Username Boxes

Status: ready-for-human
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

- [x] The username box in the game's sign-in dialog renders with auto-capitalize off, autocorrect off, spell check off and the username autocomplete hint, in sign-in mode and in register mode. (`SignInDialog.username.test.tsx` "keeps a keyboard from changing the name in both modes"; DOM read)
- [x] The username box on the site's sign-in page and on the site's register page renders with auto-capitalize off, autocorrect off and spell check off. ("keeps a keyboard from changing the username" in `LoginPage.test.tsx` and `RegisterPage.test.tsx`)
- [x] A sign-in from the game's dialog with a name that has a space at the end sends that name unchanged in the request. ("sends the name at sign-in exactly as typed")
- [x] A sign-in from the site's sign-in page with a name that has a space at the end sends that name unchanged in the request. (`LoginPage.test.tsx` "sends the username exactly as typed")
- [x] Switching the dialog between sign-in and register mode does not move or resize the username box. (Read per Q11, no change from the new attributes: box rects measured in each mode before and after at 1280×900 and 375×812 are identical)
- [x] A changelog fragment holds the Fixed entry. (`docs-internal/changelog.d/sign-in-name-match-03.md`)

## Landed

**Not verified**

- The keyboard behavior on a real mobile device. The tests and DOM reads check only the attributes.

**For you**

- Existing behavior, not changed here (Q11): switching to register mode moves the username box. In the game's sign-in dialog it moves up 92 px, because the dialog grows and recenters and the help line sits above the box.
- On a mobile device, type a username in the three boxes and confirm that the keyboard leaves it as typed.
