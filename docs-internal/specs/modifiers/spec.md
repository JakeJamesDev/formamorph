# Spec: Modifiers

Status: done
Status note: Closed 2026-11-30: tickets 01–13, last landing b999389ec. Review: spec text corrected. Gates green on 2026-11-30.
Spec session: modifiers — spec

Follows the Effects spec (`docs-internal/specs/effects/`) and changes its shape before Effects ship. Combat rulings in `docs-internal/designs/combat/design.md` still hold; Q-numbers below are this effort's grill.

## Problem Statement

Authors have three ways to say one thing. An item has Stat Effects (with a When of Equipped, Owned, First Obtain or After Use), Trait Effects, and After Use Effects that apply a named Effect. A trait has its own Stat Changes. An Effect has stat and trait rows again. A permanent After Use stat row and a Permanent Effect overlap, and nothing tells an author which to use.

An Effect is fixed. "Weak Poison", "Strong Poison", "Poison (2 hours)" and "Poison (until cured)" are four Effects, though they differ only in numbers.

Each kind of row has its own math in the engine: items, traits and Effects each settle and reverse their own changes, in three ledgers.

The player sees held Effects in the inventory panel, which has nothing to do with them. A stat shows its value, but never what is acting on it or why.

## Solution

Every change to a stat facet, a trait or a Body is one **Modifier**: a holder, a target, an amount, a source and a lifetime. The engine has one path for all of them, and the save has one ledger.

Authors write Modifier rows directly on items and traits. A row can be Instant, held while its source holds, or timed. A **named Effect** is only needed for identity: a name the player sees and the narrator is told, stack rules, removal by name or tag, and scripts. Each application of an Effect sets its own duration and power, so one Poison serves every strength and length.

The Effects tab's + menu offers presets (Damage over Time, Heal over Time, Stat Buff, Stat Debuff, Instant Damage, Instant Heal) that fill in normal rows.

The player sees each change where it acts. A stat lists what acts on it, by source. A trait shows what granted it. The body view names what set the Body. A short callout on the touched panel names the cause when something applies. A new Effects tab lists held named Effects. Inventory shows only items.

## User Stories

### Authoring rows

1. As an author, I want one list of rows on an item, grouped under Equipped, Owned, First Obtain and After Use, so that "when equipped it does X" reads as one block.
2. As an author, I want each row to be a stat change, a trait, a Body or an Apply Effect, so that one list covers every kind of change.
3. As an author, I want a trait's rows to be the same list without When headers, so that items and traits read the same.
4. As an author, I want a sword's "+2 Strength while equipped" to stay one row, so that simple items stay simple.
5. As an author, I want a trait's "+4 HP regen" to be one row with no Effect, so that I only make Effects when I need them.
6. As an author, I want a plain row to be Instant, so that a potion heals once and nothing reverses.
7. As an author, I want a plain row to last a set time, so that a Potion of Might gives +5 Strength for 8 hours without making an Effect.
8. As an author, I want a second drink of the same potion to run beside the first, so that two drinks count in full.
9. As an author, I want a trait's Starting row to keep working as it does now, so that my shipped worlds play the same.
10. As an author, I want a row on an entity's trait to still aim at the global stat when I choose, so that an entity's trait can reach a world stat with the same id.
11. As an author, I want a Body row on items, traits and Effects, so that a wolf pelt, a lycanthrope trait and a curse can each change the Body.
12. As an author, I want the most recent Body in force to win, and the next one to take over when it ends, so that Bodies from several sources resolve predictably.

### Named Effects

13. As an author, I want an Effect to hold a default duration and let each application set its own, so that one Poison lasts 2 hours from a trap and until cured from a curse.
14. As an author, I want each application to set a power that multiplies every amount in the Effect, so that one Poison serves weak and strong sources.
15. As an author, I want power to default to 1, so that an Effect applied with no power acts as written.
16. As an author, I want an Instant duration on Effects, so that an Instant Damage Effect hits once and leaves no copy.
17. As an author, I want a weaker application of a held Effect refused under Refresh and Extend, so that a weak potion never cuts a strong blessing short.
18. As an author, I want an equal or stronger application to take the new power and the new time, so that a stronger cast upgrades the held copy.
19. As an author, I want an Effect switch that keeps one copy per source, so that two snakes' poison runs side by side.
20. As an author, I want a source to be the holder that applied the Effect, or the world when none did, so that traps and scripts with no caster still work.
21. As an author, I want the + menu to offer Damage over Time, Heal over Time, Stat Buff, Stat Debuff, Instant Damage and Instant Heal, so that common Effects take one click.
22. As an author, I want a preset to ask which stat it acts on, so that it fits my world's stats.
23. As an author, I want a preset to make an ordinary Effect, so that I can edit every field afterwards.
24. As an author, I want an item's After Use and First Obtain rows, a trait's rows and a script to apply an Effect with power and duration, so that every applier has the same controls.

