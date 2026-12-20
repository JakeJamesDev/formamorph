# 01: Background Crossfade

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: No named risk. The spec settles the style, timing and interruption rules (Q1–Q3), and the component tests and a Playwright sample check them.

**What to build:** When the location background changes, the new image fades in over the old one for 600 ms. One path covers every cause, because the fade lives where the background is drawn. The weather mask fades with the image it was drawn for (spec, "Background Crossfade", stories 33–43).

- [x] A changed image fades in over the old one, which stays at full strength below and unmounts when the fade ends. (LocationBackdrop.crossfade.test: fades a changed image in over the old one)
- [x] The fade starts only after the new image has decoded. (keeps the old image until the new one has decoded)
- [ ] A player move, an AI move, a script move, an undo, a past page and an image change in the same place all fade, with no caller asking for it.
- [x] Fast paging ends on the newest image. A picture still waiting to decode is dropped, and a change during a fade continues from what is on screen. (ends on the newest image / fades a change during a fade)
- [x] These change with no fade: the first picture after the game view mounts, a save loaded over a running game, and any change with reduced motion. (first-paint and loaded-save tests; instant prop for reduced motion)
- [x] Two pictures of one Layered Image run no crossfade, so each Layer keeps its own transition. Two places with the same image run none either. (no crossfade between two pictures of one Layered Image; same image shown again)
- [x] A change to or from no image fades against the theme color. (fades to the theme color / from the theme color)
- [x] Masked weather fades out and in with the image, and one mask never draws over the other image. The weather foreground does not change. (the weather mask tests)
- [x] At rest there is one promoted image layer. During a fade only opacity animates, and the theme-colored layer over the image stays separate and still. (keeps one promoted layer at rest and animates only opacity)
- [ ] With the location background off, no image is mounted or decoded.
- [ ] A Playwright per-frame sample shows opacity rising, with no frame that shows the theme color between two images. Mid-fade frames: `.scratch/frames/01-crossfade-dark.png` and `.scratch/frames/01-crossfade-light.png`, at 1600×900.
- [ ] Typing cost with a large image is measured once before and after the change, and both numbers are recorded in this ticket.

For you: in Emberwatch, travel between two places with art, then undo. Judge whether 600 ms feels right.
For you: page quickly through past turns in different places. The background should go straight to the newest image.

## Landed

Review: two reviewer agents against Base; their findings are folded in.

**Not verified**
- Criterion 3 (every cause fades): tested at the backdrop component and through the `GameViewer` weather-mask test (time change, past page). A player move, AI move, script move and undo are not each driven through the game view.
- Criterion 5, reduced motion: tested as the `instant` prop on the component; the `GameBackdrop` wiring of `reducedMotion` is not tested.
- Criterion 10 (location background off, nothing mounted): relies on the existing unmounted branch in `GameBackdrop`; no new test.
- Criteria 11 and 12 (Playwright frame sample, typing cost): not done.
- A place whose picture resolves a render after the place itself counts as "no art" for first paint; the picture then fades. Not seen in the code today, since the picture derives from the same state in one render.

**For you**
- For you: in Emberwatch, travel between two places with art, then undo. Judge whether 600 ms feels right.
- For you: page quickly through past turns in different places. The background should go straight to the newest image.
