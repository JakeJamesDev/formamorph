# Formaquestion in the World Editor: What It Cannot See

Status: ready-for-agent

This is the inventory for the effort. The rulings and the design are in [spec.md](spec.md).

**The trigger:** an author asked Formaquestion to check an item's placeholders. It answered that the item has none. The item had some, but its page never lists them.

## How each row was checked

A temporary test on 2026-12-11 (HEAD `22d17685f`) set one authored field at a time and rebuilt the World Index. A field is a gap when no page changed. 90 of the 100 fields were gaps. The other 10 (such as entity tags, a trait's stat rows and a book's on/off state) changed a page, so the test can tell the two apart.

Rows marked 📖 come from reading the code only. No question went to a real model, and nothing was checked in the running app.

## 🔴 Problems that affect every part

| # | Problem | Evidence | Fix |
|---|---|---|---|
| A | **The open item's page is not sent.** The request names the open item, but its page must win the search. | With the stat Charm open, "What does this do?" sent no stat page. "Is this hero stat set up right?" sent three other stats and not Charm. "What does Charm do?" sent Charm. | Put the open item's page first in the world block, then fill with search results. In-game lore already works this way (`gameWorldSections`). |
| B | **Seven panels do not report the open item:** item, effect, placeholder, dictionary book, World Option, World Tool, world script. | 📖 `HelpFocusKind` has only stat, trait, entity, location and entry. | Add the kinds to `helpFocus.ts` and `surfaceHint.ts`, and pass `focus` from each panel. Fix A needs this. |
| C | **A missing fact reads as "none".** No rule tells the model that a page can be incomplete. | 📖 `DEFAULT_WORLD_EDITOR_RULES` has four rules and none covers it. | Print an explicit "none" where it matters, and add one rule. The rule needs probe numbers. |
| D | **Some edits do not reach the next answer.** After a rename of an effect, currency or body, the index keeps the old name until another part changes. | The test renamed each one. The cached index was reused all three times. A fresh build read the new name. | Add `effects`, `bodies`, `currencies` and `entityGroups` to `SLICES` in `worldIndex.ts`, plus each new input below. |
| E | **Two source links miss.** A World Option link does nothing. A custom prompt link opens Overview, not its Custom Prompts tab. | 📖 `openWorldSource` in `WorldEditor.tsx`. | Add the `option` case and the sub-tab. Each new page kind needs a case too. |

## 🔴 Facts that are wrong today

| Part | What the page says | Truth | Fix |
|---|---|---|---|
| Stat regen | A stat that regains 1 per day reads `Regen: 0.041666666666666664 per days`. | Regen is stored per hour. The page prints that number beside the chosen unit. | Convert with `regenPer`, as the editor does. |
| Item stacking | 📖 "Stackable" only when the world stores `true`. | An absent value also means stackable, so most stackable items do not say so. An item with two or more uses never stacks. | Print the real state both ways, with `itemStackable`. |
| Names with a placeholder | A page title and a source name show the raw chip token. | The rest of the page shows `{Name}`. | Convert names as the body text does. |

## Parts that have a page with missing facts

Tab names are the ones the author sees.

### Item

| Missing | Tab |
|---|---|
| Its placeholders: names, values, weights | Placeholders |
| Equip requirements | Requirements |
| Slot rule | Properties |
| How long an Effect row lasts 📖 | Modifiers |
| Who starts with it, and how many. Ruled to the owner's page (Q7) | Items tab of the entity or location |

### Entity

| Missing | Tab |
|---|---|
| Its placeholders | Placeholders |
| Stranger name, relationships, Avatar pick, persona role | Profile |
| Stranger description | Descriptions |
| Body, starting items | Items |
| Enabled conditions, Routine names and conditions, when it shows on the map | Presence |
| Linked traits and stats, with their changes; trait and stat groups | Traits, Stats |
| Openings | Openings |

### Location

| Missing | Tab |
|---|---|
| Sheltered | Details |
| Enabled conditions, unlock conditions, locked text | Presence |
| Starting items | Items |
| Placeholder pins | Pins |
| Openings | Openings |

### Trait

| Missing | Tab |
|---|---|
| Requirements; its group, with pick limits | Availability |
| Trait, effect and body rows (only stat rows show) | Modifiers |
| Morph and color pins | Appearance |
| Placeholder pins | Pins |

### Stat

| Missing | Tab |
|---|---|
| Enabled conditions; the four limits on what the AI can change; group | Details |
| Threshold unit; placeholder pins on a descriptor | Descriptors |
| Morph and color bindings | Appearance |

The threshold unit matters most here. A descriptor at `50` means 50% or 50 points, and the page does not say which.

### Dictionary entry

| Missing | Tab |
|---|---|
| Secondary keyword mode (all, exclude), regex, whole words, case, recursion, position, scan depth | Matching |

"Why does this entry not fire?" needs almost all of these.

### World Option

| Missing | Tab |
|---|---|
| What each value does: pins, stat rows, starting items; the rows of a Preset; number step | Options |

📖 A code comment says this page holds player text and value names only. Ruled in: the editor's page says it (Q3).

## Parts that have no page at all

The spec gives some of these a place on another page: openings and groups on their owner's or members' pages, bodies and currencies on one Equipment page.

| Part | What it would hold | Screen |
|---|---|---|
| **Placeholder** | Type, values, weights, what each value pins, owner, what pins it | Placeholders |
| **Effect** | Description, duration, stacking, rows, tags, scripts, hidden, whether the narrator hears of it | Effects |
| **Opening** | Text, kind, time, weather, weight, owner | Openings, or the owner's Openings tab |
| **World details** | Name, description, tags, both readmes, allowed weather, start persona | Overview › Details |
| **Default time** | Goes with World details | Openings |
| **Dictionary book** | Description, placeholders, entry list | Dictionary › Details, Placeholders |
| **Body and slots** | Slots and their capacity | Items › Equipment |
| **Currency** | What backs it | Items › Currencies |
| **Trait and stat groups** | AI description, pick limits | Traits, Stats |

## Nothing important missing

World Tools. World scripts lack only their run order.

## Skips (Q4)

Layout and bookkeeping: canvas position, sibling order, folder ids, link and import markers. Media: image data, image tags, the Media List. The model cannot see the images, so names alone add length without an answer.

## Limits for the design

- **Space:** the world block holds 12,000 characters and 5 sections. A page over 6,000 characters splits. More facts make pages longer, so a pinned page has a size rule (D1).
- **The game is separate:** in play, Formaquestion reads the Player View, which builds its own pages. New facts go into the editor's pages only, so hidden facts stay hidden.
- **Speed:** the earlier spec set a 50 ms limit for an index rebuild.
