# 06: World Stat Prompt Warning

Status: ready-for-human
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

- [x] Each warning shows only when the world has such effects and the prompt lacks the chip. (`missingEffectsChips.test.ts`, 13 tests)
- [x] Adding an item effect to a world with no chip shows the warning without a reload. Removing the last one hides it. (`WorldDetailsManager.missingChip.test.tsx`, "follows the world as an item effect comes and goes…")
- [x] The button adds the chip with the shipped wording, and the warning goes away. (same file, "adds each chip with its shipped note, in the shipped order")
- [x] An export with the warning showing holds the prompt as written. (the same first test reads the stored prompt while the warning shows. The export writes that stored world, and no export code changed.)
- [x] Frames in both themes at a desktop and a mobile width: `.scratch/frames/world-stat-warning-<theme>-<width>.png`. (all four, looked at)

For you: read the warning in the World Editor, in a world with its own stat prompt and an item that changes a stat.

## Landed

`missingEffectsChips` decides which chips a world lacks. The warning follows what each chip names in play (Q35).

- **Gap, not fixed (Q35):** in play, the Item Effects chip does not name an item that only applies an Effect with stat rows. The AI may count that change twice. The warning does not show for such an item either.
- **When it is off:** no warning shows while the world's stat prompt is unchecked or blank. It shows when the author checks the prompt.
- **Skills:** a row with no stat picked, or with a deleted stat, does not count. The request never names such a stat.
- **Saved data:** no world or save format changed. A world that gains a chip needs format 16, as ticket 05 set.

**Not verified**

- The German, Spanish and Russian texts are machine drafts. No speaker has read them.
- No export file was written and read back with the warning showing.
- A Skill that moves only a Currency's stat can show the warning, although play may leave that stat out of the request.

**For you**

- Read the warning in the World Editor, in a world with its own stat prompt and an item that changes a stat.

Frames: `.scratch/locked-prompt-chips-06/frames/world-stat-warning-<theme>-<width>.png`, dark and light, 1280 and 375 wide.

**Mutation check**

- M1 test: names the chip that its button adds
