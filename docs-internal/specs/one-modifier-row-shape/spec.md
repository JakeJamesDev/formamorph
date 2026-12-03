# Spec: One Modifier Row Shape

Status: done
Status note: 2026-12-02. Tickets 01–02 done; last landing abd122b768. Review: spec text corrected. 7 gaps deferred to the backlog (6 are surviving mutants). Full lint green; the full test run was red under load (22 tests in 15 files) and all 15 files passed alone on 2026-12-02.
Spec session: one-modifier-row-shape — spec

Follows Modifier Sentences (`docs-internal/specs/modifier-sentences/`, done), which put the Effect panel's Changes tab and the stored shape of Option stat changes out of scope. Its sentence, token and Add menu rulings hold here.

## Problem Statement

An author edits an item's, a trait's and an Option value's Modifiers as sentences under one "Add a modifier…". An Effect's panel still calls its rows "changes", and still splits them into Stats, Traits and Body sections of boxed selects with a filled Add button each.

The stored shapes differ too. Items and traits hold one `modifiers` list. An Effect holds three lists (stat, trait, Body) of their own row types. An Option value holds stat changes in the shape traits used up to 3.9.0, and an adapter maps each one to a sentence row and back.

## Solution

An Effect's tab is named Modifiers and lists its rows as sentences, in the author's order, ended by "Add a modifier…". Every source of Modifiers (items, traits, Effects, Option values) stores one `modifiers` list of the same row types. The Option editor looks the same as it does today.

## User Stories

