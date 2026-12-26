# 01: Rename to Gate, Requirement and Condition

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The change is mechanical, stored data does not change, and the typecheck and the tests check all of it.

**What to build:** The code uses the app's words. A Gate holds Requirements, and a Requirement holds Conditions. Nothing changes in the app or in stored data (Q6, Q9, Q10, D6, D12, D13; spec, The rename).

Use a rename that follows the types, not a text replace. "Requirement" is the old name of a Condition and the new name of a row, so rename the old Condition type first. Before the first edit, look for open ticket branches that touch these files, and agree with their sessions.

- [ ] The type for one alternative is `Requirement`, and the type for one check is `Condition`. The Stat, Item, Time, Weather, Opening and World Option kinds, the owner type and the helpers follow.
- [ ] No name, comment or test title in the code uses the old words for these things. A name that means something else stays, such as an avatar license requirement.
- [ ] No stored key, script name, catalog key or text, dev route or World Doctor rule id changes.
- [ ] The shipped migrations behave as before.
- [ ] The type snapshots of a world, a save and an entity change by name only. Each has an `additive` decision and no new format.
- [ ] The file format page, the Design System page and ADR 0018 drop "Requirement Row". Past changelog entries and closed specs keep it.
- [ ] No changelog fragment, because no user sees a change.
