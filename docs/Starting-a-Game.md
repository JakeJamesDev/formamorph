# 🚪 Starting a Game
<!-- keywords: character creation, setup screen, new playthrough, before the story, first steps, campaign -->

A new game starts at **Enter World**. One dialog holds every choice before page one. You pick who you play, your starting traits, where you start, and what you add from your library.

> After the story starts, see [How to Play](How-to-Play).

## How to Start a Game
<!-- keywords: play, new, begin, enter, launch, new story, new run, playthrough, adventure, campaign, scenario, restart from scratch, open a world, fresh save -->
<!-- route: mainMenu.worlds -->

1. On the main menu, open the library's **Worlds** tab and select a world. The world dialog opens.
2. Select **Enter World**.
3. If the world has an **Introduction**, read it and close it.
4. In the **Enter World** dialog, select each category in the list on the left and make your picks. The categories are in [The Enter World Dialog](#the-enter-world-dialog).
5. Select **Start Game**. When the persona you play has an Avatar, the button reads **Continue to Avatar**, and the Avatar step comes next. With no Avatar in your library, a persona on **User's Default** has no Avatar, so the button reads **Start Game** and the game starts without the step.

A world with nothing to choose skips the **Enter World** dialog. A world with a **Custom Persona** opens it even then, so you can type your **Name**.

For the **Persona** category, see [How to Pick a Persona](Personas#how-to-pick-a-persona). To add entities from your library, see [How to Add Your Own Entities to a Game](Entities#how-to-add-your-own-entities-to-a-game).

## How to Start with the Defaults
<!-- keywords: quick, skip, fast, jump in, random, no setup, instant play, one click, bypass creation, just play, auto pick, straight in, without choosing -->
<!-- route: mainMenu.worlds -->

1. On the main menu, select a world.
2. Select **Quick Start**. In portrait it is the icon beside **Enter World**.

**Quick Start** skips the **Introduction**, the **Enter World** dialog and the Avatar step. It starts the game with these picks:

- The persona that **Enter World** picks first.
- The author's default traits.
- Each World Option on its default.
- A random starting location. When the persona is one of the world's own entities, you start at its location. On **None** or a library persona, you start at the location of the world's **Custom Persona**, if it has one.

No library additions come in, even after **Remember Additions**. The world's own dictionaries are on as the author set them.

## How to Pick World Options
<!-- keywords: world settings, game options, reply length, style, difficulty, slider, switch, setup choices -->
<!-- route: enterWorld -->

1. In the **Enter World** dialog, open **World Options**. It is the first category when the world has any.
2. Pick a value for each Option: a round button for a choice, a checkbox for on or off, a slider for a number.

Each Option starts on the author's default, so you can skip the category.

## How to Pick Starting Traits
<!-- keywords: choose, character creation, options, class, race, perks, background, skills, abilities, attributes, species, feats, start button disabled, greyed out, customize character -->
<!-- route: enterWorld -->

1. In the **Enter World** dialog, open a category under **Starting Traits**.
2. Select the traits you want. A round button allows one pick in its group; a checkbox allows several.
3. Do the same for each category under **Starting Traits**. The category list shows how many traits you picked out of those shown, such as **1/3**.

**Start Game** stays off until every group has its minimum picks. A group that is short shows *Choose 1 more trait*.

## How to Pick a Starting Location
<!-- keywords: choose, spawn, begin, random, place, starting area, first room, initial zone, start point, where do i start, home town, origin -->
<!-- route: enterWorld -->

1. In the **Enter World** dialog, open **Starting Location**.
2. Select a location, or **Random** to let the world choose.

## How to Choose a Game's Dictionaries
<!-- keywords: lorebooks, include, order, library additions, enable, world info, codex, reorder, priority, remember my picks, disable, extra knowledge -->
<!-- route: enterWorld -->

1. In the **Enter World** dialog, open **Library Additions**.
2. Under **Dictionaries**, select the checkbox of each dictionary this game should use. Clear one to leave it out.
3. To change the order, drag a row by its grip, or select it and use **Move Up** or **Move Down**.
4. To start future games in this world with the same picks, select **Remember Additions**. The button reads **Remembered** for a moment.

## How to Read the Introduction Again
<!-- keywords: readme, intro, show, see, info, description, author message, welcome text, reopen, missed it, stop popup, world notes, hide on entry, creator instructions -->
<!-- route: enterWorld -->

1. Select **Enter World** on the world.
2. In the **Enter World** dialog, select **Introduction** at the top. On a narrow screen, it is an icon button.

To stop the **Introduction** and the in-game **Readme** from showing on entry, select **Don't Show This Again** in either one. The **Show Readme on entry** checkbox in the world dialog turns them back on.

---

## The World Dialog
<!-- keywords: details popup, clone, copy a scenario, make offline, world page, edit button, author and date, disable custom prompt -->

Select a world in the library to open it. The dialog shows the world's author and dates, and these buttons:

| Button | What it does |
|---|---|
| **Enter World** | Starts a new game, through the choices on this page |
| **Quick Start** | Starts a new game with the defaults. See [How to Start with the Defaults](#how-to-start-with-the-defaults). |
| **Edit World** | Opens the [World Editor](WorldEditor) |
| **Duplicate World** | Makes a copy of the world |
| **Export World** | Saves the world as a file |
| **Make Available Offline** | Downloads the world's linked images. Shows only for a world that has them. |
| **Publish World** | Publishes the world to Community Creations. Shows when you are logged in. |

Under the buttons:

- **Use this world's prompt** (or **prompts**) shows when the world brings its own prompts. Clear it to play with your own.
- **Show Readme on entry** shows when the world has an **Introduction** or a **Readme**.
- **Prompts** picks the prompt preset this world plays on. **Use global preset** plays on the preset in **Settings**. In a Group with its own preset, it reads **Use group preset** and plays on the Group's. See [Prompts](Prompts).

Notices can show above them:

- A world that runs scripts shows a warning. **Examine Code** shows the scripts.
- A world with its own prompts names them, such as *This world uses …*. **View** shows the text.

> [!NOTE]
> When its author removed a source the world requires, **Enter World**, **Quick Start** and **Publish World** are off. The dialog says why, and **Repair Sources** opens the World Editor. See [While a Source Is Missing](LinkedContent#while-a-source-is-missing).

## The Enter World Dialog
<!-- keywords: setup screen, pre game menu, new game options, categories button, skipped, nothing to choose, back out, creation screen -->
<!-- route: enterWorld -->

The dialog shows the world's name at the top and a category list on the left. On a narrow screen, a **Categories** button shows the list.

| Category | What you pick | Shows when |
|---|---|---|
| **World Options** | How the world plays, such as reply length or style | The world has Options shown to the player |
| **Persona** | Who you play | The world or your library has a persona to pick, or the world has a **Custom Persona** |
| **Starting Traits** | One category per trait group, and one per entity whose traits you set | The world has traits you can pick |
| **Starting Location** | Where the story begins | The world offers more than one starting location |
| **Library Additions** | Entities and dictionaries for this game | Your library has something to add, or the world has dictionaries |

The dialog opens on the first category. **Cancel** leaves without starting. **Escape** does the same. While the game gets your library additions ready, **Start Game** reads **Loading…**.

## Starting Traits
<!-- keywords: padlock, locked option, unable to unselect, radio button, stat bonus, companion, prerequisite, turned off automatically, default picks -->

**General** holds the global traits that are in no group. No one owns a global trait, so none of them is your persona's. Each trait group with traits to pick gets its own category.

An entity whose traits you set gets a category with its portrait and name. Your own entity is marked **You**. This is how a world lets you pick a companion's traits, or the race and class of a [Custom Persona](Personas#create-your-own).

| You see | What it means |
|---|---|
| A round button | Pick one. Select it again to clear it. When the group has an active **Automatic** trait, the other choices are off. |
| A checkbox | Pick several. When the group is full, the rest turn off. |
| A check mark with no control | **Automatic**. The trait is on and you can't change it. |
| A lock and *Requires: …* | The trait needs something first, such as *Requires: you have Knight and you don't have Paladin, or you have Mercenary.* Meet every part of one alternative and it unlocks. |
| A lock and *Locked* | The trait needs only traits you can't see |
| *Unlocked by: …* | The picks that opened it |
| A stat line, such as *Strength: +2* | What the trait does to a stat |
| An Avatar icon | The trait changes your Avatar's sliders or colors. Hover it to see which ones. It shows only when you will play with an Avatar. |

A world can have **Hidden** traits. They work like **Automatic** traits, and they never show in the list.

When one pick switches other traits off, a notice names them: *Turned off …, because of …*. Select **Dismiss** to close it.

The author's defaults start picked.

## Starting Location
<!-- keywords: spawn point, random start, begin somewhere else, picked for me, first scene place, home base -->

The list shows **Random** first, then each starting location with its description.

| Pick | Where you start |
|---|---|
| A location | That location |
| **Random** | Any starting location, at random |

When you play one of the world's own entities, the places it can start at join the list. Its starting location is picked for you. The same holds for a world's **Custom Persona** when you pick **None** or one of your library personas: its **Start Locations** join the list. You can pick another. After you pick a location yourself, a persona change no longer moves it, unless the location isn't in the new persona's list.

If a later choice closes the location you picked, **Random** is selected instead. Your pick comes back when the location opens again, unless you pick something else first.

## Library Additions
<!-- keywords: bring my character, extra npc, companion, mods, custom content, lorebook order, remember for next time, tag meaning, include my own -->

The category has a search box and two lists.

| List | What it holds | Starts |
|---|---|---|
| **Entities** | Entities from your library. Each one you include joins the game at your starting location. See [Entities in Game](Entities). | Excluded |
| **Dictionaries** | The world's own dictionaries, then the ones in your library | The world's on as the author set them; yours off |

Select a row to read it in the details pane. A dictionary row's tag says where the dictionary comes from:

| Tag | Where it comes from |
|---|---|
| **World** | Bundled with the world |
| **Library** | Your library |
| **Linked** | The world's copy of a library dictionary |

The dictionary order is the order the AI reads them in. **Remember Additions** saves both lists as this world's defaults on this device.

> [!NOTE]
> One entity has one role per game. A persona you pick leaves the **Entities** list, and an entity you add leaves the persona list.

## The Introduction
<!-- keywords: preface, foreword, author note, welcome popup, readme difference, before setup -->

An author can write an **Introduction** for the world. It opens before the **Enter World** dialog, over it. The in-game **Readme** is a different text. It opens after the game starts.

## The Avatar Step
<!-- keywords: 3d model, appearance, body sliders, finalize, vrm, how i look, continue button -->

The step shows when the persona you play has an Avatar. The button switches between **Continue to Avatar** and **Start Game** as you change your persona. A persona with no Avatar skips the step.

**Continue to Avatar** opens **Avatar Customization**.

1. When the persona uses **User's Default**, pick a **Player Avatar**. It starts on your default. **Add .vrm** imports another Avatar file.
2. Adjust the Avatar.
3. Select **Finalize Avatar** to start.

When the author picked an Avatar, that one shows and you can't change it.

**Back** returns to the **Enter World** dialog. When the world skipped that dialog, the button reads **Abort** and leaves without starting.

Your changes apply to the Avatar of the entity you play. See [Avatar Customization](Avatars#avatar-customization).

## What Happens at Start
<!-- keywords: first turn, opening scene, prefilled text, already typed, first message, greeting, popups, intro scene -->

The game applies your picks and gives out the world's starting items: yours, the entities', and those lying at each location. Then it draws one opening:

- An **Opening Narration** becomes page one at once.
- An **Opening Action** fills your action box. Edit it if you like, then send it.

[How a Game Opens](Entities#how-a-game-opens) explains which openings can come up for your picks.

Then, in order, these can open:

1. A setup dialog, when the game can't reach your AI. See [The Set Up Your AI Dialog](Connect-Your-Own-AI#the-set-up-your-ai-dialog).
2. The world's **Readme**, when it has one.

On your first game on the Demo AI, a short line at the top of the story tells you which AI you're on. See [The Demo AI Notice](How-to-Play#the-demo-ai-notice).

## The Welcome Animation
<!-- keywords: splash screen, logo, startup, title sequence, boot screen, see it again -->
<!-- route: intro -->

The first time you open Formamorph, a short animation spells out the name, then opens on the main menu. There are three. In one, a drop of color turns into a castle, a fox, and a hero, then bursts into the name. In another, a quill writes the name. In the third, the pages of a pop-up book turn from a forest into a sea, then into the name. The pop-up book needs a graphics card. Without one, the drop of color plays in its place. To see the next one, select the **©** line at the bottom of the main menu. Its tooltip reads **Replay intro**.

## The First Step
<!-- keywords: first time, new player, welcome, play emberwatch, browse worlds, start fast, one click, what do i do first, semantic model checkbox, download at start, choose your ai, choose a model, set up ai, first launch, later -->
<!-- route: firstRun -->

The first time the animation ends, a short setup fills the screen. It shows once on a device.

- In the browser and on Android, it has one step: [Emberwatch](#emberwatch).
- On the desktop app, it has three steps when the **Built-In Engine** has no model to run. You choose an AI first. With an AI ready, only the last step shows.

**Back** returns to the step before and keeps your answers.

### Choose Your AI
<!-- keywords: which model, recommended model, gpu, built-in engine, download a model, skip the download, no account -->

The desktop app runs the AI on your own computer, so it needs a model. The step shows one that fits your GPU. **Show all models** lists the rest.

| Button | What it does |
|---|---|
| **Download** | Starts the download and opens the next step. If you pick another model later, the first download pauses and keeps its progress. |
| **Later** | Skips the download. You play on the **Demo AI**, a small free model online. Your story text goes to its server. |

### Play Now or Wait?
<!-- keywords: play during download, demo ai while downloading, waiting for model, pause, resume, retry, model ready -->

The step shows the progress of your download, with **Pause**, **Resume** or **Retry**. Choose what to do until the model is ready:

- **Play Now on the Demo AI**: you play online, and the game switches to your model when it is ready. See [Play While Your Model Downloads](Connect-Your-Own-AI#play-while-your-model-downloads).
- **Wait for My Model**: your story text stays on your computer. **Play Emberwatch** turns on when the model is ready.

When the model is ready, there is nothing to choose. Select **Continue**.

### Emberwatch
<!-- keywords: play emberwatch, browse worlds, semantic model, bundled world, start playing -->

The last step shows **Emberwatch**, a fantasy world that is ready to play.

| Button | What it does |
|---|---|
| **Browse Worlds** | Closes the setup and leaves you on the main menu. **Escape** does the same. |
| **Play Emberwatch** | Starts Emberwatch at once, with no **Enter World** steps. Its readme still shows in the game. |

The step also shows the **Semantic Model**. It helps the AI recall earlier events and lore when they matter. It downloads once, about 23 MB, and runs on your device. The download starts when the step shows, and you can play while it runs.

- **Clear the checkbox** to stop the download, delete the files and turn off every setting that uses the model. Select it again to get all of that back.
- **Retry** shows if the download fails. It also tries again when your connection returns or you open a story.
- To change this later, use [Downloads](Settings#downloads) and the [memory settings](Memory#memory-settings).

If you deleted Emberwatch, the step is named **Welcome to Formamorph** and only **Browse Worlds** shows. Event news waits until the setup closes.

**Escape** on an earlier step also closes the setup, and your AI stays as it was. A download that runs continues, and a notification shows its progress. If no AI is ready when you enter a world, [Set up your AI](Connect-Your-Own-AI#the-set-up-your-ai-dialog) opens.

## Related

- [🎮 How to Play](How-to-Play): what you do once the story starts
- [🪪 Personas](Personas): who you are in the story
- [🎭 Entities in Game](Entities): who is in the scene, Library Additions and how a game opens
- [🎬 World Editor: Openings](World-Editor-Openings): how authors write openings
