# 01: Background Crossfade

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: No named risk. The spec settles the style, timing and interruption rules (Q1–Q3), and the component tests and a Playwright sample check them.

**What to build:** When the location background changes, the new image fades in over the old one for 600 ms. One path covers every cause, because the fade lives where the background is drawn. The weather mask fades with the image it was drawn for (spec, "Background Crossfade", stories 33–43).

- [ ] A changed image fades in over the old one, which stays at full strength below and unmounts when the fade ends.
- [ ] The fade starts only after the new image has decoded.
- [ ] A player move, an AI move, a script move, an undo, a past page and an image change in the same place all fade, with no caller asking for it.
- [ ] Fast paging ends on the newest image. A picture still waiting to decode is dropped, and a change during a fade continues from what is on screen.
- [ ] These change with no fade: the first picture after the game view mounts, a save loaded over a running game, and any change with reduced motion.
- [ ] Two pictures of one Layered Image run no crossfade, so each Layer keeps its own transition. Two places with the same image run none either.
- [ ] A change to or from no image fades against the theme color.
- [ ] Masked weather fades out and in with the image, and one mask never draws over the other image. The weather foreground does not change.
- [ ] At rest there is one promoted image layer. During a fade only opacity animates, and the theme-colored layer over the image stays separate and still.
- [ ] With the location background off, no image is mounted or decoded.
- [ ] A Playwright per-frame sample shows opacity rising, with no frame that shows the theme color between two images. Mid-fade frames: `.scratch/frames/01-crossfade-dark.png` and `.scratch/frames/01-crossfade-light.png`, at 1600×900.
- [ ] Typing cost with a large image is measured once before and after the change, and both numbers are recorded in this ticket.

For you: in Emberwatch, travel between two places with art, then undo. Judge whether 600 ms feels right.
For you: page quickly through past turns in different places. The background should go straight to the newest image.
