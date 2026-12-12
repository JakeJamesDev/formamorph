# 15: The "Not Listed" Rule

Status: ready-for-agent
Blocked by: 07, 08, 09, 10, 11, 12, 13, 14
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: high, because it changes prompt text.

## What to build

Formaquestion tells "the author set nothing" from "I cannot see that fact". It says "not listed" and names the tab to check.

- The World Editor rules gain one rule, in the words of the spec's "not listed" section.
- Only the built-in default changes. A player's edited preset keeps its own text.
- Use the `probe` skill and the prompt writing guide. Run the "not listed" cases and the two open-item groups from ticket 01, with the old rules as the in-batch control.

Spec: The "not listed" rule; story 44.

## Acceptance criteria

- [ ] No temporary skip is left in any field table
- [ ] The rule is in the built-in World Editor rules, and an edited preset keeps its text
- [ ] The probe numbers for both arms are in the ticket. The "not listed" group reaches 80% or more, and no other group that ran falls below its control
- [ ] The game rules do not change
- [ ] A changelog fragment with the topic Formaquestion says what an author can now ask
