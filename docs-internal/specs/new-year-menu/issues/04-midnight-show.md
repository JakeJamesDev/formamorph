# 04: Midnight Show

Status: ready-for-human
Blocked by: 03
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: High: the ticket has `For you:` lines (how the show looks and whether the colors fit each theme), and it runs a frame loop whose leaks the gates do not show.

## What to build

At midnight, or the first time the menu shows on January 1, fireworks and confetti play over the menu for about 15 seconds, once per new year per device (N8, N9, N10, N11).

- **Trigger:** the show output of ticket 03's countdown function. The scene shows, the date is January 1, and this year's show has not played.
- **Record:** the device keeps the year of the last show in local storage, under its own key. It is written when the show starts. It is not a setting and not part of any export.
- **Fireworks and confetti:** one canvas each, in the front layer. Each is a pure function of the seconds since the start, from seeded lists, so any frame is reproducible. A narrow window gets fewer confetti pieces.
- **Colors:** gold, warm white, the theme's primary color, and four fixed colors (pink, blue, green, violet), read from the scene's tokens each frame. The sign's numerals stay gold.
- **Bulbs:** the sign's and the ball's lights twinkle fast while the show plays.
- **Frame loop:** it runs only while the show plays. It stops and clears both canvases at the end, when the menu is hidden, when the document is hidden, and at unmount.
- **A screen over the menu at midnight:** the show plays when the menu shows again on January 1.
- **Still scene:** no show plays and no record is written.

## Acceptance criteria

- [x] A render test: on January 1 with no record, both show canvases mount, a frame request is pending, and the record holds this year. `SeasonalOverlay.show.test.tsx` "plays on January 1 with no record".
- [x] A render test: on January 1 with this year's record, no frame request is pending. On December 31, none is pending. Same suite, "does not play on January 1 with this year's record" and "does not play on December 31".
- [x] A render test with fake timers: with the clock forced to 5 s before midnight, the show starts at midnight. Same suite, "starts at midnight with the menu open".
- [x] A render test: after the show's length, no frame request is pending. After unmount during the show, none is pending. Prove each guard bites by removing one cleanup. Same suite; six mutations each went red: no cancel in stop (3 red), no end at the length (2), listener kept at unmount (1), hidden document not ending (1), covered menu keeping the start (1), no record write (5). Review fold-in: a tab that shows after another tab played the show reads the record again and does not play; removing that read turns its test red.
- [x] A render test with reduced motion: no frame request is pending and the record is not written. Same suite, "with reduced motion plays nothing and writes no record".
- [x] Unit tests of the two time functions with a recording canvas context: nothing draws before 0 s or after the show's length; something draws at 5 s; two calls with the same time give the same draw calls. `showFrames.test.ts`.
- [x] Both canvases have `pointer-events: none` and are under every dialog. A DOM read in the live preview: both canvases `pointer-events: none` in the front layer (z-30, `pointer-events: none`); the Settings dialog and its overlay sit at z-50, and a point inside the dialog hits the dialog's own content. Layout at 1440×900 on January 1, sampled every 0.5 s through the live show: the Settings button and the first world tile keep their rectangles when the show starts and ends (the tile moves once, when the contest banner loads, with the show running on both sides).
- [x] Frames at 1440×900 of the show at 3 s, 7 s and 12 s in dark mode, from the time functions: `.scratch/frames/show-03-dark.png`, `show-07-dark.png`, `show-12-dark.png`. One at 7 s in light mode: `show-07-light.png`. One at the mobile preset: `show-07-mobile.png`. Through the new dev route `showAt=<seconds>`; the pane captures the 1440×900 viewport at 800×500.
- [x] In light mode, report the contrast of each of the seven show colors against the page. Graphite light, page `rgb(246, 247, 248)`: see For you.
- [x] The Design System entry covers the show, its colors and the once-per-year rule. The changelog fragment folds the show into the "New Year Main Menu" entry.

## Landed

**Not verified**

- The motion itself and its cost on a slow device: outside the gates, for you below.

**For you**

- For you: force the clock to 10 s before midnight and watch the show. Judge its length, the number of bursts, and the amount of confetti.
- For you: watch it in your theme and in light mode. Judge whether the four fixed colors fit.
- For you: open the menu on a slow device or with other work running during the show, and say if the menu still feels responsive.
- The show's numbers (spec session accepted them, you judge): 15 s; 10 bursts of 46 sparks from about 1 s to 14 s; 170 confetti pieces, a narrow window gets its share down to 35%; pieces start falling across the first 9 s (spec ruling, so confetti still falls during the 1.5 s fade at the end), which makes the fall at any one moment thinner than the prototype's 6 s spread; bulbs twinkle on a 0.7 s cycle during the show. Watch `#dev?view=mainMenu&date=2026-12-31T23:59:50`.
- The last burst fades by about 14 s; the last second is confetti only. Compare `.scratch/new-year-menu-04/frames/show-07-dark.png` with `.scratch/new-year-menu-04/frames/show-12-dark.png`.
- Spark streaks are short once a burst opens, and they read faintly over bright world tiles: `.scratch/new-year-menu-04/frames/show-03-dark.png`.
- Light-mode contrast against the page (graphite, `rgb(246, 247, 248)`): gold `#b9770a` 3.43:1, warm white `#ffd98a` 1.26:1, primary 13.09:1, pink `#ff6b9d` 2.50:1, blue `#5cc8ff` 1.75:1, green `#7be0a4` 1.50:1, violet `#b592ff` 2.30:1. Warm white, green and blue are faint on a light page: `.scratch/new-year-menu-04/frames/show-07-light.png`.
- Mobile at 7 s: `.scratch/new-year-menu-04/frames/show-07-mobile.png`.
