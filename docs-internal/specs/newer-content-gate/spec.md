# Newer-Content Gate — Spec

Status: done
Spec session: newer-content-gate — spec
Status note: 2026-11-29, tickets 01–10 done, last landing d0d67917b. Review: spec text corrected; gaps became tickets 09 and 10, both landed. Gates on 2026-11-29: test green; lint red only in worlds-wip/, outside this effort. Rulings run Q1–Q70; a later ruling names the one it replaces.

## Problem Statement

A player on an older Formamorph can download or import content that a newer Formamorph saved in a shape the older app cannot read. Nothing stops it.

In the reported case, a world saved by 3.8 stored its cover as a Media List link instead of image data. A 3.7 player downloaded it. The library row kept the link. On 3.9.0 the library card took the link for a Layered Image and crashed the app on every launch ("Cannot read properties of undefined (reading 'map')"). The read-side guard in commit `40e843293` fixes that crash. The next shape change will cause a new one.

The content stamps cannot drive a gate today:

- Worlds and saves carry only the app version that last wrote them. Every load and save restamps it, so it says who wrote the file, not what shape the file is in.
- Published entities and dictionaries carry no stamp at all.
- The migrators detect old shapes from the data itself, not from the stamp.

A gate on app version would refuse content between two versions whose shape is identical. The gate must know which shape content is in.

## Solution

Every file and every piece of published content of every Formamorph kind carries the same three fields. Avatars are the one exception: a VRM is an external format.

| Field | Meaning |
|---|---|
| `formamorphKind` | What the file is: world, entity, dictionary, save, mascot, prompt preset, tool pack, help preset, stat template pack. |
| `format` | Which shape it is in: an integer that counts the changes to that kind's shape that break an older reader. |
| `appVersion` | Which build wrote it, for people and bug reports. The gate never reads it. |

The formats are numbered back through each kind's history, one for each release that broke it.

- **Content states the format it needs.** At write time, a per-kind detector finds the lowest format whose shape the content uses. That number is stamped as `format`. A world that uses no shape newer than 3.8's stamps 3.8's format, even when 3.10 saves it.
- **Each app knows the highest format it reads per kind.** Content with a higher format is refused before any migration, parse or library derivation runs. The player sees "Requires X.Y.Z" when the release is known, else "Update Required", and an Update action (Q67).
- **Unstamped content gets its format from the same detector.** The app knows every past shape, so the answer is exact. App-version stamps are never read for the gate.
- **The server stores each listing's format.** Newer clients compare it with what they read, disable Download, and show "Requires X.Y.Z".
- **Shipped clients are protected by a frozen table.** It maps each released version, up to the last release before this change, to the highest format it reads per kind. The table never grows. For a client at or below the last frozen release, every content door returns 426 `CLIENT_UPDATE_REQUIRED` when the listing's format is above what that release reads. Those clients already show their Update Required dialog on 426.

A dev build stamps a new format only when its content uses a new shape. So a world the owner publishes from a dev browser in a released shape passes every client. A world that uses an unreleased shape is refused until players have the release that reads it, with no manual step.

## User Stories

