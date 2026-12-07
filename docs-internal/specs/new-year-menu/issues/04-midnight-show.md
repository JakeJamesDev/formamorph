# 04: Midnight Show

Status: ready-for-agent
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

- [ ] A render test: on January 1 with no record, both show canvases mount, a frame request is pending, and the record holds this year.
- [ ] A render test: on January 1 with this year's record, no frame request is pending. On December 31, none is pending.
- [ ] A render test with fake timers: with the clock forced to 5 s before midnight, the show starts at midnight.
- [ ] A render test: after the show's length, no frame request is pending. After unmount during the show, none is pending. Prove each guard bites by removing one cleanup.
- [ ] A render test with reduced motion: no frame request is pending and the record is not written.
- [ ] Unit tests of the two time functions with a recording canvas context: nothing draws before 0 s or after the show's length; something draws at 5 s; two calls with the same time give the same draw calls.
- [ ] Both canvases have `pointer-events: none` and are under every dialog. A DOM read in the live preview.
- [ ] Frames at 1440×900 of the show at 3 s, 7 s and 12 s in dark mode, from the time functions: `.scratch/frames/show-03-dark.png`, `show-07-dark.png`, `show-12-dark.png`. One at 7 s in light mode: `show-07-light.png`. One at the mobile preset: `show-07-mobile.png`.
- [ ] In light mode, report the contrast of each of the seven show colors against the page.
- [ ] The Design System entry covers the show, its colors and the once-per-year rule. The changelog fragment folds the show into the "New Year Main Menu" entry.

For you: force the clock to 10 s before midnight and watch the show. Judge its length, the number of bursts, and the amount of confetti.
For you: watch it in your theme and in light mode. Judge whether the four fixed colors fit.
For you: open the menu on a slow device or with other work running during the show, and say if the menu still feels responsive.
