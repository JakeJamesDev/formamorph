# 🧠 Story Memory
<!-- keywords: ai forgets, long term recall, forgetful, keeps forgetting, context limit, amnesia -->

How Formamorph remembers a long story, and how you can change what it remembers.

---

## Why Memory Exists
<!-- keywords: context window, token limit, too long, compression, pruned, repeats itself, forgot earlier events, struck through -->

An AI model can only hold so much text at once. A story that runs 50 turns doesn't fit. So Formamorph keeps the **recent** turns word for word and carries **older** turns as short memories instead.

| Layer | What It Is |
|---|---|
| 🔍 **Recent turns** | The last few turns, sent exactly as written. Their full prose keeps the story's voice consistent. |
| 📌 **Memories** | Everything older, compressed to a sentence each. The story writes these itself, one per turn. |
| 🗑️ **Let Go** | Memories you forgot. The story never sends them. |

**Every memory stays until you forget it.** When a long story has more memories than **Limit Memories** allows, or more than fit, unpinned ones sit out before pinned ones. Minor moments such as small talk sit out first. **Memory Priority** sets which go next: the oldest, or the ones furthest from your action.

> [!NOTE]
> Most memory settings are in Settings → **Output**, in the **Memory**, **Time**, **Lore** and **Characters** sections. Those sections show only in **Advanced** mode. Select **Advanced** next to the **Settings** title to see them.

## How to Edit a Memory
<!-- keywords: change, fix, rewrite, summary, correct, wrong, remember, inaccurate recap, misremembered, alter, amend, pencil, revert, modify history, search for one -->
<!-- route: memoryManager -->

1. During the game, open the side panel's **Memory** tab.
2. Select **Manage Memories**. The **Memories** dialog opens.
3. Find the memory. Type in **Search memories…**, or select a filter chip.
4. Select the pencil button, **Edit This Memory**.
5. Rewrite the text.
6. Select **Save**.

The story always keeps your version. To go back to the story's own words, open that memory's **More** menu (⋯) and select **Revert to the Original**.

## How to Add a Memory
<!-- keywords: remember, new, write, fact, note, summary, make ai remember, custom entry, manual, promise, backstory, insert event, teach, permanent detail, never lose -->
<!-- route: memoryManager -->

1. Open the side panel's **Memory** tab.
2. Select **Manage Memories**.
3. Select **Add Memory**.
4. Type the fact the story should carry, such as a promise or a standing detail.
5. Select **Add**.

Memories you write are always kept, and the story never leaves them out.

## How to Pin or Forget a Memory
<!-- keywords: keep, remove, delete, lock, important, remember, drop, discard, always include, prioritize, force, irrelevant, stop mentioning, ignore, star, exclude, unpin -->
<!-- route: gameViewer.memory -->

1. Open the side panel's **Memory** tab.
2. Find the memory.
3. Select the memory's pin button. A menu opens.
4. Select **Pin** to keep the memory in when room runs short. Select **Forget** to leave it out for good.
5. To undo either choice, select **Default**. The memory is kept, but it leaves before pinned memories when room runs short.

The pin button shows the choice: a filled pin for **Pinned**, a crossed-out pin for **Forgotten**.

Memories you wrote have no pin button, because the story never leaves them out.

## How to Undo Your Memory Changes
<!-- keywords: reset, revert, restore, deleted, bring back, original, messed up, mistake, undelete, recover removed, start fresh, cancel edits, trash -->
<!-- route: memoryManager -->

1. Open the side panel's **Memory** tab.
2. Select **Manage Memories**.
3. Select **Reset All My Changes**.
4. Confirm in **Reset Every Memory Change?**. This clears your edits, deletions and pins. The memories you wrote yourself stay. A reset can't be undone.

To bring back one deleted memory instead, select the **Deleted** filter chip, then **Restore This Memory** on that memory.

## How to Turn Memory Off
<!-- keywords: disable, summaries, stop, faster, remove, fewer requests, speed up, no recap, save tokens, skip, switch off, cheaper, too slow -->
<!-- route: settings.output#settings-mode -->

1. Open **Settings**.
2. Select **Advanced** next to the title.
3. Open the **Output** tab.
4. In the **Memory** section, turn off **Memory Summaries**.

During the game, the **How to Play** help has the same **Memory Summaries** checkbox. It is on the **Memory & Notes** tab, in every mode.

## How to Date Each Memory
<!-- keywords: time, timestamp, day, calendar, clock, when it happened, how long ago, time passing, hours, chronology, time of day, elapsed, story date -->
<!-- route: settings.output#settings-mode -->

1. Open **Settings**.
2. Select **Advanced** next to the title.
3. Open the **Output** tab.
4. In the **Time** section, make sure that **Measured Clock** is on. It's on by default.
5. Turn on **Time in Memory** if the AI should also read the dates. It shows only while **Memory Summaries** is on.

