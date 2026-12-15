# 02: Wait Forward from the Clock

Status: ready-for-agent
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: high, because it adds a Turn Landing mode, changes the save shape (a new Listed Action kind) and writes narrator prompt text that needs probe numbers.

## What to build

A player clicks the clock, waits forward, and the world catches up at once.

- **Trigger.** The status panel's clock label opens the popover (prototype variant D). It keeps its icon, label and tooltip. It is disabled on a past page and while a turn runs.
- **Wait tab.** Stacking steps (+15m, +1h, +4h, +1d), "until" each daypart (next start strictly after the draft), Reset, a preview of target time, daypart and signed change, Cancel and confirm. Confirm is disabled when the draft is the current story minute. The one-year ceiling caps a confirm and a merged entry's net span.
- **Landing.** A third Turn Landing mode, the clock edit, forward direction: time with regen and starvation (threshold from the pre-edit stats), character placement at the new minute, Effect expiry without Each Turn ticks, settle in full (switch scripts fire), the nightfall rule. Every skip the spec names is a named skip, the turn snapshot included.
- **Action List.** A clock Listed Action with `from` and `to`. Back-to-back edits merge. Undo restores the pre-edit snapshot. The saved-list validator checks finite numeric `from` and `to`. The told line reads as time passing; its wording ships with probe numbers.
- **Stamps.** A confirm adds its span to the offset the next turn will store (01).
- **Docs.** ADR-0019 and the glossary's Turn Landing entry name three modes; the glossary gains the clock kind under Listed Action. A changelog fragment describes the feature for players.

Spec: Q1–Q5, Q7–Q10, Q12, Q15, UI; Implementation Decisions.

## Acceptance criteria

- [ ] The clock label opens the popover by click and by keyboard, and is disabled on a past page and while a turn runs
- [ ] Two +1h clicks preview +2h; "until morning" twice previews two mornings ahead; Reset clears the draft
- [ ] Cancel and Escape change nothing; a reopen starts from the current time
- [ ] Waiting past an Effect's end time ends it, and no Each Turn script runs
- [ ] Waiting ticks regen and starvation for the span
- [ ] Waiting into night turns bright sun clear; a daypart flip fires a trait's switch script
- [ ] Characters with Routines stand where the new minute places them
- [ ] The landing's recording-port test shows every named skip uncalled, the turn snapshot included
- [ ] Two confirms make one clock entry; Undo restores the old clock and the landed stats and Effects
- [ ] A saved game with a clock entry loads with the entry; a malformed clock entry is rejected without dropping the rest of the list
- [ ] The next turn's stored offset equals the waited span, and its log time includes it
- [ ] Probe numbers for the told line, with thinking mode off, against the cloud default model
- [ ] Frames of the open popover in both themes at a desktop width and the mobile drawer: `.scratch/frames/wait-dark.png`, `.scratch/frames/wait-light.png`, `.scratch/frames/wait-mobile.png`

For you: wait "until morning" in a real game and read whether the next narration opens on the passed night (status panel clock, then the next turn).
