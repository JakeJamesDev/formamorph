# Spec: Library Arrival

Status: done
Status note: Closed on 2026-12-21. Tickets 01–05 landed; the last landing is 0e07ed0b0. Review: one gap in D6 fixed in bdde25360, spec text corrected. Closed red: src/views/WorldEditor.statDescriptorRename.test.tsx, src/lib/statCodeExecutor.preludeCost.test.ts. Both pass when run alone; ticket 06 is open for them.
Spec session: library-arrival — spec

## Problem Statement

A player gets entities and dictionaries from three places: a Community Creations download, an imported file, and the items a downloaded world requires. Each path has its own rules for an item the library already holds, and the rules disagree.

- A batch import keeps a copy with changes, then counts that file as imported. The player believes the file landed.
- A single file replaces a copy with changes and never asks, when no world uses the copy.
- A World Editor import ignores the listing a file names. The player gets a second item, marked as their own work.
- A file exported from the player's own unpublished item makes a duplicate when it comes back in a batch or through the World Editor.
- A copy stored by a batch is marked as unedited, although the file may hold someone's changes. A later download then replaces it without asking.

For developers, two hand-written copies of the store rules exist. Three commits had to patch both.

## Solution

One module, **Library Arrival**, decides what happens when an entity or dictionary reaches the library. Every path judges an arrival by the same rules, and each path has one defined response:

| The library holds | Main Menu, one file | Main Menu, batch | World Editor, link on |
|---|---|---|---|
| Nothing that matches | Adds it | Adds it | Adds it, linked to its listing if the file names one |
| The same content | Says so, changes nothing | Skips it, and the summary says so | Links to the held item |
| Different content, not edited | Opens the update review if worlds use it, else replaces | Replaces it | Asks first |
| Different content, from a file and not edited since | Same as edited | Replaces it (Q12) | Asks first |
| Different content, edited, or the player's own item | Asks first, or the update review says the changes will be replaced | Keeps the copy and names the file | Asks first |

A Community Creations download still asks before it replaces an edited copy. A world download still keeps an edited copy without asking.

## Rulings

Settled in the grill on 2026-12-21. The user changed Q2 and Q11 the same day, after an adversarial review.

- **Q1 One file, edited copy:** the app asks first. The choices are replace or cancel.
- **Q2 Batch, edited copy:** the copy stays. The summary names the file as not imported and gives the reason. No new dialog. Q12 makes one exception.
- **Q3 Edited mark:** content stored from a file that names a listing is marked as edited, because the file cannot prove it matches the published version.
- **Q4 Kinds:** entities and dictionaries only. Avatars, presets and Mascots keep their download path.
- **Q5 World Editor:** its import goes through the same module.
- **Q6 World Editor, held item that differs:** the app asks whether the file replaces the library item, even when that item has no edits, because other worlds may use it. Yes updates the item and links the world's copy to it. Cancel imports nothing. When the item is the player's own and the open world already holds a linked copy, the question says that this copy changes too, unsaved edits included.
- **Q7 Batch, unedited copy that differs:** the file replaces it without asking. Worlds keep their content, and Check for Updates offers them the change.
- **Q8 Same content:** nothing is written, apart from credits (D3), and the edited mark does not change. The batch summary counts the file as already in the library, not as imported and not as a problem.
  When a batch stored nothing and only found the same content, the summary shows only the "already in your library" sentence, as a success. With skipped files too, the skip lines stay as today, and "already in your library" follows the count line. That summary is a warning, and an error only when every file was skipped. (Rulings from ticket 04.)
- **Q9 One file, edited copy, used by worlds:** the update review gains one sentence that says the library changes will be replaced. Apply Updates is the confirmation. There is no second dialog.
- **Q10 Name:** Library Arrival. It is in the glossary. Players never see it.
- **Q11 Own item:** a file that names the player's own item matches it, on every path. The item counts as edited, whatever its stored mark says. This covers unpublished items and items the signed-in player published.
- **Q12 Batch, copy from a file:** a batch replaces a copy that came from a file and was not edited since. Version 2 of a pack then replaces version 1. Every other path still treats that copy as edited (Q3). Q11 wins over this rule: the player's own item is always kept.

Derived while writing and reviewing this spec. The user saw these and approved the set.

- **D1 Two files for one listing in one batch:** the first is stored. The second is kept back and named, unless its content is the same (Q8). The batch remembers what it stored in the run, because Q12 would otherwise replace the first file silently.
  Two files that name the same library item id, with or without a listing, follow the same rule. The run remembers the listing and the library id each stored file names, so it also works when the first file made a new item. (Ruling from ticket 04.)
