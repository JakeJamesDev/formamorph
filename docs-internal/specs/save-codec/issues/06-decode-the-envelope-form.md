# 06: Decode The Envelope Form

Status: ready-for-human
Blocked by: 05
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: High: the load of every current save moves, with its migration and its world fit. A value that decode drops loads as its default and passes every test that does not set it.

## What to build

A flat-envelope save loads through the Save Codec. The player sees no change.

- **Decode.** One async entry takes the stored record, one world object and the flatten function, and returns one plain loaded playthrough with a list of notices (spec, "Read"). This ticket routes the envelope form through it. The two legacy forms keep the provider's present path until ticket 07.
- **World object.** It carries the nine world values of the provider's load and the stat groups the provider holds, as today. The provider's load keeps its positional parameters and builds the object (Q20, Q26).
- **World fit.** The backfill, orphan, placed-cast, held-owner and Avatar steps move behind decode. They apply to the current state, to each rollback state, and to each Action List snapshot under its own persona. A part of the fit still skips itself when its world value is absent.
- **Loaded playthrough.** The state to restore, the rollback states, and every per-save value with its default. The dictionaries can mean "leave as it is". The Supporter Copy marker comes from the stored record.
- **Notices.** Orphans removed with the count, and locked format with what the content update offer needs. The provider maps each to today's toast and log line, in today's order (Q7).
- **Apply.** The provider applies the loaded playthrough in one function: the state restore first, then the per-save values. A per-save value the function does not read fails the typecheck.
- This ticket owns the decode entry, the world object's type, the loaded playthrough's type and the notice kinds.

## Acceptance criteria

- [x] The provider's envelope branch holds no migration call, no world-fit closure and no per-save default of its own. Read from the diff: the branch calls `decodeSave`, then `applyLoaded`.
- [x] A codec test decodes the envelope fixture and each world-fit fixture of ticket 03 with plain objects and matches the stored expected state. `the Save Codec decodes each envelope fixture to the state the provider loaded`, 8 cases including the numeric envelope.
- [x] A codec test reads the orphan notice and its count, and the locked-format notice with no playthrough. `the Save Codec reports what a load did as notices`.
- [x] A codec test writes a playthrough that sets every field, decodes it, converts it to live values and reads what it started with. `the Save Codec round-trips a playthrough`.
- [x] The apply function's guard is proved: a per-save value added to the loaded playthrough's type and not read by apply fails the typecheck. A probe field set in decode failed tsc with TS1360 at the `missed satisfies` line; probe removed.
- [x] The ticket 03 fixture tests and the mounted gameplay provider tests pass unedited. `src/contexts` run: 79 files, 584 tests green; no test file under `src/contexts` or `src/test` changed.
- [x] One guard is proved to bite: with one world-fit step removed once, a codec fixture test is red. Held-owner step removed: `deletedEntity` red, restored. Snapshot persona fallback removed: nothing red, so a snapshot persona test was added; it went red, restored.
- [x] The spec's Further Notes list each gap found, with its evidence; none is fixed. The location gap and the by-design fit order were sent to the spec session, which added them.

## Landed

**Not verified**

- None. Coverage of `src/lib/saveCodec.ts` from the codec and fixture tests: 98.5% lines, 93.9% branches; the one uncovered line is the legacy rejection that ticket 07 replaces.

**For you**

- Nothing a player can see changes. Load a current save and an old one in a world that changed since; both should load as before.
