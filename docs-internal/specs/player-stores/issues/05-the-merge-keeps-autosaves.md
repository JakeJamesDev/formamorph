# 05: The Merge Keeps Autosaves

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: medium
Model rationale: Judgment that the gates cannot settle: the wording of the line about autosaves that stay behind, which players read before they decide. The rule itself exists and the spec settles it.

**What to build:** The merge brings autosaves over as autosaves, up to **Autosaves Kept** per world, and its offer says how many stay behind (Q5, Q7, Q12; spec, Autosave rule, Merge). Today it turns each one into an ordinary save.

Use the autosave rule that the restore already has. Do not write a second one. Write the offer's line from the spec's facts and the Writing Guide.

- [ ] The desktop reader's save summary carries the autosave flag.
- [ ] In each world, an AppData autosave comes over only when it is among the newest **Autosaves Kept** of both sides together. It stays an autosave.
- [ ] A save on both sides counts once and is never over the limit. When the AppData copy replaces it, the folder's autosave flag stays.
- [ ] The rule uses the player's current setting, also while Autosave is off.
- [ ] The merge deletes no save on either side.
- [ ] An autosave over the limit is not counted as new, replaced or kept. The offer shows the count on its own, and shows nothing when it is zero.
- [ ] When only such autosaves are left, no dialog shows and the done marker is written.
- [ ] After **Not Now**, a higher setting and a restart, the new offer uses the new limit.
- [ ] The merge still puts imported saves after each world's existing saves.
- [ ] The dev route of the offer shows the line. Frames: `.scratch/frames/merge-autosaves-desktop.png` (dark, 1280 px wide) and `.scratch/frames/merge-autosaves-narrow.png` (dark, 390 px wide).
- [ ] Docs: the merge section of Saves and Backup. One changelog fragment.

For you: Read the line in the merge offer. Does it tell a player what to do to keep more autosaves?
