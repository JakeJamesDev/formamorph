# 01: Give Every Reader of Past Names One Module

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk: the save does not change, and typecheck finds each caller that gives no lookup. The readers that already take the lookup are the in-repo example.
Spec: `docs-internal/specs/turn-participants/spec.md` (The module that reads it; Q10)

## What to build

A rename by a script, a World Option or a placeholder pin reaches every reader of past turns. Today a reader can leave the lookup out, and no check reports it.

- One module answers which character a turn's name means and what its name is now. Name it after the glossary term **Turn Participant**.
- It answers from today's page snapshots and from the running turn's names. Its answers do not change in this ticket.
- Every reader in the spec's list takes the module as a required argument. The optional lookup type goes away.
- These readers skip the lookup today and move too: the choice of who is asked to move, and the diary search index. The index must hold the same text that the diary search reads, also when two keys of one turn become one character.
- The due descriptions use the module for the names a turn's cast had, in place of their own argument.

Not here: the saved field, the on-screen list and a script's `discover`. The save does not change.

## Acceptance criteria

- [ ] No reader of a turn's participants, diaries or script diary lines takes the lookup as an optional argument. A call without it fails typecheck.
- [ ] After an Option renames a character, the diary search finds its diary entry from before the rename. The same holds for a turn whose two diary keys now belong to one character.
- [ ] The choice of who is asked to move reads its participants through the module. If no player action can rename a described character, the ticket says so instead of adding a test.
- [ ] The existing tests of renames, diaries, In Scene, Regenerate for a description, re-rolls and scene images pass with no change to what they assert.
- [ ] A world with no placeholder in a character's name still reads no page snapshot.