- **D3 Credits:** a file that differs only in credits has the same content. The credits of an unedited copy are updated, and its edited mark and revision do not change. A single file also updates the credits of an edited copy. A batch leaves an edited copy alone and counts the file as already in the library.
  In a batch, a copy that Q12 lets it replace also takes the new credits. A second file for an item this run stored changes no credits, because the first file wins. (Ruling from ticket 04.)
- **D4 Revision:** every content replacement gives the item a new revision. Today a confirmed download over an edited copy keeps the old edit stamp, so linked worlds are never told about the change. Q7 depends on this. A download with the same content renews the listing stamps and keeps the revision, so worlds get no empty update.
- **D5 Reason text:** messages say that the copy has changes, not that the player edited it, because the changes can come from a file.
- **D6 Fields a card cannot carry:** an entity card has no place for some entity fields, such as Routines and relationships. A replacement from a card keeps the held item's values for them. Without this, a replacement deletes them.
- **D7 Locked copy:** a listing download replaces an unedited copy this app cannot read, as today, and that repairs it. An edited one is refused. A file never replaces a locked copy, because its held fields cannot be read. The file rule is a change from today.
  A refused file shows the existing Update Required dialog. (Ruling from ticket 03.)

## User Stories

1. As a player, I want a single file import to ask before it replaces a copy with changes, so that I do not lose my work.
2. As a player, I want to cancel that question and find my copy untouched, so that a wrong file costs nothing.
3. As a player, I want the update review to say that my library changes will be replaced, so that I know what Apply Updates does.
4. As a player, I want one dialog and not two when worlds use the copy, so that the import stays short.
5. As a player, I want a batch import to keep my copies with changes, so that a large import is safe.
6. As a player, I want the summary to name each file it kept back and say why, so that I can import that file alone.
7. As a player, I want the imported count to include only files that were stored, so that I can trust it.
8. As a player, I want files I already have to be counted separately, so that a repeat import does not look like a failure.
9. As a player, I want a batch to refresh copies I did not change, including copies that came from files, so that I can update a whole pack at once.
10. As a player, I want a card import to keep the parts of my entity that a card cannot hold, so that an update deletes nothing.
11. As a player, I want one bad file to leave the rest of the batch unaffected, so that one failure does not cost the whole import.
12. As a player, I want a copy that came from a file to be protected from later downloads, so that changes inside the file are not lost.
13. As a player, I want a download to ask before it replaces a copy with changes, as it does today.
14. As a player, I want that question before the download starts, so that I do not wait for content I decline.
15. As a player, I want a world download to finish without questions about its required items, as it does today.
16. As a player, I want a required item to follow my edited copy, so that my version is used.
17. As a player, I want a listing with a blank name to download under its listing name, so that the download does not fail.
18. As a player, I want my edited copy from a newer app version to stay untouched, so that this app never damages my changes.
19. As a player, I want a clear refusal when a file or listing needs a newer app, so that I know to update.
20. As a player, I want Check for Updates to offer a replaced item's new content to my worlds, so that they do not stay behind without notice.
21. As a world author, I want a World Editor import to use the library item I already hold for that listing, so that I do not get a duplicate.
22. As a world author, I want the app to ask before an editor import changes a library item, so that my other worlds are not surprised.
23. As a world author, I want an identical file to link to the item I hold, so that no question appears when nothing would change.
24. As a world author, I want cancel to leave both the world and the library unchanged, so that I can back out.
25. As a world author, I want an imported component to keep its listing, so that it is not shown as my own work.
26. As a world author, I want to import with the link off exactly as today, so that I can have an independent copy.
27. As an author, I want to export my own item and import it again without a duplicate, so that a file can carry my work between sessions.
28. As an author, I want an older export of my own item, published or not, to never replace the newer item without asking, so that I do not lose work.
29. As a player, I want imported credits to stay with the item, so that the original creator is named.
30. As a player, I want the large-picture prompt to work as it does today, so that imports stay small.
31. As a developer, I want one place for the arrival rules, so that a fix reaches every path.
32. As a developer, I want to test the rules without a rendered screen, so that every combination is cheap to cover.

## Implementation Decisions

**The module.** Library Arrival takes a kind, the content, and its origin. It compares them with the library and returns a verdict. It writes nothing until the caller commits.

- **Origin** says where the content came from: a listing with its update stamp and author, or a file with the listing and library item it names. The module reads what it needs from the origin. There are no mode flags.
- **Verdicts:** new, same, replaceable, edited, locked. All but new carry the held item. "Edited" also says whether the copy only came from a file (Q12) and whether the item is the player's own (Q6, Q11).
- **Commit** stores the content. It returns the library item with its revision, and the content as stored. Callers that write worlds use the stored content, never the file's, or the worlds lose the fields D6 keeps.
- **Dialogs and toasts stay with the callers.** The module never opens one.

**Comparing content.** A wrong answer must fall on "different", never on "same".

