# 06: One Write Path

Status: ready-for-agent
Blocked by: 03, 04
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Spec: `docs-internal/specs/modifiers/spec.md` (Model: One write path; Settle and ledger)

Model rationale: reroutes AI, regen and script writes through the settle and deletes the old settles; wide blast radius.

## What to build

AI stat changes, regen ticks and script stat writes become Instant Modifiers carrying their source (AI, Regen, the script). They leave no ledger entry but reach the log and, later, the callouts with a named cause. The old item settle, trait switch value records and Effect settle code are deleted once nothing calls them.

## Acceptance criteria

- [ ] AI value and max changes, regen ticks and script stat writes pass through the Modifier settle as Instant Modifiers with a source.
- [ ] Stats after a turn match the pre-change engine for AI, regen and script writes (live turn and stat re-roll).
- [ ] `aiMaxDelta` and `codeDelta` derive through the Modifier delta, or the landing names why one stays separate.
- [ ] The old item, trait and Effect settle code is gone; no caller remains.
- [ ] The live turn and the stat re-roll land the same stats for AI, regen and script writes (shared commit steps, or the Turn Landing's recording port if it has landed by then).
- [ ] Changelog fragment written (developer bucket).
