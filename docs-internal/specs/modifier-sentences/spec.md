# Spec: Modifier Sentences

Status: done
Status note: 2026-11-30. Tickets 01–05 done; last landing 2b310753f. Review: spec text corrected. Gates green on 2026-11-30.
Spec session: modifier-sentences — spec

Follows the Modifiers spec (`docs-internal/specs/modifiers/`, closed 2026-11-30). Its row shapes and settle rules hold; this effort changes how authors read and write the rows, and moves stat availability onto the stat.

## Prototype

- **Question:** how should an item's Modifier rows read, with four When groups of four Add buttons each?
- **Verdict:** variant F. Each row is one sentence of Sentence Tokens, led by a When token. When groups are split by space only, with no header and no divider. One muted "Add a modifier…" token ends the list and opens a two-step menu: When, then kind. The trash button has no outline, and its icon turns destructive on hover (icon only, no fill). The item tab is named Modifiers, with the TrendingUpDown icon.
- **Rejected:** A (one Add menu, boxed rows), B (+ per When header), C (When select per row), D (When tabs), E (sentences under When headers), G (trash filled on hover).
- **Branch:** `prototype/item-changes`, last commit `ccf465fa9`. Worktree `.claude/worktrees/prototype-item-changes`. Launch: `proto-item-changes` (port 5255), then open the Healing Tonic item on `?variant=F#dev?modal=worldEditor&tab=items&subtab=effects&fixture=items`.

## Problem Statement

An item's Modifiers tab draws all four When groups at all times. Each group has a label, a hint and four Add buttons, so an item with one row shows 16 buttons, some of them disabled. The rows are boxes of selects, so an author reads a row as a list of fields, not as what it does. A trait's Stats tab holds the same rows in the same boxes, and an Option value's Stat Changes use a third editor. The tab names still say Effects and Stats, though the rows are Modifiers.

A stat's availability is split across three places: the stat's own off-by-default switch, each trait's Stat Availability rows, and each Option value's Stat Availability rows. Later traits win a conflict. Every other on/off gate in the editor (entities, locations) is an Enabled field of Requirement rows on the thing itself.

## Solution

Every Modifier row list in the World Editor reads as sentences: "While equipped, modify Vigor by +2." "After use, apply Healing Tonic at full power for the Effect's duration." Each underlined part is a token that opens its own editor. An item's sentences group by When, with space between groups. "Add a modifier…" ends the list. The item tab and the trait tab are both named Modifiers, with the TrendingUpDown icon. Option values' Stat Changes read the same way.

A stat gets an Enabled field of Requirement rows on its own panel. It is on while any row holds, and always on with no rows. Trait and Option Stat Availability rows go away; worlds that hold them migrate on load into the stat's Enabled rows.

## User Stories

1. As an author, I want an item with no Modifiers to show one line and one add control, so that the tab is not a wall of buttons.
2. As an author, I want each Modifier to read as a sentence, so that I can see what it does without decoding fields.
3. As an author, I want each sentence to start with its When ("While equipped", "While owned", "On first obtain", "After use"), so that I know when it acts.
4. As an author, I want an item's sentences grouped by When in a fixed order, with space between groups, so that I can scan them.
5. As an author, I want to change a sentence's When from its When token, so that I can move a Modifier without deleting and re-adding it.
6. As an author, I want a sentence moved to a When that acts all the time to lose its duration, and one moved to a When that acts once to show a duration, so that the row stays valid.
7. As an author, I want "Add a modifier…" to ask for the When first and the kind second, so that a new row lands in the right group.
8. As an author, I want each When in that menu to show its hint, so that I learn what each When means while I pick.
9. As an author, I want a stat sentence to read "modify <stat> by <amount>", with Min, Max or Regen named after the stat when it is not Value, so that the facet is visible.
10. As an author, I want the amount token to edit the facet and the amount together, so that both live in one place.
11. As an author, I want a trait sentence to read "give <trait>", so that a trait grant reads plainly.
12. As an author, I want an Apply Effect sentence to read "apply <Effect> at full power" or "at power <n>", so that power reads in words.
13. As an author, I want a Body sentence to read "set the Body to <Body>", so that a Body row reads plainly.
14. As an author, I want sentences that act once to end with "for <duration>", so that I can see and change how long they last.
15. As an author, I want an unset token to read as its noun ("a stat", "a trait", "an Effect", "a Body"), so that I can see what is missing.
16. As an author, I want Add Effect disabled with its reason when the world has no Effects, and a link to the Effects tab, so that I know where to go.
17. As an author, I want Add Body offered only when the world has a Body, and refused once the When already holds a Body row, so that I can't add a row that can't act.
18. As an author, I want a trash button at the end of each sentence, with no outline, whose icon turns destructive on hover, so that delete is reachable but quiet.
19. As an author, I want the item tab named Modifiers with the TrendingUpDown icon, so that the name matches what it holds.
20. As an author, I want a trait's tab named Modifiers with the same icon and the same sentences, with no When token, so that items and traits read alike.
21. As an author, I want "Add a modifier…" on a trait to open the kind list directly, since a trait has no When, so that it takes one step.
22. As an author, I want an Option value's Stat Changes to read as the same stat sentences, so that every Modifier list in the editor reads one way.
23. As an author, I want each stat to have an Enabled field of Requirement rows on its own panel, so that its gate lives with it, like an entity's or a location's.
24. As an author, I want a stat with no Enabled rows to be always on, so that the default needs no setup.
25. As an author, I want a warning when a stat's Enabled rows read only that stat itself, so that I don't build a stat that can never turn back on.
26. As an author, I want trait and Option Stat Availability rows gone, so that availability has one home.
27. As an author with an existing world, I want my stat toggles turned into the stat's Enabled rows when the world loads, so that my world keeps working.
28. As an author, I want help pages that name the Modifiers tabs and the stat Enabled field, so that the docs match the editor.
29. As a player, I want a stat that a trait used to switch on to still show while I hold that trait, so that a migrated world plays the same.
30. As a keyboard user, I want every token, the When token, "Add a modifier…" and the trash button reachable and labeled, so that I can edit without a mouse.

