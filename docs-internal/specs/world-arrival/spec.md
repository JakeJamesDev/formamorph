# Spec: World Arrival

Status: done
Status note: Closed on 2026-12-27. Tickets 01–06 landed; the last landing is 11932b06b. Review: two gaps fixed in 5070b1a3f, spec text corrected. Closed red: src/components/prompt/CodeArea.test.tsx (outside this effort; its cause, a real Escape bug, is fixed after the close).
Spec session: world-arrival — spec

## Problem Statement

An entity or dictionary can enter a world in six ways. Each way has its own code, and each one forgets something different. The player or author then has a copy in the world that is missing parts.

| How the entity enters the world | Avatar | Images and sound | Blueprint chips in its text | Blueprints, Skills and Body it uses |
|---|---|---|---|---|
| World Editor, Add from Library or Import | Placed | Placed | Removed, with a notice | Library form (see below) |
| World Editor opens, and an owned library item changed | Placed | Placed | **Left in** | Library form |
| Check for Updates, Update | Placed | Placed | **Left in** | Library form |
| Main Menu file import into ticked worlds | **Not placed** | **Not placed** until the world next loads | Removed, with a notice | Library form |
| World Doctor, Replace | **Not placed** | Placed | **Left in** | Library form |
| World update, Keep Mine or Unlink | Carried since 853160000 | Carried since 853160000 | Not affected | **Lost** |

"Library form" means that the item brings what a library item can carry, and the world supplies the rest. That is settled and does not change.

What the player sees:

- An Avatar that is not placed shows on this device only. Anyone else who gets the world sees no Avatar.
- A Blueprint chip left in an entity's text does not belong there. Blueprint chips work only in Blueprint text and copy values.
- After a world update, an entity the player kept can lose its linked traits and stats, its Skills, and its Body. The player chose Keep Mine to prevent exactly that.

For developers, the same steps are written out in several places, in different orders. A new kind of content must be added to each one, and nothing fails when one is missed.

## Solution

One module, **World Arrival**, puts an entity or dictionary into a world. All six paths use it, so all six give the same result:

- The Avatar goes into the world's Avatar store, and the images and sound go into its Media List.
- Blueprint chips that do not belong in the text are removed, and the same notice says so.
- An entity kept through a world update keeps the Blueprints, Skills and Body it uses.
- A world that already has an unplaced library Avatar is repaired when the World Editor opens it. A short notice says so.

## Rulings

- **Q1 Order:** the Keep Mine and Unlink media loss was fixed first, in its own commit (853160000). The module replaces that code and keeps its tests.
- **Q2 Kinds:** entities and dictionaries. Dictionary covers stay embedded, as `shared-media-list` Q1 says.
- **Q3 Keep Mine carries what the entity uses:** the Blueprints, Skills and Body, under their old ids, as shared placeholders are carried today. Unlink in a world update follows the same rule.
- **Q4 Repair:** worlds that are already affected are repaired when the World Editor opens. The world shows as changed until it is saved, by the author or by Autosave (D9). See D1 for what is left to repair.
- **Q5 How far to follow:** follow carried parts to other Blueprints, Skills and Bodies with their slots, and to the Effects they apply. Stop at Global Stats, Global Traits, items and locations. Those stay the author's.
- **Q6 Blueprint chips:** every path from the library or a file removes chips that name one of the world's Blueprints from the entity's own text, and shows the same notice. A dictionary's text follows the same rule. Keep Mine and Unlink change no text.
- **Q7 Repair notice:** the repair shows a short notice, as library sync does.
- **Q8 Name:** World Arrival. It is in the glossary. Players never see it.
- **Q9 Tests:** one test table on the module, and thin tests on the callers.

Derived while writing this spec. Each follows from a ruling above or from a fact in the code.

