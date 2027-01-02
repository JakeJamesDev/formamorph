# 10: Keep Image Requests Safe

Status: ready-for-agent
Blocked by: 01 — Build the App From One Steam Switch
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: Named risk: it changes the prompt text of every image request.
Spec: `docs-internal/specs/steam-build/spec.md` ("Images"; Q24 and Q26)

## What to build

Images in the Steam build match the store page, whichever image service the player connects.

- The one function that builds image requests adds fixed safe tags to the positive prompt and fixed explicit tags to the negative prompt. It removes explicit tags from the player's text.
- The positive prompt also has one plain sentence that asks for a safe image, because some services take no negative prompt.
- A player's own workflow with no place for the prompt is refused with a clear message. One with no place for the negative prompt still runs, with the safe text in the positive prompt.
- Tag suggestions come from a safe list. Add a safe mode to the existing generator, and check its output before it ships. The list is empty today.
- The explicit tag list that blocks text must not be the full list that the build scan forbids. Keep it small, and give it its own reason in the scan.
- This ticket owns the list of adult tags. Ticket 18 uses it to check a world before it is published.

## Acceptance criteria

- [ ] For each image service, the sent body holds the safe text and no explicit tag. Services with a negative prompt also get the fixed one.
- [ ] An explicit tag in the player's text, a world's tags or an AI-written image prompt is gone from the sent body.
- [ ] A workflow with no prompt place is refused with its message. One with no negative place runs with the safe text.
- [ ] Tag suggestions work in a Steam build, and a test finds no blocked tag in the list.
- [ ] Other builds send the same bytes as today.

For you: look through a sample of the safe tag list.
