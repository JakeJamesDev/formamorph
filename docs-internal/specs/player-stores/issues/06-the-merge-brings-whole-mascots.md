# 06: The Merge Brings Whole Mascots

Status: ready-for-human
Blocked by: 04
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The spec settles each case, ticket 04 supplies the list write, and merge runs against a fake AppData bridge check the result.

**What to build:** The merge brings each custom Mascot over with its images, in one Mascots row. A player who already merged gets one more offer, for Mascots only, when there is something to bring (Q8, Q10, Q13; spec, Merge, Mascots are two halves).

- [x] The new merge key `mascots` is in the list of Player Stores. The Mascot Images row is gone, and an old marker that names `mascotImages` has no effect. — ProfileMergeHost.test: an old marker naming `mascotImages` still offers the Mascots row alone.
- [x] A Mascot that the folder lacks comes over with all its images and shows in the Mascot list. — mascotsCategory.test: whole Mascot with its images.
- [x] A Mascot on both sides keeps the folder's version. When the folder lacks one of its images and AppData has it, the Mascot counts as new and only the missing image is copied. — mascotsCategory.test: folder version kept, only the missing image copied; unreadable folder image rewritten.
- [x] An image that no Mascot uses is not copied. — mascotsCategory.test: unused image stays behind.
- [x] A Mascot installed from Supporter content is skipped and not counted. — mascotsCategory.test: Supporter Mascot skipped.
- [x] When the settings category copied the whole help settings first, each Mascot is in the list once and has its images. — mascotsCategory.test: settings category first, each Mascot listed once.
- [x] The active Mascot of a folder that has help settings does not change. — mascotsCategory.test: active Mascot unchanged.
- [x] When storage refuses the list, that Mascot is skipped with a reason and the merge goes on. — mascotsCategory.test: refused list skips the Mascot with a reason.
- [x] A player whose marker lacks `mascots` gets an offer with the Mascots row only. With no Mascot to bring, no dialog shows and the marker gains the key. — ProfileMergeHost.test: both marker cases.
- [x] **Don't Merge** from an earlier version still ends every offer. — Unchanged behavior. `profileMerge.test.mjs` covers the declined marker; `ProfileMergeDialog.test` covers the button.
- [x] The dev route's sample offer shows the Mascots row. — `ProfileMergeDialog.test` renders the dev route sample. Not checked in the live preview.
- [x] Docs: the merge section of Saves and Backup. One changelog fragment. — Merge section of Saves and Backup; `changelog.d/player-stores-06.md`.

## Landed

The `mascots` category replaces the images-only one. Three mutations each turned their test red (readable check, commit wait, reader catch).

Also changed:

- `putMascotImage` now waits for the commit.
- The merge reader sends an unreadable file as null. Avatars now skip such an item instead of stopping the merge.

**Not verified:**

- The dev route in the live preview. The hidden Browser pane did not load it.
- A real desktop merge from an old profile.

**For you:**

- Nothing to decide.