- **D1 Only Avatars need the repair.** The world migration already moves embedded images and sounds into the Media List each time a world loads. A probe on 2026-12-27 confirmed it. The repair therefore places library Avatar picks only.
- **D2 Avatar missing from this device:** an arrival with a library Avatar this device does not have becomes no Avatar, as today. The repair leaves such a pick as it is, because another device may still hold the Avatar.
- **D3 Same id in both versions of the world:**
  - Image, sound, Blueprint, Skill, Effect, Slot, Body: the author's new version wins, and it stays where the author put it.
  - Avatar with a different file: both are kept, and the kept entity uses the player's. The Media tab can swap an Avatar's file under its id.
- **D4 A Blueprint placeholder counts as a Blueprint.** A kept entity's Copy reads its Blueprint placeholder live. A probe on 2026-12-27 showed that this Blueprint is lost today, together with its folder.
- **D5 A new version with no Bodies takes none.** The first Body in a world is the Default for every entity. Carrying one into a world without Bodies would give slots to the whole cast. The kept entity then has no slots in that world. This limits Q3. The user confirmed it on 2026-12-27.
- **D6 The library item loses the chip too.** When an author owns the library item, the next world save writes the cleaned text back to it. The probe showed one write-back. Add from Library already does this today. The chip works in no library item, so nothing useful is lost.

From the adversarial review of 2026-12-27. The user confirmed each one.

- **D7 No Body pick means the Default.** An entity with no Body pick stays on the Default, so it takes the new version's Default. Only a Body that the entity picks, or that a carried row sets, is carried.
- **D8 A declined update stays declined.** Keep Mine on an entity the player did not edit records only the revision they declined. The next world update then finds nothing to ask about and writes the author's version over it. The review must list such a copy, and start it on Keep Mine. For world updates, this replaces the `linked-world-content` rule that a kept revision returns only when the source changes. Check for Updates keeps that rule. The library can still hold the copy's own revision when the player declines, because the library item has the player's edits or the source could not be installed. The decline is then recorded as a reviewed revision equal to the copy's own revision. No new field is needed.
- **D9 Autosave can save the repair.** Autosave is on by default and saves about 30 seconds after the last change. It treats the repair like a library sync. A world that was never saved by hand, and a bundled world nobody edited, still wait for a save by hand.

## User Stories

1. As a player, I want an entity I import from a file into my worlds to bring its Avatar, so that the world shows it.
2. As a player, I want that Avatar stored in the world, so that it still shows after I delete it from my library.
3. As a player, I want an imported entity's images in the world's Media List, so that I can manage them in the Media tab.
4. As a player, I want an image the world already has to be reused, so that the world does not grow.
5. As a player, I want one Avatar used by two imported entities to be stored once, so that the world stays small.
6. As a player, I want a file imported into three worlds to give the same result in each, so that I can trust the import.
7. As a player, I want one world that fails to leave the others unaffected, so that one error does not cost the whole import.
8. As a player, I want an entity I keep in a world update to keep its images, sound and Avatar, so that Keep Mine means what it says.
9. As a player, I want it to keep its linked traits and stats, so that it plays as before.
10. As a player, I want it to keep its Skills and the Effects they apply, so that its fights work as before.
11. As a player, I want it to keep the Body it picks and that Body's slots, so that its equipment still fits.
12. As a player, I want it to keep the placeholder values it copies from a Blueprint, so that its text still reads correctly.
13. As a player, I want the same for an entity I unlink in the update, so that Unlink loses nothing.
14. As a player, I want the kept entity's text left exactly as it was, so that I find my own words.
15. As a player, I want to keep an entity with Keep Mine through many updates in a row, so that a second update loses nothing either.
16. As a player, I want the author's new version of a shared Skill or Blueprint to win, so that the update still updates the world.
17. As a player, I want an update to add only what my kept entities use, so that removed content does not come back.
18. As a player, I want the rest of the cast to be unaffected by what my entity brings, so that the author's world works as designed.
19. As a player, I want a dictionary I keep to bring the shared placeholders it uses, as it does today.
20. As a world author, I want World Doctor's Replace to place the Avatar of the item I pick, so that my readers see it.
21. As a world author, I want Replace to place and clean the same things as Add from Library, so that a repair is a full repair.
22. As a world author, I want every path to remove Blueprint chips that do not belong in the text, so that players never see a broken chip.
23. As a world author, I want a notice when chips are removed, so that I can check the text.
24. As a world author, I want one notice for one action, so that three imported entities do not show three notices.
25. As a world author, I want an already affected world repaired when I open it in the World Editor, so that I do not have to find each entity.
26. As a world author, I want a short notice about that repair, so that I know why the world shows as changed.
27. As a world author, I want no notice and no change when there is nothing to repair, so that opening a world stays clean.
28. As a world author, I want Exit Without Saving to discard a repair that is not saved yet, so that I can refuse it.
29. As a world author, I want an Avatar this device does not have to stay picked, so that my other device can still place it.
30. As a world author, I want an entity I add to keep the connections I chose, as it does today.
31. As a world author, I want a failed file read to leave the world as it was, so that I can try again.
32. As a world author, I want edits I make during a slow import to stay, so that the import does not undo my work.
33. As a developer, I want one place for these rules, so that a fix reaches every path.
34. As a developer, I want a new kind of content to be added once, so that no path forgets it.
35. As a developer, I want to test the rules without a rendered screen, so that each combination is cheap to cover.

