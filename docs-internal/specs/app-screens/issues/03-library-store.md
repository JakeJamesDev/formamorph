# 03: Library Store

Status: ready-for-agent
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

Model rationale: the library lists, seeding and the intro's ready signal are coupled to the menu's first load; mistakes show as empty grids or a stuck intro.

## What to build

The worlds, entities and dictionaries lists move to an App-level library store. The store seeds and updates default worlds once per launch, does the first library load, gives the intro its ready signal, holds the world-saved and entity-storage subscriptions, and refreshes on request. The main menu reads and renders the lists. Returning from a game no longer repeats "Updated N default worlds".

## Acceptance criteria

- [ ] Default-world seeding and the bundled-world update run once per launch across any number of game round trips. App-shell test counting storage calls and the toast.
- [ ] The intro waits for the first library load, as today. App-shell test.
- [ ] A save of a new world from anywhere appears in the library. App-shell test.
- [ ] A refresh requested while the menu is not mounted lands in the store and shows when the menu mounts. App-shell test.
- [ ] The library shows the same skeleton, then the same worlds, as today on first launch.
- [ ] The main menu no longer loads lists or seeds worlds.
- [ ] Changelog fragment written for the repeated toast.
