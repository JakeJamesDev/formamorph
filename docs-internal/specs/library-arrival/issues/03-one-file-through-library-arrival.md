# 03: One File Through Library Arrival

Status: ready-for-agent
Blocked by: 02
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk: 02 settles the concurrency, and the player text below is approved. The edited-copy question of the direct download is the example.

**What to build:** the module gains a file as its origin, and importing one file on the Main Menu uses it (spec: Q1, Q3, Q8, Q9, Q11, D3, D5, D7). This ticket owns the file origin, the "came from a file" and "player's own item" facts on the edited verdict, and the replace question that 05 reuses.

- [ ] The failing test comes first for spec problem 2 (one file replaces an edited copy without asking).
- [ ] A file matches by listing first, then by library item id, and never by the content's own id.
- [ ] A file that names a listing is stored as edited, with equal edit and download stamps. A replacement keeps the held item's listing and author stamps.
- [ ] The player's own item counts as edited: an unpublished item, and one the signed-in player published.
- [ ] The edited verdict says whether the copy came from a file and was not edited since. An editor save after the import turns that off. An unedited download never reads as "from a file".
- [ ] With no world using the copy, the app asks before it replaces an edited one. Cancel changes nothing.
- [ ] With worlds using the copy, only the update review opens, and it shows the extra line when the copy is edited. Its Retry after a partial failure succeeds and writes one revision.
- [ ] A credits-only difference updates the credits. The edited mark and the revision do not change.
- [ ] A file never replaces a copy this app cannot read. The app refuses it.
- [ ] A card's Avatar compares by its file hash, through the comparison from 02, and an exported entity with an Avatar comes back as "same". Cancel leaves no Avatar in the library.
- [ ] The test table from 02 gains the file origin for both kinds.
- [ ] Frames of the question and of the review with the extra line: `.scratch/frames/replace-question.png` and `.scratch/frames/review-edited.png`, dark theme, 1280 wide.
- [ ] A changelog fragment covers the new question.

**Approved text** (use it exactly):

| Where | Text |
|---|---|
| Question title | Replace your library entity? / Replace your library dictionary? |
| Question body | Your library's “{{name}}” has changes. This file replaces it, and those changes are lost. |
| Buttons | Replace / Cancel |
| Update review, extra line | Apply Updates also replaces the changes in your library. |
