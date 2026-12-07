# New Year Menu

Status: done
Status note: 2026-12-07. Tickets 01 to 04 done, last landing 88e8d3ab5. Review: two gaps fixed at the close (clock after sleep, show with no canvas), spec text corrected, 3 gaps deferred to the backlog. Gates green on 2026-12-07.
Spec session: new-year-menu — spec

## Problem Statement

The main menu wears a Christmas scene through December, and it stays the same from December 26 to December 31. Nothing marks New Year's Eve or New Year's Day. The falling snow is also plain dots, while the snow weather inside a game has detailed crystals.

## Solution

On December 31 and January 1 the main menu wears a New Year scene, on the same overlay as the Christmas scene and **on top of** the player's color theme.

- 🌲 The winter base stays at full depth: treeline, corner drifts, snow caps and falling snow. The decorated tree, the garland and the presents are gone.
- 💡 A sign of gold bulbs stands at the bottom center. It shows the old year through December 31.
- ⏱️ In the last 60 seconds of the year the sign shows the seconds that remain.
- 🔮 In the same 60 seconds a ball of lights comes down a line from the top of the window to the sign, in front of the menu.
- 🎆 At midnight the sign shows the new year, and fireworks and confetti play over the menu for 15 seconds.
- 🌅 A player who was not there at midnight sees the same show once, the first time the menu shows on January 1.
- ❄️ In both scenes, a few large six-armed crystals fall among the snowflakes, as in the in-game snow.

The existing Display setting turns the scene off. With reduced motion the scene holds still. The scene never takes a click and never moves or resizes anything on the menu.

## Rulings

Q1 to Q15 of the [Seasonal Menu spec](../seasonal-menu/spec.md) still apply (overlay on the theme, one setting, still scene, main menu only, no pointer events, no layout change). This spec changes Q9 and adds the rulings below.

| # | Ruling |
|---|---|
| N1 | The New Year scene shows on December 31 and January 1, by the device's local date, every year. The Christmas scene now ends on December 30. This changes Q9 of the Seasonal Menu spec |
| N2 | The base is the winter scene at full depth: treeline with its glow, drifts, caps and snowfall. The feature tree with its lights and star, the garland and the presents do not show |
| N3 | A **year sign** stands at the bottom center: numerals made of gold bulbs on a dark board, on two posts. It is behind the menu's controls, as the treeline is |
| N4 | The sign shows the old year on December 31. In the last 60 seconds it shows the seconds that remain as two numerals. From midnight it shows the new year |
| N5 | A numeral that does not change keeps its bulbs: they do not remount and their twinkle does not restart. The user saw the tens numeral flicker in the prototype and asked for this |
| N6 | A **ball** of lights hangs on a thin line from the top edge of the window, above the sign. It rests below the top bar until the last 60 seconds, comes down at an even speed through them, and lands on the sign at midnight. After it lands it stays there and glows more |
| N7 | The ball and its line paint in front of the menu and behind every dialog. Behind the menu the world tiles hide most of the drop |
| N8 | At midnight a **show** plays for about 15 seconds: fireworks and confetti, both in front of the menu. The bulbs twinkle fast while it plays |
| N9 | The show plays once per new year per device. The rule is one line: the scene shows, the date is January 1, and this year's show has not played. Midnight with the menu open is the same rule |
| N10 | The show uses gold, warm white, the theme's primary color, and four fixed colors (pink, blue, green, violet). The sign's numerals stay gold. Gold is a new fixed color with a lighter value for dark mode and a darker value for light mode |
| N11 | With reduced motion the scene is still. The sign shows the old year, then the new year from midnight, with no seconds. The ball rests at the top on December 31 and on the sign on January 1. No show plays, and none is recorded as played |
| N12 | The falling snow gains a few large six-armed crystals that fall slower and turn, drawn the same way as the crystals of the in-game snow weather. This applies to the Christmas scene and the New Year scene |
| N13 | Tests sit at three seams: the season schedule, one pure countdown function, and the main menu render check |

## User Stories