### Scripts

25. As an author, I want a script's apply call to take a power and a source, so that a spell script can apply a strong poison from its caster.
26. As an author, I want a script apply with no source to count as the world, so that existing scripts keep working.
27. As an author, I want script stat writes to go through the same path as rows, so that the player's callout can name the script's cause.

### Player display

28. As a player, I want to hover or tap a stat and see every source acting on it, with amount and time left, so that I know why the number is what it is.
29. As a player, I want a hidden Effect's line to read "Unknown source", so that the lines still add up without spoiling the secret.
30. As a player, I want a hidden or unidentified item's line to use the name the log uses, so that it never gives the item away.
31. As a player, I want to expand a trait and see what granted it and for how long, so that I know where it came from.
32. As a player, I want the body view to name what set my Body, so that I know why it changed.
33. As a player, I want a short callout on the touched panel when something applies, naming its cause, so that I see what a potion or a spell just did.
34. As a player, I want an Effects tab listing held named Effects with description, time left and copies, so that I can review my conditions in one place.
35. As a player, I want an Effect that touches no panel, such as a script-only curse, to show in the Effects tab, so that nothing I hold is invisible to me unless the author hid it.
36. As a player, I want inventory to show only items, so that conditions are not mixed with things I carry.
37. As a player, I want the same breakdowns, callouts and Effects tab on entity panels and the entity modal, so that I can read a companion or a foe the same way.

### Narrator

38. As a player, I want the narrator to know a named Effect holds and how long it has left, so that the story reflects it.
39. As a player, I want the narrator to know a timed plain change is still acting, by its source and what that source does, with no numbers, so that "the potion still burns in your veins" stays true for 8 hours.
40. As an author, I want while-held sources (equipped and owned items, traits) kept out of `<EFFECTS>`, so that the narrator is not told the same thing twice.

### Migration

41. As an author, I want my shipped worlds to load with the same behavior, so that the new rows change nothing I wrote.
42. As a player, I want my shipped saves to load with every held change intact, so that nothing reverses twice or never reverses.

## Implementation Decisions

### Model

- **Modifier (Q2).** One record: holder, target, amount, source, lifetime. Targets: a stat facet (value, min, max, regen), a trait, or a Body (Q23). Lifetimes: Instant, while the source holds, timed, until removed (Permanent).
- **Plain rows vs named Effects (Q3).** Items and traits hold Modifier rows directly. A named Effect is a package of Modifier rows plus identity: name, description, Hidden, Tell the AI, stack mode, max copies, per-source switch, tags, scripts, default duration.
- **Mapping from today (Q15).** Trait rows and Equipped or Owned item rows → while the source holds. A trait's Starting row → a held value Modifier; it already reverses when the trait goes off. First Obtain and After Use stat rows → Instant (Permanent or duration-less rows; shipped timed After Use rows become named Refresh Effects, per the Ticket 03 rulings), and an Instant bound change writes into the stat's base, as `applyForGood` does today. Option starting rows stay Instant at game start.
- **Timed plain rows (Q16, Q22).** A plain row can be timed. A second application from the same row makes a separate copy (Stack, no cap). A cap needs a named Effect.
- **One write path (Q17).** AI stat changes, regen ticks and script stat writes become Instant Modifiers with their source (AI, Regen, the script). Instant Modifiers leave no ledger entry; they feed the callout and the log.
- **`target: 'global'` stays (Q20)** on Modifier rows with today's meaning. **`interval` is dropped (Q18)** from trait rows; nothing reads it. Option rows keep the `StatChange` type that still declares it.
- **Body (Q23).** Body is a Modifier target on traits, items and Effects. The most recent Body Modifier in force wins; when it ends, the next most recent wins; with none, the base Body. Today's trait Body row migrates into this.

### Applying named Effects

