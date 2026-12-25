# Spec: Formaquestion Editor Gaps

Status: done
Status note: 2026-12-15, tickets 01–22, last landing 177854710. Review: spec text corrected, and one item-page label fixed (f72013a9d). Closed with world-options at 9/15 under the Q8 bar, by the user's call. 3 gaps deferred to the backlog. Lint green on 2026-12-15; test red on one tooling test under load (scripts/selectionReplay.test.mjs), green alone.
Spec session: formaquestion-editor-gaps — spec

Evidence, field by field with tab names: [inventory.md](inventory.md). It is the checklist for every page in this spec.

## Problem Statement

An author asked Formaquestion to check the placeholders of the item they had open. It answered that the item has none. The item had some.

In the World Editor, Formaquestion has four faults:

- **It often does not read the open item.** The request names the item, but the item's page must win the search to be sent.
- **Its pages leave out most authored facts.** In a test of 100 authored fields, 90 changed no page. Placeholders, effects and openings have no page at all.
- **A missing fact reads as "none".** The model cannot tell "the author set nothing" from "the page does not say".
- **Some facts are wrong or old.** Stat regen shows an hourly number beside another unit. Most stackable items do not say that they stack. Some renames do not reach the next answer.

The library's own entity and dictionary editors are worse: Formaquestion reads none of their content.

## Solution

Formaquestion knows what the author has on screen.

- With an item open, its page always goes with a question that reads the world.
- With no item open, the names on the open tab go.
- Each page holds the facts the author can set, under the same tab names the author sees.
- Placeholders, effects, openings and the other missing parts get a page, or a place on their owner's page.
- A page says "none" where the author set nothing. No rule tells the model that a missing fact is "not listed" (N1).
- The library's entity and dictionary editors work the same way.

In play, nothing changes: Formaquestion still reads the Player View only (ADR-0014).

## Rulings

Settled with the user on 2026-12-11, in the grill and after an adversarial review of the first draft.

| # | Ruling |
|---|---|
| Q1 | The whole inventory is one effort, with one spec |
| Q2 | Each page groups its facts under the editor's own tab names |
| Q3 | A World Option's page says what each value does: pins, stat changes, starting items, Preset rows. World Editor only |
| Q4 | Media: image Visibility rules only. No files, image tags or Media List |
| Q5 | An owner's page lists its placeholders with names, values and weights. A very long list is cut with a count |
| Q6 | The open item is always in the answer's source list when its page is sent |
| Q7 | Placeholder, Effect and Trait pages list what uses them. Item pages do not |
| Q8 | Bar, on the default cloud model with the item open and not named: three questions per fact group, five runs each. All runs together reach 90%. A group below 80% blocks the close. The build before this effort is the control. Replaces 9 of 10 per group, which chance alone would often fail |
| Q9 | With no item open, the names on the open tab are sent, cut with a count when long. Overview sends World details instead |
| Q10 | The library's entity and dictionary editors are in scope |
| Q11 | Tests: the help request, the world pages, the world-question probe, and one check per panel that it reports its open item |
| Q12 | A later change to the World Editor must not make this stale again. The gates enforce it, so nobody has to remember it |
| N1 | 2026-12-14, after ticket 15's tests: no "not listed" rule ships. The World Editor rules keep their text |
| N2 | 2026-12-14: an item's page lists who and what holds it at the start (ticket 20). This changes Q7 for starting holders only. Evidence: MeroMero said no one starts with an item in 29 of 30 answers when only the owner's page held the fact |
| N3 | 2026-12-15: the spec does not close on ticket 17's two misses (ticket 22). An unnamed opening's heading adds its first words. The user approved a wider `other-dwarf` key: one sentence break between stat and amount. The other-item miss on the open item gets a diagnosis, and a fix only if a rerun shows it |
| D1 | The open item's page is sent whole. A page over the section size limit sends the open tab's part first |
| D2 | The open item takes one of the five world sections |
| D3 | Read the World off sends none of this, the library editors included |
| D4 | The library editors send the live draft, unsaved edits included |

## User Stories

### The open item