1. As a player on an older app, I want a download of content in a newer shape refused before it installs, so that my library never holds something that crashes the app.
2. As a player, I want content whose shape my app reads to stay open, even when a newer app saved it, so that I am not refused for nothing.
3. As a player, I want the refusal to name the release I need when it is known, so that I know what to do.
4. As a player, I want an Update action beside the refusal, so that I can fix it in one step.
5. As a player on desktop or Android, I want Update to start the app's updater, so that I do not hunt for an installer.
6. As a player on the web, I want Update to reload onto the current build, so that the refusal clears.
7. As a player browsing the community, I want listings in a shape I cannot read marked "Requires X.Y.Z" with Download disabled, so that I learn before I wait on a download.
8. As a player on a shipped app, I want the server to refuse content in a shape my release cannot read, so that I get the Update Required dialog instead of a crash.
9. As a player on a shipped app, I want content my release reads to keep downloading, so that the gate costs me nothing when the shapes match.
10. As a player, I want a world's required sources refused together with the world, so that a refused world leaves no orphaned sources behind.
11. As a player, I want a world's add-ons and updates gated the same way, so that an update to a listing I hold cannot install a shape I cannot read.
12. As a player, I want an update I cannot read shown as "Requires X.Y.Z", so that it does not look like a failed update.
13. As a player importing a world file, I want the same gate, so that a file from a friend on a newer app cannot break my library.
14. As a player importing a character or dictionary file, I want the same gate, so that every kind is safe.
15. As a player importing a save file, I want a save in a newer shape refused, so that it never corrupts a playthrough.
16. As a player loading a stored save, I want a save in a newer shape locked, so that it waits for the update instead of failing at load.
17. As a player importing a prompt preset, tool pack, mascot card, help preset or stat template pack, I want it gated by its existing format number, so that one rule covers every file.
19. As a player with content in a newer shape already in my library, I want it shown as a locked tile marked "Requires X.Y.Z", so that nothing is lost and nothing crashes.
20. As a player, I want to delete a locked tile, so that I can clean up content I no longer want.
21. As a player, I want locked tiles to open by themselves after I update, so that I need no extra step.
22. As a player who restores a backup made on a newer app, I want everything restored, with only content in newer shapes locked, so that my other items keep working.
23. As a player who updates to the first app with the gate, I want every library row derived again once, so that a row an older app derived from content it could not read is corrected.
24. As a player, I want old files with no stamp to keep importing, so that legacy worlds still work.
25. As the owner, I want worlds I publish from my dev browser in released shapes to pass every client, so that my bundled and WIP worlds are not refused. (Once main lands a breaking change as an unconditional migration, every world the dev build saves takes the new format, and released apps refuse it until the release.)
26. As the owner, I want content that uses an unreleased shape refused by released apps, so that a dev-build publish cannot crash them.
27. As the owner, I want that content to open on its own once players have the release, so that I never republish it.
28. As the owner, I want no release step that keeps the gate correct, so that a forgotten step cannot break it.
29. As a developer, I want a test that fails when a content type changes until I decide whether the change breaks older readers, so that a breaking change cannot ship unnoticed.
30. As a developer, I want a test that fails when a new format lands without its detector, so that content can never stamp a format the detector cannot find.
31. As a developer, I want one client module that answers "can this app read this content?", so that every boundary uses the same rule.
32. As a developer, I want one server check on every content door, so that a new door cannot skip it by accident.
33. As a staff reviewer, I want the review install gated too, so that I see the same refusal a player would.
34. As a support reader, I want the app version kept in files beside the format, so that bug reports still say which build wrote them.
35. As a developer, I want every kind to name its kind, format and app version with the same three fields, so that one reader handles every file.
36. As a player with files from released apps, I want them to keep importing after the renames, so that the new field names cost me nothing.

## Implementation Decisions

**Standard fields (Q30, Q32–Q34, Q36, Q39)**
- Every kind writes `formamorphKind`, `format` and `appVersion`, in exported files and in published content. Avatars are exempt: a VRM is an external format, and the device download is the raw `.vrm` file (Q39, keeping Q13).
- Renames, written by every writer from this change on:

| Kind | Kind marker today | Format today | App version today |
|---|---|---|---|
| World, save | `formamorphKind` | none | `version` |
| Entity, dictionary | `formamorphKind` (files only) | none | `version` (files only; published content has none) |
| Mascot card | `formamorphKind` | `version` | `appVersion` |
| Prompt preset | `kind` | `formatVersion` | `appVersion` |
| Tool pack | `formamorphTools` (doubles as format) | `formamorphTools` | `appVersion` |
| Stat template pack | `formamorphTemplates` (doubles as format) | `formamorphTemplates` | `appVersion` |
| Help preset | `formamorphHelpPreset` (doubles as format) | `formamorphHelpPreset` | `appVersion` |

- Readers accept the old names on released files, as legacy reads: an old format field reads as `format`, and `version` on worlds, saves, entities and dictionaries reads as `appVersion`. Writers emit only the new names.
- A file with no `formamorphKind` is identified by its old marker or by its shape, as today.
- The `formamorphKind` strings, which are also the gate's kind keys: `world`, `save`, `entity`, `dictionary`, `mascot`, `prompt`, `toolPack`, `helpPreset`, `statTemplatePack` (Q45). They match the listing kind where one exists, and compound names are camelCase.
- **The renames break shipped readers of four kinds, and that is accepted (Q36).** Shipped readers of mascot cards, help presets, tool packs and prompt presets require their old marker or format field, so they refuse renamed files. By the break rule, the rename is a new format for those kinds. Their renamed files are format 2, and their released files read as format 1:
  - Prompt preset and mascot listings: the server's frozen table returns 426 to shipped clients, which show Update Required instead of a parse error.
  - Files moved by hand: shipped apps refuse them with their existing "not a … file" message.
