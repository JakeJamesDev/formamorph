# Newer-Content Gate — Spec

Status: ready-for-agent
Status note: 2026-11-28, from a 3.9.0 Android crash report and a grill (Q1–Q23). Q15–Q22 replace Q1, Q7, Q9, Q10 and Q12 after a design review.

## Problem Statement

A player on an older Formamorph can download or import content that a newer Formamorph saved in a shape the older app cannot read. Nothing stops it.

In the reported case, a world saved by 3.8 stored its cover as a Media List link instead of image data. A 3.7 player downloaded it. The library row kept the link. On 3.9.0 the library card took the link for a Layered Image and crashed the app on every launch ("Cannot read properties of undefined (reading 'map')"). The read-side guard in commit `40e843293` fixes that crash. The next shape change will cause a new one.

The content stamps do not help today:

- Worlds, entities, dictionaries and saves carry only the app version that last wrote them. Every save restamps it, so the stamp says who wrote the file, not what shape it is in.
- Migrations detect old shapes from the data, not from the stamp.
- `migrateWorld` restamps a newer world with the older app's version, which erases the evidence.
- The server records an app version only for prompt presets, and never compares it with the client's version.

## Solution

Each content kind carries a **format number**: a counter of its breaking shape changes. An app knows the highest format it reads for each kind. Content with a higher format is refused before any migration, parse or library derivation runs. The message names the release that reads it, and the app offers its Update action.

The format number moves only when an older reader would break: an existing field changes type or meaning. An added field never moves it, because older readers already skip fields they do not know. A kind whose shape has not broken since release, such as the mascot card, never refuses anything.

The server holds a table that maps each kind's format to the first release that reads it. With the table, the server:

- stamps each listing with its format;
- shows "Needs 3.x" in the community browser and disables Download;
- answers 426 `CLIENT_UPDATE_REQUIRED` on every content door when the client's `X-Formamorph-Client` version is below that release. Apps already out (3.7 and later) show their Update Required dialog on 426, so they get the protection without a client change.

A format bumped on main since the last release has no release in the table yet. Every client refuses it until the release maps it. Content saved in an already-released shape, including content the owner publishes from a dev build, always passes.

## User Stories

1. As a player on an older app, I want a download of newer content refused before it installs, so that my library never holds something that crashes the app.
2. As a player, I want the refusal to name the release I need, so that I know what to do.
3. As a player, I want an Update action beside the refusal, so that I can fix it in one step.
4. As a player on desktop or Android, I want Update to start the app's updater, so that I do not hunt for an installer.
5. As a player on the web, I want Update to reload onto the current build, so that the refusal clears.
6. As a player browsing the community, I want newer listings marked "Needs 3.x" with Download disabled, so that I learn before I wait on a download.
7. As a player on a shipped 3.7–3.9 app, I want the server to refuse newer content, so that I get the Update Required dialog instead of a crash.
8. As a player, I want a world's required sources refused together with the world, so that a refused world leaves no orphaned sources behind.
9. As a player, I want a world's add-ons and updates gated the same way, so that an update to a listing I hold cannot install a shape I cannot read.
10. As a player, I want an update I cannot read shown as "Needs 3.x", so that it does not look like a failed update.
11. As a player importing a world file, I want the same gate, so that a file from a friend on a newer app cannot break my library.
12. As a player importing a character or dictionary file, I want the same gate, so that every kind is safe.
13. As a player importing a save file, I want a newer save refused, so that a save from a newer app never corrupts a playthrough.
14. As a player loading a stored save, I want a newer save locked, so that it waits for the update instead of failing at load.
15. As a player importing a prompt preset, tool pack or mascot card, I want it gated by its existing format number, so that nothing is refused without cause.
16. As a player with newer items already in my library, I want them shown as locked tiles marked "Needs 3.x", so that nothing is lost and nothing crashes.
17. As a player, I want to delete a locked tile, so that I can clean up content I no longer want.
18. As a player, I want locked tiles to open by themselves after I update, so that I need no extra step.
19. As a player who restores a backup made on a newer app, I want everything restored, with only the newer items locked, so that my older items keep working.
20. As a player who updates the app, I want library rows that an older app derived to be derived again, so that a row derived from content the older app could not read is corrected.
21. As a player, I want old files with no stamp to keep importing, so that legacy worlds still work.
22. As a player, I want content from a patch or a release that did not change a kind to stay open on my app, so that I am not refused for nothing.
23. As the owner, I want worlds I publish from my dev browser in released shapes to pass every client, so that my releases of bundled and WIP worlds are never refused.
24. As the owner, I want content that uses an unreleased shape refused until its release ships, so that a dev-build publish cannot crash released apps.
25. As the owner, I want that content to open by itself once the release maps its format, so that I never republish it.
26. As the owner, I want the release ritual to update the format table, so that the mapping never depends on memory.
27. As a developer, I want a test that fails when an exported shape changes without a format decision, so that a breaking change cannot ship unnoticed.
28. As a developer, I want one client module that answers "can this app read this content?", so that every boundary uses the same rule.
29. As a developer, I want one server check on every content door, so that a new door cannot skip it by accident.
30. As a staff reviewer, I want the review install gated too, so that I see the same refusal a player would.
31. As a support reader, I want the app version kept in files beside the format number, so that bug reports still say which build wrote them.
32. As a player on a version with a pre-release suffix, I want version comparison to treat `3.10.0-beta.1` as before `3.10.0`, on the client and the server alike, so that the gate agrees on both sides.

## Implementation Decisions

