# 04: Save Format

Status: ready-for-human
Blocked by: 01, 02
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium

Opus at medium: one kind, with legacy save shapes (numeric `version: 2`) that the detector must classify.

## What to build

Saves get a format and the gate, on import and on load.

- A save detector, with formats numbered back through the save migrations (3.7 morph bindings, 3.8 instance keys, 3.9 memory changes, and older). A save's format covers its cast and dictionaries.
- Save files write `formamorphKind`, `format` and `appVersion`. Readers accept `version` (string or legacy number) as before.
- The gate runs at save import and at save load, before `migrateSave`.
- Stored saves lock where they are listed: a newer-format save shows as locked in the Load dialog, with ticket 02's needs-version UI, and cannot load.
- Detector fixtures per format; the save type joins the type snapshot.

Spec: Q15, Q20, Q24, Q25, Q28–Q30, Q34, Q38; stories 15, 16.

## Acceptance criteria

- [x] The save format table is written in the spec, with evidence: "Save Format Table", prior-release file:line per break
- [x] A newer-format save file is refused at import and nothing is stored: `LoadGameDialog.test.tsx` "refuses a file a newer Formamorph wrote…"
- [x] A stored newer-format save lists as locked and does not load: `LoadGameDialog.test.tsx` "lists a stored newer-format save as locked…", `GameplayContext.saveFormat.test.tsx` "loads nothing…", frame below (a stamped record; see Not verified)
- [x] A legacy `version: 2` save still imports and loads: "still imports a legacy numeric-version save", "still loads a released numeric-version save" (1.2.1 fixture)
- [x] One detector fixture per save format passes: `saveFormat.test.ts` over `save-formats.json`, plus the 1.2.1 save as format 1
- [x] Reinstating the bug fails the import test: removing the gate failed the import, list and load tests
- [x] Changelog fragment written: `docs-internal/changelog.d/newer-content-gate-04.md`

## Landed

**Not verified**
- A real save from a newer app locking after a backup restore. Stored records carry no stamp (Q42), and the detector sees no shape newer than this app, so only a record that holds `format` locks. Ticket 02's world rows have the same gap. Sent to the spec session as new evidence.

**For you**
- The locked save row in Load Game (`#dev?view=mainMenu&fixture=lockedSave`, folder "The Glass Archive"): the needs-version line and Update sit inline beside the save name, a row form of ticket 02's locked tile. Check that it reads well, also at a narrow mobile width. Frame: `.scratch/newer-content-gate-04/frames/locked-save-row.png`