1. As an author, I want to ask "what does this do?" about the item I have open, so that I do not have to type its name.
2. As an author, I want "is this set up right?" to read the open item and not others like it, so that the advice is about my item.
3. As an author, I want this in every panel that shows one item, so that effects, placeholders, dictionary books, World Options, World Tools and world scripts work like stats do.
4. As an author with an entity's own stat or trait open, I want the answer to be about that stat or trait, so that the nested panel I see decides.
5. As an author, I want the open tab's facts sent first when an item's page is too long, so that the part on my screen is never the part that is cut.
6. As an author, I want the open item in the answer's sources, so that I know what Formaquestion read.
7. As an author with no item open, I want to ask "what items do I have?", so that I get the real list.
8. As an author on the Overview tab, I want Formaquestion to know the world's details, so that it can comment on my description, tags and readmes.
9. As an author, I want other parts of the world to still be found, so that a question about another item works while this one is open.

### Placeholders

10. As an author, I want Formaquestion to list the placeholders my item, entity or dictionary book owns, with values and weights, so that it can check them.
11. As an author, I want to ask about one placeholder, so that I learn its type, its values, its owner and what each value pins.
12. As an author, I want to ask why a placeholder always shows one value, so that I find the trait, location, World Option or stat descriptor that pins it.
13. As an author, I want "none" when an item owns no placeholders, so that I can trust the answer.

### Items, effects and currencies

14. As an author, I want to ask who can equip an item, so that its requirements and slot rule are explained.
15. As an author, I want to ask whether an item stacks, so that the answer matches the game.
16. As an author, I want to ask how long an item's effect lasts, so that I can check its rows.
17. As an author, I want to ask who starts with an item, and how many, so that I can check my setup.
18. As an author, I want to ask what an effect does, how long it lasts and whether it stacks, so that I can debug it.
19. As an author, I want to ask what gives an effect, so that I find each item and trait that uses it.
20. As an author, I want to ask about equipment slots and currencies, so that I understand capacity and value.

### Entities, locations and openings

21. As an author, I want to ask when an entity appears, so that its conditions, Routine names and Routine conditions are explained.
22. As an author, I want to ask how the player sees a stranger, so that the Stranger Name and Stranger Description are in the answer.
23. As an author, I want to ask about an entity's relationships, body, starting items and persona role, so that the whole setup is in reach.
24. As an author, I want to ask about the traits and stats an entity links, with the changes it makes to them, so that I can tell Own from Linked.
25. As an author, I want to ask why a location is locked, so that its conditions and locked text are explained.
26. As an author, I want to ask whether a location is sheltered and what lies there at the start, so that I can check it.
27. As an author, I want to ask about an opening's text, time, weather and weight, so that I can see why one starts more often.
28. As an author, I want to ask when an image shows, so that I can debug its Visibility rules.

### Traits and stats

29. As an author, I want to ask what a trait changes, so that its trait, effect and body rows are covered, not only its stat rows.
30. As an author, I want to ask why a trait cannot be picked, so that its requirements and its group's pick limits are explained.
31. As an author, I want to ask what depends on a trait, so that I know what breaks if I remove it.
32. As an author, I want to ask about a stat's limits for the AI, so that I know how far one turn can move it.
33. As an author, I want to ask what a descriptor's threshold means, so that I know if 50 is a percentage or points.
34. As an author, I want a stat's regen in the unit I chose, so that the number matches the editor.
35. As an author, I want to ask what a stat or trait does to the avatar, so that its morph and color bindings are explained.

### Dictionaries and World Options

36. As an author, I want to ask why a dictionary entry does not fire, so that its keyword mode, regex, whole-word, case, recursion, position and scan depth settings are checked.
37. As an author, I want to ask what a dictionary book holds, so that I get its description and entry names.
38. As an author, I want to ask what a World Option's value does, so that I can check its pins, stat changes and starting items.
39. As an author, I want to ask what a Preset sets, so that I can check its rows.

### Library editors

40. As a player who edits a library entity, I want Formaquestion to read it, so that help works the same as in the World Editor.
41. As a player who edits a library dictionary, I want the same for the open book and entry.
42. As an author who opens a library editor over the World Editor, I want the editor in front to decide what is read, so that the answer is about what I see.

### Trust