- **Per application (Q4, Q5).** Each application carries duration (Instant, story time, Permanent; absent = the Effect's default) and power (a number, absent = 1). Power multiplies every stat amount in the Effect. Trait and Body rows ignore power.
- **Units (Q8).** Durations stay in story hours. Combat rounds keep their story-time length (combat memo Q5).
- **Strength rule (Q7).** Under Refresh and Extend, an application with lower power than the held copy is refused and changes nothing. Equal or higher power replaces the copy's power and applies the mode's time rule. Stack is unchanged: each application is its own copy at its own power.
- **Per-source (Q13, Q21).** An Effect switch keeps one copy chain per source. The source is the applying holder (player or entity); a script passes it, and absent means the world. The stack mode and strength rule apply within each source's chain.
- **No pandemic window (Q14).**
- **Ticket 02 rulings.** A stronger application upgrades a held Refresh or Extend copy: value rows move by the difference (as actually moved, after clamping) and the copy's record grows, so its end reverses the full amount. Equal power applies the time rule only. Instant stat rows write min, max and regen into the base for good; Instant trait rows grant for good, like After Use item trait rows. Instant writes one change line per moved stat, no started or ended lines, and never touches held copies of the same Effect. An item's After Use apply comes from the item's user. Under per-source, the max-copies cap counts per chain. Power is any finite number above 0; a script power at or below 0 throws. Script `apply(who, hours)` stays; the second argument may also be `'instant'` or `{ hours?, power?, from? }`, with `from` an entity or the persona. Panel summaries and script reads scale amounts by power; `<EFFECTS>` shows no power. Save: copies gain `power?` and `from?`, Effects gain `perSource?`, durations gain Instant.
- **Presets (Q25).** The Effects tab's + menu offers Damage over Time (negative regen), Heal over Time (positive regen), Stat Buff and Stat Debuff (timed value rows), Instant Damage and Instant Heal (Instant value rows). Each asks for the stat, then creates an ordinary Effect. No type is stored. Ticket 07 rulings: the + menu (Simple and Advanced) lists Add Effect, then the presets; the stat is picked in a drill-in like Link Stat, and nothing is created before the pick; presets hide with no stats. Defaults: one row each, DoT regen -1 and HoT +1 for 1 h, Buff and Debuff value ±5 for 1 h, Instant Damage and Heal value ∓5. The name is the typed search text, else the preset's name. Menu rows show the name only.

### Settle and ledger

- **One Modifier settle module** replaces the Effect settle and the item effects settle. The trait switch keeps its own settle over `trait` copies (Ticket 04 and 06 rulings). Input: world, current ledger, the turn's applications, removals and source changes. Output: the new ledger, the stat writes and the log events. It keeps today's exact-reversal rule: a copy records what it moved and reverses only that.
- **Derivation.** Min, max and regen derive from the Modifiers in force, through one Modifier delta per stat that replaces the item and Effect deltas. Trait contributions also derive through it.
- **One ledger (Q27).** The save holds one Modifier ledger keyed by holder: timed and Permanent copies (named and plain), and the value records of while-held sources. It replaces the item ledger, the trait applied-value records and the Effect ledger. First-obtain bookkeeping stays.
- **Turn order.** The Modifier settle takes the places the item settle and the Effect settle hold now. The Turn Landing module (ADR 0019) is not built yet (its own spec is open), so tests check the shared commit expiry step, which the live turn and the re-roll both call. The recording-port check belongs to the Turn Landing tickets.
- **Ledger record (ticket 01 ruling).** Each record carries a discriminated `origin`; ticket 01 has only `{ kind: 'effect', effectId }`, and later tickets add the plain-row and while-held kinds. Tests keep their behavior expectations; record-shape assertions change with it.
- **Save names (ticket 01 ruling).** Game state `effects` → `modifiers` (`ModifierLedger`, record `ModifierCopy`); a stat's `effectDelta` → `modifierDelta`. `itemDelta` stays until ticket 03.

### Authoring UI

- **Items (Q24).** One list with When headers: Equipped, Owned, First Obtain, After Use. Each row is a stat change, a trait, a Body or an Apply Effect. Timed duration is set on First Obtain and After Use rows only.
- **Traits.** The same list without When headers. Stat Changes becomes this list.
- **Apply Effect rows** take power and duration.
- **Ticket 03 rulings.** Apply Effect rows are allowed under every When (Q24): under Equipped and Owned the Effect Copy holds while the source holds, ignores the duration, and ends with the source; the source is the holder. Shipped timed After Use rows keep migrating to named Effects (Refresh), so the shipped "a second use moves the end" rule holds; only Permanent and duration-less rows become Instant plain rows. First Obtain and After Use trait rows can be Instant (grant for good) or timed; stacked timed copies hold the trait once. Plain rows have no Permanent choice. World shape: `item.statEffects`, `traitEffects` and `effectApplies` become one `item.modifiers` list of stat, trait and effect rows with `when`; a plain row's absent duration means Instant; the always-`'add'` `op` field is dropped; the shared `ModifierRow` base lives in `@/types` for ticket 04. Save shape: while-held records become Modifier copies with a `held` origin and no end; a timed plain row's copy has a `row` origin; `itemDelta` goes; the item state keeps only first-obtain bookkeeping. Until tickets 08–10, the held-Effects list shows timed plain copies under the item's face name and `<EFFECTS>` stays named-only.
- **Ticket 04 rulings.** Ticket 04 ships stat rows on traits only. Trait-granting and Apply Effect rows on traits are ticket 12 (user ruling); Body rows are ticket 05. World shape: `trait.statChanges` becomes `trait.modifiers: TraitRow[]` (`StatModifierRow` plus `target?: 'global'`); a Starting row becomes a held `value` row; the Link override key `statChanges` becomes `modifiers`; `statToggles` is unchanged. Save shape: each held value becomes a Modifier copy with origin `{ kind: 'trait', ownerId, traitId }` and no end; `appliedTraitValues` goes and converts on load. The global stats use one reserved holder key that no entity id can take. Trait bound rows derive live from the traits in force; copies record only the value moved. The trait switch keeps its own settle logic over those copies. Option rows keep the `StatChange` shape.
- **Ticket 05 rulings.** An Instant Body row writes the owner's base Body for good and then yields to any Body Modifier in force; a timed one holds as a plain copy. An accepted Refresh or Extend re-application becomes the most recent Body; a refused one changes nothing; each Stack copy is its own entry. "Most recent" means when the source comes into force: equip, first owned, trait switch-on, application. At most one Body row per trait, per Effect and per item When. Effects gain `bodyRows: EffectBodyRow[]` (max one) beside `traitRows`; the Effect editor does not move onto the shared row editor. Script `body` reads report `locked` while any Body Modifier is in force. Save: `bodies.traitsOn` becomes `bodies.sourcesOn` with trait, held item and copy entries; shipped saves convert in the same order; look pins read only trait entries.
- **Ticket 06 rulings.** `settleModifiers` takes an `instants` input, each entry with its source (AI, Regen, a script). The AI flags and percentage pin stay in the AI layer; a script run lands its net per-stat result as one Instant. An AI max change writes into `baseMax`, so `aiMaxDelta` leaves the save and folds into `baseMax` on load; `codeDelta` stays separate so a script cannot push min below the authored floor. Log (user ruling): AI and script changes print a log line naming the source; regen prints none; all three carry the source for the callouts. An AI change's source name is "Narration" ("Narration: Health -5"), in the log, the breakdown and the callouts; a script line names the script's owner, and a world-level script's line has no name. A stat re-roll prints its AI and script lines like any turn. The trait switch keeps its own settle.
- **Ticket 12 rulings.** A trait row grants with the reach of an item trait row: an entity's trait from that entity's tree, a world trait from the played entity's tree; world traits are never granted. Automatic, Hidden or missing targets are skipped with a diagnostic. Grants chain (A→B→C); a ring sustains nothing alone. An Apply Effect row on an entity's trait applies to that entity, on a world trait to the played persona's stat owner; power applies, duration is ignored. The new rows have no `target: 'global'`. A trait switched by a trait row logs like an item grant, with the source trait as `by` (none when hidden). Save: a trait-held Effect Copy's origin is `{ kind: 'effect', effectId, held: { when: 'trait', ownerId, traitId, rowId } }` with `HeldItemSource` renamed `HeldSource`; trait-row grants derive each settle and are not saved.
- **Ticket 08 rulings.** The Body entry carries the winner plus the ordered fallback list; the panel shows the winner only. A trait shows one source line per granting source; Item Instances of one item fold into one line; every granting trait shows, not only the first. A grant for good (First Obtain, Instant use, Instant Effect) shows no source line, since nothing records its origin. A hidden item reads "An item"; an unidentified item reads its unidentified face. A Hidden trait reads "Unknown source", as a Hidden Effect does. Change lists group identical changes on one line with their owners ("Affection +70 · Roxanne, Coco, …"); an owner list past 6 names collapses behind "+N more" (user ruling).
- **Ticket 09 rulings.** Callouts show for items (use, First Obtain, a held row applying), named Effects and script writes; not for Narration (the delta chip shows it) or Regen. Only stat rows get callouts; a trait grant, an Effect with no stat rows or a Body set gets none. Several changes on one stat in one commit sum per source, and the row shows the last-applied cause; a new commit restarts the 4 s. Ends, expiries and reversals get no callout. A callout stays pending for its 4 s and shows on a row that mounts in that window (a potion used from Inventory, then the Stats tab); after that it is gone, and a past page never shows it. The entity modal's Effects list uses the approved Effects tab rows, with no callouts. The Effects tab shows when the world authors an Effect or a holder holds a visible one, with the Inventory tab's entity picker. The entity modal gains the Body line above Equipped and the approved Equipped subheader; it gains no stat or trait list.
- **Ticket 13 rulings.** Moving or rewording the system Effects section does not move reflection; a rider on the narration user message that repeats the player character's Effects lines does. The rider names the player character, never "you". It asks for an Effect only when the turn touches what the Effect changes, so an unrelated turn never gets a forced mention. The bar is per case: clearly more reflection than the shipped section on turns the Effect touches, near the control rate on unrelated turns, 0 numbers leaked. A conditional rider still forced mentions on unrelated turns, so the ticket tries at most 2 more wordings, then sends the rider only on limited turns (an Effect's start, a scene change). The passing rider lists the lines as still acting, for when the action meets what one changes, and gives no instruction to show them. It carries the player character's Effects only, with the section's hidden handling: adding In Scene characters cut the player's reflection to a fraction and gave theirs nothing, and the system section already reflects theirs. It is sent on every turn the player character has told Effects; on a turn with none, the request is unchanged. Unrelated turns still get a forced mention about 1 in 4 times for a potion, mostly on still, focused actions; accepted over a gate that would drop most relevant turns. Its header is an editable prompt-preset field beside Action List.

