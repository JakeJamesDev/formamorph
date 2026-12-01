# 08: World Editor Screen

Status: ready-for-agent
Blocked by: 05, 06, 07
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

Model rationale: introduces the Activity boundary, the shared screen shell with the zoom, and registry changes; the first screen sets the pattern the next two follow.

## What to build

The World Editor opens as a screen beside the main menu. While it is open, the main menu sits in React's Activity in hidden mode: it keeps its state, runs no effects and never renders during input. A shared screen shell plays today's center zoom; the library stays visible beneath until the open zoom ends and shows again as the close zoom starts. Android back and any request for another screen or a game surface run the editor's unsaved-changes step. The registry reports the editor as a screen and the in-game World Editor still as a dialog; the menu stops reporting while hidden. Dev routes that open the editor or load a world (tour, layered editor) run once per route change; the dev editWorld hook opens the screen. The bridge from ticket 05 goes.

## Acceptance criteria

- [ ] Typing in a World Editor field causes zero main-menu renders after all pending work flushes. App-shell test, proved to bite by putting the editor back inside the menu.
- [ ] Opening the editor hides the menu; closing it shows the same library tab and scroll. App-shell test.
- [ ] Android back and a request for Community Creations ask about unsaved edits first; Settings, Profile and the Feedback hub open over the editor. App-shell tests.
- [ ] The registry holds the editor as a screen; the in-game editor as a dialog. App-shell tests.
- [ ] A dev route does not re-open the editor or reload a world after the menu shows again.
- [ ] Enter Fullscreen opens and closes inside the editor screen.
- [ ] A menu tutorial popover keeps its step across an editor round trip.
- [ ] The menu's plain library refresh (T03-2) runs when the menu shows again after the editor closes. App-shell test.
- [ ] Zoom frames match today's build in timing and origin, with the library visible beneath in both directions: Playwright per-frame sampling, `.scratch/frames/editor-zoom-open-*.png`, `.scratch/frames/editor-zoom-close-*.png`, dark theme, 1280 wide.
- [ ] Keystroke cost on City Rampage measured in a production build and noted in the landing (baseline 14 ms per keystroke).
- [ ] An open world dialog that opened the editor behaves on return (focus, pointer): checked and noted, as the spec lists it unverified.
- [ ] Changelog fragment written.

For you: open and close the World Editor a few times and check the zoom feels as it did.