## The Memory Tab
<!-- keywords: ledger, crossed out, faded lines, filters, list in sidebar, recent divider, greyed out, icons meaning -->
<!-- route: gameViewer.memory -->

Open the side panel's **Memory** tab during the game to see the whole ledger. Faded, struck-through lines are the ones you forgot.

| Control | What It Does |
|---|---|
| 📌 Pin button | Opens **Pin**, **Default** and **Forget**. **Pin** keeps a memory in when room runs short. **Forget** leaves it out for good. **Default** undoes either choice. |
| **Manage Memories** | Opens the **Memories** dialog. |

The filter chips are **All · Verbatim · Summary · Held · Custom**. **Custom** shows the memories you wrote.

Memories under the **Recent** divider still go to the AI word for word. A pin on one of them matters only after it ages out. The divider shows under the **All** chip only.

## The Memory Manager
<!-- keywords: full editor, regenerate summary, resummarize, badges, trash, browse all, yours badge, popup, big list -->
<!-- route: memoryManager -->

**Manage Memories** opens the **Memories** dialog, the full editor. Each memory has a pin button, **Edit This Memory**, and a **More** menu (⋯):

| Button | What It Does |
|---|---|
| 📌 Pin button | The same **Pin**, **Default** and **Forget** menu as the **Memory** tab. |
| ✏️ **Edit This Memory** | Rewrite a memory in your own words. The story always keeps your version. |
| 🔄 **Regenerate Memory** (in **More**) | The story summarizes that turn again and shows the new text with the text it replaces. **Keep** stores it with a **Rewritten** badge. **Discard** leaves the memory as it was. **Stop Regenerating** stops it while it waits or runs. |
| ↩️ **Revert to the Original** (in **More**) | Puts an edited memory back to the story's own words. |
| 🗑️ **Delete This Memory** (in **More**) | Removes a memory. Select the **Deleted** chip to bring it back. |
| ♻️ **Restore This Memory** | Brings a deleted memory back. Shows under the **Deleted** chip. |

**Add Memory** writes a memory for something that never happened in a turn: a standing fact, a promise, a detail you want carried. Yours carry a **Yours** badge, and the story never leaves them out.

A world's script can keep a Custom memory up to date under a name, such as one memory that lists every child at a nursery. That memory shows its name as a label next to **Yours**. You can't change the name. When you rewind or regenerate a turn, the memory goes back to its text from before that turn. Rewind past the turn that made it, and it goes away. The AI reads the memory's text, never its name.

- ✏️ **Your edits stay.** A rewind never undoes your edit. The script's next update starts from your text. Rewind that update, and your edit comes back.
- 🗑️ **A delete lets the script start over.** After you delete a named memory, the script's next update makes a new memory under the name.
- ♻️ **A restore never takes a name in use.** Restore the old memory while a newer one has its name, and the old one comes back without a name.
- When the script itself removes a named memory, it shows under **Deleted**, and you can restore it.

**Search memories…** and the filter chips find a memory in a long story. The chips are **All · Verbatim · Summary · Held · Let Go · Edited · Custom · Deleted**. **Verbatim**, **Summary** and **Held** name the *form* the story holds a memory in, and a memory is only ever one of them.

> [!TIP]
> **Edits and deletions can be undone.** The story's own summary is always kept under whatever you write. **Reset All My Changes** puts every memory back the way the story had it. Your hand-written memories stay. A reset can't be undone.

## Character Diaries in Memories
<!-- keywords: diary, diaries, what a character remembers, character's view, journal, nothing notable, script badge, show hidden entries -->

With **Character Diaries** on, each character keeps a first-person diary. The **Memories** dialog lists **Story** first, then one diary per character, such as **Bram's Diary**, in the order they first wrote. A new character's diary joins the end of the list. On mobile, the list is under **Sections**.

| You See | Means |
|---|---|
| 📖 An entry | What the character wrote that turn, oldest first. |
| ↳ A line above it | That turn's memory, so you know the moment. |
| **Turn 5** | The turn the entry belongs to. |
| **Script** badge | A line the world's script wrote. You can't change it. |

- 🙈 **Entries that say *Nothing notable* are hidden.** Turn on **Show Hidden Entries** to see them, faded.
- 🔗 **A character's popup links to the diary.** A line under the description, such as "Bram's diary · 5 entries", opens it. The line shows only when the diary has entries the AI reads.
- 🔍 **Search looks only in the open diary.**
- 📴 **Character Diaries off:** the diaries your save already has still show, with a note. Characters write no new entries.

## How to Change What a Character Remembers
<!-- keywords: edit diary, fix diary, wrong belief, character remembers wrong, delete diary entry, forget, rewrite entry, restore entry, regenerate diary -->

