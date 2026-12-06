# 01: Check The Diary Id And 2.x Placeholders

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: Medium: two read-and-reproduce checks with a clear question each. The result is a report, and the user rules on it, so a wrong reading is seen before any code changes.

## What to build

Two findings from the review need evidence before the user can rule (Q7, Q19). This ticket produces the evidence. It changes no behavior.

- **Diary id.** A script that names another entity by id is migrated alone, without the world. The rewrite keeps the literal id as the key, where the world's rewrite uses the name. Show what play reads from that call after the character is added to a world.
- **Owner-held placeholders in 2.x worlds.** `migrateWorld` converts only the world's own placeholders to value records. Read the editor at the last 2.x release that had placeholders on entities and dictionaries, and show if it could write them inside a world in the old string form.

Each check ends in a failing or passing test that reproduces the case, kept in the suite when it describes behavior that is correct today, and a short report.

## Acceptance criteria

- [ ] The diary check has a test that migrates the script alone, binds the character to a world, and asserts what the diary call resolves to in the sandbox.
- [ ] The diary report says one of: the call resolves as the world's form does; it resolves to a different record; it fails. It names the line that decides it.
- [ ] The placeholder report names the release tag read, the code that writes owner-held placeholders in that release, and the form it writes. `git show <tag>:<path>` output is quoted.
- [ ] If the old string form can exist inside a world, a test migrates such a world and shows what an owner-held placeholder reads as today.
- [ ] Both reports are in the Landed section and were sent to the spec session in one message.
- [ ] No migration behavior changed. World and save `.json` shape unchanged.
- [ ] No changelog fragment.
