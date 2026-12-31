# 🎒 World Editor: Items
<!-- keywords: inventory, objects, loot, gear, equipment, weapons, potions, keys, things to carry, props -->
<!-- route: worldEditor.items -->

> 🛠️ Part of the [World Editor](WorldEditor) guide.

Items are the objects of your world that the player or an entity can own: a sword, a potion, a key, a cursed ring. Each one is defined once on the **Items** tab.

## Why it exists
<!-- keywords: ai forgets items, narrator invents gear, keep track of objects, persistent items -->

Without items, a sword exists only in the prose, and the narrator forgets it a few turns later. An item is a fixed object with its own description, image and rules.

## How to Add an Item
<!-- keywords: create item, new item, make object, add weapon, add potion -->
<!-- route: worldEditor.items#list-toolbar -->

1. Open the **Items** tab. It sits right below **Entities**.
2. Type the item's name in the **Filter Items** box.
3. Select the **Add Item** icon button (+).
4. The new item opens in the panel. Give it an image on the **Profile** tab.
5. On the **Descriptions** tab, write the **AI-Facing Description**.
6. Select **Save**.

- With the box empty, the new item is named "New Item".
- Drag an item by its grip to change the order of the list.
- 🗂️ In Advanced mode, the **+** button's menu also has **Add Group**. Groups are for the editor only. The AI and the player never see them.
- Use the row's buttons to duplicate or delete an item. Deleting an item also removes it from every **Starting Items** list.

## The panel
<!-- keywords: item tabs, profile, descriptions, item image, item placeholders, image rule -->
<!-- route: worldEditorItem.profile -->

The item panel works like the entity panel.

