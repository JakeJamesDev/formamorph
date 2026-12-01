# 10: Character Customization Screen

Status: ready-for-agent
Blocked by: 07, 08
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium

Model rationale: follows the screen pattern; the entry flow it returns to already lives at App level after ticket 07.

## What to build

Character Customization opens as a screen on the shared shell from two places: the world-entry flow, waiting while the Introduction shows, and returning to the flow on finish, back or abort; and a request for the avatar surface, which opens it on the default avatar and returns to the menu (Q15). The menu is hidden beneath instead of unmounted, so its state survives.

## Acceptance criteria

- [ ] From world entry it opens after the Introduction and returns to the entry flow on finish, back and abort. App-shell tests.
- [ ] An avatar surface request opens it on the default avatar and returns to the menu. App-shell test.
- [ ] Android back runs its back step. App-shell test.
- [ ] The menu keeps its library tab and scroll across it. App-shell test.
- [ ] The menu's interim Avatar-step blank (it stays mounted and renders nothing while the step shows, from ticket 07) goes.
- [ ] The registry holds it as a screen.
- [ ] Open and close frames: `.scratch/frames/avatar-screen-open-*.png`, dark theme, 1280 wide.

For you: enter a world with an avatar step and check the hand-off into and out of Character Customization feels as it did.
