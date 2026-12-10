# 02: Invalid Entity Block Stays a Card

Status: ready-for-agent
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

Model rationale: high because the ticket has a `For you:` line and adds user-facing copy under the Writing Guide.

## What to build

An `entity` fence in a Formaquestion answer is a card in every state: streaming, valid and invalid (spec Q1, Q2). An invalid block no longer falls back to a code block. Its card shows whatever fields it read, Copy, and Add disabled. Add's tip names the problem from ticket 01's problem list: no Name, no AI Description, or two Names (Q3, Q12). With no World Editor open, the existing reason tip still applies.

This overturns the Formaquestion Intents line "An invalid block renders as a plain code block with Copy".

## Acceptance criteria

- [ ] A closed `entity` fence with no Name renders as a card, not a code block, with Copy and Add disabled; Add's tip names the missing Name
- [ ] The same holds for a missing AI Description and for two Names, each with its own tip
- [ ] An invalid card never shows script Insert
- [ ] A valid card is unchanged: Add on, the duplicate-name warning as before
- [ ] When the block is invalid and no World Editor is open, the tip gives one reason; the ticket states which one wins and the test pins it
- [ ] New strings follow the Writing Guide ("Before you write" first) and pass the copy sweep for this screen
- [ ] The dev-router fixture `entityCards` shows one invalid card in place of its invalid code block
- [ ] Frames: `.scratch/frames/invalid-entity-card-light.png` and `.scratch/frames/invalid-entity-card-dark.png`, at the help window's default width, from the dev-router fixture

For you: open `#dev?modal=formaquestion&fixture=entityCards` and judge how the invalid card reads beside a valid one, and whether the disabled Add tip says enough.