1. As a player, I want the menu to mark New Year's Eve, so that the last day of the year looks different from the days after Christmas.
2. As a player, I want the winter scene to stay, so that New Year reads as part of the same season.
3. As a player, I want the Christmas lights and presents gone on December 31, so that the menu does not look out of date.
4. As a player, I want a lit sign with the year, so that the scene has a focal point.
5. As a player, I want the sign to keep my color theme around it, so that the menu still looks like my menu.
6. As a player with the menu open before midnight, I want a countdown of the last 60 seconds, so that I can wait for the new year in the game.
7. As a player, I want the numerals that stay the same to hold steady, so that the countdown does not flicker.
8. As a player, I want a ball that comes down during the countdown, so that the last minute has one clear motion to watch.
9. As a player, I want to see the ball for the whole drop, so that the tiles do not hide it.
10. As a player, I want the sign to change to the new year at midnight, so that the moment is clear.
11. As a player, I want fireworks and confetti at midnight, so that the new year feels like an event.
12. As a player, I want the show in more than one color, so that it reads as a celebration.
13. As a player who was asleep at midnight, I want the show the first time I open the game on January 1, so that I do not miss it.
14. As a player, I want the show only once, so that it does not repeat each time I come back to the menu.
15. As a player, I want the show to end after a short time, so that it never keeps me from my worlds.
16. As a player, I want every button and tile to work during the show and the ball drop, so that the scene never costs me a click.
17. As a player, I want nothing on the menu to move or resize, so that my clicks land where I expect.
18. As a player in a game or the editor at midnight, I want the show when I come back to the menu on January 1, so that I still get it.
19. As a player with a dialog open, I want the dialog in front of the ball, the fireworks and the confetti, so that I can read it.
20. As a player who turned seasonal scenes off, I want no New Year scene, so that my choice holds for every season.
21. As a player with reduced motion on, I want a still sign with the correct year, so that I get the look with no movement.
22. As a player on a light theme, I want the sign, the ball and the show to stay visible, so that the scene works in my mode.
23. As a player on Android, I want the sign and the ball to fit a narrow screen, so that they do not cover the menu.
24. As a player on a slow device, I want the show to cost little and to stop when it ends, so that the menu stays responsive.
25. As a player, I want the scene gone on January 2, so that the menu goes back to normal.
26. As a player, I want detailed snowflakes among the falling snow, so that the menu's snow looks as good as the snow in a game.
27. As a player in December, I want the same detailed snowflakes in the Christmas scene, so that both scenes match.
28. As a developer, I want to force a date and a time of day in the dev router, so that I can check the countdown, midnight and January 1 on any day.
29. As a developer, I want the countdown rule in one pure function, so that a test covers every edge with no clock mocking in components.
30. As a developer, I want the show to be a function of the seconds since its start, so that a still frame of any moment is reproducible.
31. As a developer, I want New Year to add one window and one scene to the overlay, so that the next season costs the same.

## Implementation Decisions

**Season schedule**

- The schedule's result becomes a union with a second season. The New Year member carries the year that starts at midnight and a flag for December 31. Shape from the prototype:

  ```ts
  { season: 'newYear'; year: number; eve: boolean }
  ```

- December 31 gives New Year with the next year and `eve: true`. January 1 gives New Year with the current year and `eve: false`. December 1 to 30 give Christmas as before. The schedule stays the only place that knows dates.

**Clock**

- The overlay reads the date when the window comes back into view. That is not enough for midnight. While the New Year scene shows on December 31, the scene also wakes for the last minute and at midnight, so a menu left open changes on time.
- The scene ticks only in the last 60 seconds. Before that, on December 31, the clock reads the time again once a minute, so a computer that slept through midnight shows the new year and the show within a minute of waking (user ruling at the close). On January 1 no timer runs.
- A show whose canvases get no drawing context ends at once, so the bulbs go back to the usual twinkle (fixed at the close).
- The dev router's date value also accepts a time of day. The scene's clock then starts at that moment and runs on. Without a time the forced day starts at noon.

**Countdown (one pure function)**

- Input: the local time, and the year whose show this device last played. Output: the sign's text, the ball's drop from 0 to 1, and whether the show must start.
- More than 60 seconds before midnight on December 31: old year, drop 0. In the last 60 seconds: the seconds that remain, rounded up, as two numerals, and a drop that rises evenly to 1. On January 1: new year, drop 1.
- The show must start when the date is January 1 and the recorded year is not this year.