**Format numbers (Q15, Q20)**
- New per-kind format numbers for worlds, entities, dictionaries and saves, starting at 1 for today's shape. Each is written into exported files and into published content.
- Mascot cards, prompt presets, tool packs, stat template packs and help presets keep their existing format numbers. Their readers move to the shared rule.
- The app-version stamp stays in every file, for people and bug reports. The gate never reads it, except for the inference below.
- Avatars (VRM) stay ungated (Q13). The design review found no blueprint file kind and no blueprint listing kind. Blueprints travel inside entity and world files and take that kind's gate.
- A bump happens only when an existing field changes type or meaning. Added fields never bump.

**The client gate module (Q23 seam 1)**
- One deep module answers, for a kind and its raw content: readable, or not readable with the release that reads it (or "unreleased").
- It reads the content's format number. When there is none, it infers the format from the content's app-version stamp through the bundled table (Q22). Content with neither counts as format 1, the oldest shape (Q5).
- The bundled table covers every release up to the running one. The app knows its own highest format per kind as a constant.
- It runs before `migrateWorld` and before every other migrator or parser, at every boundary: community download, add-on and required-source install, world, entity and dictionary file import, save import and save load, backup restore, profile merge, staff review install, prompt preset, mascot and tool pack import. Bundled-world seeding needs no gate.
- `migrateWorld` no longer restamps content as an older version. The gate has refused newer content by then.

**Library rows (Q6, Q11, Q18)**
- World, entity and dictionary metadata rows store the content's format and the app version that derived the row.
- A row whose format this app cannot read derives nothing from the content. Its tile is locked, shows "Needs 3.x" with Update, and can still be deleted.
- After an update, a row derived by an older app is derived again from the stored content.
- Backup restore writes every record as it is. The rows then lock or derive by the rule above.
- This is an addition to the stored row shape. Existing rows have no format and take the inference rule.

**The format table (Q19, Q21)**
- One table maps each kind's format number to the first release that reads it. The server holds the live copy. Each client bundles the copy current at its build.
- Format 1 of each kind maps to the release that introduced that kind's current breaking shape. A ticket researches each kind. 3.9.0 is the fallback where research cannot tell.
- A format with no mapped release is "unreleased": every client refuses it, and the message says a newer version is needed, with no number.
- The release skill gains a step: for each kind whose format moved since the last tag, map it to the new version, in both the client table and the server table.

**Server (Q4, Q8, Q17, Q22)**
- Listings store the kind's format number, read from the content at publish and at update. The server reads `version`-era stamps only for the inference.
- A migration fills the format for existing listings by inference from the content's app-version stamp (Q22). It replaces the `app_version` design of Q10.
- One check guards every content door: world content, supporter content, required-source content, the dependencies list and staff review content. It answers 426 `CLIENT_UPDATE_REQUIRED` when the client's `X-Formamorph-Client` version is below the format's release, or when the format is unreleased.
- A request with no client header keeps today's rule (treated as `0.0.0`), so non-app callers are refused newer content.
- The 426 reply carries one feature string per refusal type, not per listing, so the Update Required dialog does not stack during a multi-source download.
- Listing responses carry the required release so the browser can show "Needs 3.x" and disable Download.
- Updates recompute the format. A pending update the player cannot read shows as "Needs 3.x".

**Version comparison**
- The client and server use one comparison rule, including pre-release suffixes and two-part versions. The client's current rule treats a version it cannot parse as equal, and that changes.

**Copy (Q2, Q14)**
- The refusal names the release ("Needs Formamorph 3.10") or, for an unreleased format, says a newer version is needed. The Update action reuses the Update Required dialog's per-platform action. Exact copy follows the Writing Guide.

**WIP worlds (Q7)**
- The worlds-wip repo's notes record the gate: a world saved on a dev build uses released shapes unless a format moved on main. If one moved, it cannot be published until the release ships.

## Testing Decisions

- Tests check outcomes at the boundaries: what a player sees and what is stored, never the module's internals.
- **Client gate module:** direct tests over each kind for readable, newer, unreleased, inferred-from-version and unstamped content. Each boundary's existing tests gain a newer-content case that asserts the refusal and that nothing was stored. Prior art: the `worldLibrary` and `PictureImg` tests from `40e843293`, the backup restore tests, the `entityFile` and `dictionaryFile` parse tests, and the `LoadGameDialog` import tests.
- **Library rows:** fake-indexeddb tests write a newer record and an older-derived row, then assert the locked tile and the re-derivation.
- **Server check:** route tests for every content door and the dependencies list, with client headers below, at and above the required release, and with no header. Prior art: the existing `requireClientVersion` tests in FormamorphServer.
- **Shape snapshot (Q23 seam 3):** a snapshot of each kind's exported field shapes (field names and value types), built from real exports. A shape change fails it until the snapshot is updated in the same change as a format decision: bump, or "additive, no bump".
- Every guard is proven to bite by reinstating the bug: let newer content through and watch the test fail.

## Out of Scope

- Reading newer content in an older app, partly or in a degraded mode.
- Gating avatars (VRM).
- Downgrading newer content into an older shape.
- Changing which app versions the server requires for other features (`CLIENT_MINIMUMS`).
- The read-side crash fix itself. It landed in `40e843293`.

## Further Notes

- ⚠️ Export-shape change: world, entity, dictionary and save files gain a format number. Published entity and dictionary content gains it too. Library metadata rows gain the format and the deriving app version.
- This reverses the 2026-10-25 ruling that "everyone is always expected to update". The crash is the new evidence.
- The over-refusal risk of the version inference (Q22) is real but bounded: an old-shaped file re-saved on a newer app before this change infers that app's format. Once content carries a format number, the inference no longer applies to it.
- Code locations found in the design review, for the tickets: client version header in the client identity module; server header parsing in its client-version middleware; listing kinds in the server's kinds config; the world-row derivation in `worldLibrary`; required-source install in the download coordinator.
