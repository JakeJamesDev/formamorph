# 11: Entry Flow Renders on Editor Keystrokes

Status: ready-for-agent
Source: close review 2026-12-01: the world-entry flow re-renders on every World Editor keystroke.
Blocked by: none
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium

## What to build

Since ticket 10, the world-entry flow mounts beside the screens, outside the menu's Activity, whenever the main menu view shows. It reads the whole world store, so every World Editor edit re-renders it while the editor is open. Story 1 asks that typing in the editor redraw nothing behind it. Keep the flow from rendering on editor edits while no entry runs.

## Acceptance criteria

- [ ] Typing in a World Editor field causes zero entry-flow renders after all pending work flushes, alongside the existing zero main-menu renders. App-shell test, proved to bite by putting the whole-store read back.
- [ ] World entry, the Introduction and Character Customization from entry behave as before. Existing App-shell entry tests stay green.
- [ ] Keystroke cost on City Rampage measured in a production build against the ticket 08 method and noted in the landing.
