# 03: Countdown And Ball Drop

Status: ready-for-agent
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

- [ ] Countdown unit tests for the text and the drop: noon on December 31; 61 s, 60 s, 59.5 s, 1 s and 0.1 s before midnight; midnight; noon on January 1.
- [ ] Countdown unit tests for the show output: it is true on January 1 with no record and with last year's record; it is false with this year's record and at any time on December 31.
- [ ] A render test: across two countdown seconds that share the tens numeral, the tens numeral's bulb elements are the same nodes. Prove the guard bites with index-based keys.
- [ ] A render test with fake timers: with the clock forced to 65 s before midnight, the sign shows the old year, then seconds, then the new year at midnight, and the ball's drop value goes from 0 to 1.
- [ ] A render test: more than 60 s before midnight, and on January 1, no countdown interval is pending.
- [ ] A render test: after unmount during the countdown, no timer or listener remains. Prove the guard bites by removing one cleanup.
- [ ] A render test with reduced motion: no seconds show and no interval runs; the ball is at the top on December 31 and on the sign on January 1.
- [ ] The ball and its line are in the front layer and have `pointer-events: none`. In the live preview, a click at the ball's position reaches the tile under it.
- [ ] Frames at 1440×900 in dark mode with the dev router's forced time: `.scratch/frames/ball-rest.png` (noon), `ball-mid.png` (30 s before midnight), `ball-landed.png` (January 1). One in light mode: `ball-mid-light.png`. One at the mobile preset: `ball-mid-mobile.png`.
- [ ] The dev router entry documents the time of day. The Design System entry covers the countdown and the ball. The changelog fragment folds the countdown and the ball into the "New Year Main Menu" entry.

For you: force the clock to 65 s before midnight and watch to midnight. Judge the ball's speed and size, and whether the numerals hold steady.
