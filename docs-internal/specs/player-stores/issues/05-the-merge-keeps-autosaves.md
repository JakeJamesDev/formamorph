# 05: The Merge Keeps Autosaves

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: medium
Model rationale: Judgment that the gates cannot settle: the wording of the line about autosaves that stay behind, which players read before they decide. The rule itself exists and the spec settles it.

**What to build:** The merge brings autosaves over as autosaves, up to **Autosaves Kept** per world, and its offer says how many stay behind (Q5, Q7, Q12; spec, Autosave rule, Merge). Today it turns each one into an ordinary save.

Use the autosave rule that the restore already has. Do not write a second one. Write the offer's line from the spec's facts and the Writing Guide.

- [x] The desktop reader's save summary carries the autosave flag. — `profileMergeSource.test.mjs`, "tells an autosave from any other save"
- [x] In each world, an AppData autosave comes over only when it is among the newest **Autosaves Kept** of both sides together. It stays an autosave. — `autosaves.test.ts`, "brings over the newest of both sides as autosaves…"
- [x] A save on both sides counts once and is never over the limit. When the AppData copy replaces it, the folder's autosave flag stays. — `autosaves.test.ts`, "counts a save on both sides once…" and "keeps the folder's autosave flag…"
- [x] The rule uses the player's current setting, also while Autosave is off. — `ProfileMergeHost.test.tsx`, "applies the limit while Autosave is off"
- [x] The merge deletes no save on either side. — `autosaves.test.ts`, first test; the merge has no delete call
- [x] An autosave over the limit is not counted as new, replaced or kept. The offer shows the count on its own, and shows nothing when it is zero. — `autosaves.test.ts` for the counts, `ProfileMergeDialog.test.tsx` for the line
- [x] When only such autosaves are left, no dialog shows and the done marker is written. — `ProfileMergeHost.test.tsx`, "marks the merge done with no dialog…"
- [x] After **Not Now**, a higher setting and a restart, the new offer uses the new limit. — `ProfileMergeHost.test.tsx`, "uses a higher Autosaves Kept on the start after Not Now"
- [x] The merge still puts imported saves after each world's existing saves. — `autosaves.test.ts`, "puts a merged autosave after…"
- [x] The dev route of the offer shows the line. Frames: `.scratch/frames/merge-autosaves-desktop.png` (dark, 1280 px wide) and `.scratch/frames/merge-autosaves-narrow.png` (dark, 390 px wide). — both frames taken and read
- [x] Docs: the merge section of Saves and Backup. One changelog fragment. — both written

For you: Read the line in the merge offer. Does it tell a player what to do to keep more autosaves?

## Landed

**Not verified**

- No run against a real AppData profile in the desktop app. The tests use the reader's page code and a fake bridge.

**For you**

- Read the line in the merge offer. Does it tell a player what to do to keep more autosaves? Frames: `.scratch/player-stores-05/frames/merge-autosaves-desktop.png`, `.scratch/player-stores-05/frames/merge-autosaves-narrow.png`.