## Implementation Decisions

**The module has two steps.**

- **Load** is asynchronous. It takes the arriving items and the world's current stores. It reads the library Avatars, hashes the images and sounds, and hashes stored Avatars that have no hash. It writes nothing. If a read fails, it fails as a whole. An Avatar the library holds but can't read is a failed read. An Avatar the library does not hold is not (D2).
- **Apply** is synchronous and pure. It takes a world, a list of arrivals and what Load read. It returns the changed world and the number of chips it removed.

They are separate because a stored world is changed inside one database transaction, which cannot wait for file reads. Apply works on the world as it stands at that moment, so edits made during Load are kept.

**Three kinds of arrival, one Apply.**

| Arrival | What it carries | Used by |
|---|---|---|
| Add | The item, its library source if it is linked, and the author's connection answers | Add from Library, World Editor import, Main Menu file import |
| Update | The id of the copy in the world, and the library item to take content from | Library sync, Check for Updates, World Doctor Replace |
| Keep | The previous world in its current form, and the id of the copy to keep with its Keep Mine or Unlink answer | World update |

- An Add or an Update converts from library form to world form. A Keep moves world form between two versions of one world, so it converts nothing.
- One call can take several arrivals. Each one sees what the ones before it added, so two copies share one new placeholder or file.
- Apply changes only the parts of the world it must. A part with no change comes back as the same object. The callers use this to decide what to write and whether the world changed.
- Apply never opens a dialog, shows a notice or writes to storage. The callers do that.
- An Add or an Update changes only its own copy. It never touches another entity's Avatar pick. Before this effort, one synced copy removed every pick this device could not read.
- The repair is a separate function of the module, not an arrival. It has its own Load, which reads only Avatars, and uses the same placement. It leaves a pick this device can't read (D2).

**Order inside an Add or Update.** The order is: Avatar, images and sound, Blueprint binding, placeholders, chip removal, places, owned traits and stats. Add from Library uses it today. An Update did the places first and the Avatar and images last before this effort. Both chip counts are added together: chips lost in binding, and chips removed from the text. Before this effort, an Update discarded the first count.

**What does not change:**

- An Update keeps the fields a world owns on its copy, such as its folder, places, Skill list (`skills` R25) and Body pick (`bodies-and-equipment` Q62). Places here means the stored list of an entity with no kind. An entity with a kind takes the library item's Routines, mapped through the copy's connections (`entity-places` Q30, Q31). A Replace with an item from another world can therefore leave it with no Start.
- Skill ids travel raw, and an unknown id does nothing (`skills` R20).
- Files go only into a world that has a Media List (`shared-media-list` Q26). A stored world without one gets its list the next time it loads.
- Blueprint chips stay in copy values and in the entity's own trait text (`blueprints` Q73, Q78, Q85).
- Connect World References, its questions and its answers.

**What a Keep carries.** Start from the kept entity, then follow each carried part in the same way.

