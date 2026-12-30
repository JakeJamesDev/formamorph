# 🎮 How to Play
<!-- keywords: basics, tutorial, beginner, gameplay loop, controls, what do i do, rules -->

You play by writing what you do. The AI narrator writes what happens next. The story moves one turn at a time.

> New to a world? [Starting a Game](Starting-a-Game) covers everything before page one.

## How to Take an Action
<!-- keywords: play, type, write, do something, move, respond, reply, input, send, enter, talk, say, message box, text field, submit, stop generating, cancel response, interrupt, new line, chat with npc, command -->
<!-- route: gameViewer#action-box -->

1. Select the action box under the story. Its placeholder reads *Type your action. Text in [square brackets] directs the story as the author.*
2. Write what you do, in the first person: *I ask her where the road leads.*
3. Press **Enter**, or select the **Send** button. **Shift+Enter** starts a new line.

While the AI writes, the **Send** button turns red and becomes **Stop generating**. Select it to stop the turn.

> 💡 Success isn't guaranteed. The narrator decides how your attempt goes, and your stats shape it.

## How to Check Your Formamorph AI Allowance
<!-- keywords: ring, circle, allowance, usage, how much left, turns left, percent used, weekly, reset, breakdown, where did it go, formamorph ai, ran out -->
<!-- route: gameViewer#action-box -->

When any prompt uses **Formamorph AI**, a ring sits beside **Send**. It fills as you use this week's allowance, and it turns amber and then red as the allowance runs low. The ring updates when a turn ends.

Select the ring to see the percent used, about how many turns are left, when the allowance resets, and where this week's use went. Select **?** at the top of that popup to read how the allowance works.

If Formamorph AI can't serve you right now, the ring stays empty. Select it to see why and what to do.

## How to Make Your Formamorph AI Allowance Last
<!-- keywords: use less, save allowance, last longer, running out fast, using a lot, why so much, usage going up, turns cost more, expensive, big world, long story, cheaper, reduce usage, stretch, fewer turns left -->
<!-- route: gameViewer#action-box -->

Each turn sends your world and the story so far to the AI. Two things decide how much a turn uses:

| What | How It Changes |
|---|---|
| 🌍 **Your world** | A large world, with many entities, locations and dictionary entries, uses more on every turn, from the first turn on. |
| 📜 **Your story** | The story so far grows with each turn, so a long save uses more per turn than a new one. |

**About how many turns are left** follows your recent turns. It drops as a story grows or when you start a larger world, even if you play the same way.

### Keep Memory Summaries On

**Memory Summaries** is on by default. It sends the last few turns word for word and older turns as short memories, so a long story grows slowly. See [Story Memory](Memory).

With it off, every older turn goes word for word. Each turn then uses more than the one before, until the story fills the AI's context. From then on, every turn uses that full amount.

The memories cost a little each turn. On a short story that is more than they save. Past the first 20 or so turns, they save more than they cost, and the gap keeps growing.

### Ways to Use Less

