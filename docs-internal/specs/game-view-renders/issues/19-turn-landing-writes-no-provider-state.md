# 19: The Turn Landing Writes No Provider State

Status: ready-for-agent
Blocked by: None (17 is done)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: The cause is measured but not located; the fix size depends on what the writes are.

**What to build:** when choices show and the turn lands, `GameplayProvider` and `SettingsProvider` each call setState. Every context reader then renders again, including the game view and its closed dialogs: one traced landing had 487 ForwardRef, 246 Tip and 170 Dialog renders (Q46). Find each write. Remove it from the landing, or move it to a store slice that its readers subscribe to.

- [ ] Landed names each landing-time `GameplayProvider` and `SettingsProvider` setState, with its source.
- [ ] Each one is gone from the landing or moved to a slice. The render guard asserts 0 game view renders for a turn landing.
- [ ] The `LeftPanelBody` (2–6 times) and `MiddlePanelBody` updates at the landing are counted. Any beyond one per write are cut.
- [ ] The handoff probe (`e2e/perf/choices-handoff.spec.ts`, untracked on the main checkout; it runs only with `E2E_PERF`) reports the landing's dropped frames before and after.

Measured after ticket 17: the landing's worst frame gap had a median of 100–133 ms, about 10 dropped frames at 60 fps. React was busy for 321–444 ms across the landing window.

For you: play three turns with choices on. The choices appear without a visible hitch.
