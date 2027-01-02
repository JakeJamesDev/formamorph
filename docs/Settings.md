# ⚙️ Settings
<!-- keywords: options, preferences, configuration, config, gear icon, customize app -->
<!-- route: settings -->

Settings controls how the app looks, what the AI writes each turn, which AI it connects to, and some stored data. Your settings stay on this device.

To open it, select **Settings** at the top right of the main menu. On a narrow screen, select **More Actions** (`...`), then **Settings**. During a game, select **Settings** at the top right. On mobile, select **More Actions** (`...`), then **Settings**.

> The **Endpoints**, **Prompts** and **Tools** tabs have their own pages: [Endpoint Settings](Endpoint-Settings), [Prompts](Prompts) and [Tools](Tools). This page covers the other three tabs.

## How to Change the Narration Layout
<!-- keywords: chat mode, pages mode, view, display, look, style, chat bubbles, book, messenger, conversation format, switch format, sillytavern like, toggle, single page -->
<!-- route: settings.display#narration-layout -->

1. Open **Settings**.
2. Open the **Display** tab.
3. In the **Narration** section, select **Pages** or **Chat** under **Narration Layout**.

The game changes at once. See [Narration](#narration) for what each layout shows.

## How to Color Quoted Speech
<!-- keywords: dialogue, highlight, talking, italic, colour, text, quotation marks, spoken lines, tint, stand out, distinguish, custom hex, what people say, emphasis -->
<!-- route: settings.display#quote-color -->

1. Open **Settings**.
2. Open the **Display** tab.
3. In the **Accessibility** section, select the **Quote Color** checkbox.
4. To use your own color, set **Light Mode Color** or **Dark Mode Color**. The row names the mode on screen. **Reset to Theme** brings back the theme's color.

To set quoted speech in italic, select **Quote Italic**. It works with or without **Quote Color**.

## How to Change the Narration Font
<!-- keywords: text, typeface, bigger text, size, readability, style, dyslexia, serif, hard to read, larger letters, line spacing, low vision, small print, legible, zoom -->
<!-- route: settings.display#narration-font -->

1. Open **Settings**.
2. Open the **Display** tab.
3. In the **Accessibility** section, pick a typeface in the **Narration Font** list.
4. To tune it, select **Customize…** beside the list.

The font changes the story text only. **Use Global** uses the app's **Font**.

## How to Turn On a Thinking Mode
<!-- keywords: reasoning, planning, smarter, better answers, chain of thought, cot, think first, improve quality, plan ahead, step by step, deliberate, more coherent, small model help, director -->
<!-- route: settings.output#thinking-mode -->

1. Open **Settings**.
2. Open the **Output** tab.
3. In the **Reasoning** section, select **Inline**, **Planning** or **Staged** under **Thinking**.

The line under the control says what the picked mode does. **Native** adds no thinking step. See [Reasoning](#reasoning) for the cost of each mode.

## How to Limit Active Characters
<!-- keywords: entities, max, cap, too many, speed, staged, fewer, npc count, crowd, slow turns, reduce requests, people in scene, cast size, big party, restrict -->
<!-- route: settings.output#thinking-mode -->

1. Open **Settings**.
2. In the mode select next to the title, select **Advanced**.
3. Open the **Output** tab.
4. Under **Thinking**, select **Staged**. The **Limit Active Characters** row shows only in this mode.
5. Select the **Limit Active Characters** checkbox.
6. Type the largest number of entities to stage each turn. The default is 5.

## How to Restore Default Worlds
<!-- keywords: get back, deleted, bundled, built-in, starter, reinstall, recover, original, sample, accidentally removed, missing, stock, preinstalled, undelete, came with the app -->
<!-- route: settings.data#settings-mode -->

1. Open **Settings**.
2. In the mode select next to the title, select **Advanced**.
3. Open the **Data** tab.
4. In the **Reset** section, select **Restore Default Worlds**. The button is off when you have deleted none of the bundled worlds.
5. Select **Confirm** in **Restore Default Worlds**.

Each deleted bundled world comes back at its latest version. Worlds you still have stay as they are.

## How to Follow a Download
<!-- keywords: download progress, how long, percent, circle, ring, download button, still downloading, stuck, stop download, cancel, download failed, red dot, warning, retry, where is my download -->
<!-- route: settings.data#downloads -->

A round download button shows while something downloads. Its ring fills as the files arrive. Two downloads at once share one ring.

| Where you are | Where the button is |
|---|---|
| The main menu | Bottom right, left of the links. On mobile, left of the **⋯** button |
| A game | Top right, left of **Save Game** |
| A game on mobile | The ring shows on the **More Actions** (`...`) button. Open it and select **Downloads** |

1. Select the button to see each download and how far it is.
2. Select **Cancel** to stop a download, or **Retry** to start a failed one again.
3. Select **Manage Downloads** to open the full list in **Settings**.

The button goes away when the last download ends. If a download fails, the button shows a red dot and a warning icon until you open it and close it. In a game on mobile, they stay until you select **Downloads**. The reason stays in the list.

## How to Delete a Download
<!-- keywords: free up space, remove model, disk full, too big, uninstall model, clear images, offline copies, megabytes, delete files, remove voices, delete text to speech, remove cuda, uninstall cuda, nvidia files, delete semantic model, remove semantic search model, delete embedding model -->
<!-- route: settings.data#downloads -->

1. Open **Settings**.
2. Open the **Data** tab.
3. In the **Downloads** section, select the trash button at the end of the row. The button is off when nothing is on this device.
4. Select **Delete**. The dialog says how much space you get back.

If a setting uses the download, it turns off too. The dialog for **Semantic Model** names each one. Deleting **Text to Speech** also stops any audio it is making.

---

## Simple and Advanced
<!-- keywords: missing setting, missing tab, expert mode, show everything, basic mode, more options, dot indicator, hidden option, power user -->

A mode select next to the **Settings** title shows **Simple** or **Advanced**. Open it to see what each mode does.

| Mode | What it shows |
|---|---|
| **Simple** | The settings for everyday play: appearance, scene, narration, reading, the core turn passes, the endpoint connection and autosave |
| **Advanced** | Every setting, plus the **Prompts** and **Tools** tabs |

The mode only changes what you see. A hidden setting still applies. A dot on the mode select tells you that a hidden setting is off its default.

In the tables below, **Advanced** marks a row that shows in Advanced mode only.

## Display
<!-- keywords: dark mode, night theme, color scheme, mute music, background image, translate, other language, typing animation, accent color, show thoughts -->
<!-- route: settings.display -->

What you see and hear.

### Appearance

| Setting | What it does |
|---|---|
| **Theme** | **Light**, **Dark** or **System**. **System** follows the light or dark setting of your operating system. |
| **Theme Color** | Sets the color palette for both themes. **Preview theme…** shows the palette on sample controls. You can try each color there, but nothing is saved. |
| **Font** | Sets the typeface for the whole app. **Customize…** tunes its **Font Size**, **Bold Weight**, **Italic Slant**, **Line Height** and **Letter Spacing**. |

### Scene

| Setting | What it does |
|---|---|
| **Background Music** | Plays the music of each location during the scene |
| **Location Background** | Shows the location image behind the game |
| **Background Fade** | Fades the location image toward the background color, so the text is easier to read. Shows when **Location Background** is on. |
| **Scene Images** | Makes an image of each turn. See [Scene Images](Image-Generation#scene-images). Your next action waits for the image, so each turn takes as long as your image server needs. Shows when **Enable Image Generation** is on. |

### Weather

| Setting | What it does |
|---|---|
| **Weather Background** | On by default. Shows rain, snow, a storm or bright sun behind the game, in worlds that have weather. Nothing shows in a sheltered location, such as indoors, unless the world shows it through a window there. It still shows with **Location Background** off, over the whole screen. If your device is set to reduce motion, the weather moves slowly and a storm shows no lightning. |
| **Weather Foreground** | On by default. Plays a short effect over the whole game when the weather changes: raindrops on the screen, settling snow, a flash of lightning or a sweep of sunlight. It stops after a few seconds, and you can keep clicking and typing while it plays. It also plays when you step out of a sheltered location into the weather. Nothing plays when you load a save or start a new game, or when your device is set to reduce motion. |

### Narration

| Setting | What it does |
|---|---|
| **Narration Layout** | **Pages** shows one turn at a time, and the page buttons go back. **Chat** shows every turn in one list that you scroll, with your actions on the right. |
| **Narration Reveal** | **Choose reveal animation…** sets how each sentence appears as it streams: **Fade**, **Move in**, **Scale** and **Blur**, with an easing and a minimum speed. The dialog has a preview. |
| **AI Language** | Sets the language or style of the narration, the choices and the answers in [Formaquestion](Formaquestion). Pick a suggestion or type your own, such as *formal English*. |
| **Paragraph Limit** | **Advanced.** **None**, **Single** or **Auto**. **Auto** fits the paragraph count to **Max Output Tokens**, so the turn has a planned ending. With **None**, a long turn can stop at the token cap with no real ending. |
| **Markdown Formatting** | **Advanced.** Lets the narration use bold, lists and tables. See [Text Formatting](TextFormatting). |
| **Strip Links And Images** | **Advanced.** On by default. Sends past narration to the AI with each markdown link as its text and every image removed. It covers the last story, memory summaries, diary entries and recall results. You still see them in the story, and your world's own text stays as written. Turn it off if your model should keep writing the links it sees. |

### Accessibility

These settings change the story text only, not the rest of the app.

| Setting | What it does |
|---|---|
| **Narration Font** | Sets a different typeface for the story text. The list has typefaces for dyslexia and low vision. **Use Global** uses the **Font** above. |
| **Narration Text Size** | Scales the story text |
| **Line Spacing** | Sets the gap between lines of story text |
| **Quote Color** | Colors text in double quotes, in the narration and in your own lines. Single quotes and apostrophes stay plain. |
| **Light Mode Color**, **Dark Mode Color** | Replaces the theme's quote color in the mode on screen. **Reset to Theme** removes your color. Shows when **Quote Color** is on. |
| **Quote Italic** | Sets quoted speech in italic, also on the choice buttons. It works with or without **Quote Color**. |

**Reset Size & Spacing** sets **Narration Text Size** and **Line Spacing** back to their defaults.

### Inspection

**Advanced.** These settings show work that the app usually does out of sight. They change nothing the AI writes.

| Setting | What it does |
|---|---|
| **Show Reasoning** | Shows the model's private reasoning as a **Thinking…** note above the turn. The app saves the reasoning either way, so past turns show it when you turn this on. |
| **Show Silent Requests** | Shows background requests in the status bar and the context viewer: memory summaries, diaries and notes on new entities |

## Output
<!-- keywords: slow turns, speed up, too many requests, disable stats, auto move, parallel, npc diaries, extra passes, performance, describe new npcs -->
<!-- route: settings.output -->

What the AI makes each turn, and what it carries forward. Most of these settings add or remove a request per turn. More requests give more features but make each turn slower.

### Turn Extras

| Setting | What it does |
|---|---|
| **System Prompts** | Three checkboxes for the requests that run after the narration: **Choices**, **Stat Updates** and **Location Change**. Turn one off and its feature stops, and its editor in the **Prompts** tab hides. |
| **Move Automatically** | Applies the move in your action before the scene is written, and a move the narration makes after it. It skips the **Move to…?** question. Shows when **Location Change** is on. |
| **Entity Movement** | Asks the AI each turn which entities come with you. It adds one request a turn, for every follower and every entity here that can go somewhere else. Shows when **Location Change** is on. |

### Reasoning

**Thinking** sets how the AI plans a turn before it writes it.

| Mode | What it does | Cost |
|---|---|---|
| **Native** | Adds nothing. Reasoning models think as usual; others answer at once. | One request per turn |
| **Inline** | Reasons privately, then narrates | One request per turn |
| **Planning** | Plans the turn in its own request, then writes it. Recommended. The most reliable for small models. | One extra request per turn |
| **Staged** | A director picks who is in the scene. Each staged entity plans its motivation. A storyboarder makes the plan. The best mode for a consistent cast. | Several extra requests. The slowest. |

Every mode sends the narration your action and its [Messages](Prompts#messages), such as Effects. **Inline** asks the AI to plan first. **Planning** and **Staged** add their plan. **Show Reasoning** shows what a mode wrote.

| Setting | What it does |
|---|---|
| **Limit Active Characters** | **Advanced**, **Staged** only. Limits how many entities the director stages each turn. Each adds its own request. With it off, the scene stages as many as it needs. |
| **Native Reasoning** | **Advanced.** The checkbox turns a model's own reasoning off. The list sets its effort, and **Model Default** sends no hint. Every prompt set to **Global** follows this row. A note replaces the control if the model can't reason. If it always reasons, the checkbox stays on, with a note. **Recheck** checks the model again, here and on the **Tools** row. |

### Tools

**Advanced.** **Tools** lets the AI call Tools to get information it does not have. Each round of calls adds a request, so turns take longer. Only endpoints that support Tools get them. On other endpoints, the row shows a note in place of the checkbox. The **Tools** tab sets which Tools each prompt can use. See [How to Turn On Tools](Tools#how-to-turn-on-tools).

### Memory

**Advanced.** **Memory Summaries**, **Limit Memories**, **Memory Priority** and **Scene Recall** decide what the AI keeps from older turns. [Memory Settings](Memory#memory-settings) lists each one with its default. To stop memories, see [How to Turn Memory Off](Memory#how-to-turn-memory-off).

**Memory Priority**, **Scene Recall**, **Semantic Lore** and **Diary Priority** share the **Semantic Model**, downloaded once (about 23 MB). The row you used shows the progress, or **Retry** if it fails. A download that starts by itself shows in [Downloads](#downloads).

### Time

**Advanced.**

| Setting | What it does |
|---|---|
| **Time in Memory** | Shows when **Memory Summaries** is on. Marks each memory with when it happened, such as day and time of day. Without it, the AI guesses how long ago things were. |
| **Measured Clock** | On by default. Lets the events of each turn set how much story time passes. Without it, each action takes the **Time Per Turn**. Adds one small request per turn. |
| **Time Per Turn** | Shows when **Measured Clock** is off. The story time each turn adds, as an amount and a unit (minutes, hours, days or weeks). The default is 1 hour. Enter 0 to hold the clock still. |

See [When Each Memory Happened](Memory#when-each-memory-happened).

### Lore

**Advanced.** **Semantic Lore**, on by default, activates [dictionary](World-Editor-Dictionary) entries by meaning as well as by keyword.

### Characters

**Advanced.**

| Setting | What it does |
|---|---|
| **Describe New Characters** | Writes a description for each entity the story invents. One extra request the first time a new entity is named. See [How to Get Descriptions for New Entities](Entities#how-to-get-descriptions-for-new-entities). |
| **Character Diaries** | **Staged** only. Each entity present writes a diary entry as turns age out. Its recent entries shape its motivation. One extra request per entity. |
| **Limit Diary Entries** | How many diary entries each entity reads. Off sends them all. |
| **Diary Priority** | Splits the limit between the newest entries and the ones closest to your action. |

### Choices

**Continue the Story** adds a **[Continue the Story]** button under the choices. Like any choice, it puts its text in the action box, and you send it. The story reads it as a push to keep going, not as something you do. **Off** removes it. **On** shows it with the choices. **Always** shows it also when the **Choices** request is off.

### Attachments

**Image Attachments** adds an attach button to the action box, for up to 4 images with one action. The images go with that turn only. It also lets you attach images to a question in [Formaquestion](Formaquestion). Your model must read images; a text-only model returns an error. Each prompt's **Include Attachments** option sets which requests get the images.

### Performance

**Advanced.** **Concurrent Requests** sends the choices, the stat updates and the location change at the same time. Requests between turns, like memory summaries, also run together. Turns are faster on endpoints that handle parallel requests. Turn it off if a local model with little memory slows down under the load. Each request then waits for the one before it.

## Data
<!-- keywords: clear cache, free up space, tutorial again, show tips again, wipe downloaded pictures, guided tour, auto saving toggle, housekeeping, delete model, download size, cuda engine, nvidia files -->
<!-- route: settings.data -->

Downloads, backup, saves, the Authoring Tour, and reset buttons.

### Downloads

Each row shows one download and its size.

| Row | What it is |
|---|---|
| **Semantic Model** | The model that finds memories, lore and help sections by meaning. **Memory Priority**, **Scene Recall**, **Semantic Lore**, **Diary Priority** and [Semantic Search](Formaquestion-Settings#how-to-turn-on-semantic-search) share it. |
| **Character Mentions** | The model that links each name and pronoun in the story to its entity. It works only when **AI Language** is English. |
| **Text to Speech** | The voice model that [reads a turn aloud](How-to-Play#how-to-read-a-turn-aloud), and the voices you've used. It needs a browser with WebGPU. |
| **CUDA Engine** | The version of [the desktop engine](Connect-Your-Own-AI#the-desktop-engine) for NVIDIA cards. The row shows only in the Windows desktop app, on a PC with an NVIDIA card or with files left from one. |
| **Linked Images** | Copies of the images your worlds link to, so they show offline. The app saves them as you see them. |

- **Download** gets the files. A setting that uses them turns on. **Semantic Model** is the exception: its download turns nothing on.
- **Cancel** stops the download and deletes the part that arrived. If nothing was downloaded before, the setting turns off again. If you already had an older version or another model, you keep it.
- **Retry** shows when a download fails. The row gives the reason. If you already had another model, it stays in use.
- While a newer version downloads, the row says **Updating to a new version**. **CUDA Engine** shows its own text.
- If **Character Mentions** downloads but its model can't start, its row here shows no error. The setting in the **Display** tab gives the reason and has its own **Retry**.
- With **Mentions Model** on **Auto**, **Character Mentions** uses **Small** when **Big** can't run on your device or runs too slowly. You see no error. **Auto** tries **Big** again when a newer version comes out, or when you select **Auto** again.
- The trash button deletes the files after you confirm. A setting that uses them turns off. Your worlds and saves do not change.

Linked images download again when you are online and see them. The voice model downloads again when you next use **Text to Speech**. The Semantic Model downloads again when you turn on a setting that uses it. It also tries once when you open a story and once when your connection returns. For that, a memory or lore setting must use it, and [the first step](Starting-a-Game#the-first-step) or [the main menu notice](#the-semantic-model-notice) must have shown it to you.

Without WebGPU, the **Text to Speech** row gives the reason and **Download** is off. You can still delete files that are there.

**Semantic Model** has many uses, so its **Cancel** and trash button differ:

- **Cancel** turns off every setting that uses the model, **Semantic Search** included, also when you started the download from this list. It doesn't download again until you ask for it.
- The trash button turns off the same settings. You can delete the model during a game. The turn in progress finishes.

**CUDA Engine** differs from the other rows:

- **Cancel** keeps the part that arrived. The next **Download** continues from it. The trash button deletes that part too.
- After the files arrive, the row shows that they are checked and installed. You can't cancel those steps.
- If the app finds no NVIDIA card, or your card or its driver is too old for CUDA, the row shows only while files are left. It gives the reason, and you can delete them.
- Deleting the files stops the engine and unloads your model. You can load the model again afterward, and it then runs on Vulkan.

While something downloads, you can see its progress from the main menu and from a game too. See [How to Follow a Download](#how-to-follow-a-download).

### The Semantic Model Notice
<!-- keywords: semantic model is on, card on main menu, popup, why is it downloading, keep it, turn off, new download after update, small model -->
<!-- route: semanticModelNotice -->

If a memory or lore setting uses the **Semantic Model** and it isn't on your device, a card on the main menu tells you once. The download starts when the card shows.

- **Keep It** closes the card, and the download continues.
- **Turn Off** stops the download, deletes the files and turns off every setting that uses the model. The card names those settings.
- **Retry** shows if the download fails. It also tries again when your connection returns or you open a story.

If you start a game with the card open, the card closes and the model stays on. New players see the model in [the first step](Starting-a-Game#the-first-step) instead.

### Backup

**Backup & Restore** saves your worlds, saves, library entities, library dictionaries, Avatars, Code Templates and Mascots to a file, or restores them from one. Select **Back Up** or **Restore** to open [the dialog](Saves-and-Backup#the-backup--restore-dialog) over **Settings**. **Restore** asks for the backup first: an auto backup from a list, or a file. The web version asks for a file. The row shows only on the main menu, because a restore reloads the app. See [How to Make a Backup](Saves-and-Backup#how-to-make-a-backup).

**Auto Backups Kept** shows in the desktop app and the Android app, on the main menu and in a game. It sets how many auto backups to keep, from **Off** to 7. The default is 2. A new auto backup replaces the oldest one. See [Auto Backups](Saves-and-Backup#auto-backups).

- When you lower it, a red warning shows how many files you lose. The app deletes the oldest ones when you close Settings.
- **Off** stops new auto backups and deletes nothing.
- When you turn it on again, the app makes a backup as Settings closes, if the last one is more than a day old.

Below the slider, you see the backup folder, such as `Documents\Formamorph\Backups`, and the date of your last auto backup. If a backup failed, or an old one couldn't be deleted, you see that too.

On Android 10 and older, **Off** also stops the [backup reminder](Saves-and-Backup#backup-reminder).

**Backup Reminder** takes its place in the web version, which can't make auto backups. It reminds you every 7 days to download a backup. It's on by default. See [Backup Reminder](Saves-and-Backup#backup-reminder).

### Saves

**Autosave** saves after every turn, named by turn. It never changes your own saves.

- Autosave starts after the opening scene.
- Autosaves show under **Load Game** with an **Auto** tag.
- **Regenerate** replaces the autosave of the turn it writes again.

**Autosaves Kept** shows while **Autosave** is on. It sets how many autosaves each world keeps, from 1 to 20. The default is 1. A new turn replaces the oldest autosave.

When you lower it, a red warning shows while Settings is open. Each world deletes its oldest extra autosaves on its next autosave.

### Authoring

**Autosave** saves your world while you edit it in the World Editor. The **Save** menu in the editor has the same checkbox. The setting applies to every world. See [Saving and Discarding](WorldEditor#saving-and-discarding).

**Autosave Pause** sets how long the editor waits after your last edit before it saves. The slider shows only while **Autosave** is on.

- The range is 10 seconds to 5 minutes. The default is 30 seconds.
- A longer pause writes less often but leaves more unsaved.
- A large run of edits saves without waiting.

**Start Authoring Tour** opens the World Editor on a new world and shows an example for each step. Your other worlds do not change. This button shows only when you open Settings from the main menu. See [The Authoring Tour](WorldEditor#the-authoring-tour).

### Reset

**Advanced.** Each button asks you to confirm, and each is off when it has nothing to do.

| Button | What it does |
|---|---|
| **Restore Default Worlds** | Brings back the bundled worlds you deleted. See [How to Restore Default Worlds](#how-to-restore-default-worlds). |
| **Reset Tutorials** | Shows the one-time tutorial notes again |

## Related

- [🔌 Endpoint Settings](Endpoint-Settings): the **Endpoints** tab, its presets and the engine panel
- [🔌 Connect Your Own AI](Connect-Your-Own-AI): set up a text endpoint or the desktop engine
- [🧠 Story Memory](Memory): what the Memory and Time settings do to a story
- [🎭 Entities in Game](Entities): the entities the story invents, and their descriptions
