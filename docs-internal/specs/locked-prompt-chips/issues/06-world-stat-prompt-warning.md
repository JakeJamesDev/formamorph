# 06: World Stat Prompt Warning

Status: ready-for-agent
Blocked by: 04 — Missing Reply Format Warning; 05 — Effects and Slots Note Chips
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: medium
Model rationale: Judgment: it writes warning text that authors read.
Spec: `docs-internal/specs/locked-prompt-chips/spec.md` ("Worlds"; Q16; story 44)

## What to build

In the World Editor, a world with its own stat prompt gets a warning when that prompt lacks an effects chip that the world needs.

- It shows for Item Effects when the world has items that move stats, and for Skill Effects when it has Skills that move stats.
- It uses the notice from ticket 04, below the prompt text as in screen 8 of the [mock](../mock.html), with an Add button per missing chip.
- It says what can go wrong: the AI may count the change a second time.
- It blocks no save, export or play. It does not show for a world without its own stat prompt.

## Acceptance criteria

- [ ] Each warning shows only when the world has such effects and the prompt lacks the chip.
- [ ] Adding an item effect to a world with no chip shows the warning without a reload. Removing the last one hides it.
- [ ] The button adds the chip with the shipped wording, and the warning goes away.
- [ ] An export with the warning showing holds the prompt as written.
- [ ] Frames in both themes at a desktop and a mobile width: `.scratch/frames/world-stat-warning-<theme>-<width>.png`.

For you: read the warning in the World Editor, in a world with its own stat prompt and an item that changes a stat.
