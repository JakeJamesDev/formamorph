# 04: One Toast Container

Status: ready-for-agent
Blocked by: 01
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium

Model rationale: a contained move of one container and the three hosts it carries, on both sides at once.

## What to build

One toast container, mounted once above every view, carries the toasts and the hosts that ride with it: error details, the Feedback form and the image setup guide. The menu and the game stop mounting their own. Toasts raised from the World Editor, Community Creations and Character Customization show, the last of which has no container today.

## Acceptance criteria

- [ ] Exactly one toast container and one of each carried host exist on the menu, in a game, and while any surface is open. App-shell test.
- [ ] A toast raised in the menu, in a game and in Character Customization is visible. App-shell test.
- [ ] Copy Error Details and Send Feedback from a toast work on both sides.
- [ ] The game's own Feedback form copy goes; Send Feedback in the game opens the one form.
- [ ] Toast styling matches today in both themes: `.scratch/frames/toast-light-1280.png`, `.scratch/frames/toast-dark-1280.png`.
- [ ] Changelog fragment written for the Character Customization toast.