- Foreign imports (SillyTavern cards and lorebooks) are not Formamorph kinds. They skip the gate.

**Formats (Q15, Q20, Q25, Q28)**
- Each kind's formats are numbered back through its history: one format for each release that broke that kind for an older reader. Format numbers are never reused. A ticket checks each past change. The 3.8 Media List move and the 3.9 Layered Images are proven breaks. Candidates, from the `migrateWorld` steps added per release:

| Release | World migration steps added |
|---|---|
| 3.1 | connection legs, exclusive groups, player setting |
| 3.2 | root trait links, stat code |
| 3.3 | requirement rows, global scope, stat lists |
| 3.3.3 | stat scripts |
| 3.4 | script text, entity start locations |
| 3.5 | location galleries, legacy player avatar |
| 3.7 | routines, morph bindings, nearby uses |
| 3.8 | Media List |
| 3.9 | allowed personas, Layered Images; `weather` and `opening` condition kinds |

  Save migrations added: 3.7 morph bindings, 3.8 four instance-key steps, 3.9 memory changes. Entity and dictionary file readers keep only the fields they know, so most changes degrade those reads rather than break them. Raw listing content, which is stored unparsed, is where they break.
- A change breaks an older reader, and needs a new format, when the older reader would misread it or crash on it:
  - an existing field changes type or meaning;
  - an existing union, enum or array gains a new kind of member;
  - a field moves or is removed.
- A plain added field does not need a new format. Older readers skip fields they do not know.
- Format 1 is the shape v2.17.0 reads, the first row of the frozen table. Breaks before 2.17 fold into format 1. Breaks from 2.18 on get their own formats (Q40).
- The test for a break is always the prior release reading new-shape content. A removal that the prior release reads correctly (it defaults the missing data) is not a break. A removal the prior release misreads is a break, and Q38 then requires a shape signal that marks it, such as the replacement field (Q41).
- The stamp lives at the file and publish boundary, and in stored records as described below. Writers wrap the content as `formamorphKind`, `format`, `appVersion` plus the content. Readers gate the raw content, map `appVersion` (or legacy `version`) back to the internal `version`, and strip `format` and `formamorphKind` before migration. Stored records also carry `format`, written by the detector on every library write, so the stamp is always fresh. Without it, a record a newer app stored would reach an older app through backup restore or profile merge unstamped, read as readable, and crash. This replaces Q42's "no stamp in stored records" (Q55). A stored record with no `format` (written before this change) gets it from the detector. Only writes that supply content stamp; restore, merge and writes that re-put unchanged content keep the stamp they copy, so an older detector never lowers a newer stamp (Q57). The stamp in backup files is additive and needs no backup-format change.
- Past script-API and chip breaks are detected from the text that uses them, in script code and authored text. A false match only raises the format, so it never under-stamps (Q43).
- Past changes with no signal, which only change behavior slightly on the older release, get no predicate. The format table lists them as "no signal, accepted" (Q44).
- Every new format must be detectable from shape (Q38). A field whose meaning changes gets a new name, so the detector can see the change. The detector fixtures enforce this.
- One format per container kind. A world's format covers everything it embeds (entities, dictionaries, blueprints). A save's format covers its cast and dictionaries. Required sources are separate listings with their own formats.
- A kind whose shape has never broken an older reader stays at format 1 and never refuses until it breaks.
- No blueprint file or listing kind exists. Blueprints take the gate of the kind that holds them.

**Detectors (Q24)**
- Each kind has one detector: given content, it returns the lowest format whose shape the content uses. It holds one predicate per format, based on the shape checks the migrators already make (for example, Media List links in place of image data, Layered Image entries in galleries).
- Writers stamp the detector's answer, never the writer's highest format.
- Readers trust a stamped `format`. For unstamped content they run the detector.
- Content with neither a stamp nor a shape the detector finds counts as the oldest format (Q5).
- The server cannot share the client's TypeScript detector. It trusts a stamped `format`. For unstamped content, it runs a JS port of only the predicates for formats up to the last frozen release, because shipped clients can only publish those formats. The port shares its fixtures with the client detector. Prior art: the server's existing linked-image shape port.

**The client gate module (Q23 seam 1)**
- One module per app holds the highest readable format for each kind, as one map of constants. It answers, for a kind and raw content: readable, or not readable with the needed format.
- It runs before `migrateWorld` and before every other migrator or parser, at every boundary:
  - community downloads, add-on installs and required-source installs;
  - world, entity and dictionary file imports;
  - save import and save load;
  - reading a stored world for play or editing, so a locked world cannot open through a save or by id;
  - backup restore and profile merge;
  - staff review installs;
  - prompt preset, mascot card, tool pack, help preset and stat template pack imports.
