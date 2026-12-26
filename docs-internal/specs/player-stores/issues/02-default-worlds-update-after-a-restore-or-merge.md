# 02: Default Worlds Update After a Restore or Merge

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The review reproduced the fault and tried the fix, and tests at the default world loading seam check the result.

**What to build:** A default world that a restore or a merge brings back gets updates again. A default world that the player deleted stays gone (Q11; spec, Default world marks).

The fix sits in the loading of default worlds, so the restore and the merge get no code of their own. The order of the reads matters: the deleted marks first, then the stored ids.

- [ ] A test shows the fault before the fix: a default world is deleted, restored from a backup at an old version, and stays old when the app ships a newer one.
- [ ] A second test shows it for a mark that the merge copied from AppData over a world the folder keeps.
- [ ] After the fix, both worlds move to the shipped version at the next load.
- [ ] A deleted default world that was not restored stays gone, also after repeated loads.
- [ ] A world deleted between the two reads keeps its mark.
- [ ] A restored default world that the player had edited keeps the edits, as an edited default world does today.
- [ ] A stored default world that the browser cannot read is not replaced.
- [ ] One changelog fragment (Fixed).
