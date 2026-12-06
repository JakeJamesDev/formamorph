# 01: Fix The Legacy Save Loads

Status: ready-for-agent
Status note: Starts after Catalog Move ticket 22 lands; that ticket owns the contexts folder.
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: High: three bug fixes with no reproduction yet, in the load of old saves. Each fault is read from source only (spec, Q15, Q16, Q18).

## What to build

A player who loads an old save gets the playthrough that save holds, and nothing of the playthrough before it.

- **Nested legacy form (Q15).** The load keeps the converted rollback states. Today the state restore overwrites them with the raw nested array.
- **Both legacy forms (Q16).** The load resets every per-save value the envelope load resets: placeholder rolls, memory pins, the entity visual preference, the entity image index, the milestone selection, turn text edits, memory notes, scene images and the carried Supporter Copy. Dictionaries keep the envelope's rule: a save that holds none leaves the set as it is.
- **Failed conversion (Q18).** The progress toast is dismissed when the conversion fails. The failure toast and the best-effort load stay.
- All three fixes are in the gameplay provider, before any code moves to the Save Codec.
- The two legacy log lines stay lost (Q19). The raw form still skips the world fit.

Each fix starts with a mounted test that reproduces its fault and is red. If a test shows that a fault does not exist, stop that fix and report it to the spec session.

## Acceptance criteria

- [ ] A mounted test loads a three-deep nested legacy record through the real flatten function. It was red before the fix: the rollback states held nested states. It is green after: each rollback state is flat and migrated.
- [ ] A mounted test loads an envelope save with memory notes, memory pins and scene images, then a nested legacy save. It was red before the fix and shows none of the first save's values after.
- [ ] The same test passes for a legacy save whose conversion throws (the raw form).
- [ ] A mounted test shows the progress toast dismissed after a failed conversion. It was red before the fix.
- [ ] The mounted gameplay provider tests that existed before this ticket pass unedited.
- [ ] A changelog fragment names the fixes for old saves.