43. As an author, I want a rename to reach the next answer, so that I never see an old name.
44. *(Dropped, N1.)* As an author, I want Formaquestion to say "not listed" when it cannot see a fact, so that it does not invent "none".
45. As an author, I want each source link to open the right item on the right tab, so that one click takes me there.
46. As a player in a game, I want Formaquestion to know no more than before, so that hidden facts stay hidden.
47. As a player who turned Read the World or Open Screen off, I want nothing sent that the switch covers, so that the switches mean what they say.

### Upkeep

48. As a developer who adds a field to the World Editor, I want the gates to fail until I print the field or skip it with a reason, so that Formaquestion never falls behind in silence.
49. As a developer who adds a panel, a tab or a kind of item, I want the gates to fail until it reports its open item, has a page and has a working link, so that no screen is left out.

## Implementation Decisions

### It cannot go stale (Q12)

Today the compiler accepts a World Option source link that does nothing, and a panel that reports no open item. Each change below must fail a gate instead:

| Later change | What fails | Until |
|---|---|---|
| A new field on an authored type, on one variant of it, or on a nested row | Typecheck | The **field table** prints it or skips it with a reason |
| A field that prints the wrong text, or under the wrong tab | Test | The page's exact text is right |
| A new list on the world | Typecheck | It has a page or a skip, and is in the compared slices |
| A new Condition kind, placeholder type or other authored choice | Typecheck | It has words on the page |
| A new kind of item | Typecheck | The **kind registry** has its tabs, page builder and opener, and the panel check has its case |
| A new panel with a tab ledger | Typecheck | It states its open item, or states that it has none |
| A new or renamed editor tab | Typecheck or test | The page has that heading, or a skip |

- **Field table:** one typed table per authored type. Each field has a tab, a label and a print function, or a skip with a reason. The table is the page renderer, so a field cannot claim to be covered and not print.
- **Variants:** a type with variants (World Options, modifier rows, Conditions, Routine actions, Preset rows) has one table per variant. A table over the whole union sees only the shared fields.
- A field that prints inside another field's line, such as the regen unit, names that field in its entry.
- **Kind registry:** one record per item kind, with its name, editor tabs, page builder and opener. The focus, the pin, the pick list and the source links all read it.
- The table's types come from the world's own types, so the type error names the new field.
- Pages use the editor's own formatters and rules for units, stacking and conditions, so a changed rule changes both.
- **What no gate can catch:** an existing field that changes meaning but keeps its type, and whether a real model uses a new fact well. The shared formatters cover most of the first. Probe questions for each new fact group cover the second.
- When the tables land, each known gap is a temporary skip. Later tickets remove them. The close requires none left.

### The open item (Q6, D1–D3)

- **Focus kinds:** the focus gains item, effect, placeholder, dictionary book, World Option, World Tool and world script. Each panel that shows one of these reports it through the shared panel tabs, as the stat panel does. A panel without shared tabs registers its focus directly.
- **Unnamed items count.** The focus registers by kind and id. Its shown name comes from the item's page, such as a dictionary entry's first keyword.
- Each focus kind maps to one world source kind, in the kind registry.
- **Pin:** when the plan sends the world block and a focus is open in an editor, the focused item's page always goes. It sits last in the world block and first among the world sources. Search results fill the rest. The same item never appears twice. The in-game lore block already works this way.
- **Space:** the pinned page counts against the world block's character budget and takes one of its five sections. The budget does not change.
- **Long pages:** a page over the section size limit splits. The pin then starts with the open tab's part. The other parts follow in page order while the pin stays inside the limit. With no heading for the open tab, the pin starts at the top.
  - A pin that leaves parts out ends with one line that names their tabs, so that a missing fact does not read as "none".
  - In the editor, each later part of a split page starts with the item's name, for a search result too.
