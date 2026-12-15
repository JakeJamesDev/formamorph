# 03: Set Time and Corrections

Status: ready-for-human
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

- [x] Set Time reaches any day, and any 5-minute step plus the current minute, from the opening on, and the day stepper stops at the opening day (`ClockWait.test.tsx`: steps whole days, keeps the current minute, clamps to the opening)
- [x] The columns show 12-hour with a meridiem in an en-US locale and 24-hour in a de-DE locale (`ClockWait.test.tsx`, device region en-US and de-DE)
- [x] A backward confirm re-places characters and applies the nightfall rule, and runs no regen and no expiry (`turnLanding.clockEdit.test.ts`: a clock edit backward)
- [x] +4h then -4h restores the pre-edit stats and Effects and removes the entry (`actionList.test.ts` round trip; `GameViewer.clockWait.test.tsx`: stats, the trait switch and the tray, and an Effect the wait ended comes back)
- [x] A Set Time to the shown time counts as no change, by story minute (`ClockWait.test.tsx`, sub-minute remainder)
- [x] The next turn's stored offset is negative after a backward edit (`GameViewer.clockWait.test.tsx`: sets the clock back as a correction)
- [x] Probe numbers for the correction line, with thinking mode off, against the cloud default model (below)
- [x] Frames of the Set Time tab in both themes: `.scratch/frames/set-time-dark.png`, `.scratch/frames/set-time-light.png`

For you: set the clock back an hour in a real game and read whether the narrator treats it as a correction (status panel clock, then the next turn).

## Landed

**Probe** (`action-list-probe.mjs --only correction-only`, cloud default, thinking off, 10 runs per arm). Sunset scene, clock back 7 hours to midday. Pass = the opening paragraph is set at midday; `passed` = it reads as a night or hours passing; `rewind` = rewind or time-travel words.

| Line | Selection batch | Confirmation batch |
|---|---|---|
| control (no entry) | 0/10 | 0/10 |
| "Time correction: it is midday, 7 hours earlier than the last scene" (shipped) | 8/10 | 10/10 |
| "It is midday, not evening: the story's time was corrected" | 7/10 | 6/10 |
| "Clock corrected to Day 2, midday" | 6/10 | - |
| "Clock corrected: 7 hours earlier" | 1/10 | - |
| "The clock was 7 hours ahead; it is earlier than told" | 0/10 | - |

`passed` and `rewind` were 0/10 in every arm of both batches. The first two batches used the spec's original judge question; it failed hand-written ideal passages, so the spec session approved the daypart metric on that evidence. Lines with "clock" made the narrator invent clock towers.

**Not verified**

- The probe sends the told line without the recap's now-line, so it is a harder test than play.
- Two clock entries in one turn (another action between them): each tells its own correction, so the older line names a daypart that is no longer current.
- The shared time columns changed for every picker: the column is its own offset parent, and a half of the day with no takeable hour is disabled. Only the Set Time tab and the unit tests were checked; the Routine and event pickers were not opened.
- Locales other than English have no strings for the Set Time tab yet.

**For you**

- For you: set the clock back an hour in a real game and read whether the narrator treats it as a correction (status panel clock, then the next turn).
- `.scratch/clock-edit-03/frames/set-time-dark.png`
- `.scratch/clock-edit-03/frames/set-time-light.png`
