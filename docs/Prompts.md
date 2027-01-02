# 📜 Prompts
<!-- keywords: prompt engineering, templates, instructions sent, where is the tab, tab missing, ai behavior, writing style rules -->
<!-- route: settings.prompts -->

The **Prompts** tab in Settings holds the text the app sends to the AI for each request. A **prompt preset** is one full set of that text, with its per-prompt options. The app sends the prompts of the active preset.

The **Prompts** tab shows in **Advanced** mode only. To open it, open **Settings**, select **Advanced** in the mode dropdown next to the title, then open the **Prompts** tab.

> A prompt sends only what it holds. Text you delete is gone from the request, and a chip you delete sends nothing. See [The Chip Editor](Prompt-Chips#the-chip-editor).

## How to Make a Prompt Preset
<!-- keywords: create, new, copy, duplicate, custom, own, system, jailbreak, template, read only, locked, editing blocked, clone, fork, my version -->
<!-- route: settings.prompts -->

The built-in presets are read-only. To change a prompt, make your own preset first.

1. Open the **Prompts** tab.
2. Open the **Preset** list and select **Add New Preset…**.
3. Type a name in the **New Preset** dialog.
4. Select **Save**.

The new preset starts from **Default**, whichever preset was active. It is now the active preset.

To copy a preset in one step, select the **Duplicate** button next to the **Preset** list. A read-only notice has **Duplicate & Edit** for the same step. The copy is named "*preset name* (copy)". It keeps everything in the original, including each prompt's **Endpoint**. A copy of a downloaded preset gets no updates from Community Creations.

## How to Edit a Prompt
<!-- keywords: change, rewrite, customize, system, instructions, tweak, modify, writing style, tone, longer responses, ai behavior, rules, restore shipped text, preview result, second person, narrator personality -->
<!-- route: settings.prompts -->

1. Select your own preset in the **Preset** list.
2. In the list of prompts, select the prompt, such as **Choices**.
3. Under the prompt, select **System Prompt**, or **User Message** when the prompt has one.
4. Type in the editor. To add a value from the game, select a chip in the bar above the editor. See [Prompt Chips](Prompt-Chips).
5. Open the **Preview** tab to read the text with sample values in place of the chips.

The app saves each change at once. Under the editor, select **Compare** to see your changes against the shipped text. To go back to the shipped text, select **Reset**, then confirm. In the **Messages** view, each message has its own **Reset** and **Compare** beside its name.

## How to Route a Prompt to Another Endpoint
<!-- keywords: different model, second model, small model, faster, separate api, two models, per task, cheaper, multiple backends, mix providers, assign, split work, reachable, dual setup -->
<!-- route: settingsPromptSurfaces.options#prompt-endpoint -->

You can send one prompt to a different text endpoint, such as a small fast model for **Choices**. First add the endpoint as a preset on the **Endpoints** tab. See [Text](Endpoint-Settings#text).

1. Select your own preset in the **Preset** list.
2. Select the prompt, then the **Options** row under it.
3. Open the **Endpoint** list and select the endpoint preset.
4. Read the line under the list. **Reachable** means the endpoint answers. Select **Recheck** to try again.

To send the prompt to the active endpoint again, select **Use Active Endpoint**. A prompt route stays on this device. It is never in an exported or published preset.

## How to Share a Prompt Preset
<!-- keywords: export, import, copy code, send, file, json, friend, paste, transfer, give, load someone elses, string, another device -->
<!-- route: settings.prompts -->

1. Select the preset in the **Preset** list.
2. Select the **Export** button.
3. Select **Copy code** to copy a share code, or **Export .json** to save a file.

To add a preset that someone shared:

1. Select the **Import** button next to the **Preset** list.
2. Paste the share code, or select **Choose file…** and pick the `.json` file.
3. Read the warnings and the preset's Overview, then set its **Name**.
4. Select **Import**. When you selected the checkbox to overwrite a preset with the same name, the button reads **Overwrite**.

See [Sharing a Preset](#sharing-a-preset) for what a shared preset holds.

## How to Publish a Prompt Preset
<!-- keywords: upload, community, share online, post, public, listing, workshop, submit, models required, tags, publish blocked -->
<!-- route: settingsPromptPreset.overview -->

You must log in to Community Creations to publish. See [Login and Register](Account#login-and-register).

1. Select your own preset in the **Preset** list.
2. Select **Overview** at the top of the list of prompts.
3. Add at least one model to **Models**.
4. Fill in **Author**, **Description** and **Tags**.
5. Select **Publish**, then follow the publish dialog.

Without a model in **Models**, **Publish** opens **Add a Model**. Select **Open Overview** to go to the field.

## How to Use a Preset for One World
<!-- keywords: different prompts, specific, override, per world, only this scenario, assign, individual, folder wide, just one game, exception, global again -->
<!-- route: enterWorld -->

1. On the main menu, select the world.
2. In the world dialog, open the **Prompts** list.
3. Select a preset. **Use global preset** goes back to the preset that Settings has active.

That world now runs on the preset you picked. Your other worlds do not change. A library [Group](Library#groups) can also carry a preset, and the list then shows **Use group preset**. The world's own pick comes first.

While you play a world with its own preset, the **Prompts** tab edits that world's pick. A note under the **Preset** list tells you so.

---

## Prompt Presets
<!-- keywords: xml, experimental, which to choose, difference between, rename, delete, reset all, built in list, what is included, script warning -->
<!-- route: settings.prompts -->

The **Preset** list holds four built-in presets, then your own presets.

| Preset | What it is |
|---|---|
| **Default** | The shipped prompts, with Markdown headings |
| **Simple** | The same prompts, with plain labels in place of headings, and chips set to plain text |
| **XML** | The same prompts, with each section in an XML tag, and chips set to XML |
| **Experimental** | A short narration prompt that sends entity summaries and lets the AI look up full entries. See [The Experimental Preset](#the-experimental-preset). |

A built-in preset is read-only. Its editors show a lock notice with **Duplicate & Edit**. You can still read every prompt, and you can still switch Tools on and off for it in the **Tools** tab.

A preset holds:

- the text of every prompt and message
- each prompt's **Options**, except **Endpoint**, which only your own presets carry
- which Tools are on. See [Tools](Tools).
- the **Overview**, on your own presets

The icon buttons next to the **Preset** list manage your presets. Hover an icon to see its name. On a narrow screen they are in the **Preset Actions** menu.

| Button | What it does |
|---|---|
| **Duplicate** | Makes an editable copy named "*preset name* (copy)" and selects it. Built-in presets have it too. |
| **Rename** | Changes your preset's name |
| **Import** | Adds a preset from a share code or a `.json` file. See [How to Share a Prompt Preset](#how-to-share-a-prompt-preset). |
| **Export** | Opens the share code and the `.json` download. Built-in presets have it too. |
| **Publish** | Lists your preset in Community Creations. Shows while you are logged in. |
| **Reset** | Sets every prompt in your preset back to its shipped text, and every option and **Endpoint** back to its default |
| **Delete** | Removes your preset |

**Reset** and **Delete** ask you to confirm. Neither can be undone.

### The Experimental Preset

**Experimental** tests a different way to tell the AI about the entities. Its narration prompt sends a one-line summary of each entity, not the full description. The **get_entity** Tool is on, so the AI can fetch the full entry of an entity it writes about.

On an endpoint with no Tool support, the AI gets the summaries only. The narration then knows less about each entity than with **Default**. See [Endpoints Without Tool Support](Tools#endpoints-without-tool-support).

### Sharing a Preset

A share code and a `.json` file hold the same preset:

- the prompt text and the section style
- the tuning: samplers, reasoning, **Max Output**, **Include Attachments** and **Verbatim Turns**
- the **Overview**
- which Tools are on, and a copy of each of your own Tools that is on

A shared preset never holds a prompt's **Endpoint**. Endpoint presets exist only on your device.

A preset from an older version of Formamorph can lack the [**Reply Format**](Prompt-Chips#the-reply-format-chip), [**Item Effects**, **Skill Effects**](Prompt-Chips#the-item-effects-and-skill-effects-chips) and [**Equipment Slots**](Prompt-Chips#the-equipment-slots-chip) chips, and the [chips of the narration messages](Prompt-Chips#the-narration-message-chips). The import adds them at the end of the prompts and messages that use them. It also adds the **Item Descriptions** prompt, with a copy of the preset's **Inventory Updates** options. A version of Formamorph without these chips can't import a preset you export.

The **Import Preset** dialog shows warnings before you import. A preset with a Script Tool warns you, because a script runs code when the AI calls it. When you already have a preset with that name, a checkbox offers to overwrite it. Without it, the import adds a separate copy.

The tuning checkbox shows when the file has tuning, or when you overwrite a preset. It starts checked.

| Import | Checked | Unchecked |
|---|---|---|
| New preset | Uses the file's tuning | Uses the default tuning |
| Overwrite, file with tuning | Replaces the preset's tuning | Keeps the preset's tuning |
| Overwrite, file without tuning | Resets the preset's tuning to the defaults | Keeps the preset's tuning |

### The Overview

**Overview** is the first row in the list of prompts. It shows on your own presets only. It describes the preset for other players when you publish it.

| Field | What it holds |
|---|---|
| **Author** | Who wrote the preset |
| **Description** | What the preset changes and how to use it |
| **Tags** | The preset's style and purpose |
| **Models** | The models the preset works well with. Publishing needs at least one, because players filter prompts by model. |

## The Prompts
<!-- keywords: what each does, pipeline, missing from list, not showing, director, storyboard, diary, scene tags, order of requests, which runs when -->
<!-- route: settingsPrompts.narration -->

The list on the left groups the prompts by the job they do. A prompt shows only while its feature is on. When you turn a feature off, its prompt is not in the list, and the app sends nothing for it.

The prompts behind the World Editor's ✨ description and summary buttons are not in this list. You open them from the arrow beside each button. They belong to the same preset, so an exported preset holds them too. See [How to Change What a Button Writes](World-Editor-Entities#how-to-change-what-a-button-writes).

| Prompt | Group | What it does in a turn | Shows while |
|---|---|---|---|
| **Narration** | Story | Writes the story text you read each turn | Always |
| **Planning** | Story | Plans the turn before narration writes it: who is present and what happens next | **Thinking** is **Planning** |
| **Director** | Story | Describes the scene first: who is here and what each entity is doing | **Thinking** is **Staged** |
| **Character** | Story | Runs once for each staged entity, after the director. States what that entity wants this turn, in the first person. | **Thinking** is **Staged** |
| **Discover Entity** | Story | Writes a lasting note for each new entity the story names. Runs after narration names a new entity. | **Describe New Characters** is on |
| **Storyboard** | Story | Merges the intentions of every staged entity into one plan, before narration | **Thinking** is **Staged** |
| **Choices** | Story | Writes your choices for the next turn, after narration | **Choices** is on |
| **Player Move: Action** | Movement | Decides before narration if your action takes you to a new location. Sent only with **Move Automatically** on. | **Location Change** is on |
| **Player Move: Check** | Movement | Asks, after narration, if the narration took you out of your location. If the answer is no, **Player Move: Narration** isn't sent. If you clear this prompt, **Player Move: Narration** goes out without the question. | **Location Change** is on |
| **Player Move: Narration** | Movement | Decides after narration if the narration ends with you in a new location. With **Move Automatically** on, it runs when your action went nowhere, and the move applies at once. Otherwise it offers the move. When the narration ends somewhere it can't move you to, it answers **Elsewhere**, and you stay where you are. It isn't sent when **Player Move: Check** says no. | **Location Change** is on |
| **Entity Move** | Movement | Decides, for each entity that follows you and each one here that's free to leave, whether it comes along, keeps following, waits, parts ways, or goes to a nearby place alone. A wait lasts about an hour, to the end of this part of the day, or to the end of the next. One request covers all of them. The **Reply Format** chip in its User Message holds the time and each entity's list of answers. | **Location Change** and **Entity Movement** are on |
| **Stat Pick** | Trackers | Names the stats the turn changed, after narration. If it names none, **Stat Updates** isn't sent. Skipped when the **Stat Updates** endpoint can't reply in JSON. | **Stat Updates** is on, and the world has no custom **Stat Updates** prompt |
| **Stat Updates** | Trackers | Reads the turn after narration and records which stats changed | **Stat Updates** is on |
| **Item Pick** | Trackers | Names the items and money the turn changed, after narration. If it names none, **Inventory Updates** isn't sent. Skipped when the **Inventory Updates** endpoint can't reply in JSON. | Always |
| **Inventory Updates** | Trackers | Reads the turn after narration and records who gained, lost, moved, equipped, used or found an item | Always |
| **Item Descriptions** | Trackers | Writes a one-sentence description for each new item the story adds. If you clear this prompt, it isn't sent, and new items have no description. | Always |
| **Skill Updates** | Trackers | Finds the Skills the story used, so their costs and changes happen. Sent only when the player or an entity present has a Skill that can be used. | Always |
| **Clock** | Trackers | Measures how much story time the turn took. Runs after narration. | **Measured Clock** is on |
| **Opening** | Trackers | Reads the opening scene once, at the start, to set the time of day | **Measured Clock** is on |
| **Summaries** | Memory | Condenses an older turn into one line that the AI can still read later. Runs when a turn is too old to go word for word. | **Memory Summaries** is on |
| **Diary** | Memory | Writes a private, first-person note from each present entity. Runs when a turn is too old to go word for word. | **Character Diaries** is on and **Thinking** is **Staged** |
| **Scene Tags** | Images | Tags the action of the scene for the [scene image](Image-Generation#scene-images), after narration | **Enable Image Generation** is on |

The settings in the last column are in Settings → **Output**, and **Enable Image Generation** is in Settings → **Endpoints** → **Image**. See [Settings](Settings). A line above each editor repeats what the prompt does.

## The Surfaces of a Prompt
<!-- keywords: anatomy, per prompt temperature, max length, history length, how many turns, reasoning budget, recap message, full request map, attachments option, thinking effort -->
<!-- route: settings.prompts -->

Select a prompt to open its **Anatomy**. The rows under the prompt open its other surfaces. On a narrow screen, one list at the top holds the prompts and the surfaces.

| Surface | What it holds | Which prompts have it |
|---|---|---|
| **Anatomy** | The request this prompt sends, built from your current settings | Every prompt |
| **System Prompt** | The instructions the AI reads first | Every prompt |
| **User Message** | The message that asks for the reply, such as your action | **Narration**, **Choices**, **Stat Pick**, **Stat Updates**, **Item Pick**, **Inventory Updates**, **Item Descriptions**, **Skill Updates**, **Player Move: Action**, **Player Move: Check**, **Player Move: Narration**, **Entity Move**, **Clock**, **Weather**, **Opening**, **Summaries**, **Diary**, **Planning**, **Director**, **Character**, **Storyboard**, **Discover Entity**, **Scene Tags** |
| **Messages** | The lines the app adds around your action and the story so far | **Narration** |
| **Options** | Per-prompt settings | Every prompt |

The **View full screen** button opens the whole panel, with the list, in a large window.

### Anatomy
<!-- keywords: request map, what gets sent, see the whole request, chips and preview tabs -->
<!-- route: settingsPromptSurfaces.anatomy -->

**Anatomy** shows the Request Anatomy: a labeled map of every message in the request this prompt sends. It uses your live settings. In a game, it uses that game's values. Outside a game, it uses sample values.

| Tab | What it shows |
|---|---|
| **Chips** | Your template, with each value as its chip. Dashed chips are parts the app fills in. Select one to open the prompt that writes it. |
| **Preview** | The full text of the request. The highlighted parts are text you typed. Select one to open the editor you typed it in. |

Some prompts also send the JSON that the reply must match. **JSON Reply Shape** shows it after the messages. It is a setting of the request, not a message, and you can't edit it. Prompts that send no JSON show no block.

On a wide screen, a button shows **Chips** and **Preview** side by side. When your settings never send this request, **Anatomy** says so and shows nothing.

### System Prompt
<!-- keywords: main instructions, what the ai reads first, edit the prompt text -->
<!-- route: settingsPromptSurfaces.system -->

The **System Prompt** is the main text of the prompt. It tells the AI its job and holds the chips for the world, the scene and the story so far. Edit it in [the chip editor](Prompt-Chips#the-chip-editor).

### User Message
<!-- keywords: last message, my action in the prompt, message not sent, user message skipped -->
<!-- route: settingsPromptSurfaces.user -->

The **User Message** is the last message of the request. It usually holds your action or the narration, and the task for this reply. While **Thinking** is **Inline**, **Planning** or **Staged**, **Narration** sends only your action in its place, and a note below the editor says so. To send its User Message in those modes too, add the **Skills** or **Turn Plan** chip to it.

**Planning**, **Character**, **Storyboard** and **Diary** hold the story so far in chips, such as **Last Narration** and **Intentions**. A chip with nothing to send leaves out its label too. See [The Planning and Diary Chips](Prompt-Chips#the-planning-and-diary-chips).

### Messages
<!-- keywords: recap message, skills message, inline plan, turn plan message, since last turn message, effects message, stop sending the plan -->
<!-- route: settingsPromptSurfaces.messages -->

**Messages** holds the lines that **Narration** adds around your action and the story so far. Each field shows when the app sends it, and has its own **Reset**. Clear a field to remove its text from the request.

| Message | Sent when |
|---|---|
| **Recap Message** | **Memory Summaries** has condensed older turns. It asks for the story so far, and the summaries answer it. |
| **Now Message** | At the end of the recap. It says where things stand now. |
| **Recall Message** | **Scene Recall** brings back an old turn. It marks the scene as the past. |
| **Direction Message** | Your action has text in `[square brackets]`, while **Thinking** is **Native**. It tells the AI the brackets are your direction as the author. |
| **Since Last Turn Message** | **Since Last Turn** lists an action for the AI, while **Thinking** is **Native**. Its **Listed Actions** chip holds one line for each action. |
| **Effects Message** | Your persona is under an Effect, while **Thinking** is **Native**. Its **Held Effects** chip holds one line for each Effect, with its name, time left, and what it does. |
| **Skills Message** | You or an entity here has a Skill. Its **Skills** chip holds each Skill with this turn's result. |
| **Inline Plan Message** | **Thinking** is **Inline**. It asks the AI to plan before it writes. |
| **Turn Plan Message** | **Thinking** is **Planning** or **Staged**, and the turn has a plan. Its **Turn Plan** chip holds the plan. |

- **A plan message shows only in the thinking modes that send it.** Its text stays when you change the mode.
- **A message the current mode skips has a note,** such as "Not sent while Thinking is Inline".
- **Without the Skills Message, the AI makes up how a Skill turns out.** You can also move the **Skills** or **Turn Plan** chip to the User Message and clear its field here.

### Options
<!-- keywords: prompt temperature, max output of one prompt, reset prompt options -->
<!-- route: settingsPromptSurfaces.options -->

**Options** holds the settings of one prompt. On a built-in preset they are read-only.

To set them back, select **Reset** at the bottom right, then confirm. It changes the options on screen for this prompt, **Endpoint** included. The button stays off while each option has its default.

| Option | What it does | Shows on |
|---|---|---|
| **Endpoint** | Sends this prompt to an endpoint preset. **Use Active Endpoint** follows the **Endpoints** tab. See [How to Route a Prompt to Another Endpoint](#how-to-route-a-prompt-to-another-endpoint). | Every prompt but **Stat Pick**, which goes where **Stat Updates** goes, and **Item Pick**, which goes where **Inventory Updates** goes |
| **Include Attachments** | Sends the images attached to your action with this prompt. On for **Narration** only, by default. | Prompts that send your action, while **Image Attachments** is on |
| **Max Output** | Caps the answer length of this prompt. Off shows **Auto** and the shipped cap. It does not cap reasoning. | **Planning**, **Director**, **Character**, **Storyboard**, **Choices**, **Discover Entity**, **Summaries**, **Diary**, **Scene Tags**, **Inventory Updates**, **Item Descriptions** |
| **Verbatim Turns** | Sets how many recent turns go word for word. Older turns go as summaries. | **Narration**, **Planning**, **Choices**, **Stat Updates**, **Player Move: Action**, **Summaries**, while **Memory Summaries** is on |
| **Native Reasoning** | Sets whether this prompt reasons, and how hard. Clear the checkbox and the prompt does no reasoning. **Global** follows **Native Reasoning** in Settings → **Output**. **Model Default** sends no hint. Where no **Reasoning Budget** slider shows, a readout gives the prompt's Thinking Room, such as "Low · 1,024 tok". | Endpoints whose model reasons. Not on **Narration** with **Thinking** set to **Inline**. |
| **Reasoning Budget** | Sets the reasoning tokens as a percent of the endpoint's **Max Output Tokens**. The answer keeps its full length. | Endpoints that take a token budget, such as the desktop engine and llama.cpp |
| **Custom Temperature** | Sets this prompt's temperature. Off shows the value the prompt sends now. | Every prompt |
| **Custom Repetition Penalty** | Sets this prompt's repetition penalty. Off shows the value the prompt sends now. | Every prompt |

**Reasoning Budget** needs **Max Output Tokens** on the prompt's endpoint. Without it, the slider goes away, and the strength's Thinking Room is the budget: Minimal 128, Low 1,024, Medium and Model Default 2,048, High 4,096, Extra High 8,192, Max 16,384 tokens. A model that always reasons keeps the **Native Reasoning** checkbox on, with a note.

## World Prompts and the Diff Viewer
<!-- keywords: custom prompt notice, compare, green and red, what changed, authors instructions, ignore, use mine instead, overrides my preset, raw, side by side -->
<!-- route: worldPrompts -->

A world can bring its own **Narration**, **Choices** or **Stats** prompt. An author writes them under **Custom Prompts** in the World Editor's **Overview** tab. See [World Editor Overview](World-Editor-Overview). A world prompt takes the place of your preset's prompt for that pass.

> ⚠️ **A world's own Stats prompt needs the Item Effects and Skill Effects chips.** Without them, the AI can count the same stat change twice. See [The Item Effects and Skill Effects Chips](Prompt-Chips#the-item-effects-and-skill-effects-chips).

Select such a world on the main menu, and a notice under its details names its custom prompts, such as "This world uses a custom narration prompt." Select **View** on the notice to open **Custom Prompts**.

**Custom Prompts** compares the world's prompt with the prompt Formamorph ships for that pass. It does not compare with your own preset.

| Control | What it does |
|---|---|
| **Changes** | Shows one text with the changes marked. Added text is tinted green. Removed text is struck through in red. |
| **Raw** | Shows the world's prompt as the author wrote it |
| Pass tabs | **Narration**, **Choices** and **Stats**. Show when the world rewrites more than one pass. |

Chips show as their raw text, such as `<WORLD DESCRIPTION>`. To play the world with your own prompts, clear **Use this world's prompt** under the world's buttons on the main menu. See [The World Dialog](Starting-a-Game#the-world-dialog).

## Related

- [🔣 Prompt Chips](Prompt-Chips): the chip editor, Chip Options, and what each chip sends
- [🧰 Tools](Tools): the functions the AI can call, and which preset turns them on
- [⚙️ Settings](Settings): the features that add or remove prompts, and the text endpoints
- [🧠 Story Memory](Memory): what **Summaries** and **Diary** keep