| Tab | What it holds |
|---|---|
| **Profile** | The name with the **Unidentified Name** beside it, the [**Icon**](#icon), the images with their rules, and the image tags |
| **Descriptions** | The player-facing description with the **Unidentified Description** under it, the AI-facing descriptions, and in Advanced mode the **AI-Facing Summary** |
| **Properties** | Value, Stackable, Uses, State, When Empty, Bound and Slots |
| **Modifiers** | What the item does to its owner, as [sentences](#modifiers) that start with **While equipped**, **While owned**, **On first obtain** or **After use** |
| **Requirements** | The [Equip Requirements](#requirements) |
| **Scripts** | The item's [scripts](#scripts) (Advanced mode only) |
| **Placeholders** | The item's own placeholders (Advanced mode only) |

An image's **Visibility Rule** reads whoever owns the item. A Condition with no owner reads as **Item Owner**.

An item's placeholders roll once per playthrough. Every Item Instance shows the same value.

## Icon
<!-- keywords: item icon, icon field, auto icon, pick an icon, wrong icon, no icon, show item image on doll, inventory icon -->
<!-- route: worldEditorItem.profile -->

The **Icon** field picks what the **Inventory** tab shows for the item, on the figure and in its rows. Search the grid by a word, such as "blade" for a sword.

| Choice | What shows |
|---|---|
| **Auto** | An icon from the item's name, then its slots. This is the default, and the field shows the icon you get. |
| An icon | That icon |
| **None** | The item's image. With no image, a filled box on the figure and no icon in a row. |

- 🖼️ The item's popup keeps its image under every choice.
- 🔒 An unidentified instance ignores this field and the item's image. Its icon comes from what the player sees, so it reveals nothing.
- 🎲 The field reads a placeholder in the name by its label. During the game, Auto reads the rolled value, so the icon can differ.

## Unidentified items
<!-- keywords: unidentified, identify, mystery item, cursed item, true name, hidden identity, unidentified name, unidentified description -->
<!-- route: worldEditorItem.profile -->

An item can hide its true name and description until the story reveals them. A cursed ring can look like a plain ring.

### Unidentified Name

The name the player sees until the item is identified. It sits beside **Name** on the **Profile** tab, and stacks under it when the panel is narrow.

### Unidentified Description

The description the player sees until the item is identified. It sits directly under **Player-Facing Description** on the **Descriptions** tab.

- 🔒 Fill either field, and every instance of the item starts unidentified. A blank field shows the normal value. Clearing one field never clears the other.
- 👁️ The player sees only the unidentified face: in the **Inventory** tab, in the log and in Formaquestion.
- 📖 The narrator sees both faces, with the true one marked unknown to the player. It can reveal the truth when the story does.
- ✨ The item's effects apply while it's unidentified.
- 🔍 A reveal identifies a visible unidentified instance, from the story or from a script's `reveal()`. A hidden instance first comes into view and stays unidentified; a second reveal identifies it.
- 📦 Unidentified and identified instances never stack. An identified instance joins a matching stack in the same place.

## Properties
<!-- keywords: value, price, worth, stack, consumable, charges, uses, when empty, empty bottle, becomes, changes state, single use, state, sealed, opened, lit, bound, quest item, slot, equip -->
<!-- route: worldEditorItem.properties -->

| Property | What it does |
|---|---|
| **Value** | What the item is worth, and the [Currency](#currencies) it is priced in. With **No Currency**, the item has no price. |
| **Stackable** | Item Instances group into one row with a quantity. On by default. |
| **Uses** | How many times each Item Instance can be used. Leave it blank for unlimited. |
| **When Empty** | What an instance's last use leaves: **Stays** (kept at zero uses), **Gone** (removed), **Becomes** (turns into another item you pick) or **Changes State** (kept at zero uses with the word you type). Shows once **Uses** is set; it starts at **Gone**. |
| **State** | The word each Item Instance starts with, such as *sealed* or *unlit*. The story and scripts can change it. Leave it blank for none. |
| **Bound** | The player can't drop the item or give it away. The player can still pick it up, and the story can still move it. |
| **Slots** | The slots the item equips into, in the order it tries them. With no slots, it can't be worn or held. |
| **Either of / All of** | Shows once **Slots** lists two. **Either of** takes one of them, such as a dagger in Main Hand or Off Hand. **All of** takes every one, such as a greatsword in both. |

> ⚠️ An item with **Uses** 2 or more never stacks, because each instance counts its own. Setting it turns **Stackable** off. Clearing it leaves it off until you turn it on. **Uses** 1 still stacks.

| Item | Uses | When Empty |
|---|---|---|
| 🧪 Potion that leaves a bottle | 1 | Becomes Empty Bottle |
| 🍷 Potion with three gulps | 3 | Gone |
| 🪄 Wand | 3 | Stays |
| ✉️ Letter | 1 | Changes State "opened" |
| 📯 Horn | blank | — |

> 🧭 The **Test Bench** flags an item that **Becomes** an item you deleted.

### State

- 🏷️ The player sees each instance's **State** beside its name in the **Inventory** tab. The AI sees it beside the name too.
- 🧱 Instances with different States never stack. "Lit" and "lit" count as the same.
- ✋ The **Inventory** tab has no control to change it. The story and scripts do.

## Modifiers
<!-- keywords: modifiers, stat effects, bonus, buff, equip bonus, raise strength, max health, regen, while equipped, while owned, first obtain, after use, after consumed, potion, duration, timed effect -->
<!-- route: worldEditorItem.effects -->

The **Modifiers** tab lists what the item does as sentences, such as *While equipped, modify Vigor by +2.* Each underlined part opens its own editor. Select the first part to move the row to another When.

To add a row, select **Add a modifier…** at the end of the list, pick a When, then pick **Add Stat**, **Add Trait**, **Add Effect**, **Add Body** or **Add Skill**. **Add Skill** shows under **While Equipped** and **While Owned** only. **Add Body** shows when the world has a Body, once per When.

| When | When its rows act |
|---|---|
| ⚔️ **While Equipped** | While the item is equipped. Two equipped instances act twice. |
| 🎒 **While Owned** | While the owner has the item. Three instances still count once. |
| ✨ **On First Obtain** | Once, the first time the owner gets the item. |
| 🧪 **After Use** | Each time the owner uses the item. A row here makes the item usable, even with **Uses** blank. |

| Row | Reads | What it does |
|---|---|---|
| 📈 **Stat** | *modify Vigor by +2* | Changes one of the owner's own stats by an amount |
| 🧬 **Trait** | *give Brave* | Gives the owner a trait from their own list |
| ✨ **Effect** | *apply Poison at full power* | Applies an Effect from the [**Effects** tab](World-Editor-Effects) under **Combat**, at a power |
| 🐺 **Body** | *set the Body to Wolf* | Sets the owner's [Body](#bodies), one row per When |
| 🪄 **Skill** | *give Fireball* | Gives the owner a [Skill](World-Editor-Skills) while the item is equipped or owned |

A stat row's amount also picks the part of the stat it changes. A part other than **Value** shows after the stat's name, as in *modify Vigor Max by +5*:

| Part | What it changes |
|---|---|
| **Value** | The stat's current value |
| **Min** / **Max** | The stat's lowest or highest value |
| **Regen** | How much the stat recovers over time |

### While Equipped and While Owned
<!-- keywords: equip bonus, ring, sword, armor, held, while worn -->

- 🔁 Every row holds while the item does, and stops when it is unequipped or lost.
- ↩️ When a row stops, it gives back exactly what it gave. A +2 that only fit +1 under the maximum takes back 1.
- 📈 A stat resting at its maximum rises with a **Max** row, as it does with a trait.
- ✨ An **Effect** row keeps its Effect on the owner while the item is worn or carried. Its duration doesn't apply.
- 🐺 A **Body** row sets the owner's Body while the item is worn or carried. A wolf pelt can turn its wearer into a *Wolf*.
- 🎬 Starting items act when the game starts.

### On First Obtain and After Use
<!-- keywords: consume, after consumed, use item, drink, potion, buff duration, timed effect, instant, second dose, stack, charges, wand, recharge -->

These rows act once, each time they fire. Their sentences end with how long they last, such as *for 1 hour*. A **Stat**, **Trait** or **Body** row lasts for the **Duration** you pick:

- ♾️ **Permanent** changes the owner for good. A **Min**, **Max** or **Regen** change becomes part of the stat itself. A trait stays on permanently. A Body becomes the owner's own Body; a newer Body row from a trait, item or Effect still wins while it holds.
- ⏳ An amount of story time wears off at the end and gives back exactly what it gave.
- 🥤 A second use runs beside the first, so two drinks count in full and each ends on its own time. To cap them, or to restart the time instead, use an Effect.

An **Effect** row's **Duration** is the **Effect's Duration**, **Instant**, **Until Removed**, or an amount of story time. **Power** multiplies the Effect's stat changes; leave it blank for 1. The Effect's **When Applied Again** setting decides what a second dose does.

- 🧪 **Use** shows on an item with **Uses**, **After Use** rows or a **When Used** script. It spends one use.
- 🔋 The last use runs **When Empty** on that one instance. An instance that **Stays** keeps **Use** off until a script recharges it.
- 📯 An item with **Uses** blank can be used any number of times and never changes.
- 🎲 Each Item Instance keeps its own uses. Giving one wand away moves only its own count.

### Rules for every row
<!-- keywords: trait effects, grant trait, cursed ring, give trait, item trait, missing stat, body row, transform item -->
- 🐺 When traits, items and Effects each set a Body, the newest one wins. When it ends, the one before it takes over. See [Body](World-Editor-Traits#body) on the Traits page.

- 👤 An owner without the stat or trait skips the row, and the log says so. The player's own stats come from the persona, not the Global Stats.
- 🙈 The log names the item for each change. A hidden item shows as "An item"; an unidentified one shows its unidentified name.
- 🔒 A trait stays on while any source holds it. A trait the owner picked stays when the item leaves.
- 🚫 An item's trait counts toward no Pick Count and switches off no other trait in its group.
- ⏳ The trait's own requirements still apply. A granted trait whose requirement fails turns on once it holds.
- ✋ The player cannot switch off a trait an item holds on.
- ⚙️ Automatic traits are not offered: they turn on by their own rules.

## Requirements
<!-- keywords: equip requirements, strength needed, cannot equip, unequips, requirement -->
<!-- route: worldEditorItem.requirements -->

The **Requirements** tab sets what an owner needs to equip the item. Any one requirement that is met is enough. With no requirements, any owner can equip it.

- 🧑 A Condition with no owner reads the item's owner.
- 🗡️ The item's own effects never count, in either direction. A +2 Strength sword cannot meet its own Strength 5 requirement, and a cursed -2 Strength sword cannot fail it. Every instance of the same item on that owner is left out.
- ⛔ Equipping fails, and the log names the requirement, when none is met.
- 🔄 An equipped item unequips on its own once no requirement is met, and its effects reverse. One unequip can set off another; the game settles them all, up to 10 rounds.

## Scripts
<!-- keywords: item scripts, when gained, when lost, when equipped, when unequipped, when used, when consumed, item code, item event -->
<!-- route: worldEditorItem.scripts -->

The **Scripts** tab runs code on the item's events. It shows in Advanced mode.

| Timing | Runs when |
| --- | --- |
| **When Gained** | An owner or a location gains an Item Instance |
| **When Lost** | An owner or a location loses an Item Instance |
| **When Equipped** | An Item Instance is equipped |
| **When Unequipped** | An Item Instance is unequipped |
| **When Used** | An Item Instance is used |

- 🧑 `owner` is the Item Instance's owner, and empty while it lies at a location. `self` is the item.
- ✏️ When you rename an item, a Body or a slot that a script names, the editor offers to update the script. See the [Scripts Guide](Scripts-Reference#accessing-other-stats).
- 🔗 A script that gives or takes items runs those items' scripts too, 3 levels deep at most.
- 🌱 Starting items run no script.
- 📜 The World Editor's **Scripts** tab lists every item's scripts in its **Items** view, and edits them there too. See [How to Review Every Script in One Place](ScriptsGuide#how-to-review-every-script-in-one-place).

The [Scripts Guide](Scripts-Reference#items) lists what an item script can read and write.

## Currencies
<!-- keywords: money, currency, currencies, credits, gold, price, worth, wallet, default currency, stat money, no currency -->
<!-- route: worldEditor.items -->

**Currencies** sits at the top of the **Items** list, below **Equipment Settings**. It lists the money your world uses. Each Currency is a row. Open it to set its name, its type and, for **Items**, its item rows. When you rename a Currency that a script names, the editor offers to update the script.

| Type | What it does |
|---|---|
| 📊 **Stat** | The money is a number on a stat you pick. |
| 🪙 **Items** | The money is items, each one a Stackable item, such as Copper, Silver and Gold. |
| 🏷️ **Name Only** | The money is only a name, such as goats. Nothing tracks it. |

With **Items**, pick **Add Item** to add a row. Each row is an item and its worth in the base unit, which is the item worth 1:

- 1️⃣ One item is worth 1. The first row you add takes it. Later rows start at ten times the largest worth.
- 🔢 Each worth is a whole number, and no two items share one.
- 🧱 Every row is a Stackable item, and an item backs one Currency at most.
- ↕️ Drag a row by its grip to move it. The player always reads items from largest to smallest.

An item priced in an Items Currency shows one **Value** field per item. Type 1 in **Gold** and 5 in **Copper** to store 105. The fields tidy up when you leave them, so 15 Copper becomes 1 Silver and 5 Copper. If you change an item's worth, each priced item keeps its total, and its fields change to match.

- 🥇 A new item takes the first Currency in the list. Drag a row to change which one comes first.
- 🔗 The stat list holds your global stats, the stats your Personas link, and each Persona's own stats. A stat that many Personas link shows once.
- 💰 The player sees an item's worth in its popup, such as "Worth 40 Credits" or "Worth 1 Gold, 5 Copper". An unidentified instance shows no worth.
- 👛 The **Inventory** tab lists the player's money under **Money**: one row for each Currency with Items or a stat the player has. A **Name Only** Currency has no row. A hidden stat has no row either.
- 🤖 The **Inventory** chip tells the AI each listed item's worth, and how much money the player and each entity have.
- 🏪 To limit how much an entity can pay, place one of the Currency's items on it, or give it the stat. An entity with neither has no money to run out of. A Global Stat is the player's money only.
- 🚫 An item with **No Currency** shows no worth, even with a **Value**.

The bundled world **Emberwatch** pays in Copper, Silver and Gold. To see a full setup, open it in the World Editor and read **How this world is built** in its readme.

### Deleting money

A delete is never blocked. When something uses what you delete, a confirm names what changes. Nothing else asks.

- 📊 Delete a stat that backs a Currency, or the Persona or entity who owns it, and a confirm names the Currency. If you confirm, that Currency becomes **Name Only**. Deleting Blueprints does the same when it removes the stat's last copy.
- 🪙 Delete an item that backs a Currency and its row leaves the Currency. If it was the last row, the Currency becomes **Name Only**. If it was the item worth 1, the other rows stay, and the Currency shows a hint until an item is worth 1.
- 🗑️ Delete a Currency and its items lose their **Currency**. The confirm gives the item count.
- 🏷️ Every item keeps its **Value**. A delete clears the Currency and leaves each price in place.
- ↩️ Each delete is one undo step.

## Equipment Settings
<!-- keywords: equipment, equipment settings, slots, bodies, body, hand, ring, head, armor slot, capacity, two handed, dog, creature, default body -->
<!-- route: worldEditor.items -->

**Equipment Settings** sits at the top of the **Items** list. It holds three sections:

| Section | What it sets |
|---|---|
| 🧤 **Slots** | The places an item can be equipped, such as Hand or Ring |
| 🧍 **Bodies** | Which slots an owner has, and how many items fit in each |
| 🎒 **Persona Items** | What the player starts with (see [Starting Items](#starting-items)) |

### Slots

Slots are one list for the whole world, so a helmet fits every Body with a Head.

1. Select **Equipment Settings**.
2. Under **Slots**, select **Add Slot**.
3. Type the slot's name.

Drag a slot by its grip to reorder the list.

### Bodies

A Body is a name and a list of slots, each with a **Capacity**. A Humanoid can have Main Hand, Off Hand and Ring with Capacity 2. A Dog can have only Collar.

1. Under **Bodies**, select **Add Body**.
2. Expand it and type its **Name**.
3. Pick a slot from **Add Slot**, then set its **Capacity**.

- 🥇 **The first Body is the Default.** Every entity without a pick uses it, and so do entities the AI adds. Drag a Body by its grip to change which one is first.
- ⚠️ Two Bodies with one name get a warning. Scripts pick a Body by its name.
- 💍 Each unit of Capacity holds one item. Use Capacity for slots that work alike, such as rings. Use two slots when the difference matters, such as hands.
- 🚫 A world with no Bodies gives no one a slot.
- 📄 Select a Body's **Duplicate** button to copy it, with its figure and boxes.

### Laying out a Body
<!-- keywords: body layout, paperdoll, doll, figure, backdrop, humanoid, quadruped, slot box, snap to others, move box, resize box -->

An expanded Body shows a figure with one box for each unit of each slot. Hand with Capacity 2 gets **Hand 1** and **Hand 2**.

| To do this | Do this |
|---|---|
| Move a box | Drag it |
| Resize a box | Select it, then drag a corner |
| Change the figure's height | Drag its bottom edge. Boxes stretch with it |
| Change the figure | Pick from **Backdrop**: **Humanoid**, **Quadruped**, **Plain** or **Custom Image** |
| Change the figure's shape | Pick **Custom Image** and add an image. The figure takes the image's shape |
| Fade a Custom Image | Move the **Opacity** slider under the image. It runs from 0 to 100% and starts at 100%. It fades the image in the editor and on the **Inventory** tab's figure |
| Line boxes up | Turn on **Snap to Others**. Hold Alt to skip it for one drag |
| Move or resize by keyboard | Select the box, then use the arrow keys, or Shift + arrow keys to resize |

- ➕ A raised **Capacity** adds a small box at the center. A lowered one removes the last box.
- 👆 A small box draws above a large one, so you can still select a ring on a hand.
- 🔍 Select a slot's row to find its box. Select the row again to reach the next unit, even one hidden behind another box.
- 💾 **Snap to Others** is your own setting. It isn't saved in the world.

### Each entity's Body

An entity picks its Body at the top of its **Items** tab:

| Option | Means |
|---|---|
| **Default (Humanoid)** | The first Body, whichever it is now |
| **None** | No slots. The entity can carry items but can't equip them |
| A Body's name | That Body |

The **Custom Persona** entity's Body is also the player's when they pick **None** or a library persona.

- 📚 An entity you save to your library leaves its Body in the world. Pick a Body again in each world you add it to.
- 🔗 Updating a linked entity from your library doesn't change its Body in the world.

### Deleting a slot or a Body

A slot or Body nothing uses deletes at once. One in use asks first, and says what changes:

- **Slot:** its Body entries go, and items that equip into it drop it from their **Slots**.
- **Body:** the entities that picked it go back to **Default**, and the Body rows of traits, items and Effects that named it go blank.

## Starting Items
<!-- keywords: starting items, starting gear, give items, place items, loot, hidden item, treasure, merchant stock, persona items -->
<!-- route: worldEditorEntity.items -->

Starting items are the items a new game begins with. You can place them in three spots:

| Where | Where to set it |
|---|---|
| 👤 The player | **Equipment Settings**, under **Persona Items**. The player gets them whoever they play. |
| 🧑 An entity | The entity's **Items** tab |
| 📍 A location | The location's **Items** tab. They lie there for the player or any entity to pick up. |

Each row picks an item, a quantity and **Hidden**. A hidden item is there, but the player doesn't see it until the story reveals it.

- When the player plays a world entity, that entity's starting items are the player's.
- Two rows of the same stackable item on one owner become one stack. Hidden rows stack only with hidden rows.
- A persona-only entity that nobody plays gets no items.

> ⚠️ Starting items appear only in a new game. A saved game never gains the items you add later.

### Equipped
<!-- keywords: start equipped, starting equipment, starting armor, wear at start, equipped at start -->

On the player or an entity, a row whose item has a slot also shows **Equipped**. ⚔️ An Equipped item starts the game equipped, and its **While Equipped** effects apply from the first turn.

- Rows equip in list order. When a slot is full, a later row unequips the earlier item, which starts carried.
- A row with a quantity equips each instance in turn. Three rings in a slot that holds two leave one carried.
- An item that can't be equipped starts carried. The row warns you when its Body lacks the slots it needs.
- An item whose [Requirements](#requirements) fail at the start also starts carried.
- An Equipped item can also be **Hidden**. It fills its slot, but the player doesn't see it.

## Items in the story
<!-- keywords: inventory pass, ai gives items, story picks up item, invented item, runtime item, item names, narrator item changes -->

After each turn's narration, the **Inventory Updates** prompt reads the turn and records what it did to items. It can give, take, move, equip, unequip and use an item, change its State, and reveal a hidden or unidentified one. It sees the items of the player, of the entities in the scene, and of the location.

- 🧪 A use follows the item's **When Empty**. For a plain item the story made, the story says whether the use kept it or used it up.
- 🔤 A name in the story matches your item when it's the same name, ignoring case and the spaces at the ends. "iron sword" is your **Iron Sword**. "iron swords" is not. An unidentified instance also matches its **Unidentified Name**.
- ➕ A name that matches no item makes a plain item with that name: it stacks, it can be used, and it has no effects. The same name later reuses it.
- 🧤 In a world with Bodies, the AI also picks one of your **Slots** for a plain item someone can wear or wield. The item isn't equipped until someone puts it on. The item has no slot when the world has no Bodies or no slot suits it. With some players' AI models, a plain item never gets one.
- 🎒 The step runs only while the world has items, the game holds any, or the world has a **Stat** or **Items** Currency.
- ⚖️ The story can take a **Bound** item. Only the player's buttons can't.
- 💰 The same step moves money when the story pays a bribe or a bounty, in any world with a **Stat** or **Items** Currency. The game works out the amounts: smallest items first, then change in the fewest items.
- 🛒 Buying and selling move the item and the money together. The price is the one the story states, or else the item's **Value** times how many. A price that names no item or Currency uses the item's own Currency, then the first in your **Currencies** list.
- 🚫 A payment the player can't afford moves nothing, and so does one that would break a stat's lock or take it below its minimum. The story isn't told. A trade that fails moves neither the item nor the money.
- 🏷️ A trade fails when the item has no price: no price in the story, and no **Value** or no Currency on the item. A **Value** of 0 and a **Name Only** Currency move the item with no money. So does any trade in a world with no **Stat** or **Items** Currency.
- 🛍️ A seller doesn't need the item in stock. The game takes it from the seller, then from what lies at the location, then makes a new one. Hidden instances never sell. The player can sell only what they hold.
- 🧾 While this step runs, the stats step can't change a stat that backs a Currency, so a payment counts once.
- 🏪 An entity with no Items or stat of its own keeps nothing it is paid, and what it pays out is new money. A name the world doesn't know works the same way. Between two entities with money, the payer loses and the payee gains the exact amount, even when one lacks change.

The step's prompt is on the **Prompts** tab in Settings, under **Inventory**. That tab shows in Advanced mode.
