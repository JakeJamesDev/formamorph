# 01: App-Shell Harness

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium

Model rationale: new test infrastructure over a large provider tree; needs care with service mocks, but no product logic.

## What to build

A test harness that renders the real App, with its providers, and services mocked at their edges (storage, auth, messages, update bridge, AI reachability). Tests drive it the way a player does: clicks, surface requests and the back action. They read what is on screen and which service calls ran. Every later ticket in this effort tests through it. Existing main-menu and game harnesses stay.

## Acceptance criteria

- [x] The harness opens on the main menu with the library loaded from mocked storage, past the intro and the first-run steps. (`App.shell.test.tsx` "opens on the main menu…" and "keeps a signed-in player past the account age gate")
- [x] It can enter a game from the menu and leave back to the menu. ("enters a game from the menu and leaves back to it", via Quick Start and Exit to Main Menu)
- [x] It can send a surface request and the Android back action, and report the surfaces the registry holds. ("opens a requested surface and closes it with the Android back action"; mutation: no back listener → red)
- [x] It counts main-menu renders, so a later ticket can assert a count across an interaction. ("counts main-menu renders…"; mutation: Profiler counts nothing → red; `settle()` flushes idle work)
- [x] It exposes the service mocks' call records. ("records storage reads, server requests and update-bridge calls")
- [x] A smoke test suite covers each line above and finishes without leaked timers or handles (Vitest exits 0 with all tests green). (6/6, exit 0, 7.3 s total, 2.7 s in tests; the rest is transform and import)
- [x] Testing docs that list the harnesses name this one. (`src/test/README.md`, T01-a)

## Landed

**Not verified**
- None. The "zero renders while a game covers the menu" case passes trivially today, because the menu unmounts during play. Ticket 03 meets the real hidden-Activity case.

**For you**
- Nothing a player sees changes. Read [`src/test/README.md`](../../../../src/test/README.md) to check the harness list reads right.
- The update bridge is faked as the Android update plugin, not `window.formamorphDesktop`: a desktop fake makes the run the desktop build and crashes the local engine manager. The spec session was told.
