# 10: Complete Request Anatomy

Status: ready-for-human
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

- [x] Every Locked Chip shows in the Anatomy of each prompt that offers it. A new one that is missing fails a test. `anatomyPreview.test.ts`, "every chip a prompt offers shows in its hub".
- [x] The JSON shape equals the schema of the request for each prompt that sends one. Other prompts show no block. `anatomyPreview.test.ts`, "the JSON shape in the hubs", all 23 prompts.
- [x] In a game with equipment slots, the Inventory Updates chip shows the format with the slot rules, and Entity Move's chip names the entities that are present. Outside a game, both show the example turn. `anatomyPreview.test.ts`, "the hubs in a running game"; also read on screen in the `items` dev game.
- [x] A click on each Locked Chip's run opens the field that holds it. `anatomyPreview.test.ts`, each offered chip resolves to its field; also clicked Equipment Slots in the dev game.
- [x] Frames in both themes at a desktop and a mobile width: `.scratch/frames/anatomy-json-<theme>-<width>.png`. `.scratch/locked-prompt-chips-10/frames/anatomy-json-{dark,light}-{desktop,mobile}.png`; the showcase has the same four as `anatomy-showcase-…`.

For you: open the Request Anatomy of Stat Pick in Settings and read the JSON block.

## Landed

World, save and preset files do not change.

- **One source for the previews.** `PreviewTurn` is the example turn or the running game's. Chip Options, the Preview tab and the Request Anatomy read the same one.
- **Empty parts follow the send.** Slots, item effects, Skills and held effects stay empty when the game has none. Where the game would send no request (no stats, nobody present, nobody to ask about a move, no usable Skill), or the player has listed no action yet, the example fills in. The editor's sample badge does not mark that in a game.
- **The Skill roll in the preview is its own.** It can differ from the turn's, so a preview never shows a result early.
- **A queued Skill is left out of Listed Actions** until the send lands it.
- **Thinking instructions:** no label for added ones remains in the code or the catalogs, so nothing changed.
- **The Steam content rule** has not landed in the preview builder.
- **The history** in the Anatomy stays the example's in a game.

**Not verified**
- Nothing on the criteria.

**For you**
- Open the Request Anatomy of Stat Pick in Settings and read the JSON block.

**Mutation check**
- M1 tested-elsewhere: src/views/GameViewer.chipOptions.test.tsx
- M2 test: asks for the JSON shape on an endpoint that refused JSON, and shows the live stat values
- M3 test: tells a clock set back in the daypart of the game's own calendar
- M4 same-behavior: the flag adds the recap to the history, and no Reply Format text reads the history.
- M5 same-behavior: the recap is its own message, and the chips are read from the user message.
- M6 same-behavior: the flag counts only on the opening turn, and the preview is never that turn.
- M7 same-behavior: no other Settings tab draws the preview values. The gate only saves work.
- M8 test: asks a runtime character to move only while the scene list holds it

**Left for later**
- The Discover Entity Anatomy shows an empty `<LATER MATERIAL>` chip, because the example subject has none. It is an ordinary chip.
