# 04: Missing Reply Format Warning

Status: ready-for-agent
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

- [ ] Deleting the chip shows the warning. Adding it back by hand or with the button hides it.
- [ ] The button adds the chip once, at the built-in place, and one Undo removes it.
- [ ] The warning does not show for a built-in preset or for an empty prompt that is off.
- [ ] The warning does not move the prompt text. After a click on a chip's ×, the chips above and the toolbar stay where they were.
- [ ] Frames in both themes at a desktop and a mobile width: `.scratch/frames/reply-format-warning-<theme>-<width>.png`.

For you: read the warning text in Settings, under Prompts, with the chip deleted from Item Pick.
