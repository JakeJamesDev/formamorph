# 01: Avatar Step Ceiling

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: low
Model rationale: Copies the viewer's existing hidden-time drop; a pure step function with a unit test the gates run.

**What to build:** After a main-thread stall, the avatar resumes with a pause, not a snap. The avatar viewer passes at most about 0.1 s per frame to the animation mixer and to the avatar update, through a pure step function. Time beyond the ceiling is dropped, as the viewer already drops time while hidden (spec, Stage 1, "Avatar step ceiling").

- [x] A frame after a long stall passes the ceiling, not the stall, to the mixer and the avatar update; `avatarStep.test.ts` asserts it, and removing the clamp failed it (checked).
- [x] A normal frame (under the ceiling) passes its real time unchanged, so the avatar never moves in slow motion at 20–30 fps; `avatarStep.test.ts` "real time unchanged".
- [ ] If one 0.1 s spring-bone step still flings in a Playwright per-frame sample after a forced stall, the step is sub-stepped; the ticket records which.

For you: in Fantasy Futanari with the avatar showing, send an action; hair and skirt never fling when the game moves again.

## Landed

Own read replaced the review agents: the diff is under 100 changed lines and the effort is low. `src/lib/avatarStep.ts` holds the pure step; `VRMViewer.tsx` feeds its result to the mixer and the avatar update.

**Not verified**
- Spring-bone sub-stepping: no Playwright per-frame sample after a forced stall. No sub-step was added, so the 0.1 s step is unchecked against a fling.

**For you**
- In Fantasy Futanari with the avatar showing, send an action; hair and skirt never fling when the game moves again.