**Show record**

- The device keeps the year of the last show it played in local storage, under its own key. It is not a setting and is not part of any export.
- The record is written when the show starts, so a show cut short by a screen change does not play twice.
- With reduced motion nothing is written. A player who turns motion on later on January 1 still gets the show.

**Scene**

- **Board color (ruling for ticket 02).** The sign's board is dark in light mode and in dark mode (N3). It gets its own scene token, derived from theme tokens: the scene shade in dark mode, and a near-opaque mix that is mostly the foreground color in light mode. It is not the pale fir shade.
- **Gold on the board (ruling for ticket 02).** Bulbs on the board use the bright gold in both modes, because the board is dark in both. The mode-specific gold of N10 is for things drawn on the page: the confetti and the fireworks. Start values come from the prototype: `#f7c04a` bright, `#b9770a` for a light page. The ticket reports the contrast, and the user judges light mode from the frames.
- **Sign text (ruling for ticket 02).** The sign takes its text as a prop, so ticket 03 feeds it the countdown text.
- **Mobile sign (user ruling, commit `912ae12a9`).** On a narrow window the copyright sits at the footer's bottom edge and the board centers in the footer above it, below the bottom tab bar.
- **Mobile ball (user ruling for ticket 03).** On a narrow window the ball lands on the sign as on desktop. The ball and its line paint over the bottom tab bar in the last seconds, and taps still reach the tabs.
- **Countdown details (ruling for ticket 03).** The dev router takes `date=YYYY-MM-DDTHH:MM:SS`, local time, seconds optional. The seconds keep a leading zero. Exactly 60 s before midnight shows 60 with the ball at the top. The line runs from the window's top edge to the ball and grows as the ball comes down. It does not reach the sign before the ball does, so nothing crosses the menu or the mobile tab bar for the rest of the day. The prototype drew the line to the sign at all times.
- The New Year scene reuses the treeline, the drifts, the caps and the snowfall at full depth. These parts move out of the Christmas scene into shared winter parts, with no change to how Christmas looks.
- The year sign draws in the back layer. Its size follows the shared scene scale. Its numerals come from one 5×7 dot table for the ten numerals.
- Each bulb has a fixed identity from its numeral cell and grid point, and its place in the twinkle cycle comes from the same values (N5).
- The ball and its line draw in the front layer, under the snowfall canvas. The ball's position comes from the countdown's drop.
- The center of the bottom edge has no drift. The sign's posts stand on the window's bottom edge between the firs.

**Show**

- Fireworks and confetti each draw on one canvas in the front layer. Each is a pure function of the seconds since the start, from seeded lists of bursts and pieces, so any frame is reproducible.
- A frame loop runs only while the show plays. It stops and clears the canvases at the end, when the menu is hidden, when the document is hidden, and at unmount.
- A narrow window gets fewer confetti pieces.
- The canvases read their colors from the scene's tokens on each frame, so a theme or mode switch during the show recolors it.
- **Show details (ruling for ticket 04).** A show that stops because the menu or the document is hidden does not resume. The four fixed colors are scene tokens with one value each for both modes; the build reports their light-mode contrast for the user to judge. With a forced dev date, the record lives in memory for that page load and never in local storage, so each dev load replays and the real record stays as it is.
- **Show numbers (rulings for ticket 04).** The show is 15 s: 10 bursts from about 1 s to 14 s, and 170 confetti pieces (35% on a narrow window) that start across the first 9 s and fade in the last 1.5 s. The prototype's 6 s start left the last 3 s empty. The bulbs twinkle on a 0.7 s cycle during the show.
- **Show record across tabs (found in the build).** The record is written only while the document shows, and it is read again when a hidden tab shows, so a second tab does not replay the show.
- **Dev route (added in the build).** `showAt=<seconds>` paints one still frame of the show. The ticket frames use it.

**Known limits (found in the build, accepted)**

- A menu left open from December 30 into December 31, or from January 1 into January 2, changes scene only when the window is next hidden and shown. The clock wakes only while the New Year scene shows on December 31.
- On a narrow window the ball has a 12 px minimum size, because the scene scale gives 8 px and the lights do not show at that size.
- The bulb identity test cannot fail with index-based keys, because the bulbs list cell by cell. Ticket 03 proved the guard with a key that holds the text and with a twinkle place counted from the list's end.
- The crystal floor of 2 cannot fail a test at today's constants: the narrowest window already gives 2 crystals.
- In the no-layout-shift read on January 1, the first tile moves once when the contest banner loads. The show runs on both sides of that move.

