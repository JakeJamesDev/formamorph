# 14: Keep Steam Data in Its Own Folder

Status: ready-for-agent
Blocked by: 01 — Build the App From One Steam Switch
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. Existing shell tests cover the same kind of path rule.
Spec: `docs-internal/specs/steam-build/spec.md` ("App data, updates and files"; Q22)

## What to build

The Steam build keeps its own library and saves, and they survive an uninstall.

- Data, downloaded models and engines go in one folder in the user's AppData, never in the game folder.
- The folder has a fixed name that no other Formamorph install uses. The app never reads, copies or offers to merge another Formamorph profile. That includes the portable profile and the merge offer.
- Auto backups go to a folder of their own, and the restore list shows only the Steam build's backups. Another install's backup can still come in through file import.
- Steam accounts on one Windows account share this library.
- File import and export stay.

## Acceptance criteria

- [ ] A test starts the shell with another Formamorph profile present. The Steam build neither reads it nor offers to merge it.
- [ ] The data, model and backup paths are outside the game folder and differ from every other install.
- [ ] The restore list shows no backup of another install, and importing one by file works.
- [ ] Other builds keep their paths.