1. As an author, I want an Effect's tab named Modifiers with the icon items and traits use, so that the same thing has one name everywhere.
2. As an author, I want an Effect's stat row to read "Modify Vigor by +5.", so that I read what it does.
3. As an author, I want an Effect's trait row to read "Give Brave.", so that a trait grant reads as it does on an item.
4. As an author, I want an Effect's Body row to read "Set the Body to Wolf.", so that it reads as it does on a trait.
5. As an author, I want one "Add a modifier…" that opens Stat, Trait and Body, so that I add every kind from one place.
6. As an author, I want Add Body only when my world has a Body, and disabled once the Effect has a Body row, so that I can't add a row that can't act.
7. As an author, I want no duration on an Effect's rows, so that the Effect's own Duration stays the only one.
8. As an author, I want no Apply Effect row on an Effect, so that Effects can't apply each other in a loop.
9. As an author, I want my rows to keep the order I added them in, across kinds, so that a trait row can sit beside the stat row it goes with.
10. As an author, I want an Effect with no rows to show "No modifiers yet", so that an empty tab reads as empty.
11. As an author, I want the quiet trash button on each sentence, so that deleting works as on items and traits.
12. As an author, I want the Effect's hints to say "modifiers" in place of "changes", so that the words match the tab.
13. As an author, I want the facts the old section hints gave (rows last until the Effect ends, and a trait comes from the holder's own list) to stay reachable, so that I don't have to guess.
14. As an author, I want a preset Effect to open with its stat sentence, so that presets still work.
15. As an author, I want a duplicated Effect to get its own row ids, so that editing the copy never touches the source.
16. As an author, I want undo and Reveal Origin to land on the right sentence, so that the rewrite loses nothing.
17. As an author, I want the Appearance Preview, Test Bench and code help to read Effect rows as they do today, so that other tools stay correct.
18. As an author, I want deleting a Body to blank the Effect rows that pick it, and deleting a stat or trait to act as it does today, so that deletes stay safe.
19. As an author, I want an Option value's stat sentences to look and behave as they do today, so that the storage change is invisible.
20. As an author, I want an Option row's Starting facet kept, with its owner shown as "Wolf: Health", so that per-entity rows still work.
21. As an author with a world from 3.9.0 or earlier, I want its Option stat changes converted on load, so that the world plays the same.
22. As an author with a world whose items had timed After Use rows, I want the Effects they become to hold the new rows, so that the conversion still works.
23. As a player, I want every Effect to do what it did before, with the same log lines, callouts and breakdowns, so that nothing in play changes.
24. As a player, I want the Enter World dialog and World Options tab to list an Option value's rows as before, so that I still see what I pick.
25. As a player with a save, I want Effect Copies in force to keep acting and end on time, so that my save is safe.
26. As an author who reads the wiki, I want the Effects, Options and World Format pages to name the new tab and shape, so that docs match the app.
27. As a keyboard user, I want every token, the add control and the trash button reachable and labeled, so that I can edit without a mouse.

## Implementation Decisions

### Row types

- An Effect stores `modifiers`: a list of stat, trait and Body Modifier rows, the shared row types without `duration`. `statRows`, `traitRows`, `bodyRows` and the three Effect-only row types are removed.
- An Option value stores `modifiers`: a list of stat Modifier rows with an optional owner entity id. No owner means the global stat. A Boolean Option stores `onModifiers` and `offModifiers`. `statChanges`, `onStatChanges`, `offStatChanges` and the Option stat change type are removed. Absent stays the empty form on Options.
- Facet `value` on an Option row is the Starting Value, under its existing label. Its meaning does not change: it acts at new game only, and a switch during play never applies it.
- The old `StatChange` shape stays only where the migration reads it or another live reader needs it.

### Effects

- Reading an Effect from a world file parses one list by kind. A row of an unknown kind or an Apply Effect row is dropped. Any `duration` on a row is dropped. Only the first Body row is kept.
- Each reader takes rows by kind from the one list: the Modifier settle, the breakdown, the trait chain, Body sources and Body deletion, presets, row id reminting, the save conversion for timed rows. Stat and trait rows keep their relative order within a kind, so settle and log order do not change.
- **No migration for the three-list form.** No released build stored it. The bundled worlds and fixtures that hold it are converted directly. Checked 2026-12-02: of the bundled worlds, only Emberwatch holds Effects (three, one row each); no file in `worlds-wip` holds any; the user made no manual edits.
- The existing migration of 3.9.0 timed After Use item rows writes the new shape: each group's stat rows first, then its trait rows, ids kept. It stays idempotent.

### Effect panel

- Tab label Modifiers, TrendingUpDown icon. The tab keeps its value `changes`, as the item and trait tabs kept theirs, so dev-routes, deep links and help routes need no redirect. Search's field-to-tab map points `modifiers` at it.
- The list reuses the shared sentence, Add menu and trash button. Kinds offered: Stat, Trait, Body. No When lead and no duration. The empty list shows "No modifiers yet".
- Prefer one shared list for traits and Effects over a second copy of the trait field: the two differ only in kinds, stat token and trait limit. The host's stat and trait pickers keep what the Effect panel offers today.
- The label row reads "Modifiers" with one help mark that holds the old section facts. It follows the rule in `docs-internal/specs/editor-field-help/` (help behind the label's ⓘ, no standing paragraph). Whichever of the two efforts lands second drops its duplicate; its ticket 06 sweeps the Effect panel and must not touch the removed section hints.
- The Hidden and Stack hints say "modifiers". Copy goes through the Writing Guide.

### Options

- The Option editor passes its stored rows to the sentence row directly. The mapping to and from stat changes, the stored field name overrides, and the row-index keys go away. Rows are keyed by their id.
- History frames follow the new field paths. Search has no row targets on any owner, and Find All Uses lists script lines only (ticket 03). The facet override (Starting Value label) and the owner-aware stat token stay.
- The runtime that turns an Option value's rows into a stat source takes the rows as they are, with the owner dropped.
- **Migration** (in `migrateWorld`, idempotent, at the import boundaries and on load): each old stat change becomes a stat row. `starting` becomes `value`; `min`, `max` and `regen` keep their names; `value` becomes `amount`; the owner stays; `interval` and `target` drop. A change with no type moved nothing at runtime, so it drops, as a trait's does. Row ids are stable, made from the Option, its value or state, and the row's place.
- The player's list of rows read an untyped change as Starting though it never acted. That case ends with the migration.

### Format and export shape

- World format 15 is unreleased (3.9.0 is format 14). Both changes ride on it. The Effects signal already covers the new Effect shape; a signal for Option Modifier rows is added. The world type decision record is updated. No version bump.
- **Export shape changes** in the world `.json`: an Effect's three lists become `modifiers`; an Option value's `statChanges` becomes `modifiers`; a Boolean Option's on and off lists are renamed.
- Saves: no shape change is expected, since Effect Copies store the Effect's id and the values they moved, and Option saves store the picked value. The Effects ticket confirms that no save field names the removed lists.
- World Format's list of older forms gains the Option stat changes.

### Docs

- World-Editor-Effects (the Changes section and its route anchor, the steps that name the tab), World-Editor-Options, WorldFormat, the help topics, the help code map and GLOSSARY.md follow the new tab name and shape. The unreleased changelog entries that name "an Effect's Changes tab" are folded, not added to.
- The guide vectors are rebuilt with the docs, as the docs rules require.

## Testing Decisions

The user confirmed these seams. All exist; none is new. A good test renders the field as the author meets it, or loads a world, and checks the sentence text, the rows written back and the played outcome. It never reads token internals.

1. **Effect panel, Modifiers tab.** Sentences per kind, authored order across kinds, add per kind, no Effect kind, Add Body hidden with no Body and refused for a second, no duration token, trash removes one row, empty line. Prior art: the Effect panel, item and trait Modifiers field tests.
2. **World Editor Option stat rows.** The existing tests keep their visible expectations; write-back checks use the new shape.
3. **`parseEffects`.** One list by kind, unknown and Apply Effect rows dropped, durations dropped, one Body row kept, bad rows dropped.
4. **`migrateWorld`.** Option table: each type, an owner, an untyped change, both Boolean states, idempotence, a 3.9.0 world that plays with the same stats. Timed item rows: the Effects they become hold the new rows, and the save conversion still finds them by row id.
5. **Existing runtime suites.** Fixtures move to the new shape through the shared test helpers. Every expected outcome (values, bounds, traits, Body, log lines, callouts) stays as it is. A changed expectation is a finding to report, not an edit.

Each new guard is proved to bite by reinstating the bug once. Dev fixtures and probe inputs move to the new shape with the code that reads them.

UI checks use the dev-router Effect panel at the Modifiers tab, with and without Bodies, in static frames.

## Out of Scope

- Apply Effect rows on an Effect.
- Any change to how Modifiers settle, stack or show to the player.
- A change to the item, trait or Option editors' look.
- Trait or Body rows on Option values.
- Renaming other "changes" words that do not name an Effect's or Option's rows.

## Further Notes

- **Expected tickets:** 01 Effects (shape, panel, docs), then 02 Options (shape, migration, docs). 02 is blocked by 01: both edit the world format record, the migration and WorldFormat.
- **Rulings, 2026-12-02 (user):** Q1, unify the Effect rows with Modifiers: yes. Q2, keep three stored lists behind an adapter or store one list: one list, a clean backend over time saved. Q3, include Option values: yes. Q4, dev-build worlds: check and convert directly, since none was edited by hand. Q5, test seams: confirmed.
- **Changelog (ticket 01, 2026-12-02).** A ticket branch can't edit existing entries, so ticket 01 lands a fragment as a new entry under Effects. After it lands, the spec session folds that entry into the unreleased Effects entries on main and fixes the one that names an Effect's Changes tab.
- **Learned in building.** Search has no Effect row targets, before or after. An Option row's old untyped sentence and its `interval` write-back left the Option editor tests with the shape. The Option Modifier rows signal is world-only. Saves hold no rows of either shape. No played outcome changed.