A character acts on its diary. Change an entry, and the character acts on your version from the next turn.

1. Open the side panel's **Memory** tab, then select **Manage Memories**.
2. Select the character's diary, such as **Bram's Diary**.
3. On the entry, select what you need:

| Button | What it does |
|---|---|
| ✏️ **Edit This Entry** | Rewrite the entry. One that said *Nothing notable* becomes a real entry. Your entry shows **Edited**, with the original under it. |
| 🔄 **Regenerate Entry** | Bram writes the entry again. You see the new text first: **Keep** stores it, **Discard** leaves the entry as it was. **Stop Regenerating** stops it while it waits or runs. |
| 🗑️ **Delete This Entry** | Bram forgets it. To bring it back, turn on **Show Hidden Entries**, then select **Restore This Entry**. |
| ↩️ **Revert to the Original** | Puts back what Bram first wrote. |

- ✍️ **Script lines stay as written.** Your changes touch only what the character wrote.
- 🧹 **Reset All My Changes** on a diary resets that diary only. On **Story**, it resets only the memories.
- 📝 **Editing a turn's story text** removes your edits to that turn's diary entries. Entries you deleted stay deleted.

## Kept vs Sent
<!-- keywords: accent bar, colored stripe, which ones were used, difference, relevance ranking, held meaning, verbatim meaning, scene badge, left out this turn -->

Being **kept** and being **sent** are different things.

- *Kept* means you haven't forgotten this memory.
- *Sent* is about one turn. **Limit Memories**, or a full context, can leave some kept memories out. Minor moments such as small talk stay out even below the limit. **Memory Priority** sets whether the newest ones go to the AI or the ones closest to what you just did. Unpinned memories leave first, then pinned ones. The story's opening and the newest two leave last.

A long story keeps far more memories than any single turn sends.

| Row | Means |
|---|---|
| **Left accent bar** | Sent to the AI last turn |
| **Plain** | Kept, but not sent this turn |
| ~~**Struck through**~~ | You forgot this one |

The three forms a memory can be in:

| Chip | The story has… |
|---|---|
| **Verbatim** | The real text: a recent turn, or one that **Scene Recall** sent back whole |
| **Summary** | The compressed line you're reading, and nothing more |
| **Held** | Nothing this turn. Still kept, until it is relevant again |

**Scene Recall** can send a memory back as its full original prose. That memory has an accent too, and a **Scene** badge in the **Memories** dialog. The story saw the whole scene, not only the one-line summary. The **Verbatim** chip collects those memories and the recent turns that still go to the AI word for word.

> [!NOTE]
> Nothing is marked until a turn has run. A save you just loaded shows no accents. Memories under the **Recent** divider are never marked, because they always go to the AI word for word.

## Memory Settings
<!-- keywords: embeddings, rag, vector search, max count, limit number, defaults, configuration, diary, options list, small model download, delete memory model, remove semantic model -->

