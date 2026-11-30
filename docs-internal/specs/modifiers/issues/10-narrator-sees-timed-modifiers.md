# 10: Narrator Sees Timed Modifiers

Status: ready-for-human
Blocked by: 03, 08
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Spec: `docs-internal/specs/modifiers/spec.md` (Narrator)

Model rationale: a prompt chip change that ships with probe numbers.

## What to build

While a timed plain Modifier holds, the `<EFFECTS>` chip tells the narrator its source's name, what that source does (its short AI description, else the full one) and the time left, with no numbers. Named Effects stay as today. Equipped, owned and trait sources stay out. Probes settle the line's wording.

## Acceptance criteria

- [x] `<EFFECTS>` lists timed plain Modifiers by source with its AI description and time left, built from the breakdown view-model; no amounts appear. `effectsContext.timed.test.ts`; time left comes from the view-model's `copyTime`. The source name is the item's real name, since R23 tells the narrator the real name with a mark.
- [x] While-held sources do not appear in `<EFFECTS>`. `effectsContext.timed.test.ts` "leaves out while-held sources"; the test fails with the row filter and the time check both removed.
- [x] Hidden and unidentified sources follow the Effects spec's R23 marking. `effectsContext.timed.test.ts` "marks a source unknown".
- [ ] Probe numbers on the cloud default with in-batch controls show the narrator reflecting an active potion on later turns, reported in the landing. Numbers reported below; they show no reflection.
- [x] Changelog fragment written. `docs-internal/changelog.d/modifiers-10.md`.

For you: a few turns after drinking a timed potion, check whether the narration mentions it naturally and without numbers.

## Landed

Probe: `testing/baseline/harness/timed-modifier-probe.cli.ts`. Cloud default, Sedge Landing dock, a warmth tonic, 3 cases (look, talk, wade into cold water) × 2 histories (drink in history, drink gone), 8 runs per arm, arms paired by seed.

| Batch | none | chip (shipped line) | named Effect control | alt wording |
|---|---|---|---|---|
| 1 | 0/48 | 0/48 | — | — |
| 2 | 0/48 | 1/48 | 2/48 | 4/48 ("drunk earlier and still working for another 8 hours") |
| 3 | 0/48 | 0/48 | — | 1/48 ("used earlier and still acting for another 8 hours") |

Numbers leaked: 0 in every arm and batch.

**Not verified**

- The narrator reflecting an active potion: no line wording moves the cloud model, and the shipped named-Effect form does no better. The spec session ruled (a): land the shipped-style line; ticket 13 reworks the Effects section prompt from this probe.
- Review notes for the spec session: the chip takes only `copyTime` from the view-model, since R23 names the real item where `copySource` gives the player's face name. Named Effect lines still give no time left (story 38), as "Named Effects stay as today" asks. Copies of a plain row that ran out before the ledger dropped them are left out.

**For you**

- A few turns after drinking a timed potion, check whether the narration mentions it naturally and without numbers.
