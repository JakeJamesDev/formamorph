# ⏳ World Editor: Effects
<!-- keywords: effects, conditions, poison, blessing, curse, buff, debuff, status, timed effect, duration, combat -->
<!-- route: worldEditor.effects -->

> 🛠️ Part of the [World Editor](WorldEditor) guide.

An Effect is a named condition that changes stats or gives traits for a while: Poisoned, Blessed, Well Rested. Each one is defined once on the **Effects** tab, in the **Combat** section.

## Why it exists
<!-- keywords: wears off, temporary boost, potion lasts, timed buff -->

An item's *After use, modify…* sentence changes a stat permanently. An Effect wears off on its own once its time runs out, and gives back exactly what it gave. The player sees it in the **Effects** tab with the time left.

## How to Add an Effect
<!-- keywords: create effect, new effect, make effect, add poison, add buff -->
<!-- route: worldEditor.effects#list-toolbar -->

1. Open the **Effects** tab under **Combat**.
2. Type the Effect's name in the **Filter Effects** box.
3. Select the **Add to Effects** icon button (+), then **Add Effect**.
4. The new Effect opens in the panel. Set its **Duration** on the **Profile** tab.
5. On the **Modifiers** tab, select **Add a modifier…** to add the stats it changes and the traits and Skills it gives.
6. Select **Save**.

- With the box empty, the new Effect is named "New Effect".
- Each row shows the Effect's duration beside its name.
- Drag an Effect by its grip to change the order of the list.
- Search results show Effects only, and you can't drag them.
- Use the row's buttons to duplicate or delete an Effect. Deleting an Effect also removes every item row that applies it, and every [Skill](World-Editor-Skills) result that applies or removes it.

