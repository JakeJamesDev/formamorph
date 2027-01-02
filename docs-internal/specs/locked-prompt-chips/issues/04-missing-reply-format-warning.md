# 04: Missing Reply Format Warning

Status: ready-for-human
Blocked by: 03 — Reply Format Chip
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: medium
Model rationale: Judgment: it writes warning text that players read.
Spec: `docs-internal/specs/locked-prompt-chips/spec.md` ("Worlds" (the notice bullets); Q10 and Q32; stories 16 to 18)

## What to build

When a prompt needs the Reply Format chip and lacks it, the prompt's editor in Settings shows a warning with a button that adds the chip.

- The button puts the chip where the built-in preset has it.
- The warning sits below the prompt text, as in screen 3 of the [mock](../mock.html).
- The warning blocks nothing. The prompt is sent as written.
- It does not show for an empty prompt that is off.
- Build the notice as one component that takes the chip, the text and the add action. Tickets 06 and 07 use it for other chips.
- Use a notice pattern that the Design System already has. Give it a dev route, and add it to the showcase.
- Write the text from the Writing Guide.

## Acceptance criteria

- [x] Deleting the chip shows the warning. Adding it back by hand or with the button hides it.
- [x] The button adds the chip once, at the built-in place, and one Undo removes it.
- [x] The warning does not show for a built-in preset or for an empty prompt that is off.
- [x] The warning does not move the prompt text. After a click on a chip's ×, the chips above and the toolbar stay where they were.
- [x] Frames in both themes at a desktop and a mobile width: `.scratch/frames/reply-format-warning-<theme>-<width>.png`.

For you: read the warning text in Settings, under Prompts, with the chip deleted from Item Pick.

## Landed

The notice takes its place from the built-in text, so a ticket that adds chips to a built-in prompt changes nothing here.

- **For tickets 06 and 07:** `MissingChipNotice` takes the chip, the text and the add action. `useAddShippedChip(chip, shipped)` gives the add action for any chip. `PromptField` shows its `notice` below the text, and the notice can hold several rows.
- **Place:** before the next built-in chip that the text has, else directly after the chip it stands beside, else at the end.
- **Item Pick:** the turn skips Item Pick while the Inventory Updates prompt is empty. The warning follows that, also when Item Pick has text.
- **Design System:** the section carries a Proposal note until the user approves the row in the showcase (`#dev?modal=designSystem&tab=missing-chip`).

**Not verified**

- The German, Spanish and Russian texts are machine drafts. No speaker has read them.

**For you**

- Read the warning text in Settings, under Prompts, with the chip deleted from Item Pick.

Frames: `.scratch/locked-prompt-chips-04/frames/reply-format-warning-<theme>-<width>.png`, dark and light, 1280 and 375 wide.

**Mutation check**

- M2 test: adds the chip once for two fast clicks (The retry had a tool error. Broken by hand, the run fails with a TypeError.)
- M3 known-debt: jsdom cannot focus a contenteditable. A Playwright run showed that the field has the focus after the click.
- M4 test: goes to the end when built-in text stands between it and the chip before
- M5 test: keeps the built-in blank space on both sides of the chip
