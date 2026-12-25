# 18: Check Before Render

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: no named risk. The change reorders existing checks in one script and updates docs; the script's own output shows the result.
Spec: `docs-internal/specs/trailer/spec.md` (Q72, Q73)

## What to build

`npm run render` finds a copy or layout problem in seconds, before it encodes anything. Today `marketing/trailer/scripts/render.mjs` encodes both cuts first and checks them after, so a reading-speed FAIL costs the whole render (ticket 13 lost 8.5 minutes to one).

- Run the copy, on-screen, dense, stack and camera checks for every requested cut first. They read `composition.props`, which exist before any encode.
- Run the loop check next. It compares two stills, so it needs no encode either.
- When any of these fails, print every FAIL line for every requested cut, then exit 1 without encoding.
- After the encode, run only what needs the file: size, frame rate, frame count, codec, length, bitrate and poster.
- `npm run check` keeps its output and its speed. It does not run the loop stills.

Update the docs this makes stale:

- `marketing/trailer/README.md`: the Render section describes the new order. Preview says that order, copy and new motion are reviewed in the studio before a full render (Q72). State that ticket sessions run `check` and `sheet`, and the spec session does the full render on main (Q73).
- Rename "Re-render after a release" to a refresh section. A refresh happens when new features warrant one (Q71), not after each release.
- Remove the typed cut lengths from the README and the totals from `storyboard.md`. Point to `npm run check`, which prints them. Keep the storyboard's frames per shot.

## Acceptance criteria

- [x] With a caption made too short to read, `npm run render` exits 1 with that FAIL line, and no encode starts. Record the time it took. (W16 made too long, 31.3 cps: exit 1 in 10 s, no encode line)
- [x] With one cut failing, the output still lists the check lines of both cuts. (same run: TrailerWide and TrailerTall blocks, plus both loop lines)
- [x] With the loop's first and last frames made different, the render stops before the encode. (`STAGE_PERIOD` 300: both loop lines FAIL, exit 1 in 14 s)
- [x] A clean run reaches the encode. Stop it there: a full render is not part of this ticket. (encode started at 7.2 s, then stopped)
- [x] The checks after the encode still run and still fail on a wrong file. Show it on a short frame range or an existing file in `out/`, not a full render. (tall MP4 copied over `TrailerWide.mp4`, encode skipped: FAIL on size, frames and bitrate, exit 1)
- [x] No typed cut length is left in the README or in the storyboard's totals. (grep of both files; Start columns also removed)

## Landed

`npm run check` printed the same output before and after the change.

**Not verified**

- None.

**For you**

- None.
