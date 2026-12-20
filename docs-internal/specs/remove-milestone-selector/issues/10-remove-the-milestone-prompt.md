# 10: Remove the Milestone Prompt

Status: ready-for-human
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

- [x] An old preset with the two prompts loads and drops them; a shared preset imports without error
  - Verified by `promptPresets.test.ts` (stored preset) and `promptPresetShare.test.ts` (share imports with no warning). Disabling `dropRetiredPrompts` fails both.
- [x] Stored settings with the old reasoning, sampler and output entries load and drop them
  - The same stored-preset test covers samplers, reasoning, maxOutput and promptEndpoints.
- [x] No Milestone tab, row or preview remains in AI settings
  - Verified by the Memory group test in `SettingsModal.promptOptions.test.tsx`, the surface route reference, and a live read of Settings → Prompts.
- [x] Settings reference updated; changelog fragment written
  - `docs/Prompts.md`, `docs/Memory.md`, `docs/Prompt-Chips.md`, help pack rebuilt; fragment `docs-internal/changelog.d/remove-milestone-selector-10.md`.

## Landed

Per Q1, the pass id, its cap, the status glyph and the four locales' status strings left. `milestoneSelect` stays in `AIRequestType` as `RetiredRequestType`, so past usage keeps its Usage label. Per Q2, `ToolTargetType` is unchanged. The tool target picker builds from the prompt tabs, so Milestone Select is no longer a choice.

**Not verified**

- The DOM tests outside the affected set. Prepare runs them.
- A tool offered only to `milestoneSelect` loads with no targets. No test covers that world.

**For you**

- ⚠️ Export shape: a shared prompt preset's `values` no longer carries `milestoneSelectPrompt` or `milestoneSelectUserPrompt`. It is recorded as additive. The version is your call.
- `testing/baseline/harness/milestone-select-probe.mjs` now throws, because it reads `defaultMilestoneSelectPrompt`. Remove it or retire it with the effort.
- Stale selector comments from ticket 08 remain in `src/lib/semanticRehydration.ts:70`, `src/lib/turnPipeline/plannerBand.test.ts:56` and `src/lib/turnBanding.ts:107`.