An item applies an Effect through an *apply* sentence on the item panel's **Modifiers** tab. See [Modifiers](World-Editor-Items#modifiers). A Skill's [Results](World-Editor-Skills#results) can also apply an Effect, or remove one.

## Presets
<!-- keywords: effect preset, template, quick effect, damage over time, heal over time, stat buff, stat debuff, instant damage, instant heal -->
<!-- route: worldEditor.effects#list-toolbar -->

A preset makes an Effect with one stat row and a **Duration** already filled in.

1. Select the **Add to Effects** icon button (+).
2. Select a preset.
3. Select the stat it changes. The new Effect opens in the panel.

| Preset | Stat row | **Duration** |
|---|---|---|
| **Damage over Time** | **Regen** -1 | 1 hour |
| **Heal over Time** | **Regen** +1 | 1 hour |
| **Stat Buff** | **Value** +5 | 1 hour |
| **Stat Debuff** | **Value** -5 | 1 hour |
| **Instant Damage** | **Value** -5 | **Instant** |
| **Instant Heal** | **Value** +5 | **Instant** |

- ✏️ A preset makes an ordinary Effect. You can edit every field.
- 🏷️ With text in the **Filter Effects** box, the Effect takes that name. Otherwise it takes the preset's name.
- 📊 The presets show once an entity has a stat.

## Effect Groups
<!-- keywords: effect group, effect folder, organize effects, sort effects, nest groups, delete group, move effect into group -->
<!-- route: worldEditor.effects#list-toolbar -->

**Advanced mode only.** The **+** button's menu also has **Add Group**.

1. Select the **+** button, then **Add Group**.
2. Type the **Group Name** in the panel.
3. Drag an Effect by its grip under the group, a little to the right. Drag a group the same way to put it inside another group.

- 🗂️ Groups are for the editor only. The AI and the player never see them.
- 🔽 Select a group's arrow to close or open it. The toolbar can close or open every group.
- 🗑️ When you delete a group, its Effects and groups move up into its place.
- 📋 When you duplicate a group, you also copy everything inside it.
- 👁️ Groups that a world already has also show in Simple mode.
- 📜 An item's *apply* sentences list Effects in the same order as this tab, without the groups.

## Profile
<!-- keywords: effect name, effect description, tags, hidden effect, tell the ai, duration, instant, permanent, when applied again, refresh, extend, stack, max copies, power, weaker, stronger, separate by source, per source -->
<!-- route: worldEditorEffect.profile -->

| Field | What it does |
|---|---|
| **Name** | The name the player and the AI see. Scripts read the Effect by this name. |
| **Description** | What the Effect is. The AI reads it while **Tell the AI** is on. |
| **Tags** | Lets a script end every Effect with a tag at once |
| **Hidden** | Hides it from the player. Its modifiers still apply. |
| **Tell the AI** | Sends its name and description to the AI that writes the narration. On by default. |
| **Duration** | **Instant**, **Until Removed**, or an amount of story time. An item can set its own. |
| **When Applied Again** | What a second dose does: **Refresh** restarts its time, **Extend** adds the new time, **Stack** adds another copy |
| **Max Copies** | Under **Stack**, the most copies one holder keeps. The oldest copy goes first. Leave it blank for no limit. |
| **Separate by Source** | Keeps a separate copy for each entity that applies it, so two snakes' venom runs side by side. A script with no source counts as the world. |

- ✏️ Renaming an Effect offers to update the scripts that name it.
- 🙈 A Hidden Effect shows in no panel, tooltip or log line.
- ⚡ An **Instant** Effect acts once and keeps nothing to give back. Its **Min**, **Max** and **Regen** rows, its traits and its Body stay for good.
- 🔒 An **Until Removed** Effect stays until a script ends it, or until **Max Copies** pushes it out.

### Power
<!-- keywords: power, strength, weak poison, strong poison, multiply, stronger dose, weaker dose -->

Each dose has a power, 1 unless an item, a Skill or a script sets another. Power multiplies every stat row: at power 2, "Strength +2" gives +4. Trait and Skill rows ignore it.

A Skill can also make its Effect's power [grow or shrink with stats](World-Editor-Skills#scale-a-skill-with-stats). If it comes out at 0, the Effect does not apply, and the log says the dose was too weak.

- ⬆️ Under **Refresh** and **Extend**, an equal or higher power takes over the held Effect's power and time.
- 🚫 A lower power is refused and changes nothing, so a weak dose never cuts a strong one short. The log says the dose was too weak to apply.
- 📚 Under **Stack**, each copy keeps its own power.

## Modifiers
<!-- keywords: effect modifiers, effect changes, effect stats, effect traits, stat rows, trait rows, skill row, value, min, max, regen, body row, curse body, transform -->
<!-- route: worldEditorEffect.changes -->

The **Modifiers** tab lists what the Effect does as sentences, in the order you add them. Select an underlined part to change it.

To add a row, select **Add a modifier…**, then pick **Add Stat**, **Add Trait**, **Add Body** or **Add Skill**. An Effect has one Body row. **Add Body** shows when the world has a Body.

| Row | Reads | What it does |
|---|---|---|
| 📈 **Stat** | *Modify Vigor by +5* | Changes a stat's **Value**, **Min**, **Max** or **Regen** by an amount |
| 🧬 **Trait** | *Give Brave* | Gives a trait from the holder's own list |
| 🐺 **Body** | *Set the Body to Wolf* | Sets the holder's Body |
| 🪄 **Skill** | *Give Smite* | Gives a [Skill](World-Editor-Skills) |

- ⏱️ A row has no time of its own. It lasts as long as the Effect, and an **Instant** Effect's rows stay for good. A Skill row is the exception: an **Instant** Effect gives no Skill.
- ⏳ When the Effect ends, each row gives back exactly what it gave. A Body row hands the Body back to the one before it.
- 🐺 A Body row ignores **Power**. When traits, items and Effects each set a Body, the newest one wins. Applying the Effect again makes it the newest. See [Body](World-Editor-Traits#body) on the Traits page.

## Scripts
<!-- keywords: effect scripts, each turn, damage over time, poison tick -->
<!-- route: worldEditorEffect.scripts -->

The **Scripts** tab runs code **Each Turn**, once for each copy of the Effect, like poison that hurts over time. It shows in Advanced mode.

- 🧑 `owner` is whoever holds the Effect. `self` is the Effect.
- ⏱️ `args.minutes` holds the story minutes the turn took.
- 📜 The World Editor's **Scripts** tab lists every Effect's scripts in its **Each Turn** view, and edits them there too. See [How to Review Every Script in One Place](ScriptsGuide#how-to-review-every-script-in-one-place).
- 🔀 To make poison run before regeneration, drag Poison's script above Regeneration's in the **Each Turn** view. Each entity runs its Effects in that order.

The [Scripts Guide](Scripts-Reference#effects) lists what a script can do with Effects.
