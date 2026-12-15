# 02: Wait Forward from the Clock

Status: ready-for-human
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

- [x] The clock label opens the popover by click and by keyboard, and is disabled on a past page and while a turn runs (`ClockWait.test.tsx` "opens from the clock by click and by keyboard", "stays shut while locked"; `GamePanels.clockWait.test.tsx` "is locked on a past page / while a turn runs / while a panel action runs"; also locked before the opening turn lands, spec-session ruling, `GameViewer.clockWait.test.tsx`)
- [x] Two +1h clicks preview +2h; "until morning" twice previews two mornings ahead; Reset clears the draft (`ClockWait.test.tsx` "stacks steps…", "waits "until" the next start…", "resets the draft…"; `gameClock.test.ts` "clock edit targets")
- [x] Cancel and Escape change nothing; a reopen starts from the current time (`ClockWait.test.tsx` "discards the draft on Cancel and on Escape…")
- [x] Waiting past an Effect's end time ends it, and no Each Turn script runs (`turnLanding.clockEdit.test.ts` "ends an Effect whose end time the wait passes…"; `GameViewer.actionList.test.tsx` "ends a timed Effect with a wait past it…")
- [x] Waiting ticks regen and starvation for the span (`turnLanding.clockEdit.test.ts` "passes the waited span with regen and starvation…"; `GameViewer.clockWait.test.tsx` checks Rest regen per hour)
- [x] Waiting into night turns bright sun clear; a daypart flip fires a trait's switch script (`turnLanding.clockEdit.test.ts` "applies the nightfall rule…"; `GameViewer.clockWait.test.tsx` Nocturne's switch script marks the flip)
- [x] Characters with Routines stand where the new minute places them (`turnLanding.clockEdit.test.ts` "places every character for the new minute", "reads the world at the new story minute")
- [x] The landing's recording-port test shows every named skip uncalled, the turn snapshot included (`turnLanding.clockEdit.test.ts` "makes no call for any named skip": 30 port steps, `armSnapshot` included)
- [x] Two confirms make one clock entry; Undo restores the old clock and the landed stats and Effects (`actionList.test.ts` "merges back-to-back edits…"; `GameViewer.clockWait.test.tsx` and `GameViewer.actionList.test.tsx` Undo)
- [x] A saved game with a clock entry loads with the entry; a malformed clock entry is rejected without dropping the rest of the list. Per spec ruling 8: in a sent list the malformed entry drops alone; in the live list it drops the whole live list (Q49). (`saveCodec.test.ts` "a clock edit on the Action List of a save"; `actionList.test.ts` "reads a saved clock entry back…")
- [x] The next turn's stored offset equals the waited span, and its log time includes it (`GameViewer.clockWait.test.tsx` "tells the next narration, and the next turn stores the span…"; `computeTurnCommit.test.ts`)
- [x] Probe numbers for the told line, with thinking mode off, against the cloud default model (run `action-list/2026-12-15T13-07-24-782Z`, 10 runs per arm, one batch: shipped "{span} passed" wait-only 10/10, wait-typed 9/10; controls 0/10 and 0/10; the earlier "Let {span} pass" 6/10 and 8/10. Wording search: `action-list/2026-12-15T13-02-10-378Z`)
- [x] Frames of the open popover in both themes at a desktop width and the mobile drawer: `.scratch/frames/wait-dark.png`, `.scratch/frames/wait-light.png`, `.scratch/frames/wait-mobile.png`

## Landed

**Not verified**

- The probe sends the told line without the in-app Time chip, so it is a harder test than play.
- Placement: the engine holds a character in the player's own scene, as on a live turn. The test waits with the player in another room.
- A stat re-roll after a wait recomputes from the turn's start (spec ruling 5, until ticket 04).
- Locales other than English have no strings for the popover yet.

**For you**

- Wait "until morning" in a real game and read whether the next narration opens on the passed night (status panel clock, then the next turn).
- `.scratch/clock-edit-02/frames/wait-dark.png`
- `.scratch/clock-edit-02/frames/wait-light.png`
- `.scratch/clock-edit-02/frames/wait-mobile.png`
