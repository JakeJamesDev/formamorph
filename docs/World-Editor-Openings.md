# 🎬 World Editor: Openings
<!-- keywords: first page, prewritten first turn, how story begins, starter prompt, prefilled input box, set the tone, write beginning myself, match my style -->
<!-- route: worldEditor.openings -->

> 🛠️ Part of the [World Editor](WorldEditor) guide.

**Advanced mode only.** An opening is one way a playthrough can start. The world, each location and each entity can own openings. Write them on the **Openings** tab, after **Overview**. When a game starts, after **Start Game** (or **Continue to Avatar** and the Avatar step), the game draws one opening from the pool.

Each opening has two buttons, **Player Action** and **Narration**. This choice is its Opens As setting, and it decides where the text goes:

| Opens As | Called | Where the text goes | Who writes page one |
|---|---|---|---|
| **Player Action** | Opening Action | The player's input box. The player can edit it, then sends it. | The AI, from the sent action |
| **Narration** | Opening Narration | Page one itself, shown at once exactly as written. No narration request goes out. | You |

> 💡 **Use Opening Narration to set the voice.** The AI copies the style and length of page one for the rest of the story. A hand-written page one shows it what you want.

After an Opening Narration, the input box is empty. A written page one works like any other page. Choices, stat changes, the clock, read-aloud and the scene image all run on it.

## How to Add an Others Opening
<!-- keywords: first message, greeting, intro, start, starting scene, scene, opener, prologue, kickoff, beginning, initial prompt, hook, first turn -->
<!-- route: worldEditor.openings -->

An Others opening is the normal kind. Every opening starts as one.

1. Select **Advanced** at the top of the editor.
2. Open the **Openings** tab.
3. In the list, select **This World**, or the location or entity the opening belongs to.
4. Select **Add Opening** at the top of the right pane.
5. Write the opening's text.
6. Choose **Player Action** or **Narration**.
7. Optional: set its weight in the number box.

You can also use the **Openings** tab on a location's or an entity's own panel.

## The Openings tab
<!-- keywords: openings list, owners with openings, nested list, opening count, find an opening, one owner at a time -->

The **Openings** tab lists This World and every location and entity with openings on the left. The right pane shows the openings of the row you select.

| In the list | What it shows |
|---|---|
| **This World** | Always first, even with no openings yet |
| Locations | Each location with openings, nested as on the **Locations** tab |
| Entities | Each entity with openings, in its folders as on the **Entities** tab |
| Dimmed rows | A parent location or folder with no openings of its own. You can't select it. |

