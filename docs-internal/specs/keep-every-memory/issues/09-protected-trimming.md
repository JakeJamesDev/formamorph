# 09: Protected Trimming

Status: wontfix
Status note: superseded by [Remove the Milestone Selector](../../remove-milestone-selector/spec.md) (2026-12-18).
Blocked by: 08
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

Core band code with many cases.

## What to build

**Go check first.** Read the `## Verdict` of 05, 06 and 08. Unless each says pass, change nothing, set this ticket back to `ready-for-agent`, and report to the spec session.

When memories don't fit, unpinned memories leave first, then the oldest pins, and the opening last (Q3, Q7, Q21). The selector still runs after this ticket.

- The history band builder takes protected ids. Player notes keep their rule. With relevance scores, ranking, the Memory Cap and recent protection work as today, with pins protected.
- Formaquestion's own trimming follows the same protection. The planner reads the same protection through the builder.
- The Memory list shows a pin that left as held.
- Docs: the Memory page says what leaves first.

## Acceptance criteria

- [ ] Builder tests cover each order in the spec's Testing Decisions with a band that really overflows
- [ ] Each guard fails when its bug is put back
- [ ] Formaquestion keeps the opening and pins when it trims
- [ ] A band that fits is byte-equal to today's
- [ ] The Memory page is updated
