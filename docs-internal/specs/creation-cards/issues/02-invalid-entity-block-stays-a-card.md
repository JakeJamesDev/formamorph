# 02: Invalid Entity Block Stays a Card

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

Model rationale: high because the ticket has a `For you:` line and adds user-facing copy under the Writing Guide.

## What to build

An `entity` fence in a Formaquestion answer is a card in every state: streaming, valid and invalid (spec Q1, Q2). An invalid block no longer falls back to a code block. Its card shows whatever fields it read, Copy, and Add disabled. Add's tip names the problem from ticket 01's problem list: no Name, no AI Description, or two Names (Q3, Q12). With no World Editor open, the existing reason tip still applies.

This overturns the Formaquestion Intents line "An invalid block renders as a plain code block with Copy".

## Acceptance criteria

- [x] A closed `entity` fence with no Name renders as a card, not a code block, with Copy and Add disabled; Add's tip names the missing Name. `shows an invalid block as a card with Copy and Add off…`, `is off on a block with no Name…` in `EntityCard.test.tsx`
- [x] The same holds for a missing AI Description and for two Names, each with its own tip. The `it.each` cases `no AI Description` and `two Names`
- [x] An invalid card never shows script Insert. The card replaces the code view and its toolbar; the invalid-card test asserts no Insert and no `pre`
- [x] A valid card is unchanged: Add on, the duplicate-name warning as before. The existing card and duplicate tests pass unchanged
- [x] When the block is invalid and no World Editor is open, the tip gives one reason; the ticket states which one wins and the test pins it. The problem tip wins (spec Q21); `names the block's problem, not the missing World Editor…`. With several problems, only the first shows: no Name, two Names, no AI Description (Q22), pinned in the card test and `entityBlock.test.ts`
- [x] New strings follow the Writing Guide ("Before you write" first) and pass the copy sweep for this screen. `npm run copy:sweep` on `EntityCard.tsx`, `help.json`, the docs line and the fragment: 0 notices on the new lines
- [x] The dev-router fixture `entityCards` shows one invalid card in place of its invalid code block. DOM read: 3 `[data-entity-card]`, 0 `pre`; the third card has label `Entity` and no name
- [x] Frames: `.scratch/frames/invalid-entity-card-light.png` and `.scratch/frames/invalid-entity-card-dark.png`, at the help window's default width, from the dev-router fixture. 1024×768 viewport, theme set through the app's own theme key

For you: open `#dev?modal=formaquestion&fixture=entityCards` and judge how the invalid card reads beside a valid one, and whether the disabled Add tip says enough.

## Landed

**Not verified**

- The tip in the live preview: the Browser pane drew no hover tip. The tests read each tip through a real hover.

**For you**

- For you: open `#dev?modal=formaquestion&fixture=entityCards` and judge how the invalid card reads beside a valid one, and whether the disabled Add tip says enough.
- With no World Editor open, every Add in the fixture is off, so the invalid card looks like the valid ones until you hover Add. Frames: `.scratch/creation-cards-02/frames/invalid-entity-card-light.png`, `.scratch/creation-cards-02/frames/invalid-entity-card-dark.png`
- Tip wording: "This entity has no name", "This entity has two names", "This entity has no AI description".
