# 03: One File Through Library Arrival

Status: ready-for-human
Blocked by: 02
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk: 02 settles the concurrency, and the player text below is approved. The edited-copy question of the direct download is the example.

**What to build:** the module gains a file as its origin, and importing one file on the Main Menu uses it (spec: Q1, Q3, Q8, Q9, Q11, D3, D5, D7). This ticket owns the file origin, the "came from a file" and "player's own item" facts on the edited verdict, and the replace question that 05 reuses.

- [x] The failing test comes first for spec problem 2 (one file replaces an edited copy without asking). — Seen red first: `asks before one file replaces an edited copy`.
- [x] A file matches by listing first, then by library item id, and never by the content's own id. — Test: `matches by listing before library item id`.
- [x] A file that names a listing is stored as edited, with equal edit and download stamps. A replacement keeps the held item's listing and author stamps. — Tests: the new-file and replacement stamp cases in `libraryArrival.test.ts`.
- [x] The player's own item counts as edited: an unpublished item, and one the signed-in player published. — Table rows: unpublished, and published by the signed-in player.
- [x] The edited verdict says whether the copy came from a file and was not edited since. An editor save after the import turns that off. An unedited download never reads as "from a file". — Tests: `stops reading as from a file`, `never reads an unedited download`.
- [x] With no world using the copy, the app asks before it replaces an edited one. Cancel changes nothing. — Hook tests: the Cancel, Replace and dictionary cases.
- [x] With worlds using the copy, only the update review opens, and it shows the extra line when the copy is edited. Its Retry after a partial failure succeeds and writes one revision. — Hook tests: the extra line, and one revision across Retry.
- [x] A credits-only difference updates the credits. The edited mark and the revision do not change. — Test: `updates only the credits`.
- [x] A file never replaces a copy this app cannot read. The app refuses it. `heldState` reports an unedited locked copy as "replaceable" for a listing, so the file origin needs its own answer, "locked". — Table rows for locked copies, and a hook test.
- [x] A card's Avatar compares by its file hash, through the comparison from 02, and an exported entity with an Avatar comes back as "same". Cancel leaves no Avatar in the library. — Tests in `entityVrmCarry.test.ts` and the Cancel hook test.
- [x] The test table from 02 gains the file origin for both kinds. — `a file arriving as %s` runs both kinds.
- [x] Frames of the question and of the review with the extra line: `.scratch/frames/replace-question.png` and `.scratch/frames/review-edited.png`, dark theme, 1280 wide. — Both taken through the `importComponent` dev route.
- [x] A changelog fragment covers the new question. — `docs-internal/changelog.d/one-file-library-arrival.md`.

**Approved text** (use it exactly):

| Where | Text |
|---|---|
| Question title | Replace your library entity? / Replace your library dictionary? |
| Question body | Your library's “{{name}}” has changes. This file replaces it, and those changes are lost. |
| Buttons | Replace / Cancel |
| Update review, extra line | Apply Updates also replaces the changes in your library. |

## Landed

- `heldState` and `judgeArrival` take a file origin. `HeldItem` carries `fromFile`; `owned` marks the player's own item. A batch must check `owned` first.
- The replace question is `ReplaceLibraryItemDialog`, for 05 to reuse.
- Worlds ticked in Add to Your Worlds still get their copy when the item arrives before Import.
- Single and batch card imports on the Main Menu adopt a card's Avatar only where the card is stored.
- Frames: `.scratch/library-arrival-03/frames/replace-question.png`, `.scratch/library-arrival-03/frames/review-edited.png`.

**Not verified**

- The Main Menu wiring that passes the unadopted Avatar has no view test. Typecheck covers it.

**For you**

- Nothing.
