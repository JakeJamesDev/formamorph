# 11: Entry Flow Renders on Editor Keystrokes

Status: ready-for-human
Source: close review 2026-12-01: the world-entry flow re-renders on every World Editor keystroke.
Blocked by: none
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium

## What to build

Since ticket 10, the world-entry flow mounts beside the screens, outside the menu's Activity, whenever the main menu view shows. It reads the whole world store, so every World Editor edit re-renders it while the editor is open. Story 1 asks that typing in the editor redraw nothing behind it. Keep the flow from rendering on editor edits while no entry runs.

## Acceptance criteria

- [x] Typing in a World Editor field causes zero entry-flow renders after all pending work flushes, alongside the existing zero main-menu renders. App-shell test, proved to bite by putting the whole-store read back. *`App.worldEditor.shell.test.tsx` › "renders nothing in the main menu or the entry flow while the player types": a Profiler around `EnterWorldFlow` counted 6 renders over three keystrokes before the fix, 0 after.*
- [x] World entry, the Introduction and Character Customization from entry behave as before. Existing App-shell entry tests stay green. *Entry, Character Customization, shell, surface-route, dialog-host and Community shell files green. Three new tests cover what the unmount could break, and each went red with its guard removed: a setup step under an editor opened over it, the avatar screen's close zoom under the editor, and a Quick Start that the editor opens over.*
- [x] Keystroke cost on City Rampage measured in a production build against the ticket 08 method and noted in the landing. *See Landed.*

## Landed

The flow now leaves while the World Editor is the active screen, unless an entry or avatar request runs or the avatar screen is still zooming closed. It mounts again when the editor closes, so Close and Play enter through a fresh flow, which reads the avatar library once more.

Keystroke cost, ticket 08's method (keydown to the next frame, City Rampage Destruction Base Value, 60 keys a run, production builds, alternating): the build without the gate had medians of 21.7 / 21.4 / 22.8 / 23.3 / 21.9 / 22.5 ms; this build had 21.8 / 22.2 / 21.4 / 21.0 / 21.4 / 21.2 ms. That is about 0.8 ms per key at the median, within run-to-run noise. The flow's renders were cheap next to the editor's own.

**Not verified**
- None.

**For you**
- None: nothing here changes what a player sees.