**Snow crystals**

- The crystal shape is the one the in-game snow uses. Its drawing function becomes shared, with no change to the in-game snow.
- The menu's snowfall adds about 5 crystals at full width and fewer on a narrow screen, never fewer than 2. They use the flake color.

**Docs and copy**

- The Design System's Seasonal Overlay pattern gains the New Year scene, the gold token, the show colors and the crystals.
- The changelog gets one "New Year Main Menu" group with three entries (the sign, the countdown and ball, the show) and one line for the snow crystals. No new setting and no new setting copy: the existing Seasonal Scenes setting covers this scene.

**Export shape:** no change. No world file, save file or settings file gains a field.

## Testing Decisions

A good test here checks what a player or a caller can observe: which season a date gives, what the sign says at a given time, and whether the scene is on the menu. It never checks canvas pixels or particle positions.

- **Season schedule** (unit): December 30 gives Christmas. December 31 gives New Year with the next year and the eve flag. January 1 gives New Year with the current year and no eve flag. January 2 gives no season. The existing case that expects Christmas on December 31 changes to match N1.
- **Countdown function** (unit): noon on December 31; 61 seconds, 60 seconds, 59.5 seconds, 1 second and 0.1 seconds before midnight; midnight; noon on January 1. For each: the sign text and the drop. The show starts on January 1 with no record and with last year's record, and does not start with this year's record or on December 31. Prior art: the season schedule suite and the drift shape suite.
- **Main menu render check**: on December 31 the New Year scene is in the document with the old year on the sign, and the feature tree, garland and presents are not. On January 1 the sign shows the new year. With the setting off, nothing renders. With reduced motion, the still scene renders, no show canvas has a frame request, and no record is written. The layers keep `pointer-events: none`. Prior art: the Seasonal Menu render tests.
- **Bulb identity** (render): across two countdown seconds that share the tens numeral, the tens numeral's bulb elements are the same nodes. Prove the guard bites with index-based keys.
- **Cleanup** (render): after unmount during the countdown and during the show, no timer, listener or frame request remains. Prove each guard bites by removing one cleanup.
- **No layout shift**: read the rectangles of the Settings button and the first world tile in the live preview at 1440×900, on December 31, on January 1 during the show, and on January 2.
- **Motion** is outside the gates: the ball drop, the fireworks, the confetti and the turning crystals. Still frames come from the show's time function and the forced clock.

## Out of Scope

- Any other season.
- Sound.
- A time zone other than the device's local time, and a shared server countdown.
- A separate setting for the show or the ball.
- A show replay button.
- Changes to the in-game snow weather.
- The Christmas scene, apart from its end date and the snow crystals.

## Further Notes

- **Prototype:** branch `prototype/new-year-menu`, commit `89c903f61`, local only. Worktree `.claude/worktrees/prototype-new-year-menu`, launch entry `proto-new-year-menu` on port 5262. Open `http://localhost:5262/?variant=C#dev?view=mainMenu&date=2026-12-31`, then set **Ball: over menu** in the bar.
- **Question it settled:** what the New Year sign, the countdown and the midnight show look like. Round 1 compared three signs (bulbs at the center, neon in the left corner, a marquee board in the right corner); the bulb sign won. Round 2 compared three ball drops on that sign (a short mast, a tall mast beside it, a line from the top); the line from the top won, in front of the menu.
- **Found in the prototype:** behind the menu, the world tiles hide almost every firework burst and most of a tall ball drop. That is why the show and the ball are in the front layer.
- **Checked in the prototype:** dark graphite at 1440×900: each sign, the countdown text, the change at midnight, still frames of the show, the crystals, and that the tens numeral keeps its bulbs.
- **Not checked:** light mode, a narrow screen, the motion itself, and the cost on a slow device. The build must check these.
- **For the build to settle with the user:** the exact gold values in light mode, and whether the four fixed colors read well on each theme.
- The prototype is throwaway code. Rewrite it; do not promote it.