- **Long paragraphs (ticket 18):** a paragraph over the section limit splits into parts and is never dropped. It splits at the last line break or sentence end inside the limit, else at the last space. No part holds only a heading. A block of world text that is still cut ends with "Cut for length", with no wiki page. This is the one change to in-game requests, and only where a block was cut before.
- **Nested items:** the innermost open item is the focus, as today. Its page names its owner. The owner's page is not pinned too.
- **Switches:** the focus counts only while Open Screen is on, as today. So the pin and the tab list need both Open Screen and Read the World.
- **Intents:** the pin follows the plan. Chat and Create send no world block, so they send no pin.
- The pin goes out even when every search source is off, as long as the plan sends the world block.
- **App questions stay app questions:**
  - On a Help Intent, the pinned source does not count when the app decides if an answer is general knowledge. On every other Intent it counts, because the answer can rest on it alone. With Sort Questions off there is no Intent, so it does not count.
  - A follow-up's topic is the first source that is neither the screen's lead nor the pin, then the lead, then the pin.
- **Request layout (settled by ticket 02's probe):** the pinned page goes last in the world block, and every guide section stays.
  - With the facts given, the model answered 186 of 195 there and 181 of 195 with the page first. App, "not listed" and another-item questions got 15 of 15 in both.
  - Fewer guide sections took the app questions to 0 of 15, so do not cut the guide.
  - Requests with no pin, and all in-game requests, stay byte-equal.
- **Scripts tab:** a script that a stat, trait, item or World Tool owns has no page, so its owner is the open item.
- The screen line never holds a raw chip token, with a pin or without one.

### No open item (Q9)

- The request holds one line for the open tab: what the list is, then the names. The line is in the world block, inside its character budget. It takes no section and is not a source.
- A long list is cut at a fixed size and ends with the count of names left out.
- Some tabs show one shared page: Overview and Openings show World details, and Equipment and Currencies show Equipment. There that page is pinned as if it were the open item, and it is a source.
  - The selected thing decides first. On Openings, a selected location or entity pins its own page, opened at its Openings tab. World details holds only the world's own openings, so it is pinned for This World only.
  - On Overview > Custom Prompts, the selected prompt's page is pinned. A prompt with no text has no page, so World details is pinned there.
  - The World details source opens Overview > Details. The Equipment source opens Items > Equipment Settings.
- **Name lines:** each name is a row that the tab shows, and an owned row names its owner, as "Courage (Mara)". The Dictionary tab names each book with its count of entries. The Scripts tab names every script row with its owner. The Media tab sends nothing (Q4).
  - The names count as backing, so an answer from the list is not marked General Knowledge.
- A tab with no list of its own sends nothing extra.

### Page layout (Q2, Q5, Q7)

- A page starts with the item's name, its kind and its owner. Each editor tab with facts then has one heading with that tab's name, in the editor's tab order.
- **Tab headings sit below the level where the search index splits a page.** A page stays one section until it passes the size limit, and only then splits at its tabs. A higher heading would turn one item into many sections, and they would fill all five places.
- Tab headings come from the editor's tab definitions, in fixed English, so a renamed tab renames the heading.
- A heading inside authored text moves down below the tab headings, so it never splits a page. Its words do not change.
- The kind line reads "Item", or "Stat of Mara" for an owned one.
- **"None":** a page prints it for placeholders, requirements, enabled and unlock conditions, pins, modifiers and starting items. Other empty fields print nothing.
- Conditions read in the editor's words for Requirement Rows, through the formatter the app has, in fixed English. No second formatter.
- Ids, tokens and field names never show. Chips read as `{Name}`, never as a Roll, in page titles and source names too.
- **Owned placeholders:** one line each with type and values. A Wildcard value always has its weight. Variables and Objects have none, because they never draw.
  - Cuts, each with a count: 20 values per placeholder and 30 placeholders per owner. One value is cut at its first line or at 160 characters.
  - A Blueprint Copy prints the values and weights it reads. A nested placeholder prints its path.
  - Where a parent sets its own weights on a shared placeholder, the owner's line says so and prints no weights. The Placeholder page gives them.
- **Used by:** Placeholder pages list each Pin source. Effect pages list the items and traits that give them. Trait pages list every Condition that names them, and each item and trait row that gives them. Long lists are cut with a count.
  - The Placeholder page lists its Pin sources under a Pins heading, because the editor's Pins tab shows them. It has no separate "Used by" block. Each line gives the value that the source pins. An empty list says "Nothing pins it."
  - A Blueprint Copy's page also lists the pins on its Blueprint that the game can lay on that owner's Copy, marked "on the Blueprint", with the value as the Copy reads it. The game's own binding decides which ones reach it.
  - The Placeholder page prints every value in full. Only the Pin source list is cut, at 30.
  - It is a bold "Used by:" block at the end of the page's first tab, or at the end of the page when the kind has no tabs. It gets no heading, because it is not an editor tab.
  - One line per row that uses the thing: the user, its owner, and how, such as "Item Ring (While Equipped, at power 2)". The cut is 30 lines, then "and N more".
  - An empty list says which users the page looked for, such as "No item or trait gives it." A script can also apply an effect, so a plain "None" would claim too much.
- **Effect row on an item:** under After Use and First Obtain, it prints the duration the game uses: the row's own, else the effect's. While Equipped and While Owned rows print none.
- **Images:** an image with a Visibility rule gets one line with its name or position, and the rule. This covers gallery pictures, with a Layered Image in a gallery as one picture. The rules on a Layered Image's Variants live on the Media List, so they do not print (Q4).

### Facts to add

The inventory lists each missing fact with its tab. All of it is in scope, with these notes:

- **Item:** who starts with the item goes on the owner's page. Since N2, the item's page also lists its starting holders, in a bold "Starting holders:" block (ticket 20).
- **Routines:** every Routine of an entity prints, in order, with its name and conditions (ticket 07).
- **Location conditions:** the Enabled and Unlocked gates of a location above also apply to the locations inside it. So a page names the nearest location above that has the gate: "Enabled: none (follows Old Mill)". A location with rows of its own prints them and then names it too, such as "also needs Old Mill".
  - **Blank Locked Text** (ticket 10): in play, the text of the nearest lock above shows. So when the location above that the Unlocked line names has a text, the page says so: "Locked Text: none (shows Old Mill's text while Old Mill is locked)". A location with Unlocked rows of its own shows its own lock line while its own lock is closed, so its page says "while only Old Mill is locked".
- **Own and Linked:** an entity's Traits and Stats tabs list "Own:" with names only, because each has its own page. "Linked:" has one line per link with only what the link changes, or "no changes". A linked group has one line per changed member.
  - A changed value prints in the words that its own page uses, description and script code included. Changed descriptors and morph and color bindings print too (ticket 11).
- **Openings:** one block each: name (or "Opening N" with the text's first six words, N3), kind, time, weather, weight, "Self", "Never Draws", then the full text. An unset time or weather reads "World Default". Weather prints while the world's weather can change, as in the editor. No chance percentage.
- **Starting items:** name, count, and Hidden, Equipped and the slot when set. The player's own starting items are edited on Equipment, so they go on the Equipment page (ticket 14).
- **Sheltered:** prints both ways, "Sheltered" or "Not sheltered", while the editor shows its checkbox.
- **Persona role:** always prints, in the editor's words: Cast, Playable, Persona-Only or Custom Persona.
- **Slot rule:** an item with no slots prints "Slots: none", because it cannot be equipped.
- **Entry matching:** each setting prints both ways, on or off, because an author who asks why an entry does not fire must see "off" too. This covers Always Inject, Regex, Recursive, Whole Words, Case-Sensitive, Position (Background or Foreground) and Scan Depth ("All history" or a number). Require All and Exclude print only when the entry has secondary keywords.
  - Whole Words and Case-Sensitive print under Details, where the editor shows them (Q2). Position has no control in the panel, so it prints under Matching.
- **Dictionary page:** its kind reads "Dictionary", the editor's word. It lists 50 entry names, then "and N more entries", and marks an entry that is off. An empty list prints "None".
- **Stat regen:** shown in the chosen unit, converted as the editor does.
- **Item stacking:** shown both ways, from the app's own stacking rule. An absent value stacks, and an item with two or more uses never does.
- **A stat's limits for the AI:** printed with the editor's labels, such as "Don't Increase: on". The stat page (ticket 11) uses the same words as a stat link's line (ticket 10).
  - On the stat page each limit prints both ways, on or off, and only the limits that the editor shows for that stat type.
- **Descriptor threshold:** shown in the editor's words, "From 50%:" or "From 50 of 100:".
- **Empty pins and bindings:** Placeholder Pins print "none". Morph and color bindings or pins print nothing when empty.
- **Group block:** a bold "Group:" block, for the direct group only, because pick limits count only the traits placed directly in it. On a trait it goes on the Availability tab, beside the requirements. On a stat it goes on Details.
  - It holds the group's Player-Facing Description (traits), AI-Facing Description, "AI Heading: off" when hidden, Pick Count in the editor's words (traits), and the direct members, linked ones included, cut at 30. The Blueprints group prints its name only.
- **Trait "used by":** every Condition that names the trait, on any host. Every item, trait and effect row that gives it. Every entity that links it. Every Preset row that sets it. A Condition on its group does not count. An empty list says "No Condition, row or link names it."
- **World Option:** what each value does is on the editor's page only. The in-game view gains nothing.
  - A value or an On or Off state with any effect prints all three parts: Placeholder Pins, stat changes and Starting Items, each "none" when empty. One with no effects prints one line: "no Placeholder Pins, stat changes or Starting Items". A plain "none" would claim too much, because a Condition or script can read the value.
  - A number Option always prints its step, 1 when unset.
  - A Preset row that the editor warns about is marked, from the editor's own check. A row with a deleted target reads "a deleted trait" and gets no second mark.
- **A field that the inventory misses:** print it when the author can set it in the World Editor and it is not media or layout. So an entity's quote color, a World Tool script's reply and stacking, and an enum parameter's allowed values print, in the editor's page only. Data kept only for export or import is a permanent skip, such as a dictionary entry's priority and token budget. So is the world's author, which is a credit.
- **Kinds with no tab strip** (World Option, World Tool, world script, world prompt) get no tab heading.

### New pages

| Page | Holds |
|---|---|
| Placeholder | Type, values, weights, what each value pins, owner, Blueprint link, used by |
| Effect | Description, duration, stacking, rows, tags, scripts, hidden, whether the narrator hears of it, used by |
| World details | Name, description, tags, both readmes, allowed weather, start persona, default time, the world's own openings |
| Dictionary book | Description, owned placeholders, entry names |
| Equipment | Every body with its slots and capacity, every currency with what backs it, and the player's starting items |

- **No page of their own:** an entity's or location's openings go on its page. A stat or trait group's AI description, pick limits and members go on its members' pages.
- The World details page does not repeat the world prompts, which have their own pages.

### Freshness

- The index rebuilds when any slice it reads changes. Effects, bodies, currencies and entity groups join the slices it compares, and so does each new input.
- The compared slices and the index's input type come from one list, so a new input cannot be left out.
- The rebuild bar stays 50 ms on the largest bundled world.

### Source links

- A World Option source opens that Option. A custom prompt source opens its Custom Prompts sub-tab with that prompt selected. The AI-Facing Description source opens Overview > Details.
- A source whose tab Simple mode hides switches the editor to Advanced and opens there, as a Take Me There request does. Today these are custom prompts, scripts, World Tools, and an entity's own stats and traits. While the Authoring Tour runs, no source changes the mode.
- Each new page kind opens its item. Equipment opens its tab under Items, and an owned placeholder opens its owner on the Placeholders tab.

### Library editors (Q10, D3, D4)

- The library's entity and dictionary editors register with the open-world registry while they show. The registered world holds only the live draft and the placeholders it carries.
- The newest registration wins, so a library editor over the World Editor is the one that is read. Closing it gives the World Editor back.
- **Same pages:** the same page builders run on the one-item world. A link or condition that names something outside the draft reads as "not in this library item".
- **Create stays off.** A library editor cannot take a new entity, so it is not a World Editor for the Create plan. That check reads whether the registration can add an entity, not the lean.
- **Supporter Copy:** the registration passes the library item's marker, unread while it loads, so the trace export rule holds there too.
  - A loaded library Supporter Copy blocks the trace export too, with the reason its content export gives (ticket 16). The trace holds the item's page, so allowing it would export the content that the entry rule blocks. The game's own AI Context export reads only world markers, so it does not change.
- The World Editor rules open with a line that says the world is open in the World Editor. For a library editor, the app sends a line that says the block holds one library item in its place, never both. If the player edited the rules, the app's line goes last and says that it decides.
- The code test and Formaquestion Tools read the same one-item world.
- **Open item (ticket 16):** the draft entity or book is the open item whenever no nested stat, trait or entry is open, so its page always goes. No tab name line is sent.
- **Source links (ticket 16):** a source in a library editor is a plain name and opens nothing. It never opens the World Editor behind it.
- **Hidden tabs (ticket 21):** a library page leaves out each tab that its editor hides as world-only, such as an entity's Items and Presence. It reads the editor's own mark. The same goes for fields the editor hides: Stranger Name and Description, Relationships, the world Persona roles (Persona-Only, Custom Persona), the Persona mark on Self openings, and a book's Enabled state. A library entity's Avatar prints nothing, by Q4.
- **Missing names (ticket 16):** "- Brave: not in this library item" for a link, "Brave (not in this library item)" for a Condition, "a stat not in this library item" for an id with no name. World Editor pages do not change.

### The "not listed" rule (dropped, N1)

Ticket 15 tested a rule that tells the model to call a missing fact "not listed". The user ruled that no rule ships. The full numbers are in the ticket.

- **Default cloud model, 15 runs per question, shortest text against the old rules:**
  - It says that a missing fact is not given in 9 of 45 answers, against 3 of 45. Chance can explain that gain.
  - The other groups with a page scored 572 of 630, against 574.
  - "Does this stack?" was right in 9 of 15, against 15 of 15. The misses denied or skipped a fact that the page holds.
- **MeroMero 31B, 10 runs per question:** 29 of 30 answers falsely say that the author set nothing, with the rule and without it. The stacking question was right in 10 of 10 both ways.
- So a missing fact can still read as "none". Only a page that holds the fact can stop that.

### Copy and docs

- The Read the World and Open Screen help lines need new text, because the open item now always goes. Write them from the Writing Guide.
- The guide's Formaquestion page covers the open item and the library editors.
- GLOSSARY: **World Index** lists the new pages, and drops placeholders from the "read as chips only" meaning. **Formaquestion** names the open item and the library editors.
- Each ticket that a player can notice writes its own changelog fragment, with the topic Formaquestion.

No world, save or preset file changes shape.

## Testing Decisions

A good test here reads what goes out: the request body or the page text. It does not read internals. Each guard must fail when its bug comes back (`test-bar` skill).

- **The help request (`askHelp`):**
  - Item open and not named: its page is in the body and the sources. One case per focus kind, and one for an unnamed item.
  - App question with an item open: the general knowledge flag, the nearest guide links and the follow-up's guide page work as they do with no item open.
  - Long page: the open tab's part is in the body.
  - No item open: names and the cut count. Overview: World details.
  - Read the World off, Open Screen off, Chat and Create: no pin and no list.
  - Library editor: live draft in the body, Create refused, the one-item line in place of the World Editor line.
  - In game: the body is byte-equal to the one before this effort, with a focus set and without. The one exception is a block that was cut for length (ticket 18).
  - Prior art: the focus, editor world, game world and intent files of the help session tests.
- **The world pages (the World Index builder):**
  - Exact text from filled fixtures, one per type and variant. A test that only checks that the page changed would pass on the wrong regen and stacking facts of today.
  - A filled page under the size limit is one section. A page over it splits at its tabs.
  - A question that names one item while another is open finds both.
  - Prove each row of the staleness table once: make the change, see the gate fail, then undo it.
  - Headings match the editor's tabs. "None" shows where ruled. Regen and stacking read right. Cuts show a count.
  - A rename in any slice reaches the next index.
  - Rebuild time on the bundled worlds.
  - Prior art: the World Index tests.
- **Panels:** each panel and both library editors report the open item. Each source kind opens the right place. Prior art: the help focus tests and the library editor tests.
- **World-question probe (Q8):**
  - Cases gain an open Surface and a focus. The question does not name the item.
  - Fact groups: open item, placeholders, conditions, entry matching, modifiers, effects, openings, World details, World Options, used by, corrected facts, tab list, library editors, and "not listed".
  - Three different questions per group, five runs each: 15 runs per group and 210 in all.
  - The tab list and World details groups set the open tab and select no item. The probe sends the focus the app sends there, so Overview and Openings pin World details (ticket 17). No question contains its own answer.
  - The "not listed" group passes when the answer does not claim "none" for a fact the page leaves out. Its facts are an entity's image tags, world script run order, and a third that ticket 20 picks. The item holder question leaves this group when the item page gains it (N2). It runs beside the app and other-item groups, outside the 210, so every group keeps three questions (Q8). The report prints this group's answers in full, unscored, because text matching cannot find an invented value.
    - A pass here means only that no answer claims a false "none". It does not mean that the answer says "not listed".
  - Two more groups run with an item open: questions about the app, and questions about another item. They stay out of the 210. They must not score below the control arm.
  - The control arm sends request bodies saved from the build before this effort, in the same batch. The first ticket saves them, before any page changes. It saves five passes per question, because the AI pick changes between runs, and run N sends pass N. Only the transport may differ from the saved body: model name, streaming and reasoning.
  - The probe sends a failed request again. One that still fails counts as wrong in both arms, and the report gives the failure count beside the verdict.
  - The page and request tests are the hard gate for each fact. The probe shows that the model uses the facts.
  - Answer keys are fixed before the scored batch.
  - The in-game leak cases run again at the close.

## Out of Scope

- Any new fact in play. The Player View does not change.
- Media beyond Visibility rules, and layout data: canvas position, sibling order, folder ids, link and import markers.
- World script run order.
- The avatar, mascot and other library editors.
- Code test homes for item and effect scripts. The code test still knows world, stat and trait scripts only.
- Larger world budgets or more sections.
- Formaquestion changing an item. It still only answers (ADR-0015).

## Further Notes

- **Size:** ticket 17 measured again at the close. The largest page is Emberwatch's World Details at 14,379 characters, the only page over 6,000. The largest item page is 3,063.
- **Gaps found by the landed tickets:** the user ruled that ticket 19 fixes the first three, and it did. Below, each as it was found. The location under two locks stays as it is, because it is rare. A linked row in a name list reads "Courage (Mara, linked)".
  - The trait "used by" list (ticket 11) has its own list of the places that hold Conditions. A new place fails the typecheck in its own field table, but nothing fails for this list. The trait page would then leave out a user in silence, against Q12.
  - The tab name lists (ticket 14) leave out linked Blueprint rows, which the Stats and Traits tabs show under an entity.
  - The 50 ms rebuild target has little room. On the largest bundled world, ticket 14 measured 19 to 47 ms alone and 61 to 64 ms under parallel gates, where the test failed.
    - The Preset check (ticket 13) adds about 12 ms for one Preset of four values on that world. No bundled world has a Preset, so the test does not see this cost. Ticket 19 cut the check to about 4.5 ms for three Presets, and the rebuild test now adds three Presets.
    - With the Placeholder pages in, ticket 12 measured about 26 ms alone. The test failed again beside the full gates.
  - A location under two locks (ticket 10): while the nearer lock is open, the game shows the farther lock's text. The page names only the nearer one.
- **Preset check, found by ticket 19 and fixed outside the tickets:** the editor's Preset check now reads the world's start time and weather for a trait row's Conditions. The Preset page uses the same check.
- **Start places, found with that fix and also fixed outside the tickets:** every gate a reader with no playthrough checks (`startGateInput`) now reads the world's start time and weather. `worldOverview` is a required key there, so a caller that leaves it out fails the typecheck. It reads the world's defaults only: the game picks the start place before it draws an opening, so an opening's own time or weather can still close the place the game starts in.
- **Pick limit:** the AI pick request for the world is skipped above 400 items. Larger worlds use keyword and semantic search alone. This is why openings, bodies, currencies and groups get no page each. Report how many pages each bundled world gains.
- **Build order:**
  1. **Fix the report.** Save the control bodies. Then the open item for every kind that has a page today, owned placeholders on the owner's page, the wrong facts, names with chips, freshness and source links.
  2. **Make it durable.** The kind registry and the field tables. Move the pages to them with exact-text tests.
  3. **Add the missing facts** to the pages that exist.
  4. **Add the new pages,** with the focus of effects, placeholders and dictionary books.
  5. **Add the tab's name list.** The "not listed" rule was tested here and dropped (N1).
  6. **Library editors,** then the final probe.
