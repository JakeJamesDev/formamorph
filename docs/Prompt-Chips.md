# 🔣 Prompt Chips
<!-- keywords: insert game data, prompt template values, what gets filled in, boxes in the prompt -->
<!-- route: chipOptions -->

A **chip** is a box in a prompt's text. When the app sends the request, it puts a value in each chip. A value can be the world description, the stats or your action. This page shows how to place chips and set what each one sends.

To open a prompt for editing, see [How to Edit a Prompt](Prompts#how-to-edit-a-prompt).

## The Chip Editor
<!-- keywords: variables, macros, template tags, insert stats, curly braces, dynamic values, pill, pop out, blocks, fill in -->

Each prompt editor is a chip editor.

- **A chip sends text, and no chip sends nothing.** The app adds nothing to a prompt that you did not place. Delete the **Notes** chip, and the AI never reads your notes.
- **The bar above the editor lists the chips this prompt can use.** Select a chip to put it at the cursor, or drag it into the text.
- **Select a placed chip to open Chip Options.** The dialog sets what the chip sends. See [Chip Options](#chip-options).
- **The editor has two tabs.** The **Edit** tab holds the template. The **Preview** tab shows the text with each chip filled in. Outside a game, a **Sample data** tag marks the sample values. **Preview** is off while the prompt has no chips.

The editor has **Undo** and **Redo** buttons. **Edit full screen** opens the editor in a large window. For the chips that carry the persona and names, see [Personas for Authors](Persona-Authoring).

| Chip | Offered in |
|---|---|
| **World**, **Stats**, **Traits**, **Persona**, **Location**, **Entities**, **Inventory**, **Notes**, **Time** | Every System Prompt |
| **Dictionary**, **Length Guidance**, **Markdown Guidance** | **Narration** |
| **Language** | **Narration** and **Choices**. It carries the **AI Language** setting, and sends nothing for English. |
| **Active Character Guidance** | **Director** |
| **Character** | **Character**, and the User Message of **Character**, **Diary** and **Discover Entity** |
| **Player Action** | User Messages that send your action |
| **Narration** | User Messages that send the turn's narration |
| **In Frame** | The User Message of **Scene Tags** |
| **First Passage**, **Later Material** | The User Message of **Discover Entity** |
| **Reply Format** | The System Prompt of **Stat Pick** and **Item Pick**, and the User Message of **Inventory Updates**, **Skill Updates**, **Clock**, **Weather** and **Entity Move**. See [The Reply Format Chip](#the-reply-format-chip). |
| **Item Effects**, **Skill Effects** | The System Prompt of **Stat Pick** and **Stat Updates**, and a world's own **Stats** prompt. See [The Item Effects and Skill Effects Chips](#the-item-effects-and-skill-effects-chips). |
| **Equipment Slots** | The System Prompt of **Inventory Updates**. See [The Equipment Slots Chip](#the-equipment-slots-chip). |
| **Item** | The User Message of **Item Descriptions**. It sends the new item's name. |
| **Description** | The **User Message** of the [Tag Prompt](Endpoint-Settings#tag-prompt). It sends the description to turn into image tags. |
| **Subject**, **Subject Details** | The prompts behind the World Editor's **Generate player-facing description** and **Generate AI-facing description** buttons. **Subject** sends "this character" or "this place". **Subject Details** sends what the description covers, such as appearance for an entity and layout for a location. See [How to Change What a Button Writes](World-Editor-Entities#how-to-change-what-a-button-writes). |
| **Recap**, **Last Narration**, **Character Identity**, **Character Stats**, **Character Diary**, **Character Stance**, **Scene**, **Intentions**, **Others Present** | The User Message of **Planning**, **Character**, **Storyboard** and **Diary**. See [The Planning and Diary Chips](#the-planning-and-diary-chips). |
| **Skills** | The User Message of **Narration**, **Planning**, **Director**, **Character** and **Storyboard**, the **Skills Message**, and the System Prompt of **Skill Updates**. See [The Narration Message Chips](#the-narration-message-chips). |
| **Turn Plan** | The User Message of **Narration**, and the **Turn Plan Message** |
| **Listed Actions**, **Held Effects** | The **Since Last Turn Message** and the **Effects Message** |

> 💡 **Entity Move** asks about every entity in one request. Its **Reply Format** chip holds each entity's state and answers. An older template's **Move State** and **Move Options** chips send nothing, and its **Character** chip sends "each character listed".

The **Now Message** offers **Location**, **Entities**, **Time** and **Notes**.

## Chip Options
<!-- keywords: chip settings, chip popup, pop out, options for a chip, what does this chip send, what the ai reads, scope content format, header prepend append, only with, include, stat detail -->
<!-- route: chipOptions -->

**Chip Options** is a dialog with the settings of one placed chip. It shows only the rows that chip has.

- **A prompt chip has two panes.** The left pane holds the rows. The right pane, **What the AI Reads**, shows the text the chip sends with your picks. It includes the **Header**, **Prepend** and **Append** text, in a dimmer shade.
- **Hover or focus a row to see what it adds.** The text it adds lights up, and the rest dims. A **Stat Detail** piece lights only its own part of each stat line.
- **The pane reads real data where it can.** In a game it reads the live scene. In the World Editor it reads the authored world. In Settings it reads sample data.
- **Placeholder chips and Tool argument chips have one pane.** They show their rows and no **What the AI Reads**.
- **A narrow screen stacks the panes.** The rows come first.
- **A list of four options or more is a dropdown.** A short list is a row of buttons. Hover an option to read what it does.
- **Read-only presets show every row, disabled.**
- **Re-Pick…** aims a placeholder chip at another value. **Edit Value** opens the chip's value for typing.

| Row | Chips | What it does |
|---|---|---|
| **Scope** | **Location**, **Entities** | Picks which locations or entities the chip lists |
| **Only With** | **Entities**, **Persona** | Keeps only entities that own **Stats**, **Traits** or either |
| **Content** | **Location**, **Entities**, **Persona** | Sends **Full** detail, a **Summary**, or the **Name** only |
| **Content** | **Traits** | Sends each trait's **Description**, or the **Name** only, one per line under its group heading |
| **Include** | **Entities**, **Persona** | Sends each entity's **Traits** and **Stats**, each on or off. On **Entities**, **Movement** sends whether a character follows the player, waits, or can't leave right now. |
| **Stat Detail** | **Stats**, **Entities**, **Persona** | Sends **Range**, **Descriptor** and **Description** for each stat. With all three off, the chip sends stat names only. |
| **Format** | **Stats**, **Traits**, **Location**, **Entities**, **Persona**, **Inventory**, **Effects** | Shapes the text as **Simple**, **Markdown** or **XML** |
| **Mode** | **Dictionary**, placeholder chips | Picks **Foreground** or **Background** lore. On a placeholder chip, picks **World** or **Unique**. |
| **Label** | Placeholder chips set to **Unique** | Names the chip |
| **Header**, **Prepend**, **Append** | Placement fields, below a rule | **Header** starts a section. **Prepend** and **Append** wrap the value. A chip with no value sends none of them. |

- **Include Stats is on by default** for **Here**, **In Scene**, **Roster**, **Involved** and **Selected**. It is off for **In Sub**, **Reachable** and **Known**.
- **Name content turns off Traits, Stats and Stat Detail.** **Only With** and **Movement** still work, so the name list holds only the entities that pass.
- **Movement is on by default.** An entity beside the player reads as following, waiting or staying. One in a nearby place reads as staying when it can't leave right now. A Generic entity gets no tag.
- **Include Stats off turns off Stat Detail.**
- **A chip with no picks sends its default text.**
- **Prepend and Append can hold any text, double quotes included.** An older version of Formamorph can't open a world whose prompts hold a chip with a double quote there.

> ⚠️ **An older version of Formamorph can't read these picks.** A preset or world that uses **Only With**, **Include** or **Stat Detail** picks shows the raw chip text there, and the AI reads it as text.

## The Inventory Chip
<!-- keywords: inventory chip, items in the prompt, what the narrator knows about items, equipped items, carried items, hidden items, items here -->

The **Inventory** chip tells the AI who has which items in the scene. In a world with Currencies, it also gives each priced item's worth and how much money the player and each entity have.

| Who | What it sends |
|---|---|
| 🧍 You, and each entity at your location | Each equipped item with its **AI-Facing Summary** (or its **AI-Facing Description** when there is no summary), then the carried items by name |
| 📍 The current location | The items that lie there, by name |

- **Hidden items are marked hidden.** The chip sends where they are, so the AI can reveal one when you search.
- **A stack shows its count**, such as ×3.
- **When you, the entities here and the location hold no items, the chip sends `N/A`.** With a **Header**, **Prepend** or **Append**, it sends nothing.
- **The built-in presets hold it in the narration prompt.** A preset you made keeps its prompts as you saved them. To add the chip, select **Inventory** in the bar above the editor.

## The Effects Chip
<!-- keywords: effects chip, effects in the prompt, what the narrator knows about effects, poisoned, cursed, conditions, tell the ai, hidden effect -->

The **Effects** chip tells the AI which Effects you and the entities in the scene are under.

| Who | What it sends |
|---|---|
| 🧍 You | Each of your Effects with **Tell the AI** checked: its name and **Description** |
| 👥 Each entity in the scene | The same, for that entity's Effects |

- **An entity is in the scene when it's at your location and took part in the story in one of the last 3 turns.**
- **An Effect you hold more than once shows once, with its count**, such as ×3.
- **A Hidden Effect is marked unknown to the player.** The AI can show its signs, so a curse you can't see can still show in the story. An Effect from a hidden or unidentified item is marked the same way.
- **When neither you nor an entity in the scene has an Effect with Tell the AI checked, the chip sends `N/A`.** With a **Header**, **Prepend** or **Append**, it sends nothing.
- **The built-in presets hold it in the narration prompt.** A preset you made keeps its prompts as you saved them. To add the chip, select **Effects** in the bar above the editor.

## The Reply Format Chip
<!-- keywords: reply format chip, answer format, output format, json instructions, how the ai must answer, tracker stopped working, can't edit reply format, missing reply format, plain text reply -->
<!-- route: chipOptions -->

The **Reply Format** chip tells the AI how to write its answer, so the game can read it. Each prompt that has the chip sends its own text. To read that text, select the chip and look at **What the AI Reads**.

- **You can move or delete the chip, but not change its text.** The chip has no options.
- **Without the chip, the request says nothing about the format.** The AI can then answer in a way the game can't read, and that turn's update is lost. A warning shows below the prompt. Select **Add Reply Format** there to put the chip back in its built-in place.
- **The text follows the endpoint.** An endpoint that replies in JSON gets the JSON format. Another endpoint gets a plain-text format, except in **Stat Pick** and **Item Pick**, which aren't sent there.
- **In Entity Move, the chip also holds the time, the question, and each entity's state and answers.**

## The Item Effects and Skill Effects Chips
<!-- keywords: item effects chip, skill effects chip, stat changed twice, potion heals twice, double damage, skill counted twice, item changes counted twice, stat prompt note, world stat prompt items -->
<!-- route: chipOptions -->

The game changes stats itself when an item or a Skill is used. These two chips tell the AI which changes the game makes, so the AI doesn't count them a second time.

| Chip | What it sends |
|---|---|
| **Item Effects** | The names of the items in the scene that change stats when they're equipped, used or consumed |
| **Skill Effects** | One line for each Skill that the turn used or could have used, with the stats it changes |

- **The names and lines come from the game.** The instruction around them is in the chip's **Prepend** and **Append**, and you can change it there.
- **With no such item or Skill, the chip sends nothing.** Its **Prepend** and **Append** aren't sent either.
- **The built-in presets hold both chips.** A chip you add from the bar above the editor starts with no instruction. To get the instruction too, copy the chip from a built-in preset.
- **A world's own Stats prompt needs them too.** Without them, the AI can count the same stat change twice. If one is missing and the world's items or Skills change stats, a warning shows below the prompt in the World Editor. An item that only applies an Effect does not count. Select **Add Item Effects** or **Add Skill Effects** there to add the chip with its instruction. A new **Stats** prompt in the World Editor starts from your preset's text, which has both chips unless you removed them.

> ⚠️ **An older version of Formamorph can't open a world that uses these chips.**

## The Equipment Slots Chip
<!-- keywords: equipment slots chip, slot names, new item wrong slot, body slots in the prompt, what can be worn, inventory updates slots -->
<!-- route: chipOptions -->

The **Equipment Slots** chip sends the names of the world's equipment slots to **Inventory Updates**. The AI then knows which slots a new item can go in.

- **The names come from the world.** The instruction around them is in the chip's **Prepend** and **Append**, and you can change it there.
- **In a world with no equipment slots, the chip sends nothing.** It also sends nothing to an endpoint that can't reply in JSON.

## The Narration Message Chips
<!-- keywords: skills chip, turn plan chip, listed actions chip, held effects chip, skill results in the prompt, where the plan goes, remove the plan, stop sending effects, since last turn lines, plan twice -->
<!-- route: settingsPrompts.narration -->

Four chips hold what this turn adds to your action. Each is in a field on **Narration**'s [**Messages**](Prompts#messages).

| Chip | What it sends |
|---|---|
| **Listed Actions** | One line for each action **Since Last Turn** tells the AI |
| **Held Effects** | One line for each Effect on your persona, with its name, time left, and what it does |
| **Skills** | Your Skills and those of each entity here, with the result each one gets this turn. **Skill Updates** gets a list of names to pick from instead. |
| **Turn Plan** | The plan that **Planning** or **Staged** wrote for this turn |

- **You can change the text around a chip, but not what the chip sends.**
- **With nothing to list, the message isn't sent.**
- **A chip in two places sends its text twice.** To put **Skills** or **Turn Plan** in the User Message, clear its field on **Messages**.
- **Skill Updates needs the Skills chip.** Without it, the AI doesn't know which Skills it can report. A warning shows below the prompt. Select **Add Skills** there to put the chip back in its built-in place.

## The Planning and Diary Chips
<!-- keywords: recap chip, last narration chip, character identity chip, character stats chip, character diary chip, stance chip, scene chip, intentions chip, others present chip, edit planning message, edit character message, edit storyboard message, edit diary message -->
<!-- route: chipOptions -->

These chips hold what the **Planning**, **Character**, **Storyboard** and **Diary** prompts read about the story.

| Chip | What it sends | Offered in the User Message of |
|---|---|---|
| **Recap** | The summaries of older turns, with the memories you added yourself, while **Memory Summaries** is on | **Planning** |
| **Last Narration** | The narration before this turn | **Planning**, **Character**, **Storyboard** |
| **Character Identity** | Who the character is: their name, with their **AI-Facing Summary** or description | **Character**, **Diary** |
| **Character Stats** | The character's own stats | **Character** |
| **Character Diary** | The character's diary entries, oldest first | **Character** |
| **Character Stance** | Where **Director** placed the character, and what they are doing | **Character** |
| **Scene** | The scene as **Director** set it | **Character**, **Storyboard** |
| **Intentions** | What each character wants to do this turn, one line each | **Storyboard** |
| **Others Present** | The names of characters in the scene who got no **Character** request | **Storyboard** |

- **You can change the text around a chip, but not what the chip sends.** The label, such as "What just happened:", is in the chip's **Prepend**.
- **With nothing to send, the chip and its label are left out.** In the opening, for example, there is no **Last Narration** yet.
- **Character Identity also covers a character that Director made up.** In **Character**, it then asks the AI to play them as a minor presence. In **Diary**, it sends only their name.
- **A preset saved without these messages sends the built-in ones.**

## How to Send Only Entities With Stats
<!-- keywords: only entities with stats, only npcs with stats, filter entities by stats, skip entities without stats, send only characters that own stats, entities that have traits, keep cast short, trim the entity list, stat pass cast -->
<!-- route: chipOptions -->

Use **Only With** on the **Entities** chip. The chip then lists only the entities that own stats.

1. In the prompt, select the **Entities** chip. Chip Options opens.
2. Under **Only With**, check **Stats**.
3. Optional: check **Traits** too. The chip then keeps an entity that owns stats or traits.
4. Read **What the AI Reads** to check the list.

- **The chip shows a filter icon while a pick is on.** Hover the icon to read the picks, such as "Only With Stats or Traits". The chip's label does not change.
- **An entity owns stats when at least one of its stats is on.** The same holds for traits. A switched-off stat or trait doesn't count.
- **Include doesn't change which entities stay.** An entity with stats stays even when you clear **Include → Stats**.
- **The Persona chip has the same row.** A persona that fails the pick sends the same as no persona: `N/A`, or nothing when the chip has a **Header**, **Prepend** or **Append**.

## How to Get Entity Stats Into a Custom Stat Prompt
<!-- keywords: custom stat prompt, saved stat prompt, entity stats missing, stat updates skips entities, add entities chip, in scene chip, stat pass owner blocks, player character chip, global stats chip -->
<!-- route: chipOptions -->

The default **Stat Updates** prompt reads four blocks. A **Stat Updates** prompt you saved keeps its own chips. It sends no entity stats until you add the **Entities** chip. The **Stats** chip sends no In Scene entity's stats.

| Chip | Header | Sends |
|---|---|---|
| **Stats** | Global Stats | Global stats that no entity owns |
| **Traits** | Global Traits | Global traits that no entity owns |
| **Persona** | Player Character | The persona's traits and stats, and the stats of every entity you play as |
| **Entities** | In Scene | Each present entity that owns stats |

1. Open the **Prompts** tab in Settings, in **Advanced** mode. Select **Stat Updates** in a preset of your own.
2. Put the cursor after your **Persona** chip. Select the **Entities** chip in the bar.
3. Select the placed chip to open Chip Options.
4. Set **Scope** to **In Scene**.
5. Under **Only With**, check **Stats**.
6. Set **Content** to **Summary**. Under **Include**, check **Traits** and **Stats**. Under **Stat Detail**, check all three pieces.
7. In **Header**, type `In Scene`.
8. In the format section of the prompt, add a line that lists the reply keys: `Player Character`, `Global Stats` and each In Scene entity's name.

- **An entity's reply key is its name, as the block shows it.** A name that clashes with an earlier owner reads as "*name* (2)".
- **Set the Persona chip's Only With, Content and Include rows the same way.** Keep its **Header** as `Player Character`. A persona with no stats sends no block.
- **The Item Effects and Skill Effects chips keep the AI from counting a change twice.** See [The Item Effects and Skill Effects Chips](#the-item-effects-and-skill-effects-chips).
- **A world's own Stats prompt follows the same steps.** See [World Prompts and the Diff Viewer](Prompts#world-prompts-and-the-diff-viewer).

## Related

- [📜 Prompts](Prompts): prompt presets, what each prompt does, and a world's own prompts
- [🎭 Entities](World-Editor-Entities): what the **Entities** chip lists
- [📊 Stats](World-Editor-Stats): the stat pieces that **Stat Detail** sends
