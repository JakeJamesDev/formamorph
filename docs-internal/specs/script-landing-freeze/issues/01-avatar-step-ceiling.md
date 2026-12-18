# 01: Avatar Step Ceiling

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: low
Model rationale: Copies the viewer's existing hidden-time drop; a pure step function with a unit test the gates run.

**What to build:** After a main-thread stall, the avatar resumes with a pause, not a snap. The avatar viewer passes at most about 0.1 s per frame to the animation mixer and to the avatar update, through a pure step function. Time beyond the ceiling is dropped, as the viewer already drops time while hidden (spec, Stage 1, "Avatar step ceiling").

- [ ] A frame after a long stall passes the ceiling, not the stall, to the mixer and the avatar update; a unit test asserts it, and removing the clamp fails it.
- [ ] A normal frame (under the ceiling) passes its real time unchanged, so the avatar never moves in slow motion at 20–30 fps.
- [ ] If one 0.1 s spring-bone step still flings in a Playwright per-frame sample after a forced stall, the step is sub-stepped; the ticket records which.

For you: in Fantasy Futanari with the avatar showing, send an action; hair and skirt never fling when the game moves again.
