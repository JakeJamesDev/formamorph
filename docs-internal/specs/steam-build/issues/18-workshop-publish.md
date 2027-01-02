# 18: Publish a World to the Workshop

Status: ready-for-agent
Blocked by: 10 — Keep Image Requests Safe; 16 — Bring Subscribed Worlds Into the Library
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: medium
Model rationale: Judgment on copy: the promise, the tag messages and the upload states are new player texts.
Spec: `docs-internal/specs/steam-build/spec.md` ("Workshop"; Q5, Q6, Q31 and stories 38 to 42 and 56)

## What to build

An author publishes and updates a world from the app.

- Publish appears for worlds only.
- It checks the world's tags against the adult tag list from ticket 10 and names each hit. The author then confirms that the world has no sexual content, and accepts Steam's Workshop agreement.
- It removes any Avatar with ticket 11's step.
- It makes the item picture from the world's thumbnail, in a format and size that Steam accepts. Steam's limit is below 1 MB.
- It puts linked images inside the world file. An image it can't fetch stops the publish, and the app names it.
- It refuses a world over today's size limit for published worlds.
- The author's world remembers the item it was published as, in the link that ticket 16 defined. An update goes to the same item, with a change note.
- An author who lost the link picks the item from a list of their own.
- Clear states: uploading, hidden until the author accepts the agreement, and refused by Steam, as for a borrowed copy or a free weekend.
- After an upload, the app opens the item's page in Steam.

## Acceptance criteria

- [ ] Against the fake, a publish makes one item with one world file and one picture, and the world remembers it.
- [ ] A second publish updates the same item and sends the change note.
- [ ] A world with an adult tag is stopped, and the message names the tag.
- [ ] The uploaded file holds no Avatar and no web address for an image. A failed image stops the publish and is named.
- [ ] Each bundled world's thumbnail gives a picture under Steam's limit.
- [ ] An author with no link can pick an item, and the next publish updates it.
- [ ] Each upload state has its own text. Frames are in `.scratch/frames/publish-<state>.png`, dark theme, 1280 wide.

For you: publish a real world, update it, and read the promise and the states.
