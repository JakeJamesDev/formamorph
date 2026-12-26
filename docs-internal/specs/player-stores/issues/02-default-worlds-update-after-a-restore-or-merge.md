# 02: Default Worlds Update After a Restore or Merge

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The review reproduced the fault and tried the fix, and tests at the default world loading seam check the result.

**What to build:** A default world that a restore or a merge brings back gets updates again. A default world that the player deleted stays gone (Q11; spec, Default world marks).

The fix sits in the loading of default worlds, so the restore and the merge get no code of their own. The order of the reads matters: the deleted marks first, then the stored ids.

- [x] A test shows the fault before the fix: a default world is deleted, restored from a backup at an old version, and stays old when the app ships a newer one. Verified: `updates again after a restore of an old version`; failed before the fix.
- [x] A second test shows it for a mark that the merge copied from AppData over a world the folder keeps. Verified: `updates again after the merge copies the AppData mark ...`; failed before the fix.
- [x] After the fix, both worlds move to the shipped version at the next load. Verified: both tests above pass.
- [x] A deleted default world that was not restored stays gone, also after repeated loads. Verified: `leaves a deleted default gone across repeated seed passes`.
- [x] A world deleted between the two reads keeps its mark. Verified: `keeps the mark of a default deleted between the two launch reads`.
- [x] A restored default world that the player had edited keeps the edits, as an edited default world does today. Verified: `keeps the edits of a restored edited copy across launches`.
- [x] A stored default world that the browser cannot read is not replaced. Verified: `does not replace a stored default it cannot read ...`.
- [x] One changelog fragment (Fixed). Verified: `docs-internal/changelog.d/player-stores-02.md`.

## Landed

Loading default worlds clears the mark of each stored default. It reads the marks before the ids, and again after, so a delete during the reads holds.

The restore tests run the real restore and the real settings merge. Each guard was put back as a bug and its test failed. The diff passed 100 lines, so two review agents ran.

**Not verified**

- Nothing.

**For you**

- Nothing.