- Bundled-world seeding needs no gate.

**One rule for every reader**
- Every reader refuses only a higher `format`. Prompt presets and tool packs refuse newer files instead of importing them with a warning.
- Each kind's existing counter value carries over as its `format`, so no released file changes meaning. Every one of them has held its value since 3.5.0.
- The stat template pack's counter is already 2, but its reader has never checked it. Checking it is new behavior for that kind.
- Tool packs, help presets and stat template packs are not listing kinds and need no server gate.

**Library rows (Q6, Q11, Q27)**
- Entity, dictionary and stored save rows are derived from the full record on every list. The lock check runs at that derivation, so they need no new field.
- World rows are stored. A locked world row is a stub with one optional field, `lockedFormat`. It keeps every record-level field (name, listing link, download and update stamps, supporter marker), so updates and overwrites still find it. It drops only the fields derived from content: cover, tags, blurb and linked copies. When the list is read and `lockedFormat` is at or below this app's highest world format, the row is derived and the field is cleared.
- A locked tile shows "Requires X.Y.Z" with Update and can still be deleted.
- One IndexedDB version bump derives every world row again, to repair rows that an older app derived before the gate.
- The save detector runs the world predicates over the save's embedded world-shaped content (cast entities, dictionaries, stats, traits), shared with the world detector rather than copied, plus save-only predicates. Save formats are numbered on their own (Q49).
- A locked save in the Load dialog offers Delete and Export only. Export writes the record as it is, stamped with its detected format. A save refused outside the dialog (Continue, load by id) raises the Update Required dialog and loads nothing (Q50).
- Entity and dictionary formats reuse the world predicates by name, with a per-kind list; a test fails when a world predicate is neither assigned nor named world-only. A field the prior release drops whole is an added field, even when its content would misread inside it (Q51).
- Locked entities and dictionaries show as locked tiles in the library grid and are left out of every other list (add-to-world pickers, persona pickers, publish source lists) (Q52).
- A world whose required source is unreadable is refused whole, before anything installs. An unreadable add-on is refused alone, shown as a failed row with the refusal text, and the rest installs (Q53).
- An update to an edited locked entity or dictionary is refused and leaves the copy, with the refusal shown. These kinds keep one copy per listing, so there is no "keep a copy" path (Q48, Q54).
- Backup restore and profile merge write every record as it is. The rows then lock or derive by the rules above (Q46).
- A locked stub keeps id, name, author, the listing link and stamp fields, dirty, supporter marker, created and accessed times. The record-level description and stored cover are content-derived and drop too (Q47).
- The locked tile's Update raises the existing Update Required dialog, so the platform action, progress and failure text are shared (Q14).
- An update to a locked copy whose new content is readable overwrites it in place with no review, then derives. A dirty locked copy is never overwritten: its edits came from a newer app, so the update goes in beside it as a second copy with the same listing link, through the existing "keep a copy" path. New content that is still newer is refused before any write (Q48).

**Server (Q4, Q8, Q17, Q26, Q37)**
- Listings store `format` as an integer column, read from the content at publish and at update, and held with pending updates. Reading content to answer a gate check costs a download, so the column is required.
- Every place a listing is serialized carries `format`: the catalog, listing details, dependency and add-on rows, pending-update fields, and the client's catalog cache.
- A migration fills `format` for existing listings with the server detector.
- **Gated clients identify themselves (Q37).** They send a new header, `X-Formamorph-Formats`, that holds the highest format they read for each kind. The version cannot do this: dev and gate builds report the last released version until the bump.
  - The header goes in the server's CORS allowed headers.
  - It never goes into `X-Formamorph-Client`, whose parser reads any third token as an unknown build (`0.0.0`).
- One check guards every content door: world content, supporter content, required-source content, add-ons, the dependencies list and staff review content.
  - With `X-Formamorph-Formats`, the check compares the listing's format with the header.
  - Without it, a frozen table gives the highest format each released version reads per kind. The table runs from v2.17.0, the first release with Update Required handling, up to the last release before this change. It never grows. A request with no client header at all uses the oldest row.
  - Either way, a listing above what the client reads returns 426 `CLIENT_UPDATE_REQUIRED`.
