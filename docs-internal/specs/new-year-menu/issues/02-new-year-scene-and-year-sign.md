# 02: New Year Scene And Year Sign

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: High: the ticket has `For you:` lines (the sign's look and the gold in light mode), which no gate checks.

## What to build

On December 31 and January 1 the main menu shows the New Year scene: the winter base and a year sign that follows the date (N1, N2, N3, N10). The countdown, the ball and the show come in tickets 03 and 04.

- **Schedule:** December 31 and January 1 give the New Year season. December 1 to 30 give Christmas. The New Year result carries the year that starts at midnight and a flag for December 31; the shape is in the spec.
- **Winter base:** treeline with its glow, drifts, caps and snowfall, all at full depth. These parts become shared winter parts. The Christmas scene looks the same as before.
- **Not shown:** the feature tree with its lights and star, the garland and the presents.
- **Year sign:** numerals of gold bulbs on a dark board, on two posts, at the bottom center, in the back layer. Its size follows the shared scene scale. The numerals come from one 5×7 dot table.
- **Text by date:** the old year on December 31, the new year on January 1. This ticket adds no seconds and no timer.
- **Bulb identity:** each bulb's key and its place in the twinkle cycle come from its numeral cell and grid point. Ticket 03 depends on this.
- **Gold token:** a new fixed scene color with one value for dark mode and one for light mode.
- **Still scene:** with the motion flag off, the bulbs do not twinkle.
- **Setting:** the existing Seasonal Scenes setting turns this scene off. No new setting and no new setting copy.

## Acceptance criteria

- [ ] Season schedule unit tests: December 30 gives Christmas. December 31 gives New Year with the next year and the eve flag. January 1 gives New Year with the current year and no eve flag. January 2 gives no season. The old case that expected Christmas on December 31 is changed to match N1.
- [ ] Main menu render check: on December 31 the New Year scene is in the document and the sign's text is the old year; on January 1 it is the new year. The feature tree, garland and presents are not in the document on either day.
- [ ] Main menu render check: with the setting off nothing renders; with reduced motion no bulb has a twinkle animation; both layers keep `pointer-events: none`.
- [ ] The Christmas render tests still pass on December 1 to 30, and a frame at `.scratch/frames/christmas-dec25-dark.png` (1440×900) matches the look before this ticket.
- [ ] A unit test of the numeral table: each of the ten numerals has 7 rows of 5 points, and no two numerals are equal.
- [ ] No layout shift: in the live preview at 1440×900, the rectangles of the Settings button and the first world tile are equal on December 31, January 1 and January 2. Quote them.
- [ ] Frames at 1440×900 in dark and light mode: `.scratch/frames/newyear-dec31-dark.png`, `newyear-dec31-light.png`, `newyear-jan01-dark.png`, `newyear-jan01-light.png`.
- [ ] In light mode, report the contrast of the gold bulbs against the board and of the board against the page.
- [ ] One frame at the mobile preset: `.scratch/frames/newyear-mobile.png`. The sign covers no control.
- [ ] The Design System's Seasonal Overlay pattern covers the New Year scene, the year sign and the gold token. A changelog fragment adds the New Year scene under its own Topic, "New Year Main Menu".

For you: open the menu on December 31 and January 1 in your theme. Judge the sign's size and place, and whether it reads as a lit sign.
For you: do the same in light mode. Judge whether the gold bulbs are clear enough.
