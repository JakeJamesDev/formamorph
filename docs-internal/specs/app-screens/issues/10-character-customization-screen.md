# 10: Character Customization Screen

Status: ready-for-human
Blocked by: 07, 08
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium

Model rationale: follows the screen pattern; the entry flow it returns to already lives at App level after ticket 07.

## What to build

Character Customization opens as a screen on the shared shell from two places: the world-entry flow, waiting while the Introduction shows, and returning to the flow on finish, back or abort; and a request for the avatar surface, which opens it on the default avatar and returns to the menu (Q15). The menu is hidden beneath instead of unmounted, so its state survives.

## Acceptance criteria

- [x] From world entry it opens after the Introduction and returns to the entry flow on finish, back and abort. App-shell tests. *`App.characterCustomization.shell.test.tsx`: "waits for the Introduction…", "goes back to the setup step…", "aborts to the menu…"; Escape runs the same back step and a request for another screen aborts the entry (T10-3).*
- [x] An avatar surface request opens it on the default avatar and returns to the menu. App-shell test. *"stores the default avatar on Finalize…" (T10-2: the pick becomes the Default Avatar and the Models tab shows it) and "stores nothing on Back".*
- [x] Android back runs its back step. App-shell test. *"runs its back step on the Android back button" (entry) and "closes on the Android back button" (request).*
- [x] The menu keeps its library tab and scroll across it. App-shell test. *Tab: the request test keeps `mainMenu.models` and the same menu element. Scroll: jsdom has none, so `e2e/character-customization-zoom.spec.ts` scrolls the library in Chrome and reads the same offset after the screen closes.*
- [x] The menu's interim Avatar-step blank (it stays mounted and renders nothing while the step shows, from ticket 07) goes. *`MainMenu` returns its menu always; the entry flow sits outside the menu's Activity, so the hidden menu runs nothing for it.*
- [x] The registry holds it as a screen. *`ScreenShell id="avatar"`; the surface route table now reads `screen: 'avatar'`, and the report check reads `ScreenShell` ids.*
- [x] Open and close frames: `.scratch/frames/avatar-screen-open-*.png`, dark theme, 1280 wide. *Playwright, 1280 × 420 so the library scrolls; the zoom matches the World Editor's frames (T10-1).*

For you: enter a world with an avatar step and check the hand-off into and out of Character Customization feels as it did.

## Landed

**Not verified**
- None of the criteria. The zoom is new (T10-1), so its frames are the reference, not a match to a Base build.

**For you**
- Enter a world with an avatar step and check the hand-off into and out of Character Customization feels as it did. It now zooms open and closed over the library (T10-1). Frames: `.scratch/app-screens-10/frames/avatar-screen-open-075.png`, `.scratch/app-screens-10/frames/avatar-screen-close-075.png`.
- Help's Take Me There to Avatar Customization, then Finalize Avatar: the pick becomes the Default Avatar on the Avatars tab, and no game starts (T10-2).