- The dependencies list returns 426 when the world, or any required source, is above what the client reads. That prevents shipped clients from installing sources one by one before they hit the refusal.
- The 426 body sets one `feature` string per refusal type, not per listing, because the shipped dialog deduplicates on `feature` alone. It sets `minVersion` from the copy table, or leaves it empty, which shipped dialogs render as "a newer version of Formamorph".
- A pending update the player cannot read shows as "Requires X.Y.Z".
- `X-Formamorph-Formats` syntax: comma-separated `kind=integer` pairs with the Q45 kind keys, for example `world=14,entity=12,dictionary=3,prompt=2,mascot=2`. Unknown kinds are ignored. A malformed header is ignored whole, so the frozen table applies, and a kind the header omits falls back to the frozen row (Q58).
- Frozen row choice without the formats header: below v2.17.0, unparseable or missing client header → the oldest row; above the last frozen release → the last frozen row (Q59).
- The add-ons list never refuses. Each row carries `format`, and an add-on's own content download refuses (Q53, Q60).
- 426 `feature` strings use the client's kind nouns, as in "This entity", "This mascot card" and "This prompt preset", plus "A required source" for a source refused through the dependencies list. `minVersion` is the first release that reads the format, or empty; for the dependencies list, it is the highest among the refused listings, or empty when any of them has none (Q61).
- Avatar listings store `format` as null and no door checks them (Q39, Q62).
- Small kinds stamp a constant format 2 today, which is exact: every renamed file needs format 2 (Q36). A small-kind format above 2 must bring a detector, and its writers switch to the detected lowest format (Q24). A test holds every small kind at 2 until then (Q68).
- A Supporter Mascot's newer card is refused before the Supporter cache replaces the old revision, so the held mascot stays whole. A background check shows the needs-version line in the Mascot tab, in space that never moves the picker, and raises no dialog. A player's own install or Download raises the Update Required dialog and shows the same line. The refusal lives in memory; the next check finds it again (Q69). The server's 426 on the Supporter content door counts as the same refusal: that one request opts out of the global Update Required dialog, records the 426's `minVersion`, and leaves the dialog to a player's own action. The refusal drops when the listed revision moves past the refused one (Q70).
- Every listing row carries `min_version`, the first release that reads its format, from the same server table as the 426 body's `minVersion`, or null when the table has none. The release skill copies each new format's release into that table (Q66).
- The needs-version label reads "Requires X.Y.Z" from this app's table or the listing's `min_version`, and "Update Required" when neither knows. Refusal sentences read "This <kind> requires a Formamorph update." or, from the server with a version, "... requires Formamorph X.Y.Z." (Q67).
- "A pending update the player cannot read" is the player's own copy whose listing moved above their format: Update Available becomes the disabled needs-version state. Authors' and staff's held Pending Updates are out of scope (Q63).
- The needs-version state never changes a card's size or moves its controls. Download stays in place, disabled. In the details view, a required source above what the app reads disables the world's Download, and an unreadable add-on row is disabled with the needs-version text (Q53, Q64). Supporter-only listings disable the same download actions; sign-in and Patreon states stay as they are.
- The website sends both client headers from its own build, so its device downloads are never refused for current content. It shows no needs-version state, because its downloads are files for an app that gates them at import (Q65).

**Copy (Q2, Q14)**
- The client table and the server table map formats to their first release, for the "Requires X.Y.Z" label only. Without an entry, the label reads "Update Required". A missing or stale entry changes copy only, never a refusal.
- The Update action reuses the Update Required dialog's action for each platform. The exact copy follows the Writing Guide.

**WIP worlds**
- The worlds-wip repo's notes record the gate. A world saved on a dev build passes released apps unless it uses a shape whose format moved on main. A breaking change that lands as an unconditional migration moves every world the dev build saves, so bundled-world publishes wait for the release from then on.

## World Format Table

One format per release that broke the prior release's reader (ticket 01's audit, Q40–Q44). "Misread" names the prior release's reader. Signals live in `src/lib/worldFormat.ts`, with one fixture per signal in `src/lib/__fixtures__/world-formats.json`.

