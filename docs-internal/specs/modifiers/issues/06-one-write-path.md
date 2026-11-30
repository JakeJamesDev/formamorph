# 06: One Write Path

Status: ready-for-human
Blocked by: 03, 04
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Spec: `docs-internal/specs/modifiers/spec.md` (Model: One write path; Settle and ledger)

Model rationale: reroutes AI, regen and script writes through the settle and deletes the old settles; wide blast radius.

## What to build

AI stat changes, regen ticks and script stat writes become Instant Modifiers carrying their source (AI, Regen, the script). They leave no ledger entry but reach the log and, later, the callouts with a named cause. The old item settle, trait switch value records and Effect settle code are deleted once nothing calls them.

## Acceptance criteria

- [x] AI value and max changes, regen ticks and script stat writes pass through the Modifier settle as Instant Modifiers with a source. `settleModifiers` `instants`; tests "lands through the settle as an Instant write from the AI", "lands as an Instant write from Regen", "a script stat write as an Instant Modifier".
- [x] Stats after a turn match the pre-change engine for AI, regen and script writes (live turn and stat re-roll). The AI and regen tests are ported to the new path with their old numbers; every `statCodeTurn` suite passes unchanged.
- [x] `aiMaxDelta` and `codeDelta` derive through the Modifier delta, or the landing names why one stays separate. `aiMaxDelta` folds into `baseMax` (`aiMaxMigration.test.ts`). `codeDelta` stays apart: a script sets a bound outright, and the min's floor reads the authored base, so folding it in would let a script dig below that floor.
- [x] The old item, trait and Effect settle code is gone; no caller remains. Items and Effects already settled through `settleModifiers` (tickets 01, 03); the trait switch keeps its own settle (ticket 04 ruling, spec Q4). The dead `applyAiStatChanges`, `applyAiMaxChanges` and the world-max recovery go.
- [x] The live turn and the stat re-roll land the same stats for AI, regen and script writes (shared commit steps, or the Turn Landing's recording port if it has landed by then). `GameViewer.rerollParity.test.tsx`: one AI answer with a value and a cap ask, a regen tick and an After the AI script write land the same stats and log lines live and on the re-roll; it fails when the re-roll starts from the live stats.
- [x] Changelog fragment written (developer bucket). `docs-internal/changelog.d/modifiers-06.md`.

## Landed

**For you**
- Play a turn where the AI moves a stat and a script writes one: the log now shows "Narration: Health -5" and "<script owner>: Health +5" lines (In Game, the log panel).
- Re-roll a turn's stats: the AI and script lines print again, as trait-switch lines already do; the log does not rewind.
- An entity's AI or script change prints the same line as the player's own stat ("Narration: Health -5"), with no entity name, as Effect lines do today.
- Load a save from 3.9.0 where the AI raised a stat's max: the max stays where it was.
