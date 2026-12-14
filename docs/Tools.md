# 🧰 Tools
<!-- keywords: plugins, extensions, is it safe, tab is missing, ai looks things up, agent abilities, mcp -->
<!-- route: settings.tools -->

A **Tool** is a function the AI can call during a request. It gets information the AI does not have, such as the full entry of an entity. The app runs the Tool and sends the result back, and the AI then writes its reply.

Your own Tools and the built-in Tools only read. They never change the world, the save or your settings. A [World Tool](#how-to-add-a-tool-to-a-world) with a script can change the story, because the world's author wrote it for that world.

The **Tools** tab in Settings lists the built-in Tools and your own Tools. It shows in **Advanced** mode only. To open it, open **Settings**, select **Advanced** in the mode list next to the title, then open the **Tools** tab.

## How to Turn On Tools
<!-- keywords: function calling, calling, enable, ai call, let the ai use, functions, activate, switch on lookups, nothing gets called, checkbox greyed, per prompt set, which prompts get it, filled dot meaning -->
<!-- route: settings.output -->

1. Open **Settings**.
2. In the mode list next to the title, select **Advanced**.
3. Open the **Output** tab.
4. In the **Tools** section, select the **Tools** checkbox.
5. Open the **Tools** tab.
6. In the **Preset** list at the top, select the prompt preset to change. This also makes it the active preset for your games.
7. Select a Tool in the list, then select the **Enabled** checkbox.
8. Under **Offered To**, check that the list names the prompts that should get the Tool.

The dot next to a Tool's name is filled while the Tool is on in that preset.

A note at the top of the tab tells you when your prompts get no Tools. This happens when:

- The **Tools** checkbox is clear.
- Your text endpoint does not support Tools. See [Endpoints Without Tool Support](#endpoints-without-tool-support).

## How to Make a Tool
<!-- keywords: create, custom, new function, function calling, script, write, build my own, define arguments, inputs the ai sends, clone a built in, save button disabled, plugin authoring, javascript helper -->
<!-- route: settings.tools -->

1. Open the **Tools** tab.
2. Under **My Tools**, select **New Tool**.
3. On the **Definition** tab, type a **Name**, such as `find_person`.
4. Type a **Description** that tells the AI what the Tool does and when to call it. **Add Outline** adds the four headings a good description has.
5. On the **Parameters** tab, select **Add Parameter** for each value the AI passes.
6. Set the **Name**, **Type** and **Description** of each parameter.
7. On the **Handler** tab, pick the **Handler Type** and fill in its settings. See [Handler](#handler).
8. Run the Tool in **Try It** next to the tabs, or on the **Try It** tab in a narrow editor. See [How to Try a Tool](#how-to-try-a-tool).
9. Select **Save Tool**.

A new Tool is on in the active preset. **Save Tool** is off while the Tool has a problem. The line next to it names each fix and its tab, such as "Name the Tool (Definition) to save".

To start from a built-in Tool, select it and then **Duplicate**. To change your own Tool later, select it and then **Edit**.

## How to Try a Tool
<!-- keywords: test, run, debug, preview, check, dry run, simulate a call, sample output, manual input values, red message, result is stale, see raw definition -->
<!-- route: settings.tools -->

1. Select the Tool in the **Tools** tab, or open it with **Edit**.
2. Under **Try It**, type a value for each parameter. A parameter of type **True/False** or **One of a List** shows a list.
3. Select the **Run** button.

**Try It** runs the Tool with the same runner the game uses, and shows the text the AI would read. An error shows in red, with the text the AI would read under it. In a game, **Try It** runs on the world you have open. Outside a game, it runs on a sample world.

Open **What the AI Receives** under **Try It** to read the Tool's definition as the AI gets it. When you edit the Tool after a run, a note tells you the result is from before your last edit.

## How to Share Your Tools
<!-- keywords: export, import, file, json, send, copy, back up, give to a friend, move to other device, load someone elses, security warning, is it malicious, bundle with preset -->
<!-- route: settings.tools#share-tools -->

1. Open the **Tools** tab.
2. Next to **My Tools**, select **Export Tools** to save `tools.json`, or **Import Tools** to add Tools from a file. **Export Tools** is unavailable while **My Tools** is empty.

An import skips a Tool you already have, and names it. An import that adds a Script Tool shows a warning, because a script runs code when the AI calls it. Read a script before you turn it on.

A shared prompt preset also carries a copy of each of your Tools that is on in it. See [Sharing a Preset](Prompts#sharing-a-preset).

## How to Add a Tool to a World
<!-- keywords: world tool, ship a tool, author tool, tool in my world, world editor tools tab, replace built-in, same name warning -->
<!-- route: worldEditor.tools -->

A **World Tool** is a Tool that a world holds. It exports with the world, and every playthrough of that world offers it.

1. Open the world in the **World Editor**, in **Advanced** mode.
2. Open the **Tools** tab in the **Logic** group.
3. Select **Add Tool**, then edit the Tool as in [The Tool Editor](#the-tool-editor).
4. Select **Save Tool**.

To change a World Tool, select it and then **Edit**. To delete it, select **Delete** on its row. **Delete** is an X icon button, and its tooltip reads "Delete".

| | World Tool | Your own Tool |
|---|---|---|
| 📦 Lives in | The world file | Your settings |
| 🎚️ Switched by | **Tools** in Settings → **Output** only | That switch and the prompt preset |
| 🌍 Offered in | That world only | Every world |

A World Tool can have the name of a built-in Tool or of one of your Tools. Then it replaces that Tool in this world, for every prompt. The **Tools** tab names the Tool it replaces. Two Tools in one world can't share a name.

The list is the run order. Tools with the same timing run top to bottom, before the world's scripts of that timing. Drag a Tool to change the order.

## How to Make a Tool That Changes the Story
<!-- keywords: world tool script, trigger, arm, timing, on call, during ai output, after the ai, reply, stack calls, ai decides, narration filter, move location, pass time, change stats from a tool, ai calls my script -->
<!-- route: worldEditor.tools -->

1. Open the world's **Tools** tab and select **Add Tool**.
2. On the **Definition** tab, write a **Description** that names the scene that calls for the Tool.
3. On the **Handler** tab, pick **Script** in **Handler Type**.
4. Pick a **Timing**. **On Call** runs the script at once and sends its return value to the AI. **During AI Output** runs it on each later narration sentence of the turn. **After the AI** runs it right before the After the AI scripts.
5. For **During AI Output** or **After the AI**, type a **Reply**: the text the AI gets back. Leave it blank to send "Done."
6. Select **Stack Calls** to run the script once for each call. Leave it clear to let a later call replace the earlier one.
7. Write the script and select **Save Tool**. The **Templates** button inserts a starter script for the Tool's timing. See [How to Insert a World Tool Template](ScriptsGuide#how-to-insert-a-world-tool-template).

The World Editor's **Scripts** tab shows the script too, pinned at the top of its timing in the **Turn** view. You can edit its code there. See [How to Review Every Script in One Place](ScriptsGuide#how-to-review-every-script-in-one-place).

In **Try It**, a **During AI Output** Tool takes a **Sample Sentence** and shows the sentence after the Tool runs. **Try It** lists the writes the script would make, and doesn't apply them.

A World Tool works only on a text endpoint that supports Tools. On other endpoints the world plays without it, so write the world to work without its Tools. See [Endpoints Without Tool Support](#endpoints-without-tool-support).

A World Tool's script reads and writes what a world script does, plus `args`, the values the AI sent. It can move the location, pass time, add an entity, and write memories and diary lines. A call lasts one turn. See [World Tools](ScriptsGuide#world-tools) in the Scripts Guide for each timing's rules.

The bundled drone world ships **lock_target**, a **During AI Output** Tool that marks the enemy the AI locked onto. **Slime Outbreak**, **City Rampage** and **Emberwatch** ship World Tools too.

---

## When the AI Calls a Tool
<!-- keywords: never gets used, not triggering, conditions, endless loop, call log, turn got slower, hit the limit, see what it fetched, extra api usage -->

A request offers a Tool only when all of these are true:

- **Tools** is on in Settings → **Output**.
- The Tool is **Enabled** in the active prompt preset. A World Tool skips this check.
- The prompt is in the Tool's **Offered To** list.
- The text endpoint of that prompt supports Tools.

The AI decides when to call a Tool. The Tool's **Description** tells it when. Each round of calls is one more request, so a turn with Tool calls takes longer. One prompt sends at most 6 requests, the last one included.

**Max Calls per Request** caps how many times the AI can call one Tool for one prompt. The default is 4. A call past the cap gets an error.

The AI gets one last request with no Tools after any of these calls. It then writes its reply.

- A call past the cap
- A call to an unknown Tool
- A call with arguments that don't fit the Tool's parameters

To see the calls, turn on **Show Silent Requests** in Settings → **Display**. The status line then names the Tools while the AI calls them, such as **Calling get_entity…**. In the AI Context inspector, a request that called Tools has a **Tool Rounds** section with each call and its result. See [The AI Context Inspector](How-to-Play#the-ai-context-inspector).

## Endpoints Without Tool Support
<!-- keywords: unsupported model, not compatible, capability check, backend ignores it, which models work, note replaces checkbox, falls back to summaries, local model limits, tool calling, function calling, tool use -->

The app sends Tools only to an endpoint and model that it knows support them. It learns this in one of two ways:

- From the server's model list, such as the `trained_for_tool_use` flag in LM Studio or the `tools` capability in Ollama.
- From a one-time check.

The app remembers the answer for each endpoint and model. An LM Studio model without the `trained_for_tool_use` flag gets no Tools.

On an endpoint with no Tool support:

- The request carries no Tools.
- The prompt text does not change. A prompt that relies on a Tool then sends its summaries only, such as the entity summaries of the [Experimental](Prompts#the-experimental-preset) preset.
- The app does not try again with Tools. One request goes out, the same as without Tools.

The **Tools** tab shows a note while your text endpoint gets no Tools. In Settings → **Output**, the **Tools** row shows a note in place of its checkbox. The row names the model it checked, after "Checked for". Select **Recheck** to ask again, for example after you change the model.

## The Tools Tab
<!-- keywords: panel layout, enlarge window, per prompt targeting, call limit field, clone button disabled, erase permanently, applies to all presets -->

The list on the left has two groups. **Built-In** holds the Tools that ship with the app. **My Tools** holds yours, with **New Tool** at the end.

The **Preset** list at the top picks which prompt preset the **Enabled** checkboxes change. It is the same choice as on the **Prompts** tab, so it also sets the active preset. Each preset has its own **Enabled** switches, built-in presets included.

Select a Tool to see it on the right:

| Part | What it does |
|---|---|
| Name and summary | The Tool's name, and one line on what its handler does |
| **Enabled** | Turns the Tool on in the selected preset |
| **Offered To** | Sends the Tool with these prompts. **No Prompts** offers it to none. |
| **Max Calls per Request** | Caps how many times the AI can call this Tool for one prompt. Leave it blank for the default of 4. |
| Description | The text the AI reads about the Tool |
| **Try It** | Runs the Tool. See [Try It](#try-it). |

**Offered To** and **Max Calls per Request** apply to the Tool in every preset. On a built-in Tool, they are the only parts you can change.

The buttons under the Tool act on it. A built-in Tool has **Duplicate**, which makes an editable copy under **My Tools**. The copy is on in the active preset. **Duplicate** is off for **recall**, because only the built-in Tool can search memories. Your own Tool has **Edit** and **Delete**. **Delete** removes the Tool from every preset, and it cannot be undone.

**View full screen** opens the tab in a large window. It is an icon button, and its tooltip reads "View full screen".

## The Built-In Tools
<!-- keywords: skill check, random number, rng, fair dice, stock functions, search past events, fetch lore, fetch character sheet, what ships included -->

Each built-in Tool is offered to **Narration** by default. Each one is off until you turn it on, except **get_entity** in the **Experimental** preset.

| Tool | The AI passes | It returns |
|---|---|---|
| **get_entity** | `name`: an entity's name | JSON with a `matches` list. Each match has the entity's id, name and full description. It matches names and aliases. |
| **get_location** | `name`: a location's name | JSON with a `matches` list. Each match has the location's id, name and full description. |
| **get_dictionary_entry** | `keyword`: a term from the story, or an entry's name | JSON with a `matches` list. Each match has the entry's id, name and text. It matches entry names and trigger keywords. |
| **recall** | `query`: a few words from a past event | JSON with a `matches` list of up to 5 memories, oldest first. Each match has the turn, the kind (`digest` for a memory summary, or `diary`), the text, and the writer of a diary entry. |
| **roll** | `dice`: dice notation, such as `2d6+1` or `1d20` | JSON with the dice, each die's roll, the modifier and the total. It takes 1 to 100 dice of 2 to 1000 sides, and a modifier from -1000 to 1000. Bad notation returns text that explains the problem. |

The lookup Tools return an empty `matches` list when nothing matches. Matching ignores letter case.

**recall** matches by words. With the on-device model already downloaded, it also matches by meaning, so *an old debt* can find *You promised Morrow a coin*. **recall** never downloads the model itself. Turn on [Scene Recall](Memory#memory-settings) once to download it, or use the **Semantic Model** row in [Downloads](Settings#downloads). Diary entries match by meaning while **Character Diaries** is on. **recall** finds nothing while **Memory Summaries** is off.

## The Tool Editor
<!-- keywords: naming rules, boolean, enum dropdown, string or integer, canned response, nothing found message, time limit, what code can access, three behavior kinds -->
<!-- route: settings.tools -->

**New Tool** and **Edit** open the editor. It has three tabs, with **Try It** next to them. In a narrow editor, **Try It** is a fourth tab. **Cancel** closes it without a save.

### Definition
<!-- route: settingsToolEdit.definition -->

| Field | What it holds |
|---|---|
| **Name** | The name the AI calls. Use only letters, digits, `_` and `-`, from 1 to 64 characters. It cannot match a built-in Tool or another of your Tools, in any letter case. |
| **Description** | What the Tool does and when to call it. **Add Outline** adds the headings **Purpose:**, **Use when:**, **Input:** and **Output:** that are not there yet. |

### Parameters
<!-- route: settingsToolEdit.parameters -->

Each parameter is one value the AI passes. A Tool with no parameters takes no arguments.

| Field | What it holds |
|---|---|
| **Name** | The argument name. Two parameters cannot share a name. |
| **Type** | **Text**, **Number**, **True/False** or **One of a List** |
| **Description** | Tells the AI what to pass |
| **Options** | The values of a **One of a List** parameter, separated by commas. Shows for that type only. |
| **Required** | The AI must pass this value. Clear it to make the value optional. |

**Remove Parameter** deletes a parameter.

### Handler
<!-- route: settingsToolEdit.handler -->

The **Handler** tab sets the Tool Handler: the part that runs when the AI calls the Tool.

| Handler Type | What it does |
|---|---|
| **Lookup** | Searches world data for the value the AI passes |
| **Template** | Returns your text, with the AI's values in place |
| **Script** | Runs your code on the AI's values and returns the result |

**Empty Result** is the text the AI gets when the handler finds nothing. The section under it holds the settings of the picked type:

- **Lookup Settings.** **Search** picks **Entities**, **Locations** or **Dictionary Entries**. **By Parameter** picks the parameter to search by. **Returns** picks **Full Description** or **Summary**, for entities and locations.
- **Template Settings.** **Template** is the text to return. Insert a parameter chip where the AI's value goes. Scene chips and placeholder chips fill in too.
- **Script Settings.** **Script** is JavaScript. It reads `args` and the same names a world script reads, and returns text, or any other value as JSON. A script runs in a sandbox and stops after one second.
  - The script can't write: see [What a Script Can Read](#what-a-script-can-read). The ⓘ next to **Script** opens **What a Script Can Read**, which lists every value.
  - The **Variable** menu opens level by level on **Arguments** and the other names, then your world's names, then their fields. Select a field to insert its full path.

On a World Tool, **Script Settings** also has **Timing**, and **Reply** and **Stack Calls** for the two later timings. See [How to Make a Tool That Changes the Story](#how-to-make-a-tool-that-changes-the-story).

When you switch the **Handler Type**, the editor keeps the settings of the other types until you close it.

### What a Script Can Read

This section is for your own Tools. A World Tool's script reads what a world script reads, plus `args`. See [World Tools](ScriptsGuide#world-tools).

A script reads `args` and the same globals a world script reads. Each entry has the shape that the [Scripts Reference](Scripts-Reference) gives it. Every value is read-only.

| Name | What it holds | Scripts Guide |
| --- | --- | --- |
| `args` | The values the AI sent | [Args](#args) |
| `entities` | Every entity in the game, discovered ones included, with `location`, `following`, `description`, `summary` and `aliases` | [Entities](Scripts-Reference#entities) |
| `locations` | Every location by name, with `present` | [Location](Scripts-Reference#location) |
| `location` | The entry of the current location | [Location](Scripts-Reference#location) |
| `memories` | The Memory panel's rows, oldest first | [Memory](Scripts-Reference#memory) |
| `dictionaries` | Every dictionary, with `entries`. Disabled entries read `enabled: false` | [Dictionaries](Scripts-Reference#dictionaries) |
| `items` | Every item in the world by name, with its placeholders and its Item Instances in play | [Items](Scripts-Reference#items) |
| `currencies` | Every Currency by name, with `balance()`. A Tool can't call `pay()` | [Currencies](Scripts-Reference#currencies) |
| `stats`, `traits`, `placeholders`, `persona` | The global stats and traits, the placeholders, and the persona | [Stats](Scripts-Reference#stats), [Traits](Scripts-Reference#traits), [Placeholders](Scripts-Reference#placeholders), [Persona](Scripts-Reference#persona) |
| `clock` | The story clock. It reads the opening outside a game | [The Story Clock](Scripts-Reference#the-story-clock) |
| `turn` | The player's action and the turn number. A call the AI makes in a turn reads that turn | [Turn](Scripts-Reference#turn) |
| `notes` | The player's notes as one text | [Notes](Scripts-Reference#notes) |
| `console` | `log()` | None |

A Tool script has none of the calls that write. Each of these calls is a "not a function" error:

- `memories.append`, `memories.pin`
- An entry verb or an item verb
- `location.move`, `entities.<Entity>.move`, `follow`, `unfollow`
- `diary`

`currencies.<Currency>.pay` stops the Tool with an error too.

A write to a field is ignored and the read keeps its value. The Tool does not fail, and **Try It** lists the write as ignored. `self`, `owner`, `trait`, `narration`, `player`, `discover` and `clock.advance` are not available.

In the World Editor and outside a game, `memories` is an empty list and `clock` reads the opening. The sample world in Settings keeps a played state with a persona, notes, three memories and day 3 evening. Its `turn` reads `"Look around."` at turn `4`.

#### Args

`args` holds the values the AI sent, one member for each parameter that has a name. An optional parameter is missing when the AI leaves it out. A **One of a List** parameter holds one of its options.

#### Moving an Old Script to the New Names

A Tool script has no `world` or `scene`. When Settings loads, and on each Tool import, the app rewrites each old form that has an exact new one:

| Old form | New form |
| --- | --- |
| `world.entities` | `Object.values(entities)` |
| `world.locations` | `Object.values(locations)` |
| `scene.location.id`, `scene.location.name` | `location.id`, `location.name` |
| `scene.time.elapsed` | `clock.elapsedHours` |
| `scene.stats.<Stat>` | `stats.<Stat>.value` |
| `scene.notes` | `notes` |

A form with no exact new one stays as written. The editor underlines it and names the new form in the hover text:

| Old form | New form |
| --- | --- |
| `world.dictionary` | `dictionaries` |
| `scene.location` alone or any other field of it, `scene.traits` | `location`, `traits` |
| `scene.time` alone | `clock` |
| `scene.stats` alone or called | `stats` |
| `scene.persona` | `persona.name` |
| `scene.present` | `location.present` |
| `scene.inScene` | `inScene` on each `entities` entry |

The rewrite doesn't change a `world.entities` or `world.locations` read in two cases:

- The script returns, stringifies or spreads an item from it.
- The script reads `.placeholders` from an item.

An item has a new shape: a location has `starting` and full `present` entries, and an entity has more fields. Check such a script by hand.

The rewrite never changes `world.dictionary`. The new `entries` map keys by entry name. Of entries with one name, an enabled one stays, else the later one. The map lists disabled entries too, which `world.dictionary` left out. Filter on `enabled` to match it.

The same load also rewrites `memory.add(` and `memories.add(` to `memories.append(`, `memory.pin(` to `memories.pin(`, and `diary("Mira", line)` to `entities.Mira.diary(line)`. A `diary` call with a computed first argument becomes `entities[expr].diary(line)`.

## Try It
<!-- keywords: try it tab, fourth tab, narrow editor, small window, side column -->
<!-- route: settingsToolEdit.tryIt -->

**Try It** shows on the selected Tool and next to the editor. See [How to Try a Tool](#how-to-try-a-tool). In the editor it runs the Tool as it would save, so you can test a change before **Save Tool**.

When the editor is narrow, **Try It** leaves its column and becomes a fourth tab. Your values and the last result stay when you switch to another tab and back. When the editor widens, **Try It** returns to its column and the editor opens the tab you used last.

## Related

- [📜 Prompts](Prompts): prompt presets, which carry the **Enabled** switches
- [⚙️ Settings](Settings): the **Tools** row in the **Output** tab, and the text endpoints
- [🧮 Scripts Guide](ScriptsGuide): the other place you write JavaScript for a world
