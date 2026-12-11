# 03: Narration A/B Probe

Status: ready-for-agent
Blocked by: 01, 02
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Opus at high: it measures prompt output and carries a For you line. The retrieval probe and its run records are the example.

## What to build

The narration A/B probe that decides whether selection moves into the app (Q4, Q7, Q13, Q19, Q20).

- **Replay.** It replays the captured narration request bodies of both worlds. The control arm sends today's context. The selected arm sends the same request with its context rendered by the real `selected` chips and the selection. Both arms drop the plan directive.
- **Run records** in the Probe Viewer format, one arm each: request, output, token counts, evidence spans, and each selected record with its keys. The run header records the selection settings and the module hash.
- **Cheap checks on every captured turn,** with no narration call: needed-record coverage and prompt tokens per arm.
- **The sample.** A fixed, pre-registered 40-turn sample over Emberwatch and Vane Hollow, mixing named, role-word and choice turns. It is committed before the first A/B run.
- **Fact errors.** A blind subagent labels each sample narration against the turn's needed records. It never sees the arm.
- **A switch** to run without the embedder (Q14).
- **The first A/B** on the cloud default model, 5 runs per arm, reported against the bar: coverage not lower, tokens lower, fact errors not higher. Star the cases the user should read.
- An npm script, a probe-skill table row (the skill file is outside git: the spec session applies it), and a changelog fragment (🛠️).

## Acceptance criteria

- [ ] The viewer opens a run of both arms side by side, with prompt diff, token counts, and the selected records with their keys.
- [ ] The run header names the selection settings and module hash.
- [ ] Coverage and token numbers cover every captured turn of both worlds.
- [ ] The 40-turn sample is a committed file that the probe reads.
- [ ] The first cloud A/B reports the three bar checks per arm, with in-batch control numbers.
- [ ] A no-embedder run reports the same three checks.

For you: read the starred cases of the first A/B in the viewer and say whether the bar is met (Q7).
For you: agree a window for the MeroMero confirmation run (Q8).
