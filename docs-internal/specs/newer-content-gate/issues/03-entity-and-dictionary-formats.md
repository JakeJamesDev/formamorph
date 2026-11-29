# 03: Entity And Dictionary Formats

Status: ready-for-human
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

- [x] The entity and dictionary format tables are written in the spec, with evidence: spec "Entity Format Table" and "Dictionary Format Table" (Q51); `{{char}}` joins world format 4's row
- [x] Published entity and dictionary content carries the three fields: `publishPayload.test.ts` "publishes … under the standard fields" and "publishes an entity and a dictionary with the three standard fields"
- [x] A newer-format entity or dictionary is refused at file import and at download, and nothing is stored: `entityFile.test.ts` "refuses a card in a newer format"; `dictionaryFile.test.ts` "refuses a file in a newer format, through either reader"; `useLibraryDownload.test.ts` "refuses a %s listing before anything is stored"; `componentLibraryGate.test.ts` "refuses one in a newer format and stores nothing"; required source and add-on in `useDownloadCoordinator.test.tsx` (Q53); device download in `useDeviceDownload.test.tsx`
- [x] A newer-format record already in the library lists as locked and cannot open: `componentLibraryGate.test.ts` (locked row, cannot open, can be deleted, stays out of the pickers, Q54 edited copy kept); tiles read in the live preview at `#dev?view=mainMenu&tab=entities&fixture=lockedComponents`, frames `.scratch/newer-content-gate-03/frames/locked-entity-dark.jpg` and `locked-dictionary-dark.jpg`; Update raised "This dictionary needs a newer version of Formamorph."
- [x] One detector fixture per format passes; changing a field type in `Entity` fails the type snapshot for every kind that holds it: `componentFormat.test.ts` (one fixture per signal, every world signal placed or world-only); `aliases` retyped failed both `componentTypeSnapshot.test.ts` (Entity) and `worldTypeSnapshot.test.ts` (World)
- [x] Reinstating the bug fails the import test: eleven mutations (each file, download, install, required-source, library-row, open and device gate, the picker filter, the Q54 refusal) each failed their test
- [x] Changelog fragment written: `docs-internal/changelog.d/newer-content-gate-03.md`

## Landed

- Detectors: `src/lib/componentFormat.ts` (`ENTITY_FORMATS`, `DICTIONARY_FORMATS`), reusing world signals by name through `worldSignal` and `readShape` in `src/lib/worldFormat.ts`. Type decisions: `src/lib/componentTypeDecisions.ts`.
- Gate points: `parseEntityCardData`, `parseDictionaryFile`, `useLibraryDownload`, `saveDownloadToLibrary`, `installRequired` (fetches and gates every source before any install), `useDeviceDownload`, and the two storage services' list and read.
- Locked rows: `lockedRecordRow` in `src/services/LibraryStore.ts`; `libraryItems` leaves them out, so every picker, sync and update lookup skips them. Check for Updates on a locked tile raises Update instead.
- ⚠️ Export shape: entity cards and dictionary files drop `version` for `format` and `appVersion`; published entity and dictionary content gains the three fields. Server ticket 06 reads `format` from that content.
- The device download of a world listing is gated too: it restamps the world, so a newer world would otherwise be written with a format this app reads.

**Not verified**
- Nothing.

**For you**
- Open the locked entity and dictionary tiles and judge them beside a readable one: `#dev?view=mainMenu&tab=entities&fixture=lockedComponents` (then `tab=dictionaries`), frames `.scratch/newer-content-gate-03/frames/locked-entity-dark.jpg` and `.scratch/newer-content-gate-03/frames/locked-dictionary-dark.jpg`.
- Staff review downloads of entities and dictionaries save the raw JSON to the device with no gate. The file keeps its stamp, so import refuses it; say if the review download itself should refuse.
