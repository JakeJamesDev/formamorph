# 03: Entity And Dictionary Formats

Status: ready-for-agent
Blocked by: 01, 02
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium

Opus at medium: it follows ticket 01's pattern for two kinds, with a history check on raw listing content.

## What to build

Entities and dictionaries get formats and the gate, in files, published content and the library.

- Entity and dictionary detectors, with formats numbered back through history. Check where raw listing content (stored unparsed) breaks older readers; file readers that keep only known fields mostly degrade rather than break.
- Files and published content write `formamorphKind`, `format` and `appVersion`. Readers accept `version` as `appVersion`.
- The gate runs at file import (main menu and editor), community download and add-on install, before any migrator or parser.
- Entity and dictionary rows lock where they are derived on list, with no new field, and show ticket 02's locked tile.
- Detector fixtures per format; `Entity` and `Dictionary` join the type snapshot.

Spec: Q15, Q20, Q24, Q25, Q27–Q30, Q32, Q34, Q38; stories 1, 2, 14, 19.

## Acceptance criteria

- [ ] The entity and dictionary format tables are written in the spec, with evidence
- [ ] Published entity and dictionary content carries the three fields
- [ ] A newer-format entity or dictionary is refused at file import and at download, and nothing is stored
- [ ] A newer-format record already in the library lists as locked and cannot open
- [ ] One detector fixture per format passes; changing a field type in `Entity` fails the type snapshot for every kind that holds it
- [ ] Reinstating the bug fails the import test
- [ ] Changelog fragment written
