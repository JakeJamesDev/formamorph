# 03: Set Time and Corrections

Status: ready-for-agent
Blocked by: 02
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: high, because it adds the backward landing path and a second told line, which is narrator prompt text that needs probe numbers.

## What to build

A player sets an exact day and time, forward or back, to fix the clock.

- **Set Time tab.** A day stepper that stops at the opening day and the themed time columns from the date-time field, following the locale's 12- or 24-hour clock. Confirm commits the draft of the tab on screen.
- **Forward** Set Time lands exactly as a Wait does.
- **Backward** lands as a correction: character placement, settle and the nightfall rule; no regen, no expiry. The told line reads as a correction, not time passing; its wording ships with probe numbers.
- **Round trip.** A merged clock entry whose net change returns to its starting minute restores its first snapshot and leaves the list (Q13).
- The stored offset keeps the sign of a backward edit.

Spec: Q1, Q6, Q11, Q13; Implementation Decisions.

## Acceptance criteria

- [ ] Set Time reaches any day and minute from the opening on, and the day stepper stops at the opening day
- [ ] The columns show 12-hour with a meridiem in an en-US locale and 24-hour in a de-DE locale
- [ ] A backward confirm re-places characters and applies the nightfall rule, and runs no regen and no expiry
- [ ] +4h then -4h restores the pre-edit stats and Effects and removes the entry
- [ ] A Set Time to the shown time counts as no change, by story minute
- [ ] The next turn's stored offset is negative after a backward edit
- [ ] Probe numbers for the correction line, with thinking mode off, against the cloud default model
- [ ] Frames of the Set Time tab in both themes: `.scratch/frames/set-time-dark.png`, `.scratch/frames/set-time-light.png`

For you: set the clock back an hour in a real game and read whether the narrator treats it as a correction (status panel clock, then the next turn).