| Format | Release | Shape change | Misread at the prior release | Signal |
|---|---|---|---|---|
| 1 | 2.17.0 | Baseline: everything v2.17.0 reads, 2.18's content links included | — | none |
| 2 | 2.19.0 | Stat code on the by-name sandbox: `self`, `stats['X']`, `placeholders`, `traits` | v2.18.0 `statCodeExecutor.ts:124` injects only a `stats` array, so the new code throws | script text, comments stripped (Q43) |
| 3 | 3.0.0 | Opening cue moves into `openings[]`; `{{user}}` becomes a Player Name chip | v2.19.0 `openingCue.ts:18` reads only `openingCue` and falls back to the default; `placeholders.ts:52` leaves `{{user}}` literal | non-empty `openings`; `{{user}}` in text (Q43) |
| 4 | 3.1.0 | Connection legs `{a, b, aToB, bToA}`; persona setting split; `exclusive` becomes pick counts; Blueprints; `{{char}}` becomes a live chip | v3.0.1 `locationGraph.ts:71` reads `from`/`to`; `personaPick.ts:8`; `traitSections.ts:68`; `traitSections.ts:41` offers Blueprints originals; `tavernCard.ts:37` substitutes `{{char}}` only at import and `placeholders.ts:62` leaves it literal | leg keys; `startPersona` or `allowedPersonas: 'world'`; `minPicks`/`maxPicks`; `system: 'blueprints'` or `blueprintId`; `{{char}}` in text (Q43) |
| 5 | 3.2.0 | Stat-code routes: `clock.*`, `entities`, `dictionaries`, `persona` | v3.1.2 `statCodeExecutor.ts:611` declares only the flat clock names | script text (Q43) |
| 6 | 3.2.3 | `requires` becomes rows `{ all: [...] }` | v3.2.2 `traitGates.ts:180` switches on `kind`, so a row never holds | a `requires` item with `all` and no `kind` |
| 7 | 3.3.0 | Entity gallery objects; Condition `bearer` becomes `owner`; `stat` Condition; Blueprints stats | v3.2.3 `entityImages.ts:17` keeps strings only; `traitGates.ts:194` reads `bearer`; `traitGates.ts:199` sends `stat` to a group lookup; `GameDataContext.tsx:388` | object in `entity.images`; `owner` on a Condition; `kind: 'stat'`; Blueprints `statGroups` |
| 8 | 3.3.1 | Stat code boxes become `scripts[]`, on stats and stat-link overrides | v3.3.0 `statCodeTiming.ts:37` reads only the two boxes | `scripts` on a stat or a stat-link override |
| 9 | 3.4.0 | Script API: `memories.*`, `entities[x].diary()`, `player.input` | v3.3.3 `statCodeExecutor.ts:1155` and `:1237` lack the new names | script text (Q43) |
| 10 | 3.5.0 | `time` Condition; location galleries; Avatar store | v3.4.0 `traitGates.ts:337`; `imageSlots.ts:33` reads `backgroundImage`; `GameDataContext.tsx:400` | `kind: 'time'`; `location.images`; `vrmStore`, `legacyVrmFallback` or `vrmPick` |
| 11 | 3.6.0 | `item` Condition | v3.5.2 `traitGates.ts:349` treats it as a group | `kind: 'item'` with `status` |
| 12 | 3.7.0 | Stat bindings become `{ name }` objects; entity kinds with Starts | v3.6.2 `bodyMorphs.ts:60` keys "[object Object]"; `entityPresence.ts:19` reads only `locations` | a binding object; entity `kind` or `starts` |
| 13 | 3.8.0 | Media List links; Routines and the `away` action; `option` Condition; script renames | v3.7.0 `entityImages.ts:14` drops slots without `data`; `entityKind.ts:34` reads top-level `starts`; `positionEngine.ts:105` throws on `away`; `traitGates.ts:400`; `statCodeExecutor.ts:213` | a `mediaId`; `entity.routines`; `kind: 'option'`; script text (Q43) |
| 14 | 3.9.0 | `weather` and `opening` Conditions; Not on a time Condition; Layered Images; mask entries | v3.8.0 `traitGates.ts:450` and `:456`; `mediaList.ts:95` drops entries without `data`; `mediaEntries.ts:20` | those kinds; `not` on `time`; a `layered` or `mask` entry, or a `layered` slot |

No signal, accepted (Q44). Content that uses only these stamps the lower format, and the prior release plays it slightly differently:

| Release | Change |
|---|---|
| 3.3.0 | `matchWholeWords` also applies to regex keywords |
| 3.4.0 | Persona `startingLocationId` dropped; a persona's locations become its starts |
| 3.5.0 | A world with no Avatars turns 3D on in 3.4.0 |
| 3.7.0 | `nearbyUsesConnections` dropped; Connections always count toward Nearby |