## Implementation Decisions

- **Sentence row module.** One shared sentence row renders a Modifier row (stat, trait, Apply Effect, Body) as Sentence Tokens, with an optional lead (the When token) and the trash button. It replaces the boxed row list for items and traits. The current rows editor's shared behavior (blank row per kind, row id, duration write rules, trait list limited to the owner's tree, the stat picker override) moves behind it.
- **Sentence forms (from the prototype, approved by the user).** Stat: "modify <stat>[ Min|Max|Regen] by <+n>". Trait: "give <trait>". Apply Effect: "apply <Effect> at full power" / "at power <n>". Body: "set the Body to <Body>". Rows that act once add "for <duration>": story time as text ("1 hour"), "an instant", or "the Effect's duration" for an Apply Effect row that keeps the Effect's own. With a When lead the verb is lowercase ("While equipped, modify…"); without one it is capitalized. Final copy passes the Writing Guide before it lands.
- **Token editors** reuse the existing field controls (stat, facet and amount, trait, Effect, power, Body, duration) inside each token's popover. History frames keep their current field paths, so undo, Reveal Origin and search still find each field.
- **Item list.** Rows sort by When in the order While Equipped, While Owned, On First Obtain, After Use; within a When they keep their stored order. Groups take space between them, no header and no divider. An empty list shows "No modifiers yet" above the add token. Changing a When token moves the row to the end of its new group; moving to a When that acts all the time drops the row's duration.
- **Add menu.** "Add a modifier…" is a muted Sentence Token that opens a popover. On an item: the four Whens, each with its hint, then a drill-in to Add Stat, Add Trait, Add Effect, Add Body with a Back row. Add Effect is disabled with "No Effects yet" and a line that links to the Effects tab. Add Body shows only when the world has a Body, and is disabled once that When has a Body row. On a trait the kind list opens directly.
- **Trash button.** A shared icon button: no outline, muted icon, icon turns destructive on hover, inset focus ring. This effort uses it in the sentence rows only. Moving every other trash button onto it is a separate effort.
- **Tabs.** The item panel's tab and the trait panel's Stats tab are both labeled Modifiers with the TrendingUpDown icon. Tab values, dev-routes and deep links keep working: either keep the old value or add the new one with a redirect. Search's field-to-tab map follows.
- **Option values.** An Option value's Stat Changes render as stat sentences through the same row module. Their stored shape (stat change with an owner) does not change in this effort; the stat token shows the owner with the stat.
- **Stat Enabled gate.** A stat gains Enabled Requirement rows (the same row shape as an entity's Enabled gate), edited on the stat's panel with the existing host gate field. A Condition with no owner reads the stat's holder. On while any row holds; no rows means always on. A self-read warning mirrors the entity gate's.
- **Ticket 01 rulings (2026-11-30).** The item tab keeps its value `effects`; only its label and icon change, so links, dev-routes and search need no redirect (ticket 04 does the same for the trait tab). The top "Add Effects on the Effects tab" hint goes; the Effects link shows only in the Add menu while Add Effect is disabled. The When token is a pick list of the four Whens with no hints. A When that holds a Body row shows Add Body disabled with "Has a Body". A row that acts once reads "for the Effect's duration" (Apply Effect, unset), "for <story time>", or "for an instant". An Apply Effect row can hold Permanent: its duration token reads "permanently" in place of "for …", matching the Permanent pick and avoiding the idiom "for good". Stat, trait and Body rows never hold Permanent. Shared pieces: `QuietTrashButton` in the ui primitives; `ModifierSentence` (optional lead, capitalized verb without one, `once` drives the duration token, a stat-picker override for ticket 05's owner-and-stat token) and `AddModifierMenu` (optional When step, and it owns the "Add a modifier…" token so traits reuse it) beside the editor fields, not in the ui primitives.
- **Ticket 02 rulings (2026-11-30).** Stat gates evaluate in the same per-commit pass as entity Enabled gates, per holder, with the full gate input. Within one turn's stat-code chain the gate verdict holds from the turn start; it changes at the next commit. One pass, no fixpoint: a row that reads a gated-off stat reads its frozen value, as an off entity's stats do. Holder: a world stat's blank-owner Condition reads the player; an entity's own or linked stat reads that entity; a Blueprint's stat reads the entity that holds the Blueprint. The field shows on every stat panel (world, entity, library, Blueprint), under Advanced, in the Availability block. Until ticket 03 removes the old default, its checkbox reads "On by default". The self-read warning shows when every clause of every row is a stat Condition on this same stat, with a blank owner or the holder as owner. Authoring lenses with no gate input treat every stat gate as holding.
- **Ticket 03 rulings (2026-11-30).** Where a toggle lands: a world trait on a global stat → blank owner (reads the player); an entity's trait on its own stat → that stat, blank owner; an entity's trait on a global stat → the global stat, owner that entity; a Blueprint trait on a Blueprint stat → blank owner (the holder); a Blueprint trait on a global stat → one row per world entity that links the trait, owner that entity (runtime-only entities and library personas can't be named, so their pull is lost; accepted edge); an Option toggle with an owner → that entity's own stat. Boolean Options' on and off toggles migrate as "Option is on" and its Not, and both fields go. Entity cards and personas migrate in the card importer by the same rules; a card trait's toggle on a global stat drops (the card holds no global stat). Authoring lenses with picks (Test Bench, Sandbox Snapshot) evaluate stat gates against their picked traits and Option values; a Condition the lens can't answer holds. Lenses with no gate input still treat every gate as holding. A stat Link's per-entity on/off override becomes a per-Link Enabled rows override (user's call): when present it replaces the Blueprint stat's rows for that entity, it is migrated from the Link's on/off with the same toggle rules, and the Link fields edit it. An entity's own trait reached through a Link migrates as a blank-owner row on the Blueprint stat (or on the Link's override when the Link has one).
- **Ticket 04 rulings (2026-11-30).** The trait tab keeps its label row with Help and the Link's Reset, and the label reads "Modifiers", per the Modify/Modifier wording. An empty trait list shows "No modifiers yet" above "Add a modifier…", as on items. The stat token reads only the stat name, with no "Global" marker; the picker keeps its own / Global groups. The Add menu's Effects link shows in the World Editor's trait panels only; the library entity editor has no Effects tab.
- **Ticket 05 rulings (2026-11-30).** Starting is an Option stat change's unnamed facet, as Value is on an item, so it reads "Modify Wolf: Health by +5."; Min, Max and Regen are named after the stat. The stat token shows "Owner: Stat", and a global stat reads bare. "Add a modifier…" adds a Starting stat row on click, with no one-row menu. History frames keep the stored field paths (`statRows/<valueId>/statChanges/<index>/{statId,value,type}`); the adapter maps the sentence's fields onto them.
- **Runtime.** Which stats are live is computed per holder from each stat's Enabled rows by the existing Requirement evaluator, in place of the default-plus-toggles pass. Everything that reads live stats (panel, AI context, regen, stat code, scripts) keeps reading the same "enabled" answer.
- **Removed fields.** The stat's `enabled` default, the trait's `statToggles` and the Option value's `statToggles` leave the world shape. Their editors (Stat Availability) leave the trait panel, the Option value editor and the Blueprint and persona surfaces that show them.
- **Migration.** `migrateWorld` converts the old fields into each stat's Enabled rows, idempotently, on world import and in `loadWorldData`:
  - A stat with no `enabled: false` and no toggles gets no rows.
  - A trait's "on" toggle becomes a row "has trait X". An Option value's "on" toggle becomes a row "Option is value".
  - Default-on stat: one row of every "off" toggle as a Not clause ("lacks trait X", "Option is not value"), plus one row per "on" toggle. No "off" toggles means no Not row.
  - Default-off stat: one row per "on" toggle; "off" toggles drop. No "on" toggles means one row that never holds (an Opening Condition with an empty list), so it stays off as before.
  - Where traits fought over one stat, "later trait wins" cannot carry over exactly; an "on" row holding wins, and the spec accepts that edge. (Ticket 03 ruling: this corrects an earlier text that added Not clauses to every row, which made fights resolve off.)
- **Format.** World format 15 is not released (3.9.0 is format 14). The new field and the removals ride on format 15; its detection signal and the migration step grow to cover them. No new format number. Entity cards (format 13, also unreleased) carry stat Enabled rows the same way.
- **Export shape.** World and entity card JSON change: stats gain Enabled rows; traits and Option values lose `statToggles`; stats lose `enabled`; a stat Link gains an optional Enabled rows override and loses `enabled`. Saves keep their envelope, but new saves write their stat and trait copies without `enabled` and `statToggles`; an older save's leftover fields are never read, since the gates read the world's rows. Saved runtime characters migrate on load.
- **Learned in building.** An owned Option toggle on a linked stat lands on that Link's override; with no override it drops, since the shared Blueprint stat would move every holder. Two Test Bench rules leave with the fields (a trait toggle naming a missing stat; a stat disabled forever). Mid-turn, a trait that a script switches on turns a gated stat on at the next commit, per the ticket 02 ruling. `ModifierSentence` takes optional `facets` (labels and trigger width) and `fields` (stored field names for history frames) for Option rows; a new Option row stores `type: 'starting'`. A row whose stat is gone reads "a stat". `StatRowsEditor` now holds only `StatRowSelect`; its file name is left as is.
- **After close (2026-11-30, user's call).** The stat token edits the stat and its facet, since it shows both; the amount token edits only the number. A plain once row's Instant reads "permanently" and its pick is Permanent; an Apply Effect row's Permanent, and an Effect's own Permanent duration on the Effects tab, read "until removed" / Until Removed; Instant stays on Effect rows. Labels only: stored values do not change.
- **Design System.** Two new patterns, approved by the user in the prototype: Modifier Sentences and the quiet trash button. Both get a Design-System.md entry and a showcase route.
- **Docs.** World-Editor-Items, World-Editor-Traits, World-Editor-Options, World-Editor-Blueprints, Persona-Authoring, World-Editor-Effects (its "Effect row" wording) and WorldFormat follow the new tab names, the sentences and the stat Enabled field. GLOSSARY.md gains the stat Enabled gate and drops Stat Availability.

## Testing Decisions

- A good test renders the field as an author meets it and checks what the author sees (the sentence text, the tokens, the menu entries) and what the field writes back (the rows). It never reaches into token internals.
- **Seam 1: the item Modifiers field.** Extend its existing tests: sentences read per kind and per When; sort by When; the add menu adds a row of the picked kind in the picked When; the When token moves a row and drops or keeps the duration; Add Effect disabled with no Effects; Add Body refused for a second Body row; trash removes one row. Prior art: the item modifiers field tests and the trait rows tests.
- **Seam 2: the trait Modifiers field.** Extend the trait rows tests: no When token, the kind list opens directly, the trait list stays limited to the owner's tree, no duration.
- **Seam 3: the Option value stat rows.** Stat sentences with owner, write-back unchanged.
- **Seam 4: `migrateWorld`.** Table tests over the old shapes: default-off with on toggles, default-on with off toggles, mixed, Option toggles, idempotence on a migrated world, and a format-14 world from the bundled set loading with the same live stats as before. Prior art: the existing migration tests.
- **Seam 5: stat liveness.** The live-stat computation from Enabled rows per holder, against the cases the default-plus-toggles tests cover today, rewritten as rows.
- Each guard is proved to bite by reinstating the bug once.

## Out of Scope

- Moving every other trash button in the app onto the new style (a separate effort).
- The Effect panel's Changes tab rows (an Effect's own stat and trait rows).
- Changing the stored shape of Option value stat changes into Modifier rows.
- Player-facing display of Modifiers (the Modifiers spec's breakdown, callouts and Effects tab).
- Any change to how Modifiers settle.

## Further Notes

- The prototype adds `hideAdd` and `lead` props to the current rows editor; those stay on the prototype branch. The fold-in is a rewrite under the house rules, not a merge.
- "Modify" and "Modifier" are the author-facing words for these rows, by the user's call.
