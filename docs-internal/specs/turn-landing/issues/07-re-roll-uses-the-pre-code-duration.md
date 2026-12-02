# 07: Re-Roll Uses The Pre-Code Duration

Status: ready-for-human
Blocked by: 02
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

## What to build

When an After the AI script advanced the clock in a turn, a stat re-roll charges stat code and regen the same hours, in the same order, as the turn did (Q12).

Today the live turn runs stat code with the turn's hours from before the script's clock write, then ticks the extra hours after the code. The re-roll runs code with the final, longer hours and ticks all regen before the code.

- **Save shape (Q17, Q20).** The saved turn gains one optional number: the turn's hours before After the AI clock writes. The live landing stores it. It is absent when it equals the stored hours.
- The stat re-roll runs stat code with the pre-code hours, ticks regen for those hours before the wait, and ticks the extra hours after the code. It still never advances the clock.
- **Effect times (Q23).** With the pre-code hours known, the re-roll applies Effects at the turn's first end from the start of the landing and retimes the copies to the final end, as the live mode does. This closes the Effects spec's R32 gap: a re-applied Effect whose old copy ends between the first and the final end is refreshed in both modes. Before-box applications still start at the turn's start.
- A turn saved without the field re-rolls as it does today.
- Remove this named mode difference from the module.

## Acceptance criteria

- [x] An interface test lands a commit in both modes where an After the AI script adds clock time; both modes pass the same hours to stat code and tick regen in the same two steps. It fails on the code before this ticket. (`turnLanding.test.ts` "charges a re-roll of a turn whose script added time…"; `GameViewer.eachTurn.test.tsx` "ticks regen before and after the script…"; red with the field ignored.)
- [x] A script that shortens the turn is covered: no extra regen tick in either mode. (`turnLanding.test.ts` "ticks no extra regen in either mode…".)
- [x] A turn whose After the AI script advances the clock and re-applies an Effect, with the old copy ending between the first and the final end: copies, start times, end times and log lines match between the turn and its re-roll. It fails on the code before this ticket. (`GameViewer.eachTurn.test.tsx` "matches the live turn when After the AI advances the clock past the end of the … copy", for Refresh, Stack and Extend; red with the field ignored.)
- [x] The Effects spec's note on the R32 gap says it is closed. (R32 and the known re-roll gaps line.)
- [x] The re-roll makes no clock-advance port call. (`turnLanding.test.ts`: no `passTime` or `moveClock` in the re-roll.)
- [x] The stored turn carries the field only when the script changed the turn's hours. (`turnLanding.test.ts` "stores the pre-code hours only when…".)
- [x] A stored turn without the field re-rolls with the stored hours and no error. (`turnLanding.test.ts` "re-rolls a turn stored without the pre-code hours…".)
- [x] The parity test from 02 no longer lists this difference. (`ONLY_IN_ONE_MODE`; the extra tick joins the permanent clock-advance entry.)
- [x] Changelog fragment written, under Fixed. (`changelog.d/turn-landing-07.md`, folded by prepare.)
- [x] The Landed section states the save-shape change: field name, meaning, when absent. (below.)

For you: in a world whose After the AI script advances the clock, play a turn, note the stat changes from regen, re-roll the stats, and check regen matches.

## Landed

**Save shape**

- `AITurnResult.timeDeltaBeforeCode?: number`: the hours the After the AI stat code ran with, after On Call clock writes and before During AI Output and After the AI clock writes. Absent when it equals `timeDelta`'s hours; absent reads as `timeDelta`. Additive: saves change, worlds do not.

**Findings**

- The re-roll's landing input carried no world Effects, so the retime would have moved an Extend's end. It now carries them.
- Q29: the choices re-roll reads the pre-code hours too (`GameViewer.choicesWrite.test.tsx`). Its review found that it also read Effects at the turn's final end, in the before box as well. It now uses the turn's start, then the first end.
- The module names one more permanent skip, `codeHours`: the re-roll keeps the turn's saved final hours. For ticket 09: when it turns on `codeWrites`, only `turnHours` and `clock` are held; `turn.timeDelta`, the Effect step and the weather would still read the replayed minutes.
- The re-roll's first end can differ from the live one in the last float digit, because the start is worked out from the clock.

**Not verified**

- Nothing in the live game was played.

**For you**

- In a world whose After the AI script advances the clock, play a turn, note the stat changes from regen, re-roll the stats, and check regen matches.
