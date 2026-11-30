# 10: Narrator Sees Timed Modifiers

Status: ready-for-agent
Blocked by: 03, 08
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Spec: `docs-internal/specs/modifiers/spec.md` (Narrator)

Model rationale: a prompt chip change that ships with probe numbers.

## What to build

While a timed plain Modifier holds, the `<EFFECTS>` chip tells the narrator its source's name, what that source does (its short AI description, else the full one) and the time left, with no numbers. Named Effects stay as today. Equipped, owned and trait sources stay out. Probes settle the line's wording.

## Acceptance criteria

- [ ] `<EFFECTS>` lists timed plain Modifiers by source with its AI description and time left, built from the breakdown view-model; no amounts appear.
- [ ] While-held sources do not appear in `<EFFECTS>`.
- [ ] Hidden and unidentified sources follow the Effects spec's R23 marking.
- [ ] Probe numbers on the cloud default with in-batch controls show the narrator reflecting an active potion on later turns, reported in the landing.
- [ ] Changelog fragment written.

For you: a few turns after drinking a timed potion, check whether the narration mentions it naturally and without numbers.
