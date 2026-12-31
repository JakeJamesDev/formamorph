# 01: Give Every Reader of Past Names One Module

Status: ready-for-human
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

- [x] No reader of a turn's participants, diaries or script diary lines takes the lookup as an optional argument. A call without it fails typecheck.
- [x] After an Option renames a character, the diary search finds its diary entry from before the rename. The same holds for a turn whose two diary keys now belong to one character.
- [x] The choice of who is asked to move reads its participants through the module. If no player action can rename a described character, the ticket says so instead of adding a test.
- [x] The existing tests of renames, diaries, In Scene, Regenerate for a description, re-rolls and scene images pass with no change to what they assert.
- [x] In a world with no placeholder in a character's name, the lookup of a current name still reads no page snapshot. The names for the due descriptions read snapshots as before.

## Landed

The Turn Participant interface is in `src/lib/turnParticipants.ts`. The factory is in `src/lib/gameActions/turnParticipantsFrom.ts`.

- No player action can rename a described character, so criterion 3 has no new test. The UI edits only the description, and the AI-made name has no placeholder chips.
- The due descriptions still read snapshots in every world. Tickets 02 and 03 replace that.
- Band relevance (`scoreTurnEntities`) still compares stored names. The spec lists it as out of scope.
- No new changelog line. The fix belongs to the unreleased rename lines.

**Not verified**

- No check in the running app. The tests cover the changed readers.

**For you**

- Nothing. The save does not change.

**Mutation check**

- M1 same-behavior: the Skill Test Bench has no history, so it never reads the participants.
- M2 tested-elsewhere: src/views/GameViewer.renames.test.tsx
- M3 tested-elsewhere: src/views/GameViewer.renames.test.tsx
- M4 same-behavior: these reads only compute the entity in force, so they never read the participants.
- M5 tested-elsewhere: src/views/GameViewer.renames.test.tsx
- M6 known-debt: no test pins the window width, which this ticket does not change.
- M7 tested-elsewhere: src/views/GameViewer.renames.test.tsx
- M8 known-debt: no test pins the window width, which this ticket does not change.
- M9 same-behavior: no page is stored under an absent turn id, so the finder returns undefined.
- M10 tested-elsewhere: src/views/GameViewer.renames.test.tsx
- M11 same-behavior: no reader of this hook asks for a turn's cast names. Only the background queue does, through the game view's own module.
- M12 known-debt: no test pins the excluded turn index, which this ticket does not change.
