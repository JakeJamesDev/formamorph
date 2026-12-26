# 06: The Merge Brings Whole Mascots

Status: ready-for-agent
Blocked by: 04
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The spec settles each case, ticket 04 supplies the list write, and merge runs against a fake AppData bridge check the result.

**What to build:** The merge brings each custom Mascot over with its images, in one Mascots row. A player who already merged gets one more offer, for Mascots only, when there is something to bring (Q8, Q10, Q13; spec, Merge, Mascots are two halves).

- [ ] The new merge key `mascots` is in the list of Player Stores. The Mascot Images row is gone, and an old marker that names `mascotImages` has no effect.
- [ ] A Mascot that the folder lacks comes over with all its images and shows in the Mascot list.
- [ ] A Mascot on both sides keeps the folder's version. When the folder lacks one of its images and AppData has it, the Mascot counts as new and only the missing image is copied.
- [ ] An image that no Mascot uses is not copied.
- [ ] A Mascot installed from Supporter content is skipped and not counted.
- [ ] When the settings category copied the whole help settings first, each Mascot is in the list once and has its images.
- [ ] The active Mascot of a folder that has help settings does not change.
- [ ] When storage refuses the list, that Mascot is skipped with a reason and the merge goes on.
- [ ] A player whose marker lacks `mascots` gets an offer with the Mascots row only. With no Mascot to bring, no dialog shows and the marker gains the key.
- [ ] **Don't Merge** from an earlier version still ends every offer.
- [ ] The dev route's sample offer shows the Mascots row.
- [ ] Docs: the merge section of Saves and Backup. One changelog fragment.
