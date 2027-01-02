# 03: Reply Format Chip

Status: ready-for-human
Blocked by: 01 — Record Today's Requests
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: Named risk: it changes stored presets once, and it sets the placement rules that every later ticket uses.
Spec: `docs-internal/specs/locked-prompt-chips/spec.md` ("Locked Chips", "Placement in presets that exist", "Export shape")

## What to build

An author sees the reply format as one chip, can read its text, move it and delete it. This is the first Locked Chip, and it builds what the later ones need.

**The chip**
- Prompts: Stat Pick and Item Pick (system prompt); Inventory Updates, Skill Updates, Clock, Weather and Entity Move (user message).
- It fills in per request: the JSON request and the plain-text fallback each get their own format from one template.
- Entity Move's chip holds the time line, the question, and each entity's state and allowed moves. Blank space just before the chip is dropped there, as today.
- It looks like every other chip. Chip Options shows its exact text under What the AI Reads. It has no editable part.
- It is offered only in the prompts where it has a value.
- These requests no longer add a reply format in code. Without the chip, none is sent.

**Placement**
- One pure function places chips in a preset's values, after section styling, with the exact text and place of today. The built-in presets use it too.
- It skips a prompt that already holds the chip, a field that the preset lacks, and an empty Inventory or Skill Updates system prompt. It does place the chip in an empty Stat Pick or Item Pick prompt.
- The stored preset list carries one mark, written with every save. The mark is a number: each later ticket that adds chips adds a step, and a list gets only the steps above its mark.
- The preset file gets format 3. A file, share code or community preset below 3 gets every step while it is read, before missing fields are filled.
- The website's preset download places the chips before it writes the new format number.

Add **Locked Chip** to the glossary. Update the wiki pages on prompts and prompt chips. Remind the user of the preset file change in the landing message.

## Acceptance criteria

- [x] The recorded requests from ticket 01 stay the same for every preset and mode. (`npm run record:requests`: 0 of 7,958 cases changed)
- [x] A custom preset from before this ticket builds the same requests after placement. (same recording; its custom presets hold values stored before this ticket)
- [x] With the chip deleted, the request holds no reply format. With the chip moved, the format sits at its new place. (`turnPasses.test.ts`, "the Reply Format chip", all seven prompts, JSON and text)
- [x] A deleted chip stays deleted after a reload: in a duplicated, a new, an imported and a downloaded preset. (`lockedChips.test.ts`, "a deleted chip stays deleted after a reload"; one new preset also in the app, with a real page reload)
- [x] An imported preset of format 1 or 2 holds each chip once. An imported preset of format 3 is not changed. (`lockedChips.test.ts`, "an imported preset")
- [x] A website download of an old preset imports with its reply formats in place. (`useDeviceDownload.test.tsx`, "saves an old preset listing with the reply formats its app added by itself")
- [x] A prompt that is off because it is empty stays off. (`lockedChips.test.ts`, empty Inventory and Skill Updates system prompts)
- [x] The chip shows in the Request Anatomy of each of the seven prompts as a chip, not as text that the app adds. (`anatomyPreview.test.ts`, and DOM reads and frames in both themes)

## Landed

**The preset file changed.** It is now format 3. An older Formamorph refuses a preset that this version exports or publishes. At the release, the release skill copies format 3 into the server's table.

Placement is in `src/lib/lockedChips.ts`. A ticket that adds chips adds one entry to `STEPS`; the mark follows from its length.

- **File format for the next steps:** `LOCKED_CHIPS_FORMAT` in `promptPresetShare.ts` runs every step for a file below 3. All steps of this spec share format 3, as long as they ship in one release.
- **Empty system prompt (ticket 05):** the rule to skip an empty Inventory or Skill Updates system prompt has no case in step 1, because those two chips sit in user messages. `placeLockedChips` needs that rule when step 2 adds chips to those system prompts.
- **Constant format:** the newer-content-gate spec (Q24, Q68) wants a detector for a small kind above format 2. A preset gets a constant 3 instead, because a file with a deleted chip looks the same as a format 2 file.

**Not verified**

- In a running game, Chip Options, the Preview tab and the Request Anatomy show the chip's text from the example turn: no equipment slots, rain, and Wren. The request itself is correct. Ticket 10 adds the live data (Q34). It goes into `previewInput` and `hubMaterial` in `src/lib/anatomyPreview.ts`; `replyFormatPreviewValue` builds from those two.
- No request went to a model. The recorded requests are the same, so there is no new text to probe.
- The changed probe scripts passed a bundle check. They did not run.

**For you**

- Settings > Prompts, Advanced mode, a preset of your own, then Clock > User Message: move the Reply Format chip, delete it, and add it again from the bar.

**Mutation check**

- M1 test: keeps the author’s blank lines after the entity moves where the chip comes first
- M2 test: keeps a single line break before the entity moves
- M3 test: tells the Stat Pick, which lists moved stats only, to leave a stat that a Skill changes off its list
- M4 same-behavior: the flag turns on the memory digests, and none of the seven requests reads them.
- M5 same-behavior: the chip alone always gives a format, so the branch could not run. The branch is removed.
- M6 test: asks about the example Skill in the Skill Updates hub only
- M7 test: leaves a token with an unknown option as it is when a header is set (broken by hand after the retry: the test fails)
- M8 test: reads the reply format of the open prompt on its Reply Format chip
- M9 test: reads the reply format of the open prompt on its Reply Format chip