### Player display

- **Breakdown view-model.** One function per holder returns, per stat, the Modifiers in force with source name, amount and time left; per trait, its granting sources; for Body, the winning source chain. Panels and the Effects tab read it. The `<EFFECTS>` chip takes only its time left and builds its own lines, since the chip names the real item where the view-model gives the player's face name.
- **Stats (Q12).** Hover or tap lists the breakdown. A Hidden Effect's line reads "Unknown source" (Q10). Hidden and unidentified items use the log's names (Q28).
- **Stat breakdown lines (ticket 11 ruling).** A Base line comes first, so the lines sum to the shown value. Min, max and regen Modifiers show in the same breakdown under short facet labels; a facet group shows only when it has a Modifier.
- **Traits.** Expanding a trait shows its granting sources and time left, inline in today's expansion (user ruling; rows below move, as today). A trait with no granting item, Effect or trait (chosen or starting) shows no sources block.
- **Script sources (ticket 11 ruling).** The player reads the name of what owns the script (item, trait, Effect, location). A world-level script's change shows with no source name; "Unknown source" stays reserved for Hidden Effects.
- **Panel tab order (ticket 11 ruling).** Stats, Traits, Effects, Inventory, Location, for the player and entities.
- **Body (Q19, Q23).** The body view names the source that set the Body.
- **Callout (Q12).** On apply, the touched panel shows a short callout naming the cause and the change.
- **Effects tab (Q9).** Lists held named Effects (name, description, time left, copies). Plain Modifiers do not appear. Hidden Effects do not appear.
- **Inventory (Q11).** Shows no Effects.
- **Entities (Q29).** Entity panels and the entity modal get the same breakdowns, callouts and Effects tab.
- **Approved designs (ticket 11, user approval 2026-11-30).** The components and the Design System's "Pattern: Modifier Display" section are the reference.
  - Stat breakdown: the name, readout and bar open it (on an editable row, the name only). Hover opens it; unpinned, it lets the pointer through, so moving down the list opens each row in turn. A click or tap pins it; a second click or a click outside closes it.
  - Effects tab rows also list what the Effect changes (stat amounts summed over copies, traits granted, Body set), collapsed by default behind a chevron at the row's bottom, like a trait row. The view-model carries a `changes` list per Effect.
  - One change style everywhere: meta text, foreground name, green or red amount ("Max Health +10", "Health -2 / h", "Trait: Warded", "Body: Wolf Form"). It replaces the old trait bullets in the Stats breakdown, the Traits tab and the Effects tab.
  - Body line: "Wolf Form · Moonlit Curse · 6 h left", above the figure or above an entity's Equipped list.
  - Callout: a bubble above the touched row's end ("Healing Tonic +12 Health") that ignores the pointer and fades after 4 s.

