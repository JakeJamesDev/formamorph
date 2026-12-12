# 04: Experimental Thinking Mode

Status: wontfix
Blocked by: 03, 06
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Opus at high: it changes prompt text (the Experimental preset), settings and the turn pipeline, and it carries a For you line. The existing Thinking Modes in the turn passes are the example.

Closed 2026-12-11 (Q55). Q54 rules out selection in narration without a plan. `docs-internal/specs/story-planning/spec.md` reworks the Planning mode instead, so no separate mode is needed.

## What to build

Selection ships in the app (Q16, Q17, Q20).

- A new Thinking Mode value, Experimental. It runs the selection before narration and sends no planner request.
- The narration request's Chip Scene carries the selection. Other passes keep today's blocks.
- The Experimental preset replaces its broad entity and location blocks with the `selected` chips. Under another mode, those chips render today's scopes.
- Pick the `selected` token's Content axis so its fallback matches today's Experimental preset: today it places here and the outer entity scopes all as summaries. Ticket 02 noted that Content Full would send full outer entities (frame `.scratch/context-selection-02/frames/selected-scope.png`).
- A failed selection falls back to no selection, so the turn equals today's.
- The Thinking Mode setting lists Experimental with its copy, written from the Writing Guide.
- The docs page for Thinking Modes and a changelog fragment (👤).
- Settings change only by the new mode value. The world and save export shapes do not change.

## Acceptance criteria

- [ ] A turn-runner test with a fake request adapter: in Experimental mode the narration request renders the selection and no planner request is sent.
- [ ] In any other mode, the Experimental preset's narration request carries today's scopes.
- [ ] A thrown selection gives a narration request with today's scopes.
- [ ] Each guard is proved to bite.
- [ ] The settings frame `.scratch/frames/experimental-mode.png`, dark theme, 1280 wide, shows the new mode and its copy.

For you: play a few turns in Experimental mode on your own model and judge the narration.