Empty lists never signal: an empty gallery or Routines list reads the same on the prior release. Not breaks: 2.19.0 `beforeCode` (an added field 2.18 skips), 3.9.0 `migrateAllowedPersonas` (3.8.0 reads the absent field as Any, which matches 3.9). Plain optional additions in every release are left out. The audit notes, with file and line per tag and every candidate judged not a break, are in `world-format-audit.md` beside this spec.

## Save Format Table

One format per release that broke the prior release's save reader (ticket 04's audit, Q49). A save embeds world records: its cast (`discoveredEntities[].entity`), its stats and traits in every snapshot, and its dictionaries. The world signals read those, so every world release is a save format too. The rows below add the save-only breaks. Signals live in `src/lib/saveFormat.ts`, with one fixture per format and per save-only signal in `src/lib/__fixtures__/save-formats.json`.

| Format | Release | Save-only shape change | Misread at the prior release | Signal |
|---|---|---|---|---|
| 1 | 2.17.0 | Baseline, legacy numeric `version: 2` saves included | — | none |
| 2–6 | 2.19.0–3.2.3 | None: world shapes only | — | world signals on embedded records |
| 7 | 3.3.0 | `playerStats`/`playerTraits` become `globalStats`/`globalTraits`; applied-value and cascade-off maps split into `{ global, owners }` | v3.2.3 `GameplayContext.tsx:292` passes `playerStats` (undefined) to `recoverStatBases`, so the load throws | a `globalStats` or `globalTraits` key |
| 8–9 | 3.3.1, 3.4.0 | None | — | world signals |
| 10 | 3.5.0 | `characterData.playerModelId` becomes `chosenVrm` | v3.4.0 `GamePanels.tsx:174` reads `playerModelId`, so the player's Avatar is lost | a `chosenVrm` key |
| 11 | 3.6.0 | None | — | world signals |
| 12 | 3.7.0 | `entityFollowers` moves into `uniqueStates[id].follow`; `genericStates` added | v3.6.2 `GameplayContext.tsx:427` reads `entityFollowers`, so followers are lost | a `uniqueStates` or `genericStates` key |
| 13 | 3.8.0 | Item Copy keys become Item Instance keys; named memories gain `revisions` | v3.7.0 `GameplayContext.tsx:490` reads `itemCopies`, so the inventory empties; `:779` shows a removed named memory as live | `itemInstances`, `instanceId` or `targetInstanceId`; a memory note with `revisions` |
| 14 | 3.9.0 | `memoryEdits`/`memoryDeleted` fold into `turnTextEdits` | v3.8.0 `GameplayContext.tsx:848` reads `memoryEdits`, so rewrites are lost and deleted memories return | a top-level `turnTextEdits` |

Save-only keys are read outside the embedded world records, so an entity field or message text never signals. A 3.9 save with no memory edits writes no `turnTextEdits` and stamps 3.8's format, which 3.8 reads without loss.

Before 2.17, folded into format 1: body morphs (2.6), dictionary keyword arrays (2.6), the default Avatar id (2.10), the hoisted message history (2.2) and `SceneEntity` objects. Not breaks: `entityVisualPreference: 'avatar'` (3.5; 3.4 falls back to the image), new `scriptTells` kinds (3.8; 3.7 drops unknown entries), head keys in `bodyMorphs` (3.7; applied by name), and plain optional additions.

## Entity Format Table

A listing stores the entity record as it is, and the library keeps it unparsed. The prior release reads it as its own library record (`getEntityData`), then as part of a world once added, so the world table's evidence applies wherever its signal can sit on an entity (Q51). Each format reuses the named world signals; the list is `ENTITY_FORMATS` in `src/lib/componentFormat.ts`, with one fixture per signal in `src/lib/__fixtures__/entity-formats.json`. Entity cards read the same signals, with `extraImages` and `primaryLayered` read as the gallery.

| Format | Release | World signals | Why it reaches an entity |
|---|---|---|---|
| 1 | 2.17.0 | none | Baseline |
| 2 | 3.0.0 | Openings list, Player Name macro | 2.19 Entity has neither `openings` nor a live `{{user}}` |
| 3 | 3.1.0 | Blueprints, Character Name macro | 3.0.1 Entity already carries `placeholders`, so a copy's `blueprintId` misreads |
| 4 | 3.2.3 | requirement rows | entity traits exist from 3.1.0; v3.2.2 `entityFile.ts:180` drops rows |
| 5 | 3.3.0 | entity gallery objects, Condition owner key, stat Condition | v3.2.3 `entityImages.ts:17` keeps strings only |
| 6 | 3.3.1 | stat scripts, stat link scripts | entity stats exist from 3.3.0 |
| 7 | 3.4.0 | script API names | entity stat scripts |
| 8 | 3.5.0 | time Condition, Avatar store (`vrmPick`) | entity traits; the entity's own Avatar pick |
| 9 | 3.6.0 | item Condition | entity traits |
| 10 | 3.7.0 | stat binding objects, entity kinds | entity stats; the entity's own kind and Starts |
| 11 | 3.8.0 | Media List links, Routines, option Condition, script API renames | the entity's own fields and traits |
| 12 | 3.9.0 | weather and opening Conditions, Not on a time Condition, Layered Images | a `layered` gallery slot |