### Narrator

- **`<EFFECTS>` (Q31, Q33).** Lists named Effects with time left, and timed plain Modifiers as their source's name, the source's AI description (short, else full) and time left, with no numbers. While-held sources stay out. The exact line is settled by probes. The player character's own lines also go with the action (Ticket 13 rulings).
- Hidden handling follows R23 of the Effects spec.

### Scripts

- `apply(who, hours?)` gains power and source: `apply(who, { hours?, power?, from? })` or the equivalent positional form, chosen at implementation. Absent power is 1; absent source is the world.
- Reading a stat's breakdown from scripts is out of scope (Q32).

### Migration (Q26, Q27, Q30)

- **Worlds,** in `migrateWorld`, idempotent: trait Stat Changes, item stat rows, item trait rows and trait Body rows become Modifier rows with the mapping above. Item After Use Effect rows become Apply Effect rows. The unreleased Effect shape changes in place with no migration from it, since Effects have not shipped.
- **Saves,** on load: the shipped item ledger and trait applied-value records convert into the Modifier ledger with the same reversal amounts. A save with a running timed After Use row converts as the Effects spec's migration does, into the new shape.
- **Release.** This effort lands in the same release as Effects (format 15), so the current Effect shape never ships.

## Testing Decisions

A good test drives a seam from outside and reads its output: never a private helper, never a mirror of the code's own math. Each guard is proven by reinstating the bug.

