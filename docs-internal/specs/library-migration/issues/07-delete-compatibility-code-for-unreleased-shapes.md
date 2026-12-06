# 07: Delete Compatibility Code For Unreleased Shapes

Status: ready-for-agent
Blocked by: 04
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: High: it deletes migration branches. A branch that a release did write is a silent data loss for that release's files, and no gate shows it.

## What to build

The migration holds only steps for shapes that a release wrote (Q3, Q18). This ticket removes the branches for shapes that existed only between releases.

Candidates, each to prove before it goes:

- The entity branch of the exclusive group step. Owned trait groups and Pick Counts first ship in the same release.
- The readers of the `player` row target, in the migration module and in the character file reader. The row target and its rename first ship in the same release.
- The Blueprint conversion in the character file import. Carried Blueprints first ship after value records.
- In the character file reader: the owner-key rename call and the bare-Condition branch, for rules outside traits and trait links.

The world-level `player` to `global` scope rewrite is a different thing. Check it by itself. It stays if a release wrote the old form.

## Acceptance criteria

- [ ] Each deleted branch has its proof in the Landed section: the commit that introduced the old shape, the commit that replaced it, and the `git merge-base --is-ancestor` result against the release tags that shows no release holds the first without the second.
- [ ] A candidate that a release did write stays, and the Landed section says which release.
- [ ] Each test that pinned a deleted branch was named in chat before its removal. The Landed section lists them.
- [ ] Ticket 02's characterization tests pass unedited. They hold released shapes only, so a red one means a live branch was deleted.
- [ ] The step array's classes still cover every step; a step whose only work was a deleted branch is removed from the array.
- [ ] A wrong comment that says an unreleased shape shipped is corrected or removed.
- [ ] World, save and entity file `.json` shape unchanged.
- [ ] No changelog fragment.