World-only for entities: 2.19.0 and 3.2.0 stat code, 3.1.0 Connection legs, persona split and pick counts, 3.3.0 Blueprints stats, 3.5.0 location galleries. Entity stats (3.3.0) and entity traits (3.1.0) are fields the prior release drops whole, so older code and trait-group shapes inside them are added fields (Q51).

## Dictionary Format Table

The same reading applies to a book (`DICTIONARY_FORMATS`, fixtures in `src/lib/__fixtures__/dictionary-formats.json`). A book holds entries and placeholders only, so every other world signal is world-only.

| Format | Release | World signals | Why it reaches a book |
|---|---|---|---|
| 1 | 2.17.0 | none | Baseline |
| 2 | 3.0.0 | Player Name macro | an entry Value with `{{user}}` stays literal in 2.19 |
| 3 | 3.1.0 | Blueprints, Character Name macro | 3.0.1 Dictionary already carries `placeholders`; `{{char}}` stays literal |

No signal, accepted: 3.3.0 `matchWholeWords` on regex keywords (Q44).

## Testing Decisions

- Tests check outcomes at the boundaries: what a player sees and what is stored, never a module's internals.
- **Client gate module:** direct tests for each kind cover readable, newer, unstamped-old and unstamped-detected content. Each boundary's existing tests gain a newer-shape case. It asserts the refusal and that nothing was stored. A second case asserts that newer-app content in an older shape is accepted. Prior art: the `worldLibrary` and `PictureImg` tests from `40e843293`, the backup restore tests, the `entityFile` and `dictionaryFile` parse tests, and the `LoadGameDialog` import tests.
- **Detectors (Q29):** one fixture per format of each kind asserts that the detector returns exactly that format. A new format cannot land without a fixture and a predicate.
- **Type snapshot (Q29, Q23 seam 3):** a snapshot of each kind's TypeScript type closure, built with the compiler API. It covers literal unions, optional fields and every embedded type. Any change fails it until the same change records a decision: a new format with its predicate, or "additive, no new format". A change to an embedded type, such as `Entity`, flags every kind that contains it.
- **Library rows:** fake-indexeddb tests write a newer-shape record and a row derived before the gate. They assert the locked tile, its clearing after an upgrade, and the one-time re-derivation.
- **Server check:** route tests for every content door and the dependencies list. They cover clients with and without `X-Formamorph-Formats`, frozen-table clients at and below the last frozen release, and requests with no header, against listings with formats above and within what the client reads. The dependencies case covers a readable world with one unreadable source. Prior art: the existing `requireClientVersion` tests in FormamorphServer.
- Every guard is proven to bite by reinstating the bug: let newer-shape content through and watch the test fail.

## Out of Scope

- Reading newer-shape content in an older app, in part or in a degraded mode.
- Downgrading content into an older shape.
- Changing which app versions the server requires for other features (`CLIENT_MINIMUMS`).
- The read-side crash fix itself, which landed in `40e843293`.

## Further Notes

- ⚠️ Export-shape change on every kind except avatars: all files and published content gain or rename to `formamorphKind`, `format` and `appVersion` (table above). World library rows gain the optional `lockedFormat`. New mascot cards, help presets, tool packs and prompt presets are unreadable on shipped apps (Q36).
- This reverses the 2026-10-25 ruling that "everyone is always expected to update". The crash is the new evidence.
- Every future change to a content type now needs a decision on whether it breaks older readers. The type snapshot forces that decision in the same change.
- Code locations from the design reviews, for the tickets:
  - client version header: the client identity module;
  - server header parsing: its client-version middleware;
  - listing kinds: the server's kinds config;
  - world-row derivation: `worldLibrary`;
  - entity and dictionary row derivation: the library store's metadata read;
  - required-source install: the download coordinator.
