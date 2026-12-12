# 02: Five Arms, Smoke Run

Status: ready-for-agent
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: The ticket writes prompt text, which the gates cannot judge.

## What to build

All five arms of the spec's arm table run end to end on five turns, from planner call to scene. Read `docs-internal/notes/prompt-writing-guide/notes.md` before you write prompt text.

- **Shared code.** The index, the record line reader and the record picker are app library code, so that the probe measures what ships (user story 36). The app does not call them yet.
  - **Index:** one line per record, grouped, with here or nearby, and Presence. Lore that is turned off is left out. When it does not fit, records drop in the Q14 order.
  - **Record line reader:** follows the spec's "The plan's records" text and its reply table. It takes the line out before the cast is read.
  - **Picker for arm 3:** one or two unused records linked to the place or the people present. The same input always gives the same picks. It accepts a list of recently offered records to skip, which ticket 05 uses.
- **Planner prompts.** Arm 4 adds only the index to today's Planning. Arm 5 is the new prompt. Both stay beside the probe until an arm wins; the app's prompts do not change.
- **Narration.** Every arm uses context (c): today's context without selection. Arm 5 adds its planned records in full, beside the plan in the last message. Arm 3 offers its records as optional, beside the action. The records named in the action and the cast are always full in arm 5 (Q13).
- **Unheard names.** Arm 5's plan and records follow the spec's "Hidden names" text. Arms 2 and 4 keep today's filter.
- **Settings.** The app's own planner and narration settings. The target is the cloud default model.
- **Smoke run.** Five turns that include slow, tense and named ones, one run per arm. Read every request and every scene. Fix the prompts and repeat until each arm does what the table says.

## Acceptance criteria

- [ ] The smoke run holds 25 scenes and opens in the Probe Viewer, with each arm's requests, planner reply, picked records, tokens and time.
- [ ] Arm 1 and arm 2 requests equal what the app sends for the same turn.
- [ ] Arms 1 and 3 differ only by the offered records. Arms 2 and 4 differ only by the index in the planner call and what its plan then changes.
- [ ] The report lists every planner reply that could not be read, with its cause. It also gives the longest reply, for the cap (Q10).
- [ ] Tests cover the index (one line per record, disabled lore, Q14 order), each row of the reply table that the reader decides, and the picker. Each guard is proved to bite.
- [ ] The app's own requests are unchanged.
- [ ] The Landed section says what the five turns showed per arm, with one example each.
