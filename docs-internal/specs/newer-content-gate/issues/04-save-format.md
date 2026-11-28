# 04: Save Format

Status: ready-for-agent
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

- [ ] The save format table is written in the spec, with evidence
- [ ] A newer-format save file is refused at import and nothing is stored
- [ ] A stored newer-format save lists as locked and does not load
- [ ] A legacy `version: 2` save still imports and loads
- [ ] One detector fixture per save format passes
- [ ] Reinstating the bug fails the import test
- [ ] Changelog fragment written
