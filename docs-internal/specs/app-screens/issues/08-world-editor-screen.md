# 08: World Editor Screen

Status: ready-for-human
Blocked by: 05, 06, 07
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

Model rationale: introduces the Activity boundary, the shared screen shell with the zoom, and registry changes; the first screen sets the pattern the next two follow.

## What to build

The World Editor opens as a screen beside the main menu. While it is open, the main menu sits in React's Activity in hidden mode: it keeps its state, runs no effects and never renders during input. A shared screen shell plays today's center zoom; the library stays visible beneath until the open zoom ends and shows again as the close zoom starts. Android back and any request for another screen or a game surface run the editor's unsaved-changes step. The registry reports the editor as a screen and the in-game World Editor still as a dialog; the menu stops reporting while hidden. Dev routes that open the editor or load a world (tour, layered editor) run once per route change; the dev editWorld hook opens the screen. The bridge from ticket 05 goes.

## Acceptance criteria

- [x] Typing in a World Editor field causes zero main-menu renders after all pending work flushes. App-shell test, proved to bite by putting the editor back inside the menu. *`App.worldEditor.shell.test.tsx` "renders nothing in the main menu while the player types"; rendering the screen inside `MainMenu` turns it red.*
- [x] Opening the editor hides the menu; closing it shows the same library tab and scroll. App-shell test. *"hides the menu while open and shows it as it was left": the menu is not visible while open; on close the Entities tab is still selected and the menu's DOM is the same element, so its scroll stands. Unmounting the menu under the screen turns it red.*
- [x] Android back and a request for Community Creations ask about unsaved edits first; Settings, Profile and the Feedback hub open over the editor. App-shell tests. *"asks about unsaved edits on Android back", "asks the age gate, then about unsaved edits, before Community Creations opens" (T08-1, decline and Cancel both keep the editor), "a listing asked for from over the World Editor"; Settings, Profile and the hub: `App.dialogHost.shell.test.tsx` and `App.accountDialogs.shell.test.tsx`, now against the screen.*
- [x] The registry holds the editor as a screen; the in-game editor as a dialog. App-shell tests. *Screens report by a `screen` flag on their layer, not by id. "hides the menu while open…" expects `{ screen: 'worldEditor', dialog: null }`; "holds the in-game World Editor as a dialog over the game".*
- [x] A dev route does not re-open the editor or reload a world after the menu shows again. *"dev routes": the editor route and a menu dialog route each run once across a round trip. Editor and world-loading routes moved to `ScreensProvider`, which never hides.*
- [x] Enter Fullscreen opens and closes inside the editor screen. *"opens a field full screen inside the editor and closes it there".*
- [x] A menu tutorial popover keeps its step across an editor round trip. *"keeps a menu tutorial at its step across a round trip"; `useTutorial` reset its tour on every effect re-run, which Activity's show is, so it now resets only when its inputs change.*
- [x] The menu's plain library refresh (T03-2) runs when the menu shows again after the editor closes. App-shell test. *"re-reads the libraries when the menu shows again" (entities and dictionaries, which the editor's own close does not read).*
- [x] Zoom frames match today's build in timing and origin, with the library visible beneath in both directions: Playwright per-frame sampling, `.scratch/frames/editor-zoom-open-*.png`, `.scratch/frames/editor-zoom-close-*.png`, dark theme, 1280 wide. *`e2e/world-editor-zoom.spec.ts` holds the animation clock and seeks five frames each way. Base measured 150 ms (not 200), from 640×430, scale 0.95→1; this build matches every frame's scale, opacity and dim, and all ten screenshots are pixel-identical to Base's (`*-reference.png`).*
- [x] Keystroke cost on City Rampage measured in a production build and noted in the landing (baseline 14 ms per keystroke). *Keydown to the next frame, one Destruction number field, 60 keys a run, alternating builds: Base median 21.2 / 19.7 ms, this build 20.7 / 21.0 / 20.5 ms. No measurable change: ce221afd7 had already stopped the menu's keystroke renders. This method counts the frame wait, so it reads above the 14 ms baseline.*
- [x] An open world dialog that opened the editor behaves on return (focus, pointer): checked and noted, as the spec lists it unverified. *`e2e/world-editor-zoom.spec.ts` "takes real clicks over the world dialog that opened it": while the editor shows, the hidden dialog's pointer lock is off and real clicks land; on return focus is back in the dialog, it takes clicks and Escape closes it.*
- [x] Changelog fragment written. *`docs-internal/changelog.d/app-screens-08.md`. The faster-typing story is already in In Progress from ce221afd7, so the fragment covers the new unsaved-changes step.*

## Landed

Mutation-tested: 12 guards (editor inside the menu, menu never hidden, menu unmounted, no refresh on show, tutorial reset, poster over the screen, back counting hidden layers, leave before the gate, community opening without the leave step, dev route re-run, the once-per-route helper, editor reported as a dialog) each turned their test red.

**Not verified**
- None of the criteria. The scroll offset is proven by the menu keeping its DOM, not by a measured number.

**For you**
- For you: open and close the World Editor a few times and check the zoom feels as it did.
- With unsaved edits in the World Editor, open a Community Creations listing from Profile: the unsaved-changes prompt comes first, and Cancel keeps you in the editor.

**Notes for tickets 09 and 10**
- `ScreenShell` and `ScreensProvider` are the pattern: a phase (`opening`, `open`, `closing`), the menu hidden under `open` only, and `leaveScreen` for the active screen's leave step.
- The dialog host answers every non-host request over a screen by leaving the screen first, then hands it to the menu once the menu registers again. Menu-owned dialogs (Load, the staff panel) close the editor this way.
- A Community Creations request over the editor meets the age gate in the router and again in the entry owner; the second check passes at once. Ticket 09 can fold the two once the browser is a screen.
- Held startup notices (T08-2) show as the close zoom starts, when the menu shows.
- Tab can reach the still-visible menu during the 150 ms open zoom; the old modal trapped focus there.
- A hidden Activity keeps open Radix layers in the DOM under `display: none`. Code that queries `[role="dialog"][data-state="open"]` must skip them; `useHardwareBack` does.
