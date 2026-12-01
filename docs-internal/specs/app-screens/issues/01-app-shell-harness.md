# 01: App-Shell Harness

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium

Model rationale: new test infrastructure over a large provider tree; needs care with service mocks, but no product logic.

## What to build

A test harness that renders the real App, with its providers, and services mocked at their edges (storage, auth, messages, update bridge, AI reachability). Tests drive it the way a player does: clicks, surface requests and the back action. They read what is on screen and which service calls ran. Every later ticket in this effort tests through it. Existing main-menu and game harnesses stay.

## Acceptance criteria

- [ ] The harness opens on the main menu with the library loaded from mocked storage, past the intro and the first-run steps.
- [ ] It can enter a game from the menu and leave back to the menu.
- [ ] It can send a surface request and the Android back action, and report the surfaces the registry holds.
- [ ] It counts main-menu renders, so a later ticket can assert a count across an interaction.
- [ ] It exposes the service mocks' call records.
- [ ] A smoke test suite covers each line above and finishes without leaked timers or handles (Vitest exits 0 with all tests green).
- [ ] Testing docs that list the harnesses name this one.