All of these are in [Settings](Settings#memory) → **Output**, in **Advanced** mode.

| Setting | Section | Default | What It Does |
|---|---|---|---|
| **Memory Summaries** | Memory | On | Condenses older turns into memories. One extra request per turn. |
| **Limit Memories** | Memory | On, 100 | Sends at most this many memories each turn, at least 3. It also leaves out minor moments such as small talk, unless **Memory Priority** is all newest. The opening, the newest two and pinned memories never count as minor. Off sends as many as fit. A scene that **Scene Recall** sends doesn't count. Needs **Memory Summaries** on. |
| **Memory Priority** | Memory | Half newest | Splits the memories between the newest ones and the older ones closest to your action. Drag left to send more of the older ones. With a limit, each side shows its count. Without one, each side shows a percentage. The story's opening and the newest two go in first. Unless it's all newest, it runs a small model on your device, a one-time download of about 23 MB. Newer memories go in until the model is ready. Needs **Memory Summaries** on, and a limit of 4 or more if there is one. |
| **Scene Recall** | Memory | Off | Sends a past scene word for word when your action goes back to it. At most two scenes per turn. It can find any kept memory, even one left out this turn. In a full context, the scene goes in and some memories stay out. Runs the same on-device model as **Memory Priority**. Needs **Memory Summaries** on. |
| **Measured Clock** | Time | On | Measures how much story time each turn takes. See [When Each Memory Happened](#when-each-memory-happened). |
| **Time Per Turn** | Time | 1 hour | The story time each turn adds, from minutes to weeks. 0 holds the clock still. Shows when **Measured Clock** is off. |
| **Time in Memory** | Time | Off | Tells the AI when each memory happened. Shows when **Memory Summaries** is on. |
| **Character Diaries** | Characters | Off | Each entity present writes a first-person diary entry as turns age out. Its recent entries shape its motivation. Shows in the Staged Thinking mode only. |
| **Limit Diary Entries** | Characters | On, 5 | How many entries of its own diary each entity reads, at least 1. Off sends the whole diary, which uses more tokens as the story grows. Needs **Character Diaries** on. |
| **Diary Priority** | Characters | All newest | Splits the limit between the newest entries and the older ones closest to your action. Drag left to send more of the older ones. Each side shows its count. The newest entry always goes in. Unless it's all newest, it runs the same on-device model as **Memory Priority**, and newer entries go in until the model is ready. Needs a limit of 2 or more. |

**Semantic Lore**, in the **Lore** section, uses the same on-device model as **Memory Priority**, **Scene Recall** and **Diary Priority**. See [Lore](Settings#lore).

The model is called **Semantic Model** in Settings → **Data** → [**Downloads**](Settings#downloads). **Memory Priority** uses it by default, so it downloads when [the first step](Starting-a-Game#the-first-step) or [the main menu notice](Settings#the-semantic-model-notice) shows it to you. If it's missing later, it downloads again when you open a story or your connection returns. You can also download it in **Downloads**. To free the space again, see [How to Delete a Download](Settings#how-to-delete-a-download). Deleting the model turns off each of these settings, and your memories stay.

## When Each Memory Happened
<!-- keywords: day counter, wrong time of day, starts in morning, starting hour, two days ago, flat hour, relative time, time system, stamp, evening -->

With **Measured Clock** on, every memory carries its place in the story's own time:

> Day 3, evening — two days ago

Both readings sit together on purpose. *Day 3, evening* tells you where in the story you were. *Two days ago* tells you how far back that is. The AI reads the same stamp when **Time in Memory** is on.

The side panel's clock reads the same way: **Day 1, morning**, not a count of hours.

| | |
|---|---|
| **Recent Memories** | *moments ago*, *earlier today* |
| **Your Own Memories** | Stamped at the moment you added them |
| **Times of Day** | Coarse: *dawn*, *morning*, *midday*, *afternoon*, *evening*, *night*. Never a clock reading. |

> [!NOTE]
> **The Memory tab dates nothing while Measured Clock is off.** Without it, every turn costs the same **Time Per Turn**, one hour unless you change it. So a date would only be a turn count.
>
> - **Time in Memory** still dates what it sends to the AI, at that time per turn.
> - Turn **Measured Clock** on partway through a story, and the earlier turns are dated at that time per turn. The scale is wrong, but the order is right.

Both settings are in Settings → **Output** → **Time**, in **Advanced** mode. **Measured Clock** decides whether the game measures time. **Time in Memory** decides whether the AI is told.

### Where the Clock Starts

The clock also has to start at the right time of day. With **Measured Clock** on, the game reads your opening scene once and sets the clock to match it. A story that opens on lamps and a cold watch starts at night. One that opens on morning rounds starts in the morning.

| | |
|---|---|
| **When it runs** | Once, on the opening turn |
| **What it reads** | Your opening scene, not the world description |
| **If it can't tell** | The clock starts in the morning |
| **Existing stories** | Never re-dated. See below. |
| **Regenerating the opening** | Read again, so a new opening gets its own clock |

> [!IMPORTANT]
> **Turning Measured Clock on partway through a story does not change when that story began.** The opening scene is long gone by then, and a new start would move every stamp you already have.

Edit how it judges a scene under Settings → **Prompts** → **Opening**, next to **Clock**. The **Prompts** tab shows in **Advanced** mode, and both tabs show while **Measured Clock** is on.

## Memories vs Notes
<!-- keywords: difference, which should i use, compare, inventory, current goal, where to put, standing fact, what i am carrying -->

Both travel with the story, but they answer different questions.

| | **Memories** | **Notes** |
|---|---|---|
| Answer | *What already happened* | *What's true right now* |
| Written by | The story (you can edit) | You |
| Changes over time | Yes. A new one forms each turn, and some sit out when room runs short. | No. They stay until you change them. |
| Good for | A promise made, a fight won, a secret learned | Who you're pretending to be, what you're carrying, your current goal |

If the story keeps forgetting something that should always hold, put it in **Notes**. If it forgot something that *happened*, that's a memory. Pin it, or write it yourself.

## Turning Memory Off
<!-- keywords: what happens without, consequences, old turns dropped, effect of disabling, nothing carried forward, manual ones still used -->

**Memory Summaries** controls whether the story writes memories at all. It is in Settings → **Output** → **Memory**, in **Advanced** mode. With it off, the oldest turns are dropped once the story is longer than the context. Nothing carries forward in their place.

Memories you wrote by hand still go to the AI with the setting off. They're yours, not the story's.