| From | Follow to |
|---|---|
| Entity | Its own traits, stats and groups; linked Blueprint traits, stats and groups; the Blueprint of each Copy; Blueprint and shared placeholders its text and pins use; Skills in its list; the Body it picks; its images, sound and Avatar |
| A trait of its own, a Link's Overrides, or a trait a Link brings | Rows that apply an Effect, grant a Skill or set a Body; Blueprint stats its rows name; Blueprint and shared placeholders its text and pins use |
| Linked Blueprint group | Every trait or stat inside it, the groups below it, and the placeholders the group text uses |
| Blueprint stat or placeholder | Blueprint and shared placeholders its text, values and pins use |
| Skill | Effects its rows apply; a Blueprint stat it costs or changes |
| Effect | Skills it grants, the Body it sets, Blueprint stats it changes |
| Body | Its Slots, and its Custom Image |
| Dictionary | Shared placeholders its entries use, as today |

- A row that can only act on the kept entity does not bring a Blueprint stat when the entity owns a stat with that id. This covers its trait rows, a Skill's cost, a Skill's rows on the user, and every row of a Skill whose target is Self. A Skill row that can act on someone else brings the stat, and so does every Effect row, because an Effect can land on another entity. How the walk reached a Skill does not matter, also when an Effect grants it to another entity. That entity can use the stat only if it owns it or links it, and a kept entity's own Links bring their Blueprints.
- A Remove Effects row is not followed. It does nothing when the Effect is not in the world.
- A row that gives a trait is not followed. It names a trait from the holder's own list, which the walk already covers.
- Conditions are not followed. They can name items, locations, other entities and World Options, which stay the author's (Q5).
- Script text is not followed. A script finds content by name, and the module does not read code.
- If the new version already has a part with that id, the author's part stands and the walk stops there (D3). Each part is visited once, so a cycle ends.
- A carried Blueprint or Blueprint group keeps its folder only when that folder is carried too. Otherwise it goes to the top of the Blueprints folder. It never goes into a folder of the new version: a Link to a group reads everything in it, so the author's entities would gain the part.
- A carried Skill or Effect keeps its folder when the new version has it, and goes to the top level when it does not. A carried shared placeholder keeps its folder when the new version has that folder outside Blueprints, and goes to the top level when it does not.
- If the new version has no Blueprints folder of that kind, the previous one is added. If it has one with another id, that one is used. A world has at most one of each.
- Carried parts go at the end of their list. The first Body is the Default, so a carried Body must never be first (D5).
- A carried part keeps its name, even when the new version has another part with that name. Only Media List names are made unique, because the list requires it.
- The kept copy takes the place of the copy with the same id. If there is none, it takes the place of a copy that follows the same listing. If the world no longer requires the listing, it can take the place of the unlinked copy with the same name. Otherwise it is added. Two kept copies never take one place. All id matches are made first, for every kept copy. A match by listing or by name never takes an item whose id belongs to another item in the previous world, because that place is the other item's.

**The repair** runs when the World Editor opens a world, next to library sync but not inside it. It runs when nothing is linked, and when the library items can't be read. It runs once for each world loaded from storage, so Reload after a save in another tab runs it again. Exit Without Saving does not. It places every library Avatar pick this device can read and is allowed to use in this world. If a read fails, the world stays as it was, and the next opening tries again. It never marks a copy as a Local Replacement. A repaired world counts as changed. The normal World Editor save and exit rules then apply, Autosave included (D9).

- **Failed read:** the author sees the same notice as when library sync can't read the Avatar library. If both fail in one opening, it shows once.
- **Count:** the repair notice counts the Avatars the entities now use, each once. Two entities with one Avatar count as one. An Avatar the world already held counts too, so the notice must not say that the world gained a file.
- **Supporter Copies:** a pick of an Avatar that was saved from another world's Supporter Copy stays as it is, with no notice.
- **Once per load:** every load of a world counts, whatever it came from, except the rollback of Exit Without Saving. After a finished repair, a later opening in the same load does nothing, also in play. A repair that failed, or that the author closed before its read ended, is not finished.
- **Library sync at the same time:** a repair is not an author's edit. In sync's record of a copy, the repair changes the Avatar pick only, so an edit made earlier still counts.

**The callers.**