- **Seam 1: the Modifier settle module.** The main seam. Cases: each lifetime; Instant writes leaving no ledger entry; exact reversal when the stat moved in between; plain timed rows stacking; each stack mode with the strength rule (weaker refused, equal and stronger replacing); per-source chains; power scaling stat rows and not trait or Body rows; the most-recent Body rule with fallback; `target: 'global'`; AI, regen and script writes carrying their sources; an entity holder and the persona. A test on the shared commit expiry step checks the settle runs there in both modes. Prior art: the Effect settle tests and the item effects tests beside `settleItemEffects`.
- **Seam 2: migration.** `migrateWorld` twice gives the same result; every bundled world plays the same before and after (stats after N turns match). A shipped save with item ledger entries and trait records loads, and a turn later each stat is where it would have been. Prior art: `scripts.migration`, `version` and the timed-row migration tests.
- **Seam 3: the breakdown view-model.** Sources, amounts and time left per stat; "Unknown source"; log names for hidden and unidentified items; the `<EFFECTS>` chip text built from it. Panel tests in the GamePanels harness for the breakdown, the trait expansion, the Effects tab and inventory without Effects, for the player and an entity.
- **Seam 4: probes.** The `<EFFECTS>` line for timed plain Modifiers, with in-batch controls on the cloud default, before the wording is fixed.

## Out of Scope

- Combat rounds as a separate duration unit (story hours only).
- A pandemic window.
- Scripts reading a stat's Modifier breakdown.
- Effects granting skills (Skills effort).
- A stored Effect type or kind; presets fill rows only.
- Effect icons or art.

## Further Notes

- ⚠️ Export shape: worlds change (trait and item rows, Effects, Body rows) and saves change (one Modifier ledger). The user approved migrating shipped worlds and converting shipped saves (Q26, Q27).
- "Modifier" is a new glossary term. `GLOSSARY.md` needs Modifier, and updates to Effect, Effect Copy and Stack Mode. **Effect Copy** stays: one application of a named Effect, held in the save's Modifier ledger. A plain timed row's copy is a Modifier copy, not an Effect Copy.
- Bundled worlds use trait max and regen rows (43 and 44 rows) and two Starting rows; only emberwatch has items and Effects.
- User docs describing item and trait rows (`docs/World-Editor-Items.md` and the traits page) need updates.
- Grill rulings Q1–Q33 were settled 2026-11-29 in the session that wrote this spec.
