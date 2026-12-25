# 19: Repair Capture

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: no named risk. Every failure reproduces with one command, and the capture run itself shows whether it is fixed.
Spec: `docs-internal/specs/trailer/spec.md` (Q71, Q74)

## What to build

Every active shot captures against today's app again. The app moved on after 2026-11-01 and `npm run capture:diff` now fails on most shots. A run on 2026-12-23 with the first two causes bypassed gave 14 shots that capture and 3 that fail.

1. **The router wait.** `marketing/trailer/scripts/capture.mjs` waits for `'__fmDev' in window`. `registerDevHook` creates that object before `installDevRouter` adds `goto`, so the shot fails some of the time. Wait for `goto` itself.
2. **The scene check.** `prepareGame` in `scripts/lib/demoGame.mjs` reads `entity.locations`, which entities no longer have. Where an entity can be now comes from its routines. `scripts/captureSiteShots.mjs` uses the same helper for the landing page, so this repairs its game and hero scenes too.
3. **`stats-clip`.** The layout check runs while the choices are still appearing, and reports a choice as missing.
4. **`blueprints`.** The wait for "Emberwatch" matches a hidden library tile first and times out.
5. **`engine`.** The app shows its crash screen under the fake desktop bridge (`desktopEngine` in `captureSetups.mjs`). A missing bridge method is the likely cause, not yet confirmed. Read the crash text first.

Add a guard to the root test suite, so the next world format change fails a test instead of a capture. It checks that each scene the capture scripts use still loads against its bundled world: the trailer's demo scene and the landing page's game and hero scenes. It calls the code `prepareGame` runs, and does not copy it.

**Out of scope:** new captures. Do not commit any PNG or MP4 in `public/shots/`. All 14 working shots look different from the November files, so their crops and `subject` regions need review in the next refresh. The e2e suite has the same `'__fmDev' in window` wait; leave it.

Do not edit the README's Render or refresh sections; ticket 18 owns them. Update "Capture UI frames" if a step there changed.

## Acceptance criteria

- [x] `npm run capture:diff` over all 17 active shots reports no `FAILED` line. `CHANGED` is expected. Record the time. Verified: 17 `CHANGED`, 744 s.
- [x] `library`, `profile`, `community` and `contest` capture in three runs out of three. They failed every time before the wait was fixed. Verified: 3 runs of 3.
- [x] `engine` shows the Built-In Engine settings with its GPU memory readout, not the crash screen. Frame: `.scratch/frames/engine-dark-1600.png`. Verified by the frame.
- [x] `blueprints` shows Emberwatch's Elf trait, and `stats-clip` films the whole turn. Frames: `.scratch/frames/blueprints-dark-1600.png`, `.scratch/frames/stats-clip-last-dark-1600.png`. Verified by both frames; the last frame shows the action, narration, choices and stats.
- [x] The landing page's game and hero scenes pass `prepareGame`. No file in `hosting/` changes. Verified: `captureScenes.test.ts` runs `prepareGame` on all three; no `hosting/` change.
- [x] The guard test covers each of those scenes, and fails when a scene names a place its entity cannot be in. The trailer chat scene on the tour world is covered too (Q75). Verified: the `capture scenes` cases and the wrong-place case.
- [x] `git status --short marketing hosting` lists no image or video. Verified: empty.

## Landed

**Not verified**

- Nothing.

**For you**

- `stats-clip` also shows the Drone world's own Mobility and Firepower changes, with two floating notes over the stat bars. Judge them at the next refresh: `.scratch/trailer-19/frames/stats-clip-last-dark-1600.png`.

Notes: `prepareGame` now checks only that the scene's names exist. The guard test checks Presence (Q75).