- A listing is compared in full form. It carries every field, so a download can restore one that a card dropped.
- A file is compared with the held item in the form that item would export. Placeholders, shared placeholders and blueprints count, although the comparison for world copies leaves them out.
- For entities, opening ids do not count. A picture is compared without the card's embedded data. A portrait the export generated counts as no portrait. An Avatar is compared by its file hash.
- Fields a card cannot carry are left out. The comparison and the replacement (D6) read one shared list of them.
- A replacement from a card keeps the held id of each matching opening, because Routine Conditions can name it. An opening matches by the id the card carries. An opening still unmatched then matches by identical content. Each held opening matches once. (Ruling from ticket 01.)
- A replacement follows the same portrait rule as the comparison: when the file's portrait is generated art, the replaced item has no portrait. The app detects that art from the file's own source ids, name and placeholders. When it is not sure, the picture is a real portrait. A new import keeps the art, as today. (Ruling from ticket 01.)
- The module's commit merges every card into the held entity, on every path.

**"From a file, not edited since" (Q12).** No new field is needed. The copy has the edited mark, and its edit stamp equals its download stamp. A later editor save moves only the edit stamp. A listing download can write equal stamps too, so the edited mark must be checked as well.

**Matching.** The listing is matched first, then the library item id. This is the rule the single-file import already uses. The content's own id is never matched, because two listings can share one.

**Stale verdicts.** A dialog can stay open while the item changes elsewhere. Commit passes the held revision it expects, and the store checks it in the transaction that writes. If the item changed or is gone, commit writes nothing and returns the new verdict, and the caller acts on that.

A single file with a stale verdict is judged again from the start, with the content already read. An unedited or missing copy that no world uses is then written without a question. An edited copy asks again. When worlds use the copy, the review closes and opens again with fresh rows. Worlds the player ticked in the import dialog still get a linked copy when the file ends as stored or the same. A ticked world that already links the item gets no second copy. After a cancel or a refusal, the ticked worlds get nothing. (Rulings from ticket 03.)

**Retry.** The update review needs the new revision before it commits, and its Retry commits again. The caller can therefore supply the revision. A repeat commit with the same revision succeeds and is not stale.

**Held state before content.** The module can report the held item's state from the origin alone. The direct download needs this to ask before it fetches (story 14).

**What commit writes:**

- A listing download is stored as unedited, with the listing's update stamp and author.
- A file that names a listing is stored as edited, with equal edit and download stamps (Q12). A replacement keeps the held item's listing and author stamps.
- A file that names no listing and replaces an item that has one moves only the edit stamp and sets the edited mark. It never reads as "from a file", so a batch keeps it. (Ruling from ticket 03.)
- A file that names no listing and matches nothing becomes the player's own item, as today.
- Every content replacement writes the edit stamp, because the store never clears an old one (D4).
- A download of the same content renews the listing stamps and keeps the revision (D4).
- A listing download with the same content also clears the edited mark, because the copy now matches the published version. Q8 keeps the mark for files only. If the credits of an edited copy differ, a direct download writes the listing's credits, because the player said yes to the replacement. A required item or an add-on leaves that copy, its credits and its mark alone. (Ruling from ticket 02.)
- For a listing, only the stored edited mark counts. Q11 covers files only. Every editor save and World Editor write-back sets that mark, so a download never replaces the player's unpublished edits without asking. (Ruling from ticket 02.)
- A yes covers only the revision the player saw. If the copy changes during the fetch, the app asks again and keeps the fetched content. A "new" verdict is also checked in the write transaction. (Ruling from ticket 02.)
- The name falls back from the content to the listing to the untitled text, on every path.
- The newer-content gate and the credit split run inside the module.
- The Avatar is adopted only in commit. Callers pass it on unadopted, so a canceled, skipped or kept file leaves no Avatar behind.

**Callers:**

| Caller | On "edited" | On "replaceable" | On "locked" |
|---|---|---|---|
| Direct download | Asks, before the fetch | Replaces | Offers the app update |
| World's required item or add-on | Follows the held copy | Replaces | Fails that item, as today |
| One file | Asks, or opens the update review | Replaces, or opens the update review | Refuses |
| Batch | Keeps it and names the file, except under Q12 | Replaces | Keeps it and names the file |
| World Editor, link on | Asks | Asks | Refuses |

"Locked" follows D7: a listing download gets it only for an edited copy, and a file gets it for any copy this app cannot read.

