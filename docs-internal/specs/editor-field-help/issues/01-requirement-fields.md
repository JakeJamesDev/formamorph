# 01: Requirement Fields State Their Default

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

## What to build

Every requirement field in the World Editor and library drops its paragraph, carries its detail in an ⓘ beside the label, and says what an empty list means beside "Add a requirement…".

- The shared requirement rows take an optional ⓘ and an empty-state label, for the entity, location, stat, image, routine, trait and item callers. The spec's Implementation Decisions hold the words, the draft location ⓘ copy and the label's placement.
- A location with no rows under a location that has rows for the same gate shows "Follows" and that location's name, nearest first (Q6). This ticket owns the lookup; ticket 03 uses it for Unlocked.
- A routine with no starts shows its warning without the label (Q7).
- The ⓘ takes an optional field name for its accessible name. This ticket owns that change for every later ticket.
- The stat's Availability ⓘ already defines Enabled, so the stat gate adds none.

## Acceptance criteria

- [ ] No requirement field shows a help paragraph; each empty field shows its words from the spec (component tests per caller).
- [ ] The label leaves at the first row and returns when the last row goes; the add control keeps its horizontal position (DOM read).
- [ ] An inner location shows "Follows" and the nearest gated location's name, per gate; a rename updates it.
- [ ] A routine with no starts shows only its warning.
- [ ] The ⓘ sits outside the label element that names the group, before a label-side control; it opens inside the image rule popover, in a dialog too.
- [ ] The label is the add control's accessible description; each ⓘ reads "More about" and its field.
- [ ] The self-lock warnings still show (existing tests).
- [ ] The lock gate, stat enabled gate and history pulse tests assert the new copy and keep their purpose.
- [ ] The Design System showcase shows the requirement rows empty, with rows, and with an ⓘ; both themes, `.scratch/frames/requirement-rows-dark.png` and `-light.png`.
- [ ] New ⓘ bodies are constants registered in the editor help copy test.
- [ ] A changelog fragment covers the author-visible change.
- [ ] World and save `.json` shape unchanged.

For you: open a location's Presence tab and judge whether the empty-state words are enough without the paragraph.
