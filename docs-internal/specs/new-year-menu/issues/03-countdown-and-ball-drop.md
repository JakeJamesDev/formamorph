# 03: Countdown And Ball Drop

Status: ready-for-human
Blocked by: 02
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: High: the ticket has a `For you:` line (how the ball drop and the countdown feel), and it adds timers whose leaks the gates do not show.

## What to build

In the last 60 seconds of December 31 the sign counts the seconds, and a ball of lights comes down a line from the top of the window to the sign (N4, N5, N6, N7, N11).

- **Countdown function:** one pure function. Input: the local time, and the year whose show this device last played. Output: the sign's text, the ball's drop from 0 to 1, and whether the show must start. This ticket owns the whole function; ticket 04 only reads the show output. The rules are in the spec under "Countdown".
- **Clock:** while the New Year scene shows on December 31, the scene wakes for the last minute and at midnight, so a menu left open changes on time. It ticks only in the last 60 seconds. No countdown timer runs for the rest of both days.
- **Sign:** the seconds that remain, as two numerals in the center of the board. At midnight, the new year.
- **Steady numerals:** a numeral that does not change keeps its bulb elements and their place in the twinkle cycle.
- **Ball:** a dark sphere covered in small lights in gold, warm white and the theme's primary color, on a thin line from the top edge of the window. It draws in the front layer, under the snowfall. It rests below the top bar until the last 60 seconds, comes down at an even speed, and lands on the sign at midnight. After it lands it stays there with a larger glow.
- **Still scene:** no seconds on the sign and no tick. The ball rests at the top on December 31 and on the sign on January 1.
- **Dev router:** the forced date also accepts a time of day. The scene's clock starts at that moment and runs on. With no time, the forced day starts at noon.
- **Lifecycle:** every timer stops when the menu is hidden, when the document is hidden, and at unmount.

## Acceptance criteria

- [x] Countdown unit tests for the text and the drop: noon on December 31; 61 s, 60 s, 59.5 s, 1 s and 0.1 s before midnight; midnight; noon on January 1. — `newYearCountdown.test.ts`, "countdown: the sign and the ball"; six mutations each turn a test red.
- [x] Countdown unit tests for the show output: it is true on January 1 with no record and with last year's record; it is false with this year's record and at any time on December 31. — `newYearCountdown.test.ts`, "countdown: the show".
- [x] A render test: across two countdown seconds that share the tens numeral, the tens numeral's bulb elements are the same nodes. Prove the guard bites with index-based keys. — `SeasonalOverlay.clock.test.tsx`, "keeps the tens numeral's bulb elements…" (59 → 58, same nodes, same twinkle delay). Index-based keys do **not** turn it red: bulbs list cell by cell, so the tens bulbs keep indices 0…n either way. A key with the text in it (the prototype's flicker) and a twinkle place counted from the list's end each turn it red.
- [x] A render test with fake timers: with the clock forced to 65 s before midnight, the sign shows the old year, then seconds, then the new year at midnight, and the ball's drop value goes from 0 to 1. — "shows the old year, then the seconds, then the new year…": 2026 → 60 … 01 → 2027, drop strictly rising 0 → 1.
- [x] A render test: more than 60 s before midnight, and on January 1, no countdown interval is pending. — "runs no countdown interval at noon on December 31…" (one wake timeout only), "runs no timer at all on January 1".
- [x] A render test: after unmount during the countdown, no timer or listener remains. Prove the guard bites by removing one cleanup. — "leaves no timer or listener after unmount…"; removing `stop()` or the listener removal each turns it red.
- [x] A render test with reduced motion: no seconds show and no interval runs; the ball is at the top on December 31 and on the sign on January 1. — three reduced-motion tests in `SeasonalOverlay.clock.test.tsx`, plus `stillCountdown` unit tests.
- [x] The ball and its line are in the front layer and have `pointer-events: none`. In the live preview, a click at the ball's position reaches the tile under it. — "draws the ball and its line in the front layer…"; live at 1100×900, a real click at the ball's center (550, 629) reached tile "Cap Test 8". At 1440×900 the ball's path runs down the grid gap between two tile columns. Mobile (user ruling): a real tap at the landed ball (188, 734) reached the Dictionaries tab.
- [x] Frames at 1440×900 in dark mode with the dev router's forced time: `.scratch/frames/ball-rest.png` (noon), `ball-mid.png` (30 s before midnight), `ball-landed.png` (January 1). One in light mode: `ball-mid-light.png`. One at the mobile preset: `ball-mid-mobile.png`. — Playwright from `date=2026-12-31T23:59:10`, shot when the sign read 30 (drop 0.506).
- [x] The dev router entry documents the time of day. The Design System entry covers the countdown and the ball. The changelog fragment folds the countdown and the ball into the "New Year Main Menu" entry. — `devRoutes.ts`, `devRouter.ts`, Design System "Seasonal Overlay" (clock, countdown, ball, still scene, state reference), fragment with Topic "New Year Main Menu".

For you: force the clock to 65 s before midnight and watch to midnight. Judge the ball's speed and size, and whether the numerals hold steady.

## Landed

**Not verified**
- None. The ticket's "index-based keys" mutation cannot turn the bulb test red (see its criterion); the guard was proved with two other mutations.

**For you**
- For you: force the clock to 65 s before midnight and watch to midnight. Judge the ball's speed and size, and whether the numerals hold steady. (`#dev?view=mainMenu&date=2026-12-31T23:58:55`; frames `.scratch/new-year-menu-03/frames/ball-rest.png`, `ball-mid.png`, `ball-landed.png`)
- The line hangs from the top edge across the top bar and the tiles all day, and ends at the ball. Judge it over the New World button and the tiles. (`.scratch/new-year-menu-03/frames/ball-mid.png`)
- On mobile the ball has a 12 px floor (24 px × scene scale would be 8 px, with lights too small to show), and on January 1 it sits over the tab bar's bottom edge all day. Judge the size and the overlap. (`.scratch/new-year-menu-03/frames/ball-mid-mobile.png`)
- Light mode: the ball and line use the dark board color. (`.scratch/new-year-menu-03/frames/ball-mid-light.png`)
- Not covered by the spec: a menu left open across midnight from December 30, or from January 1 into January 2, changes scene only when the window is next hidden and shown, as before this ticket.
