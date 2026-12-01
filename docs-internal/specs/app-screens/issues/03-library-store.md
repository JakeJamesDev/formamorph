# 03: Library Store

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

Model rationale: the library lists, seeding and the intro's ready signal are coupled to the menu's first load; mistakes show as empty grids or a stuck intro.

## What to build

The worlds, entities and dictionaries lists move to an App-level library store. The store seeds and updates default worlds once per launch, does the first library load, gives the intro its ready signal, holds the world-saved and entity-storage subscriptions, and refreshes on request. The main menu reads and renders the lists. Returning from a game no longer repeats "Updated N default worlds".

## Acceptance criteria

- [x] Default-world seeding and the bundled-world update run once per launch across any number of game round trips. App-shell test counting storage calls and the toast. (`App.library.shell.test.tsx` "seeds and updates the bundled worlds once per launch…": one `loadDefaultWorlds` over two round trips, the toast once; mutation reseed-per-refresh → red)
- [x] The intro waits for the first library load, as today. App-shell test. ("holds the intro…", seeding held at the storage edge; mutation ready-at-once → red)
- [x] A save of a new world from anywhere appears in the library. App-shell test. ("adds a world saved from outside the menu…", on the menu and from a game; mutation no subscription → red)
- [x] A refresh requested while the menu is not mounted lands in the store and shows when the menu mounts. App-shell test. (same test: the in-game save refreshes the store; the menu's own re-read on return is held, so only the store can show it — T03-3)
- [x] The library shows the same skeleton, then the same worlds, as today on first launch. ("shows the skeleton while the launch seeds…"; mutation refresh-without-waiting → red. Live preview on a fresh origin showed the bundled worlds.)
- [x] The main menu no longer loads lists or seeds worlds. (`MainMenu.tsx` reads `useLibraryStore()`; it asks for a plain refresh on mount, T03-2)
- [x] Changelog fragment written for the repeated toast. (`docs-internal/changelog.d/app-screens-03.md`)

## Landed

**Not verified**
- None.

**For you**
- Return from a game twice on a build where a default world updates: "Updated N default worlds" should show only at launch.
- First launch on a fresh profile: the intro, then a full library, as before.
- Ticket 08: the menu's mount refresh (T03-2) re-runs on show only if Activity re-runs effects; check it there.
