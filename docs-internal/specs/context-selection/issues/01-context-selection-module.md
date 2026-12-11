# 01: Context Selection Module

Status: ready-for-agent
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

- [ ] Unit tests cover every row of the spec's tier table, the caps, and the no-embedder case, through the selection function only.
- [ ] Each guard is proved to bite: the test fails with its bug put back.
- [ ] The function calls no model and reads no app state outside its input.
- [ ] The retrieval scorer's existing tests pass on the moved key code.
- [ ] A re-score of the committed retrieval captures reproduces the recorded numbers: locations by name scan 11 of 14, and role-word lore in prompt 26 of 48. Report both.
- [ ] The glossary has the three new terms.