- **Turn choices off.** Choices are their own request each turn. See [How to Turn Choices Off](#how-to-turn-choices-off).
- **Check where your use goes.** Select the ring beside **Send**. The popup shows what share of this week's allowance each kind of request used.

## How to Use a Choice
<!-- keywords: options, suggestions, pick, select, buttons, ready-made, click, combine, suggested actions, multiple choice, quick replies, prewritten, ctrl click, append, long press, tap answer -->
<!-- route: gameViewer#action-box -->

1. Read the choices under the story. Each one is a ready-made action.
2. Select a choice. Its text replaces what is in the action box.
3. Edit the text if you like, then send it.

To add a choice to what you already typed, **Ctrl+click** it (**Cmd+click** on Mac). On a touch screen, press and hold it. The choice joins the box as a new sentence, so you can stack two choices.

## How to Continue the Story
<!-- keywords: keep going, go on, next, more, proceed, advance, wait, skip turn, do nothing, pass, idle, empty message, nudge, let it play out, auto advance, without acting -->
<!-- route: gameViewer#action-box -->

1. Select **[Continue the Story]** under the choices. It shows once page one is on screen and the AI is done.
2. Send the action.

The text is in brackets, so the narrator reads it as a push to keep going, not as something you do. **Settings** → **Output** → **Choices** → **Continue the Story** sets when it shows. See [Choices](Settings#choices).

## How to Turn Choices Off
<!-- keywords: disable, hide, remove, options, suggestions, buttons, stop suggesting, free text only, no multiple choice, get rid of, write everything myself, re-enable, fewer requests -->
<!-- route: settings.output#choices -->

1. Select the **?** button beside the action box. The **How to Play** dialog opens.
2. Open the **Choices** tab.
3. Clear the **Choices** checkbox.

The same checkbox is in **Settings** → **Output** → **Turn Extras**. With choices off, you write every action yourself.

## How to Direct the Story
<!-- keywords: brackets, ooc, out of character, author, control, steer, force, outcome, tell the ai, square brackets, god mode, meta command, guarantee success, time skip, set tone, override, system note, make npc do, instruct narrator, plot -->
<!-- route: gameViewer#action-box -->

1. In the action box, write your action as usual.
2. Add what should happen in square brackets: *I climb on behind her. [She agrees, and they ride off.]*
3. Send the action.

The AI reads text in brackets as direction from the author, not as something you do. Use it to decide an outcome, skip ahead, or keep a tone. The narration doesn't quote the bracketed text, and the story's memory leaves it out.

> 💡 Brackets direct one turn. For a fact the AI should keep in mind every turn, use the [Notes](#notes) tab.

## How to Attach Images to an Action
<!-- keywords: picture, photo, screenshot, upload, paste, drop, vision, send, add, multimodal, show the ai, clipboard, paperclip, jpg png, how many allowed, model is blind, reference art -->

1. Open **Settings** → **Output**.
2. In the **Attachments** section, select the **Image Attachments** checkbox.
3. In the game, select the **Attach images** button beside the action box. You can also paste an image, or drop image files on the action box.
4. Write your action and send it.

Each action takes up to 4 images. They go with that turn only. Select a thumbnail to view it, or its **Remove image** button to take it off.

> ⚠️ Your model must read images. A text-only model returns an error. The game shrinks an image over 1568 px on its long side before it sends it.

The attach button shows after the game starts, not on the opening turn.

## How to Regenerate a Turn
<!-- keywords: redo, retry, reroll, try again, different answer, last, swipe, did not like, regen, new response, another version, bad output, refresh, alternate, new options, do over -->
<!-- route: gameViewer -->

1. Find the latest turn's action row, under its narration.
2. Select **Regenerate Narration**.

The game goes back to the state before the turn and sends the same action again, with the same images. On page one, it draws another opening. See [Regenerating Page One](Entities#regenerating-page-one).

To re-roll only the choices, select **Regenerate Choices** beside them.

## How to Edit Narration
<!-- keywords: change, fix, rewrite, correct, ai text, response, reply, typo, modify story text, alter output, retcon, amend, wrong detail, what ai wrote, bot message, manually adjust -->
<!-- route: editText -->

1. On a turn's action row, select **Edit**.
2. Change the text in the **Edit Text** dialog. **Edit full screen** gives the editor the whole window.
3. Select **Save**.

Saving rewrites the turn's narration. The game reads the edited text again to find who is in the turn, and that page's **Entities** tab updates to match. A new name you write in becomes an entity.

Saving also clears that turn's memory and diary entries, and your own edit to that memory. The story then writes them again from your version.

## How to Edit Your Action
<!-- keywords: change, fix, typo, rewrite, my message, input, correct, what i typed, my post, sent by mistake, amend, own line, user turn, remove picture, after sending -->
<!-- route: gameViewer -->

1. Right-click your action line, or press and hold it on a touch screen.
2. Select **Edit**.
3. Change the text, or remove an attached image.
4. Select **Save**.

Only the action text and its images change. The narration stays as it is.

## How to Rewind to an Earlier Turn
<!-- keywords: undo, go back, rollback, roll back, revert, previous, delete, restore, reset, take back, backtrack, erase turns, remove last messages, start over from, branch, mistake, time travel, wipe later -->
<!-- route: gameViewer -->

1. Go back to the turn you want to keep. In Pages, use the page buttons. In Chat, scroll up.
2. On that turn's action row, select **Rewind to Here**. The latest turn has no **Rewind to Here**, so go back at least one turn.
3. Select **Confirm** in the **Rewind to Here?** dialog.

The action you sent after that turn goes back in the action box, with its images. It replaces the text and images already there, so you can change it and send it again.

> ⚠️ You can't undo a rewind. It removes every later turn, with its stats, its location, the entities the story invented in it, and its scene images. Your notes go back to that turn's notes.

Say you rewind to turn 10. Turns 1 to 10 stay, and turn 11 onward is removed with its narration, choices, memories, diary entries and images.

These go back to how they were at the end of turn 10:

| Goes back | Details |
|---|---|
| 📊 Stats and traits | Yours, the world's and each entity's |
| 🎛️ World Options | Every value, whether you or a script changed it |
| 🎒 Items | What you and other entities carry and wear, with money, effects and Bodies |
| 📍 The scene | Your location, where each entity is, who follows you, the time and the weather |
| 📜 Script changes | Anything a world's script changed after turn 10, such as a stat, an image or a dictionary entry |

These stay as they are now:

| Stays | Details |
|---|---|
| ✏️ Your edits to turns 1 to 10 | Narration, your actions, and values you set with **Edit Stats** |
| 🧠 Your memory changes | Memories you wrote, and your edits, pins and deletions on memories from turns 1 to 10 |
| 🧝 Who you play | Your persona and your Avatar's look |
| 👥 Entities the story invented in turns 1 to 10 | They keep the descriptions you edited. One you deleted doesn't come back |
| 🎲 Random details | What the game picked at random for this world, such as a hair color. Authors set these up with [placeholders](World-Editor-Placeholders) |
| 📜 A script's changes to memories from turns 1 to 10 | A memory it pinned, forgot, edited or removed. Its [named memories](Scripts-Reference#named-memories) go back instead |

A rewind also clears the actions waiting under **Since Last Turn**.

## How to Read Earlier Turns
<!-- keywords: history, scroll back, previous pages, past, log, look back, page number, reread, old messages, what happened before, review, backlog, first turn, browse story -->
<!-- route: gameViewer#pager -->

1. In Pages, select **Previous**, or a page number under the story.
2. To jump far back, select the current page number, type a page in the box, and select **Go**.
3. Select **Next** or the last page to come back to the live turn.

An earlier page is read-only. The side panel shows a banner, *Viewing turn n of total — history*, and the turn's notes, stats and location. In Chat, scroll up. **Jump to Latest** takes you back down.

## How to Change Location
<!-- keywords: travel, move, go somewhere, map, place, teleport, walk, leave, fast travel, navigate, room, area, zone, relocate, wrong scene, visit -->
<!-- route: location -->

1. In the right panel, open the **Location** tab.
2. Select a place on the small map, or a name under **Connected Locations**.

To choose from every place, select **Current Location**. The **Change Location** dialog opens. Select a place on its **List** tab, or a box on its **Map** tab.

You move at once. Travel costs no turn and writes no narration. A place with a lock 🔒 is locked: the line under it says why, and you can't travel there yet. After you travel from the small map or the list, both stay where they are until the narrator answers your next action. Select **Recenter Map**, beside **Current Location**, to move them to your place sooner. To see places outside the small map, drag it with the mouse, or drag it with two fingers on a touch screen. One finger still scrolls the tab. Dragging never travels, and **Recenter Map** brings the map back to your place. The narrator can also suggest a move: select **Go** in the *Move to …?* bar, or **Dismiss**.

## How to Export the Story
<!-- keywords: save as text, download, txt, markdown, copy, transcript, share, print, log, novel, archive, read later, ebook, document, pdf, keep the text, post online -->
<!-- route: export#story-format -->

1. Select the **More narration options** button at the top right of the story.
2. Select **Export Story**.
3. Select **Plain text (.txt)** or **Markdown (.md)**.

The file holds every turn's narration. Markdown keeps the formatting; plain text doesn't. To keep your progress, use **Save Game** at the top right instead.

## How to See What the AI Read
<!-- keywords: context, prompt, debug, inspector, raw, request, sent, tokens, log, behind the scenes, payload, full input, troubleshoot, what model saw, why did it, under the hood, api call -->
<!-- route: aiContext -->

1. Select **More Actions** (`...`) at the top right, then **AI Context**.
2. Use the turn pager to pick a turn.
3. Open a request to read its **Raw Input** and **Raw Output**.

See [The AI Context Inspector](#the-ai-context-inspector) for the search and the highlights.

## How to Read a Turn Aloud
<!-- keywords: tts, text to speech, voice, speak, audio, narrator voice, listen, kokoro, sound, narrate, spoken, hear, audiobook, out loud, voice acting, webgpu, playback speed, blind, voice download size, stuck downloading -->
<!-- route: tts -->

1. On the latest turn's action row, select **Text to Speech**. The **Text to Speech** dialog opens.
2. Select **Load Model**. The first time, it downloads the voice model, which is 310 MB. The model runs in your browser and needs WebGPU.
3. Pick a voice under **Voice Selection**, and set the **Speed**.
4. Select **Start**.

- **Stream Narration Audio** starts to speak each sentence as it arrives.
- **Highlight While Speaking** marks the sentence you hear.
- **Unload Model** frees the memory the model uses. The files stay on your device.
- If you close the dialog during the download, the download continues. **Settings** › **Data** › [**Downloads**](Settings#downloads) shows its progress.
- You can also download the model there before you play. To free the space again, see [How to Delete a Download](Settings#how-to-delete-a-download).
- After the model loads, **Regenerate Audio** is under the turn's **More** button.

## How to Report an Error
<!-- keywords: bug, crash, problem, failed, copy, details, send feedback, broken, something went wrong, issue, not working, glitch, support, tell developers, stack trace, contact -->
<!-- route: errorDetails -->

1. On an error message, select **View Details →**. The **Error Details** dialog opens.
2. Select **Copy** to copy the full details, or **Report Bug** to send them.
3. If you aren't logged in, log in first.
4. Check the pre-filled **Send Feedback** form, then select **Send Report**.

**Report Bug** shows only when community features are on. It doesn't show when your own AI server, NovelAI or an OpenAI-compatible image server refuses your **API Token** or limits your requests.

---

## The Game Screen
<!-- keywords: interface, hud, ui overview, hide panels, distraction free, mute music, status line, where is everything, immersive -->
<!-- route: gameViewer -->

| Area | What it holds |
|---|---|
| The story | The narration, the choices and the action box. While the AI works, a status strip over the bottom of the narration names the running request, such as *Generating Narration…*. A small animated icon for that request shows beside it. |
| The left panel | The **Entities**, **Notes**, **Memory** and **Logs** tabs. The entity view shows the selected entity's Avatar, 3D model or image. See [In the Game](Avatars#in-the-game). |
| The right panel | Your persona, the in-game date and time, and the **Stats**, **Traits**, **Inventory**, **Location** and **World Options** tabs |
| Top of the left panel | **Exit to Main Menu**, the music button and the entity view's toggle |
| Top right | **Save Game**, **Load Game**, **Settings** and **More Actions** (`...`). A round download button shows left of them while something downloads. See [How to Follow a Download](Settings#how-to-follow-a-download). |
| Bottom left | **Hide UI**, which hides the panels so only the story shows |

On mobile, three tabs at the top switch between **Story** (the left panel), **Game** (the story) and **Status** (the right panel). The **Story** tab also has a **View** tab that holds the entity view. The top-right buttons and **Exit to Main Menu** move into **More Actions** (`...`). **Hide UI** and the music button don't show.

## Turn Actions
<!-- keywords: buttons under text, more menu, copy to clipboard, message options, toolbar, icons below, three dots, long press -->

Each turn has an action row under its narration. Some actions sit under its **More** button. Right-click the turn, or press and hold it on a touch screen, for the full list.

| Action | Shows on |
|---|---|
| **Regenerate Narration** | The latest turn |
| **Regenerate Stats** | The latest turn, under **More**, when stat updates are on |
| **Generate Scene Image** | Under **More**, when [image generation](Image-Generation#how-to-make-an-image-of-one-turn) is on and the turn has no image |
| **Write Scene Tags** | Under **More**, when image generation is on |
| **Edit** | Every turn |
| **Text to Speech** | The latest turn |
| **Copy Text** | Every turn |
| **Regenerate Audio** | Under **More**, after you load the **Text to Speech** model |
| **Rewind to Here** | Earlier turns only |

No actions show while the AI writes a turn.

## The Side Panel Tabs
<!-- keywords: author note, inventory, reminder for ai, event history, edit my stats, cheat stats, toggle trait, always tell ai, sidebar, standing facts -->
<!-- route: gameViewer -->

| Tab | What it is |
|---|---|
| **Entities** | Every entity at your location, with those in the scene first. A stranger shows under the name you know. When you move, only your followers stay in the scene. See [Entities That Move](Entities#entities-that-move). |
| **Notes** | Your standing notes for the AI. See [Notes](#notes). |
| **Memory** | What the story remembers. See [Story Memory](Memory#the-memory-tab). |
| **Logs** | A record of what changed. See [Logs](#logs). |

When a tab strip has no room for every label, only the selected tab keeps its label. With less room, the tabs show icons only. Hover an icon to read its name.

### Notes

The **Notes** tab is one free-text box. Its text goes to the AI with every action. Standing facts belong here: who you pretend to be, what you carry, the goal you work toward.

Notes are part of your save, and each turn keeps its own copy. An earlier page shows that turn's notes, and **Rewind to Here** restores them.

> [!NOTE]
> The narration prompt reads your notes through a placeholder. If a custom prompt leaves it out, the tab warns that the prompt doesn't include it.

### Logs

The **Logs** tab lists what the game changed. That includes your starting traits and location, traits that switched on or off, moves, rewinds and saves. The tab label counts the entries, such as **Logs (12)**.

- A story event starts with the in-game time, such as *[Day 1, 08:00]*.
- An app event, such as a save or a failed load, shows in italic with no time.
- A repeated entry shows its count, such as *(3)*.

### The Right Panel

| Part | What it does |
|---|---|
| Language box | Sets the language or style the AI writes in, the same as **AI Language** in **Settings** |
| Persona row | Shows who you play. **Change** opens **Change Persona**. See [Change It in Game](Personas#change-it-in-game). |
| **Stats** | The global stats under **Global**, and your persona's stats under its name. **Edit Stats** lets you drag them; **Regenerate Stats** asks the AI again. A picker shows the stats of one entity in the scene. A stat that changes the Avatar shows an Avatar icon; hover it to see which sliders or colors. Shows only when the world has stats you can see. |
| **Traits** | Your active traits. A **Global** section holds the global traits you picked. Your persona's section is marked **You**. Entities in the scene follow. Filter them, or switch one on or off. A trait that changes the Avatar shows an Avatar icon; hover it to see which sliders or colors. |
| **Effects** | The Effects you're under, each with its time left or **Until Removed**, its description, and ×2 or more when it stacks. Expand one to see what it changes. A picker shows the Effects of one entity in the scene. Shows only when the world has Effects. |
| **Skills** | The Skills you hold, each with its description, cost, cooldown time left, and why it can't be used. A picker shows the Skills of one entity in the scene. Shows only when the world has Skills. |
| **Inventory** | What you wear and what you carry. See [How to Use Your Inventory](#how-to-use-your-inventory). Shows only when the world has items or money. |
| **Location** | Where you are, a small map of it and the places it connects to, those places as a list, and its description. Select a place on the map or the list to travel there. Selecting a place on the list moves the map to your new place and leaves the list as it is until the narrator answers. Drag the map with any mouse button, or with two fingers, to pan it. **Recenter Map** centers the map and the list on your place. A world with one location shows no map. On an earlier page the map shows that turn's place, dimmed. |
| **World Options** | The World Options you can change during play. Shows only when the world has any. See [How to Change a World Option](#how-to-change-a-world-option). |

## How to Change a World Option
<!-- keywords: world option, change during play, reply length, setting, switch, slider -->
<!-- route: gameViewer.options -->

Some worlds let you change a World Option after the game starts.

1. In the right panel, open the **World Options** tab. On mobile, open **Status** first.
2. Pick a value, switch an Option, or drag its slider.

The change applies at once, and your next turn reads it. The controls stay off while a turn runs and while you read an earlier turn. An earlier turn keeps the text it was written under.

The change shows under **Since Last Turn** with **Only You**, so the AI isn't told about it. Select **Undo** to restore the old value.

## How to Use Your Inventory
<!-- keywords: items, equipment, gear, equip, wear, wield, unequip, take off, drop, give, hand over, pick up, take item, loot, bag, pack, backpack, slot, bound item, quest item, charges, use, drink, potion, consume, buff, timed effects, time left -->
<!-- route: gameViewer.inventory -->

1. In the right panel, open the **Inventory** tab. On mobile, open **Status** first.
2. **Equipped** draws a figure with an icon for each item you wear. A list beside it names each item and its slots. A figure wider than tall sits above the list instead. **Carried** lists the rest below. A second card, named for your location, lists the items lying there.
3. Select an item's row to see its image and description. Select the item's box on the figure to see its full name and buttons, then select the name to see its image and description. Hover over a filled box to see the item's name. Hover over or select an empty box to see its slot's name.
4. Use the buttons on an item's row:

| Button | What it does |
|---|---|
| **Use** | Uses the item once and starts its effects. Off when no uses are left. |
| **Equip** | Wears the item. When it fits more than one slot, you pick the slot. A full slot takes off the item you equipped there first. An item that takes two slots fills both. From a stack, you equip one. To change hands, unequip it and equip it again. |
| **Unequip** | Takes the item off. You keep it. |
| **Drop** | Leaves the item here, at your location. |
| **Give** | Hands the item to an entity in the scene. |
| **Pick Up** | Takes an item lying at your location into your inventory. |

The buttons are icons. Their tooltips name the item, such as *Use Healing Potion*.

Changes apply at once, and the next turn's narration sees them.

- **Money** lists how much you have of each kind of money in the world, such as *1 Gold, 5 Copper*. Hidden and unidentified items don't count.
- An item's running effects show on the **Effects** tab, not here. The world sets what a second dose of an Effect does: restart its time, add to it, or stack a copy. A stacked Effect shows once, with its copy count and soonest end.
- An entity's popup lists its Effects the same way. A world can keep some Effects hidden.
- When an item, an Effect or a script changes a stat, a short bubble over that stat names what did it: *Healing Tonic +12 Health*. It fades after a few seconds.
- An item with uses shows how many are left under its name.
- An item can show a State word beside its name, such as *lit* or *sealed*. Copies with different States don't stack.
- An unidentified item shows only its unidentified name and description until the story reveals what it is.
- Each item shows an icon on its row, on the figure and in its popup. The icon comes from the item's name, or from its slot when the name doesn't suggest one. A world's author can show the item's image instead, or nothing.
- An item that takes two slots shows in both boxes. When a slot holds several items, the rest move up after you take one off.
- The location card shows items you can see. An item you haven't found yet stays out of the panel until the story reveals it.
- On a stack, **Drop**, **Give** and **Pick Up** ask how many. Type a number or select **All**.

> [!NOTE]
> The buttons are off while a turn runs and on an earlier page. A lock marks a **Bound** item: you can't drop it or give it away, but you can pick it up, and the story can still take it.

### When the story changes your items
<!-- keywords: pick up, picked up, found an item, item appeared, item vanished, stolen, story took my item, inventory pass, new item -->

After each turn's narration, the **Inventory Updates** prompt reads what happened and updates the inventory. Pick up a key in the story and it lands in **Carried**. Hand a knife over and it leaves. Drink a potion and it's used up, with its effects. Search a room and a hidden item can show up on the location card.

- An item the world doesn't define gets a plain entry with no effects. You can still **Use** it.
- 🧤 A new item you can wear or wield usually gets a slot, in worlds where characters have slots. Find some gloves in the story, and you can **Equip** them once they have one.
- The item's own effects come from the item, so the stat changes never count a potion twice.
- 💰 Paying works the same way. Pay a bribe or collect a bounty in the story, and your money changes once the turn ends. You hand over your smallest items first and get change back.
- 🛒 To buy or sell, type it: "I buy the sword" or "I sell the ring to the blacksmith". The item and the money move together once the turn ends. If the story settles on a price, that price counts. If not, the item goes at its full worth.
- 🚫 If you can't afford a payment or a purchase, your money stays as it was, even when the story says you paid. You don't get the item either.
- 🎒 You can only sell what you hold.
- Worlds with no items and no money skip this step.

### When the story uses a Skill
<!-- keywords: use a skill, cast a spell, cast heal, companion heals me, skill missed, couldn't use skill, skill cost, cooldown started -->

Type that you use a Skill, such as "I cast Heal on Mara". Other entities can use their own too. The **Skill Updates** prompt finds each use after the narration. Then its cost is paid, its cooldown starts, and a hit makes its changes.

- 📜 The [**Logs**](#logs) tab shows who used what, on whom, and what changed.
- 🎯 A miss still costs and still starts the cooldown.
- 🚫 A Skill that can't be used changes nothing, even when the story says it worked. The log says why.
- One entity can use the same Skill once per turn.

### Use a Skill from the Skills tab
<!-- keywords: use button, cancel a skill, pick a target, skill waits, waits for send, queue a skill, skills tab in play -->

1. In play, open the **Skills** tab and select **Use** next to one of your Skills.
2. If the Skill reaches one entity, pick it. You can pick yourself.
3. The Skill waits, and **Use** becomes **Cancel**. **Since Last Turn**, above the action box, lists it too.
4. Send your action. The Skill pays its cost and makes its changes, then the AI writes what happened.

- 🎯 You see a hit or a miss only after you send.
- 💧 The cost of a waiting Skill counts at once, so you can't spend the same points twice.
- 🚫 If you can't use the Skill anymore when you send, it costs nothing. The **Logs** tab says why.
- 🔁 Regenerating the turn makes the Skill wait again, with the same outcome if nothing else changed. On page one, it clears your waiting Skills.

## The Entity Dialog
<!-- keywords: npc profile, character sheet, portrait, bio, unknown name, who is this, click a name, cast details -->
<!-- route: entity -->

Select a name in the **Entities** tab, then select it again to open the dialog. The first select shows that entity's Avatar, 3D model or image in the entity view. If the entity is under **In Scene**, the **Stats**, **Traits** and **Inventory** tabs show it too. On mobile, one select does both.

The dialog shows the entity's image or 3D model, its player-facing description, and its sound. An entity the story invented also has **Edit** and **Regenerate** for its description. **Regenerate** shows a **New Description** to **Keep** or **Discard**. It reads the turn that introduced the entity and what the story showed of it later. With the on-device model from [Memory Priority](Memory#memory-settings) already downloaded, it picks the memories closest to the entity's description. Without the model, it uses the entity's diary, its newest memories or its newest turns.

An **Equipped** list shows what the entity wears, when you can see it. What the entity carries stays private.

## The Item Dialog
<!-- keywords: item details, item picture, item image, item description, what does this item do, look at item, edit item, change item description, change item slot, can't equip item -->
<!-- route: item -->

Select an item's row in the **Inventory** tab, or an item in an entity's **Equipped** list, to open its popup. The popup shows the item's image and description, with its State, count and uses left beside its name. An unidentified item shows only its unidentified name and description.

An item the story invented also has **Edit** in its popup. The world's own items don't.

- **Description** is the text you and the AI read for the item. Clear it, and the AI can write a new one.
- **Slot** is where you equip the item. Pick **None** for an item no one wears. You can't change the slot while anyone has a copy equipped.

The edit changes every copy of the item. It shows under **Since Last Turn** with **Only You**. Select **Undo** to take it back.

After **Undo**, the popup shows **Redo** until you edit the item again, finish a turn, switch persona, load, rewind or regenerate. You can't redo a slot change while anyone has a copy equipped.

**Edit** and **Redo** are off while a turn runs and on an earlier page.

## Credits
<!-- keywords: credits, who made the game, who made the icons, icon credits, game icons, icon license, item icon artists, llama.cpp, supporters, supporters list, patreon supporters, text corrections, translators, correction credits, licenses, license text, third-party notices, open source licenses -->
<!-- route: credits -->

Select **Credits** at the bottom of the Main Menu to see who made Formamorph. It names Jake James, FieryLionite, the artists of the item icons with their license, and, on desktop, llama.cpp. On mobile, it's in the **⋯** menu.

If you've accepted the [adult content warning](Community-Creations#the-adult-content-warning), the **Supporters** tab lists the people who support the game on Patreon. Select a name to open that profile. The tab needs a connection.

The **Text Corrections** tab lists, by language, the people who [corrected Formamorph's text](Feedback#correct-formamorphs-text) and chose to show their name. It shows once someone has, under the same warning, and needs a connection.

The **Licenses** tab lists the license text of everything the game ships with. Each entry is collapsed; select one to read it. Type in **Filter by Name** to find a package. The tab works offline.

## The Stranger Dialog
<!-- keywords: stranger, hooded figure, unknown person, who is this, not met, alias -->
<!-- route: stranger -->

A stranger is an entity you haven't met yet. It shows in the **Entities** tab under the name you know, such as "a hooded figure".

Select it to open the stranger dialog. The dialog shows that name, the image, and a short description when the world has one.

You meet a stranger when the story says its real name. After that, the full entity dialog opens instead.

## The Change Location Dialog
<!-- keywords: world map, zoom, pan, places tree, sub areas, pin marker, minimap, overview of places -->
<!-- route: location -->

| Tab | What it shows |
|---|---|
| **List** | Every location as a tree, with sublocations indented. Expand or collapse a parent. Your location is highlighted. |
| **Map** | The author's map, read-only. A pin marks your location. Drag to pan, and pinch to zoom. |

A count on a Map box shows the entities there. In your location and the places next to it, an entity you haven't met shows under the name you've heard for it. Everywhere else it shows as an unknown, marked **?**. An entity you've heard no name for is an unknown everywhere. The count's tooltip lists the names, then the unknowns.

The dialog opens on the tab you used last.

## Game Actions
<!-- keywords: pause menu, game menu, quit, leave, hamburger, three dots, more actions, back arrow, back to title, options, exit without saving, suggestion -->

| Action | What it does | Where it is |
|---|---|---|
| **Save Game** | Saves your progress under a name | Top right |
| **Load Game** | Opens a saved game | Top right |
| **Settings** | Opens **Settings** | Top right |
| **Downloads** | Opens the list of downloads in **Settings**. Shows on mobile while something downloads, or after a download fails. | **More Actions** |
| **Edit World** | Opens the World Editor on this world | **More Actions** (`...`), top right |
| **AI Context** | Opens the AI Context inspector | **More Actions** |
| **Send Feedback** | Sends a bug report or a suggestion. Shows when you are logged in to Community Creations. | **More Actions** |
| **Exit to Main Menu** | Leaves the game, after it asks. Unsaved progress is lost. | The back arrow on the left panel's top row |
| **Exit Full Screen** | Leaves full screen. Windows desktop app only. **F11** also enters and leaves it. | **More Actions**, while in full screen |

On mobile, every action is in **More Actions**, in the tab row at the top.

## Narration Layout
<!-- keywords: difference between, paginated, continuous, scrolling feed, what each shows, jump to newest, dashed bubbles -->
<!-- route: gameViewerLayout.pages -->

| Layout | How the story reads |
|---|---|
| **Pages** *(default)* | One turn per page. Your action shows above its narration. The page buttons read back. |
| **Chat** | Every turn in one list that you scroll. Your actions show on the right, and the choices show as dashed bubbles. **Jump to Latest** takes you to the newest turn. |

Both layouts have the same turn actions and the same choices.

The layout, the quote color and the narration font are in **Settings** → **Display**. See [How to Change the Narration Layout](Settings#how-to-change-the-narration-layout).

## The AI Context Inspector
<!-- keywords: which lore triggered, raw reasoning, tool calls, export log json, find in prompt, debug window, request list, legend -->
<!-- route: aiContext -->

The inspector shows exactly what the game sent to the AI each turn, and what came back. Use it to learn why the story did something.

| Control | What it does |
|---|---|
| Search box | Finds terms in the turn. A counter shows the match you are on, such as *2 of 5*. **Enter** or **Next match** goes to the next match, **Shift+Enter** or **Previous match** to the previous one. |
| **Dictionary** / **Hydrations** | Picks what the text highlights. **Dictionary** marks the dictionary entries. Select a legend chip to hide its highlights. |
| **Current context only** | Hides turns that were regenerated, rewound or stopped. On by default. |
| **Collapse all** / **Expand all** | Collapses or expands every section |
| **Export** | Downloads the full turn history as a `.json` file |

Each request lists its **Raw Input**, **Tool Rounds**, **Raw Reasoning** and **Raw Output** where it has them. Before your first action it has nothing to show.

## Error Details
<!-- keywords: diagnostics, toast, error code, what went wrong, red popup, failure info, paste in discord, technical info -->
<!-- route: errorDetails -->

Most error messages have a **View Details →** link. The **Error Details** dialog shows the error and the full diagnostics behind it.

| Button | What it does |
|---|---|
| **Copy** | Copies the details, so you can paste them in a bug report or a chat |
| **Report Bug** | Opens **Send Feedback** with the error as its title and the details as its text |

## The Demo AI Notice
<!-- keywords: free model, badge, trial, default narrator, popup at start, weak ai, upgrade, no setup -->
<!-- route: demoAI -->

In the browser and on Android, Formamorph starts on the **Demo AI**, a small free model that needs no setup. The first time you start a game on it, a short line at the top of the story says so. It doesn't stop you playing, and you don't need to close it. Select the **Demo AI** badge at the top right of the story to open **You're Playing on the Demo AI**.

| Button | What it does |
|---|---|
| **Keep Playing** | Closes the notice |
| **Get the Desktop App** | Opens formamorph.ai, where you can get the desktop app. Shows on devices that can run it. |
| **See Levels** | Opens the levels screen. See [The Formamorph AI Offer](#the-formamorph-ai-offer). |
| **Connect an AI** | Opens **Settings** → **Endpoints** |

A stronger model writes better narration and keeps each entity consistent. See [Connect Your Own AI](Connect-Your-Own-AI).

## The Formamorph AI Offer
<!-- keywords: upgrade, see levels, spark, flame, beacon, support on patreon, card under the story, not now, stronger ai, morphie, built-in engine, local model, low vram, bigger model -->
<!-- route: road -->

A card with Morphie appears once, under the latest narration and above the choices:

- After five turns on the Demo AI.
- After 10 turns on **Built-In Engine** in the desktop app, when it runs on a GPU with 8 GB of memory or less, on an integrated GPU, or with no GPU. This card compares Formamorph AI with the model on your computer.

Each card shows once per device, and seeing one doesn't hide the other. You can still pick a choice or type your action while a card shows.

Only one card shows at a time, and the next one waits at least 5 of your turns, across all your games. This also covers the Character Mentions card and [The Like Prompt](#the-like-prompt). An opening, a regenerate and a loaded save don't count as turns.

| Button | What it does |
|---|---|
| **Not Now** | Closes the card. It doesn't come back on this device. |
| **See Levels** | Opens the levels screen and closes the card |

The levels screen shows what each level of support includes. Pick a level to see its perks, and read the same scene written by the Demo AI and Formamorph AI.

| Button | What it does |
|---|---|
| **Keep Playing** | Returns to your turn. Your typed action and your story stay as they were. |
| **Support on Patreon** | Opens a checklist with four steps: **Sign In**, **Pledge on Patreon**, **Link Patreon** and **Switch to Formamorph AI** |

Each step shows a check when it's done, and the fire beside Morphie grows with every step. When you come back from Patreon, the checklist picks up where you left off. The pledge step finishes once your linked Patreon account shows a pledge.

| Button | What it does |
|---|---|
| **Finish Later** | Returns to your story. Your finished steps stay finished. |
| **Sign In**, **Open Patreon**, **Link Patreon**, **Switch to Formamorph AI** | Runs the next step. **Switch to Formamorph AI** turns it on and marks the step done. |
| **Done** | Shows when all four steps are done, and returns to your story. |

To open the levels screen again, select the **Demo AI** badge, then **See Levels**.

The cards and **See Levels** don't show when your support already includes Formamorph AI, when you narrate on another AI, or in a build without Formamorph AI.

## The Like Prompt
<!-- keywords: enjoying popup, heart, rate this world, thumbs up, upvote, stop asking, favorite, review -->
<!-- route: likePrompt -->

After 15 turns in a world you downloaded from Community Creations, a card under the latest narration asks *Enjoying …?* It also waits at least 5 turns after a card.

| Button | What it does |
|---|---|
| **♥ Like** | Likes the world's listing, so its author knows |
| **Not Now** | Closes the card |

After either button, the card doesn't show again for that world on this device. It doesn't show for your own worlds, the bundled worlds, or a world you already liked. If the like fails to send, the card asks again on a later turn.

## Related

- [🚪 Starting a Game](Starting-a-Game): everything before page one
- [🎭 Entities in Game](Entities): who is in the scene, and how a game opens
- [🧠 Story Memory](Memory): what the story remembers
- [🪪 Personas](Personas): who you are in the story
- [🔌 Connect Your Own AI](Connect-Your-Own-AI): moving past the Demo AI
