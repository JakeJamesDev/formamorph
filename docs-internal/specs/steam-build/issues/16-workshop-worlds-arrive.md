# 16: Bring Subscribed Worlds Into the Library

Status: ready-for-agent
Blocked by: 11 — Drop Avatars From Every File; 15 — Connect the App to Steam
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: Named risk: it adds a Workshop link to the stored world record.
Spec: `docs-internal/specs/steam-build/spec.md` ("Workshop"; Q4, Q5, Q8 and Q30)

## What to build

A world that the player subscribes to in Steam appears in their library.

- Community Creations keeps its button and its name, and opens the game's Workshop page in the overlay. With the overlay off, it opens the page in the Steam app.
- A subscribed item arrives through the same path as a download, with the same checks and migration. It uses ticket 11's step to drop an Avatar.
- The record remembers the item and the Steam account that subscribed.
- A world record gets two separate links: the item it came from, and the item it was published as. This ticket defines both. Only the first one triggers a copy on edit, an update or a removal. Ticket 18 sets the second.
- An item holds one world file and one picture. Arrival refuses another file type, a file over today's size limit for published worlds, or a path outside the item's folder. Scripts stay in the sandbox.
- Arrival drops any image that points to a web address.
- A damaged item shows an error and leaves the library alone.
- An item that is still downloading has a clear state.
- Edit on a subscribed world makes an own copy with no link.

The links stay on this PC. They are never in an exported world.

## Acceptance criteria

- [ ] An item from the fake appears in the library and starts a game. It arrives once, not again at each start.
- [ ] A test covers each refusal, and the library is unchanged after it.
- [ ] A real world file with an Avatar and a linked image is stored without both.
- [ ] Edit makes a copy that an item update doesn't touch.
- [ ] An exported world holds neither link.
- [ ] A world that has only the "published as" link is never copied on edit.

For you: subscribe to a real item, and check that it arrives.