- **World Editor linking:** Add, Import and library sync call the module, then write the parts that changed. Each one reads the world again after Load, never the world as it was when Load began. Library sync does not mark a copy as a Local Replacement. If the author edits a copy while sync loads its files, sync skips that copy, and its revision stays behind. The last save then wins (`owned-link-write-back`): a world save writes the edit to the library item. A later sync before that save keeps the edit too. Only an edit to content that an Update replaces counts. After a change to a field the world owns, such as the folder, sync still updates the copy and keeps that change. Otherwise the next world save would write the old content over the newer library item. Sync writes nothing while a load of the world is not on screen yet, because it would write old copies over the loaded world. Each load starts its own sync, with its own record of how the copies looked. The repair can give a reloaded copy another Avatar id, which an older record would read as an edit.
- **Check for Updates:** the open-world branch and the stored-world branch both call the module. Keep Mine and Unlink there only change the link record, so they are not arrivals. A review can hold two copies of one item in the open world. Each row works on the world as the row before it left it, not on the last rendered world. One Apply Updates shows one chip notice, and its count is the sum over the rows that succeeded. Retry is a new action with its own notice.
- **Main Menu file import:** Load runs once for each world, before its transaction. A world that fails is reported by name, and the others continue, as today. One import shows one chip notice, after the last world and the last Connect step (story 24). Its count is the sum over the worlds that took the copy. One case shows two notices: the library gained the item while the import dialog was open, so the update review opens first and the add follows. The review and the add then each show their own count, because they change different worlds.
- **World Doctor Replace:** calls the module with an Update. Remove and Unlink stay as they are.
- **World update:** brings a copy of the previous world to its current form first, as a load does, because a stored world can hold an older shape. It then calls the module with one Keep for each protected copy. Each listed copy has its own row and its own answer, also when two copies follow one listing. A copy whose player declined a revision is always listed, and starts on Keep Mine (D8). When a source can't be installed, every listed copy of it is kept. A copy that is not listed holds nothing of the player's, so it takes the new version, as today. Only an answer of Keep Mine records a decline. A copy that is kept because its source failed, after the player chose Update, records none. When one listing has several rows, each row shows the copy's own name in this world.

The callers hold no placement steps of their own. The helper functions that place one file or bind one Blueprint stay, and the module uses them. Play-only code that binds a stored Persona keeps its own use of them.

**Supporter content.** The checks that decide which item can enter which world stay in the callers and run first.

**No export-shape change.** World, save and component files keep their form.

**Copy.** The repair notice is new text. Write it from the Writing Guide and get the user's approval in the ticket. The chip notice says "from the new content", which fits every arrival.

## Testing Decisions

A good test here gives the module a world and an arrival, then reads the returned world. It checks what a player would find: the picture an entity shows, the Avatar it resolves to, the traits and Skills it plays with. It does not check which helper ran.

**Main seam: the module's interface.** Each test runs Load, then Apply. The Avatar library is the real storage service on a fake IndexedDB. One table crosses the arrivals with the content:

- **Arrivals:** Add, Update, Keep with Keep Mine, Keep with Unlink.
- **Content:** Avatar, image, Layered Image, sound, Blueprint chip in text, Copy of a Blueprint, linked trait, linked stat, linked group, Skill, Effect, Body with a Custom Image, dictionary.

**Caller tests stay thin.** Each caller keeps only the tests that prove it calls the module and acts on the result: the right parts are written, the notice shows once, and a failure is reported. Tests of the rules themselves move to the table. Delete a caller test only when the table has the same case.

- the World Editor linking hook
- the update run, for an open world and for a stored world
- the add to a stored world
- the World Doctor repair
- the world update review

Caller cases that the table cannot hold:

- World update: Keep Mine on a copy nobody edited, then a second update that changes only the world. The copy stays.
- World update: a previous world stored with the old trait shape.
- World Editor: the repair runs with no linked item. Exit Without Saving starts no second repair and shows no second notice. An edit made while library sync reads files stays.
- Update run: two copies of one item in the open world add one new placeholder, and both keep their update.

**Reproduce first.** Write the failing test for each before the fix:

1. A file import into a ticked world leaves a library Avatar pick.
2. A file import into a ticked world leaves images and sound embedded in a world with a Media List.
3. Replace leaves a library Avatar pick.
4. Replace, library sync and Check for Updates leave a Blueprint chip in the text.
5. Keep Mine loses linked traits and stats, Skills and the Body.
6. Keep Mine loses the Blueprint placeholder a Copy reads.
7. The World Editor opens a world with a library Avatar pick and leaves it.

Probes on 2026-12-27 reproduced 1, 3, 5 and 6, and 4 for Replace and library sync. The others come from reading the code. If one does not reproduce, record that in the ticket and drop its fix.

**Other cases the table must hold:**

- A Skill that applies an Effect that grants the same Skill.
- Two kept entities that use one Blueprint.
- A new version that has the same Blueprint id with other content.
- A new version with a Blueprints folder under another id, and one with none.
- A new version with no Bodies (D5), and one where the Default Body must stay first.
- The same update applied twice, with the first result as the previous world.
- A linked Blueprint whose folder the new version still has. No other entity gains it.
- A linked Blueprint whose old folder is no longer inside Blueprints. It stays a Blueprint, and the Link survives a load.
- A kept entity on the Default when the new version has another Default (D7).
- Two kept copies of one listing, with different answers.
- A kept copy whose id the new version has, with no link and another name.
- One updated copy beside another entity with an Avatar this device can't read. That pick stays.
- An arrival with nothing to place, which returns the same stores.
- An Avatar this device does not have, for an Add and for the repair (D2).

**A guard for new content.** A test must fail when a new kind of trait, Skill or Effect row is added and the walk does not say whether to follow it. The row kinds are closed unions, so a type check can do this. A new field needs the same guard, because Skills, the Body and Links are fields. For each type the walk reads, a map names every field and says whether to follow it. A new field then fails the type check until someone decides.

**Existing tests to keep:** the six media tests from 853160000 move to the table without weaker assertions.

## Out of Scope

- One portable form of an entity for export, publish and the library (card 6 of the architecture review), and the other cards.
- Enter World. Its cast additions stay embedded in the save (`shared-media-list` Q27).
- Dictionary covers.
- Bringing back media, Blueprints or Skills that an earlier world update already lost. The old version is gone.
- Removing Blueprint chips that an earlier sync or Replace left in a world's text.
- Matching carried parts to the new version by name.
- Following scripts or Conditions.
- Library Arrival, which decides what happens when an item reaches the library.

**Known limits.**

- One library Avatar whose file can't be read stops the repair of the world's other Avatars. The author sees the read notice at each load.
- An entity whose library Avatar can't be read can't enter a world until its author picks another Avatar. An Update of its copies fails the same way.
- An edit made before a sync starts is overwritten when the library item is newer. It was so before this effort.
- A carried Blueprint can have the same name as one in the new version. An entity added later that binds by name then finds two matches and stays unbound.
- A carried image gets a new name when the new version already uses its name. A script that names the image by its old name then finds the author's image.
- A carried trait or Skill can change a Global Stat that the new version no longer has. That row does nothing.
- An entity that was unlinked is independent. A later update that replaces the world does not keep it, and the review does not list it.
- A trait or stat the author moved out of Blueprints is no longer a Blueprint. A kept entity that links it loses the Link.
- A copy that never had a library item has no revision, so Keep Mine records no decline when its source fails again. The next world update lists it and starts on Update.
- Two copies of one listing with the same name have rows that look the same. They are in the world's order.
- A kept entity that links a Blueprint group gets the author's new version of the group. A trait the author removed from the group is gone for it too.

## Further Notes

- This spec comes from card 1 of the architecture review of 2026-12-27. Card 1 was the only card the user picked.
- `shared-media-list` already says that every path into a world runs one placement step, and names file import and Replace. The gaps in those two paths are bugs against a settled rule.
- Suggested order: the module with Add and Update first, then the callers, then Keep, then the repair. Keep needs the walk, which nothing else uses.
- No ADR. The rules are easy to change once they are in one place.
