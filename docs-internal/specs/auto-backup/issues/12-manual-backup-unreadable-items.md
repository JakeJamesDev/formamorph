# 12: Say What a Manual Backup Left Out

Status: ready-for-agent
Source: close review 2026-12-20: a manual backup leaves out unreadable items and still reports success
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: Judgment: the wording of a warning that players read.

**What to build:** a player who makes a manual backup learns that the app could not read some items (spec, Reading the library).

Today the backup build counts the items it could not read, and the manual path drops that count. A world with readable metadata shows as selected and is then missing from the file. Unreadable saves, entities, dictionaries and Avatars are not in the list at all. The dialog reports success either way.

**Approved rule:**

- The file is still saved.
- The selection step says how many items the app can't read and will leave out, when it knows of any.
- The last step says how many items were left out, in place of a plain success message.
- The 7-day reminder still restarts, because the player did save a backup. Otherwise it would ask again at every launch for items a new backup cannot fix.

## Acceptance criteria

- [ ] Test on the build: the count includes every selected item that could not be read, and leaves out bundled Avatars and Supporter Copies.
- [ ] RTL test: a library with an unreadable save shows the count in the selection step.
- [ ] RTL test: a selected world that cannot be read gives the last step its count. A clean backup shows the same success message as today.
- [ ] A file that holds no item at all, because none could be read, is reported as a failure and is not saved.
- [ ] A dev-route fixture opens each state. Frames in dark and light at 1280 and 390: `.scratch/frames/backup-left-out-<theme>-<width>.png`.
- [ ] The Backup & Restore help page says what the count means.

For you: read the new lines in the Backup & Restore dialog, in both themes.
