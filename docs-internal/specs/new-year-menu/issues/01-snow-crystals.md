# 01: Snow Crystals

Status: ready-for-human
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

- [x] The menu snowfall and the in-game snow call one crystal drawing function. A grep shows one definition. `grep "function crystalPath" src` gives only `src/lib/snowCrystal.ts`; the random shape `randomCrystal` is shared too.
- [x] A unit test of the crystal count: the full count at the full flake count, fewer at the narrow-screen flake count, and at least 2. `crystalCount` in `snowDepth.test.ts`: 1440 → 5, 900 → 4, 375 → 2, 0 → 2.
- [x] The existing snowfall render tests still pass: no frame request with the motion flag off, and nothing left behind at unmount. `Snow.test.tsx` 11/11; the recolor test now also checks the crystal stroke.
- [x] The in-game snow weather is unchanged: its existing tests pass, and a frame at `.scratch/frames/crystals-ingame.png` (dev router Weather Bar, snow) shows crystals as before. `weatherEffects.test.ts` 19/19, `WeatherBackground.test.tsx` green. Only the order of its `Math.random` draws changed.
- [x] Frames at 1440×900 in dark and light mode on December 20: `.scratch/frames/crystals-dark.png`, `crystals-light.png`. Each shows at least one crystal. Take them with the Playwright clock, since the Browser pane runs no animation frames. Playwright clock, 11 s of frames; dark shows 5, light shows 2 clearly.
- [x] One frame at the mobile preset: `.scratch/frames/crystals-mobile.png`. 375×812, two crystals.
- [x] The Design System's Seasonal Overlay pattern names the crystals under Snow. A changelog fragment covers them under the Topic "Christmas Main Menu". Crystals bullet and two file-map rows; fragment `docs-internal/changelog.d/new-year-menu-01.md`.

For you: watch the menu on a December date for 30 seconds. Judge the number and size of the crystals against the in-game snow.

## Landed

**Not verified**

- The "never fewer than 2" floor cannot bite at today's constants: the narrowest window already gives 32 flakes and so 2 crystals. The test pins 2 at width 0, but removing the floor would not turn it red.
- The motion itself (sway, turn, fall speed): still frames only.

**For you**

- For you: watch the menu on a December date for 30 seconds. Judge the number and size of the crystals against the in-game snow.
- In light mode the crystals are dark strokes 9–15 px wide and read faint against the page: `.scratch/new-year-menu-01/frames/crystals-light.png`.
- Frames: `.scratch/new-year-menu-01/frames/crystals-dark.png`, `crystals-mobile.png`, `crystals-ingame.png`.
