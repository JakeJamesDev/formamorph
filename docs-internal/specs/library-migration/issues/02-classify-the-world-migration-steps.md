# 02: Classify The World Migration Steps

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: High: it restructures a shipped migration. A step that moves or drops passes the gates when no fixture holds its old shape.

## What to build

`migrateWorld` runs an ordered array of named steps: the same steps, in the same order, with the same result. Each step declares its entity class (Q15).

- **Lone counterpart:** the step changes entity or dictionary data, and a per-record function does the same for one record. The step names that function.
- **World-only:** the step changes entity or dictionary data and needs the world. The step carries its reason in a few words.
- **Not an entity step.**

The class is typed, so a step cannot join the array without one. The version-gated tail stays after the array.

This ticket also lays the net for the tickets after it. Characterization tests record what today's stored Library read and today's character file import return for old shapes that a release wrote. Later tickets keep them green without edits.

## Acceptance criteria

- [ ] `migrateWorld` walks one ordered array. The step order equals the order before this ticket; the diff shows no step moved.
- [ ] Every step has a typed class. A step added without one fails the type check; the ticket shows this with a planted step, then removes it.
- [ ] A test walks the array: each step with a lone counterpart changes a fixture record when its counterpart runs alone on it. Removing that step's old shape from the fixture makes the test fail; shown once, then restored.
- [ ] Each world-only step has a reason. The test asserts a reason is present, not its text.
- [ ] Characterization tests cover the stored entity read and the character file import, one old shape per case. Each old shape is one a release wrote; the ticket lists the `git merge-base --is-ancestor` proof for each.
- [ ] The existing world migration tests and bundled-world tests pass unedited.
- [ ] The doc comment of `migrateWorld` no longer lists the steps in prose; the array is the list.
- [ ] World and save `.json` shape unchanged.
- [ ] No changelog fragment: nothing a player can see changed.
