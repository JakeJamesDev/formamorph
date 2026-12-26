# 01: Rename to Gate, Requirement and Condition

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The change is mechanical, stored data does not change, and the typecheck and the tests check all of it.

**What to build:** The code uses the app's words. A Gate holds Requirements, and a Requirement holds Conditions. Nothing changes in the app or in stored data (Q6, Q9, Q10, D6, D12, D13; spec, The rename).

Use a rename that follows the types, not a text replace. "Requirement" is the old name of a Condition and the new name of a row, so rename the old Condition type first. Before the first edit, look for open ticket branches that touch these files, and agree with their sessions.

- [x] The type for one alternative is `Requirement`, and the type for one check is `Condition`. The Stat, Item, Time, Weather, Opening and World Option kinds, the owner type and the helpers follow.
- [x] No name, comment or test title in the code uses the old words for these things. A name that means something else stays, such as an avatar license requirement.
- [x] No stored key, script name, catalog key or text, dev route or World Doctor rule id changes, except the showcase tab `requirement-rows`, which becomes `requirements`.
- [x] The shipped migrations behave as before.
- [x] The type snapshots of a world, a save and an entity change by name only. Each has an `additive` decision and no new format.
- [x] The file format page, the Design System page and ADR 0018 drop "Requirement Row". Past changelog entries and closed specs keep it.
- [x] No changelog fragment, because no user sees a change.

## Landed

One commit: the type, symbol, file and comment names, the three docs pages and the snapshot decisions. The typecheck passed, and the gates passed before the review fixes. Prepare runs the affected tests on the final tree.

The review found one wrong rename, on the memory rows of a stat re-roll. It also found old words in comments and test titles. Both are fixed.

The format signal `requirement rows` keeps its name, because fixtures and format lists pin it.

**Not verified**

- The showcase tab `requirements` was not opened in the running app.
- The changed selectors in `e2e/requires-sentences.spec.ts`. All 10 of its tests time out at the first click, before any changed selector. The spec looks for the World Editor as a dialog, and the screenshot shows a full page. The rename does not touch the editor shell.

**For you**

- 42 test files that the branch touched have no solo timing record. The gates list them as a note, not a failure.
