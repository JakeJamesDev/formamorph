# 03: Reply Format Chip

Status: ready-for-agent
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

- [ ] The recorded requests from ticket 01 stay the same for every preset and mode.
- [ ] A custom preset from before this ticket builds the same requests after placement.
- [ ] With the chip deleted, the request holds no reply format. With the chip moved, the format sits at its new place.
- [ ] A deleted chip stays deleted after a reload: in a duplicated, a new, an imported and a downloaded preset.
- [ ] An imported preset of format 1 or 2 holds each chip once. An imported preset of format 3 is not changed.
- [ ] A website download of an old preset imports with its reply formats in place.
- [ ] A prompt that is off because it is empty stays off.
- [ ] The chip shows in the Request Anatomy of each of the seven prompts as a chip, not as text that the app adds.
