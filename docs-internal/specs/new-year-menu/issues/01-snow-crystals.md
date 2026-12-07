# 01: Snow Crystals

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: High: the ticket has a `For you:` line (how the crystals look among the flakes), and it changes a frame loop whose leaks the gates do not show.

## What to build

A few large six-armed crystals fall among the snowflakes on the main menu, as in the in-game snow weather (N12). This ticket changes the shared snowfall, so the Christmas scene shows them now and the New Year scene gets them with no more work.

- **Shape:** the crystal is the one the in-game snow draws: six arms, each with two pairs of side branches. Its drawing function becomes shared. The in-game snow looks the same as before.
- **Count:** about 5 at the full flake count, fewer on a narrow screen, never fewer than 2.
- **Motion:** a crystal falls slower than a flake, sways, and turns.
- **Color:** the flake color, read each frame, so a theme or mode switch recolors them.
- **Still scene:** no crystals, as there are no flakes.
- **Seeded:** the crystals come from a seeded generator, so they look the same on every visit.

## Acceptance criteria

- [ ] The menu snowfall and the in-game snow call one crystal drawing function. A grep shows one definition.
- [ ] A unit test of the crystal count: the full count at the full flake count, fewer at the narrow-screen flake count, and at least 2.
- [ ] The existing snowfall render tests still pass: no frame request with the motion flag off, and nothing left behind at unmount.
- [ ] The in-game snow weather is unchanged: its existing tests pass, and a frame at `.scratch/frames/crystals-ingame.png` (dev router Weather Bar, snow) shows crystals as before.
- [ ] Frames at 1440×900 in dark and light mode on December 20: `.scratch/frames/crystals-dark.png`, `crystals-light.png`. Each shows at least one crystal. Take them with the Playwright clock, since the Browser pane runs no animation frames.
- [ ] One frame at the mobile preset: `.scratch/frames/crystals-mobile.png`.
- [ ] The Design System's Seasonal Overlay pattern names the crystals under Snow. A changelog fragment covers them under the Topic "Christmas Main Menu".

For you: watch the menu on a December date for 30 seconds. Judge the number and size of the crystals against the in-game snow.
