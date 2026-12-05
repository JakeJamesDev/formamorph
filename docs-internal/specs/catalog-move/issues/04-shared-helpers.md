# 04: Shared Helpers

Status: ready-for-agent
Blocked by: 01, 02, 03
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: The move copies the pilot's pattern, and the unedited tests check the English. The scope is clear from the pilot's list of helpers.

## What to build

The text that shared components and helpers own moves to the `shared` namespace, so that no area ticket needs a second pass.

**Owns:** the UI primitives folder, the confirm dialog, the drag-and-drop helpers, and the helper modules that the pilot's report lists: the toast helpers, the import report and summary messages, the storage and written-import causes, the Supporter Copy block text, and the version badge.

- Dialog buttons (Close, Cancel, Confirm) have one key each.
- A noun that a helper puts in its own sentence becomes whole sentences. Either the helper holds one sentence per caller kind, or the caller passes a key. No joined fragments. Callers in other tickets' files keep working with no edit, or get the smallest edit that keeps them equal; report each such edit.
- English is equal. A sentence that reads wrong moves as it is and is reported.

## Acceptance criteria

- [ ] Every player-facing string of the owned files reads the catalog. The guard's line for this ticket is on and the lint passes.
- [ ] The guard bites: one string of each form present goes back inline, the lint fails, the file is restored.
- [ ] The Load Game dialog in the test language shows no English from a shared helper. Record the pass through the dev route.
- [ ] The existing tests pass. Each edited test is listed with its reason; no assertion is weaker.
- [ ] The guide says how a caller passes a noun or a sentence to a shared helper.
- [ ] The Landed section reports: strings moved, tests edited, exemptions added, copy faults, and each edit made in a file another ticket owns.

For you: open any confirm prompt and trigger one import error. Both must read as before.
