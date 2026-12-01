# 04: One Toast Container

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium

Model rationale: a contained move of one container and the three hosts it carries, on both sides at once.

## What to build

One toast container, mounted once above every view, carries the toasts and the hosts that ride with it: error details, the Feedback form and the image setup guide. The menu and the game stop mounting their own. Toasts raised from the World Editor, Community Creations and Character Customization show, the last of which has no container today.

## Acceptance criteria

- [x] Exactly one toast container and one of each carried host exist on the menu, in a game, and while any surface is open. App-shell test. (`App.toasts.shell.test.tsx` "the toast container on …": menu, game, World Editor, Community Creations, Character Customization; a second Feedback host fails all five)
- [x] A toast raised in the menu, in a game and in Character Customization is visible. App-shell test. (same file, "shows a toast once"; red before the move on Character Customization)
- [x] Copy Error Details and Send Feedback from a toast work on both sides. (same file, "a failure toast on …")
- [x] The game's own Feedback form copy goes; Send Feedback in the game opens the one form. (same file, "Send Feedback in a game"; red before the move with two stacked forms)
- [x] Toast styling matches today in both themes: `.scratch/frames/toast-light-1280.png`, `.scratch/frames/toast-dark-1280.png`. (frames; container top 64px, so the `index.css` override still applies; styling code unchanged)
- [x] Changelog fragment written for the Character Customization toast. (`docs-internal/changelog.d/04-one-toast-container.md`)

## Landed

The AI setup gate and the unreadable-worlds notice now dismiss their persistent toasts on unmount, as the per-view containers did. Without that, their links went dead after a view change.

**Not verified**

- The styling frames have no frame from before the change to compare against. The container's props, tokens and stylesheet order did not change.

**For you**

- Look at a toast in light and dark: `.scratch/app-screens-04/frames/toast-light-1280.png` and `.scratch/app-screens-04/frames/toast-dark-1280.png` (JPEG data).
