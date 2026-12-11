# 01: Context Selection Module

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: Opus at medium, the default: a clear-scope module with a known result to reproduce. The retrieval scorer's key code is the example, and its recorded numbers check the move.

## What to build

The pure Context Selection function from the spec (Q5, Q6, Q9, Q12, Q14, Q21). It is the one new seam, and it owns the selection's types for every later ticket.

- **Input:** the action, the previous action and narration, the world's entities, locations and lore, who is here, the current location, the earlier turns' digests, an optional embedder or vectors, and the settings (thresholds, caps, active keys). Leave room for a later beat key (Q15).
- **Keys:** Names, Pronoun, Meaning, Semantic Lore and Recall. Use the app's existing lexical recall and semantic lore functions, not copies.
- **Output:** selected records, each with kind, id, tier (Full, Summary, Name Only), here mark, and the keys that found it. Tier rules follow the spec's table.
- **Defaults:** meaning cosine 0.39, cap 1 per kind; Semantic Lore 0.39, cap 3; no carry-over beyond Pronoun.
- **No embedder:** Meaning and Semantic Lore are skipped; the other keys run.
- **Retrieval probe:** its key code moves out of the harness onto this module. The scorer scores the module's output.
- **Glossary:** add **Context Selection**, **Tier** (Full, Summary, Name Only) and the **here mark**. Never use "presence" for the field.

## Acceptance criteria

- [x] Unit tests cover every row of the spec's tier table, the caps, and the no-embedder case, through the selection function only. (`contextSelection.test.ts`: 20 tests, all through `selectContext`.)
- [x] Each guard is proved to bite: the test fails with its bug put back. (19 mutations, one per guard, each turns the suite red. Examples: Meaning counted as strong, Pronoun gate dropped, per-kind cap dropped, disabled lore scanned.)
- [x] The function calls no model and reads no app state outside its input. (Its only imports are `cosineSimilarity`, `selectSemanticLore` and `recallMatches`, which are all pure. Vectors come in precomputed.)
- [x] The retrieval scorer's existing tests pass on the moved key code. (12 of 12. One test now expects the per-kind Meaning cap (Q23): a second Meaning pick, `e:Mara Venn`, shows as noise.)
- [x] A re-score of the committed retrieval captures reproduces the recorded numbers: locations by name scan 11 of 14, and role-word lore in prompt 26 of 48. Report both. (The prototype captures `retrieval/2026-12-10T22-03-55-469Z` and `…22-04-01-499Z` give 11 of 14 and 26 of 48 both before and after the move. Final runs: `retrieval/2026-12-11T11-20-53-749Z` and `…11-20-59-242Z`.)
- [x] The glossary has the three new terms. (**Context Selection**, **Tier** and **Here mark** come after **Chip Options**.)

## Landed

**Not verified**
- None.

**For you**
- None. This ticket has no player-facing surface.

**Numbers the move changed** (both worlds summed, prototype captures)
- Meaning cap per kind (Q23):
  - Meaning recoveries, names arm: location 8→10, entity 7→8. Roles arm: location 5→6, entity 0→2.
  - Noise, Emberwatch: +10 (168→178). Vane Hollow: +1 (11→12).
- Disabled lore (Q28): the module skips `enabled: false` lore in every key. The scorer marks every authored entry enabled, so the 2 script-enabled Emberwatch entries ("The Crown Restored", "The Founders' Pact") count as live on every turn.
  - Emberwatch Semantic Lore recoveries: names arm 0→3, roles arm 1→2. Noise +2 (178→180).
- Every other count is the same as before the move.
