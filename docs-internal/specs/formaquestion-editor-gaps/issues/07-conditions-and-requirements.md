# 07: Conditions And Requirements

Status: ready-for-agent
Blocked by: 06
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Sonnet, because no named risk. It prints conditions through the formatter the app already has, and exact-text tests check each line.

## What to build

An author asks why something is locked, hidden, off or not equippable, and the answer names the conditions.

- **Items:** equip requirements and the slot rule.
- **Traits:** requirements.
- **Entities:** enabled conditions, and Routine names and conditions.
- **Locations:** enabled conditions, unlock conditions and locked text.
- **Stats:** enabled conditions.
- **Images:** an image with a Visibility rule gets one line with its name or position, and the rule.

Conditions read in the editor's words for Requirement Rows, in fixed English, through the app's formatter. Do not write a second one. An empty condition list reads as "none". This ticket owns the condition lines that tickets 10 and 11 reuse.

Spec: Q4; Page layout; stories 14, 21, 25, 28, 30, 32.

## Acceptance criteria

- [ ] Each fact above is on its page under its tab, with exact-text tests
- [ ] Each Condition kind has words on the page, and a new kind fails typecheck, proved once
- [ ] No id shows. A condition on a deleted item reads as the editor shows it
- [ ] An empty requirement or condition list reads as "none"
- [ ] The temporary skips for ticket 07 are gone
- [ ] A changelog fragment with the topic Formaquestion says what an author can now ask