- The World Editor commits only after Connect World References is confirmed. Cancel there leaves the library and the world unchanged. A stale verdict at that point asks again.
- Connect World References shows no Back button for a file import, with the link on or off, because Back opens the library picker. Add from Library keeps it. (Ruling from ticket 05.)
- An import always adds its own copy, also when the world already holds a linked copy, as Add from Library does. A replaced own item also updates the existing copy. A replaced item from another author leaves the existing copy as it is, and Check for Updates offers the change. (Ruling from ticket 05.)
- The update review stays the one place that rewrites worlds. It takes the module's verdict and commits through the module.
- The direct download hook still serves Avatars, presets and Mascots. Only its entity and dictionary paths move to the module. A download of the same content keeps the "Downloaded" toast. (Ruling from ticket 02.)
- The picture-size prompt stays in the caller and runs before the verdict, as the single-file import does today. The held copy may hold resized pictures, so the module must compare the resized content. A player who picks another size gets "different content".
- The replace question in the World Editor opens after the same short pause that downloads use between two questions, because Replace opens over the button the player just clicked. (From ticket 05.)
- The batch summary gains a count for files already in the library. Kept files use the existing skipped-file list with a written cause.
- The old store function and the second copy of its rules are deleted.

**No export-shape change.** World, save and component files keep their form. The library record gains no field.

**Copy.** New text is needed for the single-file and World Editor questions, the review sentence, the kept-file cause and the "already in your library" count. The user approved this text on 2026-12-21; tickets 03, 04 and 05 hold it. The World Editor dialog says today that the file becomes an item the author owns. For a file that names a listing, it shows the existing explanation for another author's item instead.

## Testing Decisions

A good test here gives the module an arrival and a real stored library, then reads the verdict and the stored record. It does not check which internal function ran.

**Main seam: the module's interface.** Tests run against the real storage services on a fake IndexedDB, as the current tests for the store function do. One table crosses each origin with each held state, for both kinds. Those existing tests move to this seam.

**Caller seams, all existing.** Each caller gets only the tests that show it acts on a verdict correctly:

- the single-file import hook
- the direct download hook
- the download coordinator
- the World Editor linking hook
- the import summary function

The batch loop lives in the main menu view and has no test for kept copies. Move the loop's decision into a function that the summary tests can call. Do not render the main menu to test it.

**Reproduce first.** These problems were found by reading the code. Write the failing test for each before the fix:

1. A batch counts a kept file as imported.
2. A single file replaces an edited copy without asking.
3. A World Editor import makes a second, unlinked item.
4. An own unpublished item is duplicated by a batch.
5. A blank content name fails a direct download.
6. A confirmed download over an edited copy leaves linked worlds uninformed.
7. A card replacement deletes the fields a card cannot carry.
8. A file that differs only in a placeholder value counts as the same.

If one does not reproduce, record that in the ticket and drop its fix.

**Export, then import.** An unchanged item must come back as "same". Cover an entity with a portrait, without one, with openings, and with an Avatar, and a dictionary. One changed placeholder value must come back as "different".

**A guard for new fields.** A test must fail when an entity field is neither in the card nor in the shared list of fields a card cannot carry.

**Other cases the table must hold:** a stale verdict at commit, a repeat commit with the same revision, two files for one listing in one batch, version 2 of a file pack, credits-only differences, the player's own published item, and a locked copy with and without edits. The World Editor tests also cover cancel at the connection step, and an open world that already holds an edited linked copy.

## Out of Scope

- Avatars, presets and Mascots.
- Whole-world downloads and world files. Only the entities and dictionaries a world requires are covered.
- The six other candidates from the architecture review.
- A choice to keep both items. One copy per listing stands.
- A batch dialog that asks about each file or about all of them.
- Detecting that a file is older than the held copy. Files carry no comparable stamp.
- Repairing duplicates that earlier imports already made.
- Adding the missing entity fields to the card format. That changes the export shape. Until then, a card imported as a new item lacks those fields.
- Repairing copies that already lost fields.
- SillyTavern cards and persona backups. They name no listing or library item, so a repeat import still adds another entity and lorebook.
- Write-back between a world and the library, where the last save wins.

**Known limits.**

- A file names no author. An author who imports their own published file as a new item sees it as someone else's until they download the listing.
- Generated art follows the app font. After a Font change, an unchanged card without a portrait reads as different.
- Content with placeholder values in the old format gets new value ids at each conversion. A repeat download of it reads as different and gives linked worlds an update.
- While signed out, the app cannot recognize an item downloaded from the player's own listing as theirs, so Q11 does not protect it.

## Further Notes

- The two store sequences were first recorded as a proposal in ticket 06 of the `linked-world-content` spec. The silent batch keep came from the fix in its ticket 11.
- The refusal to replace an edited copy from a newer app is Q54 of the `newer-content-gate` spec. It stands.
- Build the comparison, the card replacement and the Avatar handling first. Every caller depends on them.
- An adversarial review and a mediator checked this spec against the code on 2026-12-21. Both read the code and ran nothing.
- No ADR. The rules are easy to change once they live in one place.
