# 10: Complete Request Anatomy

Status: ready-for-agent
Blocked by: 08 — Planning User Messages
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: medium
Model rationale: Judgment: it adds a new block for the JSON shape, an approved look that the Design System does not have yet.
Spec: `docs-internal/specs/locked-prompt-chips/spec.md` ("Request Anatomy"; Q6 and Q31; stories 47 to 50)

## What to build

The Request Anatomy in Settings shows all the text the app adds, and the JSON shape that the reply must have.

- The example turn has items with effects, a Skill with effects, a world with slots, Skill outcomes, listed actions and held effects, so every Locked Chip has a value.
- In a running game, every Locked Chip's text in Chip Options, the Preview tab and the Request Anatomy comes from that game: its equipment slots, weather, present entities, Skills and effects (Q34). Values that exist only during a request, such as the narration, stay samples where the other chips use samples. Ticket 03 left this here on purpose.
- The JSON shape is its own block after the messages. It is marked as a request setting, not as a message. It comes from the schema that the request sends.
- The plain-text fallback is not shown. On a built-in preset, the Stat Updates Anatomy still draws it after ticket 05, because `SAMPLE_STAT_REQUEST` in `previewValuePool.ts` sets `textPass: true`. Its Skill note must read the same as in the editor.
- A click on a Locked Chip's run opens the editor that holds the chip.
- The label for added thinking instructions stays only where it is true.
- The Steam content rule is not part of this ticket: the steam-build spec adds it to the same preview builder. When that has landed, keep its text in place.

The JSON block is raw JSON, as in screen 9 of the [mock](../mock.html). The user approved this new visual pattern on 2027-01-01. Add it to the Design System and the showcase. Update the wiki page on prompts.

## Acceptance criteria

- [ ] Every Locked Chip shows in the Anatomy of each prompt that offers it. A new one that is missing fails a test.
- [ ] The JSON shape equals the schema of the request for each prompt that sends one. Other prompts show no block.
- [ ] In a game with equipment slots, the Inventory Updates chip shows the format with the slot rules, and Entity Move's chip names the entities that are present. Outside a game, both show the example turn.
- [ ] A click on each Locked Chip's run opens the field that holds it.
- [ ] Frames in both themes at a desktop and a mobile width: `.scratch/frames/anatomy-json-<theme>-<width>.png`.

For you: open the Request Anatomy of Stat Pick in Settings and read the JSON block.
