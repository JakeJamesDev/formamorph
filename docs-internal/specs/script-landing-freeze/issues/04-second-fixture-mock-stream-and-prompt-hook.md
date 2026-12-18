# 04: Second Fixture, Mock Stream and Dev Prompt Hook

Status: ready-for-agent
Blocked by: 03
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Extends ticket 03's generator and recorder; records only, gating nothing.

**What to build:** A developer can measure the few-huge-Scripts shape without the live endpoint (Q10, Q16; spec, Testing Decisions, second fixture).

- A generated world shaped from the large community world's counts, never its text: 15 world Scripts of 13–547 KB across the Timings, with its entity, trait, location, item and placeholder counts and gated traits and entities. Most Scripts call `player`; none call `Math.random`.
- It runs against the mock endpoint with a fixed reply of K sentences.
- A dev hook on the prompt store answers each prompt with a valid answer for its kind.
- A Playwright spec, in its own file, records each slice, each During AI Output run, and per-run evaluation times against stated targets. Time waiting on the player is never in a slice.

- [ ] The fixture prints runs per Timing, program sizes and per-run evaluation times, each within its stated target.
- [ ] The During AI Output run count equals K on every run.
- [ ] No prompting run fails: each prompt gets an answer through the dev hook, and the page is never polled.
- [ ] The Landed section records the longest slice and the During AI Output runs on main.