Each row shows how many openings it has. The **No Starting Location** icon marks a row whose openings never come up: see [Chances and starting locations](#chances-and-starting-locations).

- To give a location or entity its first opening, select **+**, then **Location** or **Entity**, and pick it. It's listed and selected with one blank opening. A location with locations inside it opens a list of them. To add to the location itself, pick **Add to <name>** at the top of that list.
- The owner's name at the top of the right pane opens its own **Openings** tab.
- After you delete an owner's last opening, its row stays until you select another row.
- Search finds an owner by its name or by the text of its openings. The right pane then shows only the matching openings.
- A row with rows inside it, dimmed or not, has an arrow. Select the arrow to hide or show those rows. **This World** has none.
- **Collapse all groups** sits right of the search. It folds every row that has rows inside it. When all are folded, the same button reads **Expand all groups** and opens them.
- A search opens every row that holds a match. Arrows and **Collapse all groups** then fold the search result. New search text opens every match again. Clearing the search brings back the folds you had before it.
- A folded row keeps its selection and its right pane.
- Folds aren't saved with the world. The list opens with every row expanded.

## How to Add a Self Opening
<!-- keywords: first message, greeting, intro, persona start, play as, player character start, protagonist beginning, main character opener, pov beginning, hero backstory opener, when i am them, own storyline kickoff -->
<!-- route: worldEditorEntity.openings -->

A Self opening starts the game for a player who plays as the entity.

1. Select **Advanced** at the top of the editor.
2. Select the entity. On its **Profile** tab, set **Persona** to **Playable**, **Persona-Only** or **Custom Persona**.
3. Open its **Openings** tab.
4. Select the **+** button (**Add Opening**), then write the text.
5. Select **Self** on the opening.

See [Self Openings](#self-openings) for when a Self opening draws.

## Name an opening
<!-- keywords: code name, opening name, label, unnamed opening, script name, duplicate name -->

Each opening can have a name. Open the card and type in the **Name** box above the text.

- The name is optional. Leave it blank and the card shows the owner and the opening's place, such as **Aki · Opening 2**. Openings on **This World** read **World · Opening 1**. The label follows the card when you drag it to a new place.
- A name is plain text. Spaces at the start and end are removed, and capital letters count.
- No two openings of the same entity, location or world can share a name, Self openings included. If you type a name another one has, the box shows an error and the name isn't saved. Click out of the box to go back to the saved name.
- Different entities, locations and the world can use the same name. Each can have an opening named "ambush".
- The name is for scripts and Conditions, and players never see it.

## Weights and chances
<!-- keywords: odds, probability, frequency, rarity, randomize beginning, percentage, keep as draft, more often -->

| Setting | What it does |
|---|---|
| Weight (the number box) | How often the opening comes up, compared with the others. A missing weight counts as 1. The box takes whole numbers from 0: a decimal rounds, and a negative or blank value becomes 0. |
| Chance (the percentage beside it) | The share of draws this opening gets, calculated from all the weights. You don't set it. |
| Weight 0 | Keeps the opening in the list and never draws it. Use it to keep a draft. |

Drag a row by its handle to change its place in the list. Order doesn't change the chances.

## Start time
<!-- keywords: time of day, start at night, daypart, midnight opening, default time, what time does the story start, clock at start -->

An opening can set the time of day the story starts at. The **Time** picker sits on its own line above the text of an expanded card. A collapsed card shows the time as an icon instead, and shows nothing when the opening uses the world default. The picker offers **World Default**, then **Night**, **Dawn**, **Morning**, **Midday**, **Afternoon** and **Evening**.

**Default Time** sits at the top of the **This World** pane. It sets the start time for every opening with no Time of its own, and for the default opening. It also works when the clock is off.

The game picks the start time in this order. The first one that is set wins:

1. The Time of the opening that was drawn.
2. The world's **Default Time**.
3. The AI reads the time from page one. This step needs **Measured Clock** on.
4. 8 in the morning.

When a time is set, the AI doesn't read it from page one. Page one is written at that time of day. **Regenerate Narration** on page one picks the time again from the new opening.

Each daypart starts at a fixed hour, and the story starts at that hour. Night starts at 8 in the evening.

The game places entities by that hour. An entity whose schedule brings it to the starting location at night is there for a **Night** start, and can greet the player. **Regenerate Narration** on page one places the entities again for the new opening's hour.

## Start weather
<!-- keywords: starting weather, storm opening, rain at start, default weather, opening weather -->

While the world's [Weather](World-Editor-Overview#weather) is on, an expanded card shows a **Weather** picker beside **Time**. It offers **World Default**, **Clear** and the kinds the world allows.

The game picks the start weather in this order. The first one that is set wins:

1. The Weather of the opening that was drawn.
2. The world's **Default Weather**.
3. The weather the AI reads from page one.
4. Clear.

**Regenerate Narration** on page one picks the weather again from the new opening. If you take a kind off the world's allowed list, the [Test Bench](Test-Bench) flags an opening or Default Weather that still names it.

## Collapse the Cards
<!-- keywords: fold, minimize, shrink rows, hide long text, expand all, too much scrolling, compact list -->

Each opening is a card. A collapsed card is one line. It holds the handle, "Opening N", the first line of the text, the switches, the weight, the chance and **Remove opening**.

Every control in the header works while the card is collapsed. You can drag cards and tune weights without scrolling past the text.

| Rule | Effect |
|---|---|
| **Opens collapsed** | A list of three or more openings opens collapsed. A shorter list opens expanded. |
| **New opening** | It opens expanded, so you can write it at once. |
| **Collapse all openings / Expand all openings** | The button above each list of two or more cards sets every card in that list at once. |
| **Not saved** | The open state never goes into your world file. |

## When openings draw
<!-- keywords: turn off all, master toggle, checkbox greyed out, wont check, disable without deleting, checked itself, not being used, no switch -->

A world uses its openings whenever one has text. To stop an opening from drawing, set its weight to `0` or delete it. An empty opening doesn't count. Neither does an Others opening on the Custom Persona or a Persona-Only entity, because it never draws.

A world with no opening that can draw plays the default opening.

The player's setup counts too. The game checks each opening with its own **Time** and **Weather**. It also uses the player's traits, persona and Options.

| The opening belongs to | It can draw when |
|---|---|
| **This World** | Always |
| The starting location | The location's **Enabled** requirements are met |
| An entity (Others opening) | The entity's **Enabled** requirements are met, and it's at the starting location |
| Your persona (Self opening) | Always |
| A **Library Additions** entity | The entity's **Enabled** requirements are met |

So an entity that's on only at night can start the game with a **Night** opening, even in a world that starts in the morning.

The game picks the starting location first, with the world's **Default Time** and **Default Weather**. A location that's off then isn't picked, even if it has a **Night** opening. If every starting location is off, the game still starts at one of them, but that location's openings can't draw.

> 💡 **A world saved with openings switched off now draws them.** Older versions had a switch. This version ignores it and removes it from the file when it loads the world.

## The default opening
<!-- keywords: fallback, none written, generic beginning, built-in start, ai writes first scene, empty pool, what if none -->

The default opening is an Opening Action with a general instruction to write the opening scene. The game uses it at a start where nothing else can come up:

- The world, its locations and its entities have no opening that can draw.
- The pool at that start is empty.

The **Openings** tab shows its text under **This World**. It shows the text only where it can draw:

| World | The default opening shows |
|---|---|
| A world with one start whose pool is empty | Yes |
| A world with several starts, some with an empty pool | Yes, with the names of those starts |
| No start has an empty pool | No |

## Chances and starting locations
<!-- keywords: see all at once, dash instead of percent, badge, never comes up, master list, adds up to 100 -->

A chance is the share of the whole draw at one starting location. A world with several starting locations has no single draw to describe, so an Others opening shows a dash. Self openings keep their chance.

A world with one starting location shows chances as at that start. World, location and entity rows add up to 100% together.

An entity's Others opening counts only if the entity can be at the starting location at that opening's [start time](#start-time). The editor checks each [Routine](World-Editor-Entities#routines) and each of its starts that a game can pick:

- A **Wander** row whose list holds the start's location keeps the entity there. Any other **Wander** row counts each location it can pick.
- A **Patrol** row counts its first stop. An **Away** row counts no location.
- A start with weight 0 doesn't count while another start in its Routine has weight. A **Generic** entity counts every start.
- A start with **Follows the Player** counts as at the starting location.
- **Enabled** and **Requires** don't change anything on this tab.

| The chance shows | Means |
|---|---|
| **A percentage** | The row can come up at the start |
| **0%** | The row has weight 0, or no text |
| **A dash** | The world has several starts, or the row can't come up there, such as when the entity is elsewhere at the opening's start time |

An entity shows a **No Starting Location** badge when none of its Others openings starts while it can be at a starting location. A location that isn't a starting location shows it too. Their openings never come up. The **Custom Persona** entity and a **Persona-Only** entity never show this badge. Their Others openings show a **Never Draws** badge: see [Self Openings](#self-openings).

With no location marked **Starting Location**, every location counts as one. In a world with no locations, only the world's own openings draw. Other entity groups with Others openings show the **No Starting Location** badge, unless those openings show **Never Draws**.

## Location Openings
<!-- keywords: start per place, room specific intro, area greeting, different per spawn, place based beginning, parent not inherited -->
<!-- route: worldEditorLocation.openings -->

A location has its own **Openings** tab, its last tab. The rows work the same as the world's openings.

| Rule | Effect |
|---|---|
| **Exact start** | The openings join the draw only when the game starts at this location. A child location never draws its parent's openings. |
| **With Self openings** | Location openings stay out of the draw while a persona with Self openings is played. |

## Regenerate on page one
<!-- keywords: reroll, different start, another beginning, retry first page, cycle greetings, same page again -->

**Regenerate Narration** on page one draws again. The game picks an opening it hasn't shown yet in this session. When every opening has been shown, the draw starts over.

The draw uses the same list as the first one, whatever page one changed. The traits, stats, items, text and starting log lines then match the new opening. Lines you added to the log before your first action stay.

> [!NOTE]
> A save from an older version keeps its traits, items, places and log. Its list comes from the game as it is now.

- An Opening Narration replaces page one. When the draw comes back with the same page, it stays.
- An Opening Action clears page one and fills the input box again, with your own edit when the same opening comes back. Send it to start the game.

To check the draw before you play, use the **Opening** tab of the [Test Bench](Test-Bench#how-to-preview-the-opening).

## Chips, search and older worlds
<!-- keywords: variables in intro, my name in intro, legacy world, ai asks what next, ai offers options, pre-filled action, random details per run -->

- **[Placeholder](World-Editor-Placeholders) chips work in openings.** A Wildcard rolls per playthrough, so the same opening can read differently each time. An **Entity Name** chip in an entity's opening names that entity.
- **The Persona Name chip works in openings.** Type `{` and pick **Persona Name**. Page one then says the [persona](Persona-Authoring#the-persona-name-chip)'s name, or "you" when the player has none. A page one that is already written keeps its text when the player changes persona.
- **Search and replace reaches every opening**, on the world, each location and each entity.
- **A world saved with one pre-filled opening** loads with it as an Opening Action. The old on and off setting is dropped, so the opening draws.
- **A world saved before openings existed** has none, so the world plays the default opening. Nothing is stored and nothing is lost.

> ⚠️ **An Opening Action is sent as written.** Nothing is added to it. The default opening tells the AI not to ask the player what to do next. Keep a line like that in your own Opening Actions, or the AI may open by offering options.

## Entity Openings
<!-- keywords: npc greeting, character speaks first, npc first message, greeting never shows, card greetings, npc intro rules, added from library -->
<!-- route: worldEditorEntity.openings -->

**Advanced mode only** in the World Editor. The library entity editor always shows it. The **Openings** tab is the last tab. It gives an entity its own openings, so it can start the scene in its own voice. The rows work the same as the world's openings above.

| Rule | Effect |
|---|---|
| **Starting location** | The entity's Others openings join the draw only when it is at the player's starting location. Those of the **Custom Persona** entity and a **Persona-Only** entity never join. |
| **Library entity picked at Enter World** | When the player adds a library entity that has openings, the game draws from that entity's openings only. They never draw when the world, its locations and its entities have no openings. That world plays the default opening. |
| **Entity card** | The openings, their **Others** or **Self** switch and their weights travel with the entity in its [card file](Library#how-to-export-an-entity-or-a-dictionary) and in a published listing. |
| **Played entity** | When the player plays this entity as their [persona](Persona-Authoring#how-to-make-an-entity-playable), its **Others** openings leave the draw for that game. Its **Self** openings take over. See below. |

## Self Openings
<!-- keywords: which start wins, priority order, protagonist intro, start per hero, playing as them, replaces normal pool, switch missing -->

An opening has a second switch, **Others** or **Self**.

| Switch | Meaning |
|---|---|
| **Others** | The entity greets the player. This is the default, and every older opening reads as Others. |
| **Self** | A start written for playing as this entity. It draws only while the player plays it. |

The switch shows on world entities set to **Playable**, **Persona-Only** or **Custom Persona**, and on library entities set to **Playable**. It never shows on the world's or a location's openings. A flip keeps the text, the Opens As choice and the weight.

### Who draws a Self opening

The game looks for Self openings in this order. The first source that has one wins, and the draw uses only those openings.

| Order | Source | When |
|---|---|---|
| 1 | The played persona's Self openings | The player plays a world entity or a library persona that has Self openings |
| 2 | The **Custom Persona** entity's Self openings | The player picks **None**, or a library persona with no Self openings |
| 3 | The normal pool | No Self openings found. Library Additions, then the world, locations and present entities. |

- **Self openings replace the whole pool.** A player never gets another persona's start.
- **They draw by weight among themselves.** The chance on a Self row is its share of that persona's Self openings. It shows under every filter value.
- **Regenerate draws again from the same Self openings.**
- **Self beats Library Additions.** Who the player plays decides the start before who they brought along.
- **A library persona's Self openings work in any world.** They come with the persona.
- **Self openings draw whenever the played entity has one.**
- **A world persona with no Self openings starts on the normal pool.** Its Others openings still stay out.
- **A library persona with no Self openings uses the Custom Persona's Self openings.** With none there, it starts on the normal pool.
- **A Persona-Only entity's Self openings draw when the player picks it.**
- **The Others openings of the Custom Persona entity and a Persona-Only entity never draw.** Each one shows a **Never Draws** badge and a dash for its chance. Select **Self** on one to draw it.
- **Setting it back to Cast keeps the text.** An entity set back to **Cast** keeps its Self openings in the file. The editor hides them until you set it to a persona choice again.

On the **Openings** tab, Self openings stay with their owner and carry a **Self** badge.

> 💡 **Write a start for each persona.** Set each persona to **Playable**, add an opening, and select **Self** on it. A player who picks that persona then starts on it.
