# 10: Remove the Milestone Prompt

Status: ready-for-agent
Blocked by: 08
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: named risk: the preset export shape changes and prompt text is removed.

## What to build

The Milestone prompt and its settings leave the app (spec: The build — Presets and settings; Q16).

- The two selector prompts, their tab, defaults, reasoning, sampler pin, output cap and preview go.
- Preset import and stored settings tolerate the old fields and drop them. ⚠️ Preset export shape changes; the version is the user's call.
- The settings reference describes the remaining prompts.

## Acceptance criteria

- [ ] An old preset with the two prompts loads and drops them; a shared preset imports without error
- [ ] Stored settings with the old reasoning, sampler and output entries load and drop them
- [ ] No Milestone tab, row or preview remains in AI settings
- [ ] Settings reference updated; changelog fragment written
