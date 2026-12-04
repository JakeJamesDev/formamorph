# 03: No Stack Trace Per Element

Status: ready-for-agent
Blocked by: 02
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: A small change to the shared test setup with a clear result that a test and a measurement can check. No in-repo example to copy, so it stays on the default model.

## What to build

Tests run with no stack trace recorded per React element. React's development build records one for each element it creates, and that was 22% to 30% of profiled time in three view test files. With it off, test time fell 9% to 17% in those files, each run alone.

- The shared test setup turns the recording off for every test project that uses it.
- One documented switch turns it back on for a run, for a session that needs the owner stack in a React warning.
- The test README names the switch and says what is lost with the recording off.

Measure before and after with the loaded method in the spec's Testing Decisions, once on the `GameViewer` files and once on the `WorldEditor` files. Ticket 02's measurement tools are in the main checkout's `.scratch/reveal-off/`.

## Acceptance criteria

- [ ] An element made in a test carries no recorded stack. A test in the setup's own test file checks it.
- [ ] With the switch on, the element carries its stack again. The same test file checks it.
- [ ] The `## Landed` section has two pairs per file group: wall time, test time and exit code per arm, and the saving in percent.
- [ ] A React warning in a test still names the failing component or prop, or the `## Landed` section says what it no longer names, with one example before and after.
- [ ] The test README names the switch.
