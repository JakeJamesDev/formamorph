# Formamorph

Browser AI text-RPG: authored worlds played through an AI narrator against any OpenAI-compatible endpoint. Glossary of project-specific terms; keep implementation details out.

## Language

**AI Stream**:
The module that turns one **AI request spec** into a typed async event stream (delta / reasoning / debug / done) over SSE, absorbing all endpoint protocol quirks.
_Avoid_: fetch helper, completion client

**AI Request Spec**:
The complete, plain-value description of one AI call — prompt, messages, resolved endpoint, sampler, reasoning preferences — built from a settings snapshot; everything the **AI Stream** needs, nothing live.
_Avoid_: request options, config

**Thinking Room**:
The fixed number of tokens one reasoning strength buys a thought, from Minimal's short room to Max's long one. Model Default reads as Medium. The prompt's strength sets it; neither its Answer Cap nor the endpoint's Max Output does.
_Avoid_: headroom, thought budget

**Thought Ceiling**:
The output cap of a call that reasons with no budget on the wire, and of Inline narration: the Answer Cap plus the **Thinking Room**. A thought that reaches it before an answer is a cut thought.
_Avoid_: max tokens

**Request Transport**:
The module that carries one AI request from spec to final text, outside React: resolves the endpoint, offers **Tools**, runs the **AI Stream** and its tool rounds, strips reasoning, records parity, and classifies failures. Reports what it sees through one sink; it never touches the screen.
_Avoid_: request adapter (the Turn Pipeline's slot the transport fills), makeAIRequest, AI client

**Narration Stream**:
The module between the **Request Transport** and the screen that turns streamed narration into sentence events — opened, display text, each completed sentence once and in order, retract, finished, canceled. The reveal, read-aloud, the scene list and history persistence each listen to it.
_Avoid_: sentence splitter, narration sink, reveal feed

**Background Pass Queue**:
The module that runs the silent passes a turn leaves behind — discover, digest, diary — while no turn and no scene render is running. It keeps one dependency: a new character's diary waits for that character's discover; a name that will never become an **entity** gets no diary. Independent passes run together when Concurrent Requests is on, and one at a time, in that order, when it is off. A pass that fails is set aside for the rest of the idle window. A running pass finishes when a new turn starts; leaving the game or loading a save cancels it. A memory or character regenerate waits behind it and holds it while it runs.
_Avoid_: drainer, idle loop, background worker (the embedding batch is not one of these)

**Prompt Preset**:
One full set of the text the app sends for each AI request, with its section style, **Tuning**, **Endpoint Routing**, Overview and **Tool** switches. A built-in one is read-only and has no Tuning or Endpoint Routing. The player's own can be shared as a file or a community listing. A duplicate holds everything the original holds except its link to a listing. When a shared preset replaces a held one, whatever a shared preset can never carry stays.
_Avoid_: Preset alone (a **World Option** type), prompt set, profile

**Tuning**:
The per-prompt request options a **Prompt Preset** holds: samplers, reasoning, reasoning budget, max output, attachments and verbatim turns. It is shared with the preset. **Endpoint Routing** is not part of it.
_Avoid_: options (the tab, which also shows the endpoint), overrides, parameters

**Endpoint Routing**:
A **Prompt Preset**'s choice of text endpoint for each prompt; a prompt without one uses the active endpoint. It names endpoints on this device, so it is never exported or published.
_Avoid_: pin (a **Pin** is a placeholder's), endpoint override

**Tool**:
A function the AI may call during a request to get information it does not have, such as an **entity**'s full entry. A catalog or user Tool is defined once in settings and enabled per prompt preset; a **World Tool** lives on a world. Each is offered only to the prompts it names, and only on endpoints known to support tools. A Tool in settings is read-only: it never changes the world or the playthrough. A **Formaquestion Tool** is the same shape in a second list, switched per device for the help request.
_Avoid_: function (wire-format word), instrument (a Test Bench part)

**World Tool**:
A **Tool** stored on a world (`World.tools`), edited in the World Editor's Tools tab and exported with the world. Every playthrough of that world offers it, after the catalog and user Tools, whenever the global Tools switch is on; prompt presets do not list or switch it. A World Tool whose name matches a catalog or user Tool replaces that Tool in its world, for every prompt. Two World Tools in one world cannot share a name.
_Avoid_: author Tool, custom Tool, bundled Tool

**Formaquestion Tool**:
A **Tool** of the player's own that the help answer request offers. A separate list from the gameplay Tools, with a switch per device and no prompt preset; the gameplay Tool store never holds one, and a gameplay Tool never shows in **Formaquestion**. It reads the full open world in the editor, the **Player View** in the game, and an empty Tool Snapshot on every other screen. Imports and exports with the Tool pack file. Cannot take a fixed function's name, such as the guide lookup's.
_Avoid_: help Tool, custom Tool, assistant Tool

**Tool Handler**:
The part of a **Tool** that runs when the AI calls it: a Lookup (searches world data), a Template (returns chip text), or a Script (sandboxed code that reads the world and the current scene).
_Avoid_: resolver, source

**Template**:
Starter code with slots that a script box's **Templates** menu fills in and inserts as plain code, with no link back. Each has a kind (Script for a stat's script boxes, World Script for a world script's box, World Tool for a **World Tool**'s Script box) and a list of the timings it runs in; a box lists the templates of its kind and timing. Built-ins ship read-only; the author's own live in one local library and one pack file for every kind. A `param` slot, World Tool only, picks one of the Tool's Parameters. A `location` slot picks one of the world's locations. Not the Template **Tool Handler**, which returns chip text.
_Avoid_: snippet, preset, recipe, example

**Formaquestion**:
The help window that a player can open on every screen. It holds the player docs, a search over them, and a field to ask a question that the connected AI answers from the docs. It never edits a save or a setting. It changes the open world or the screen only through an action the player clicks on an answer, and writes only in a World Editor: Insert writes a code block into the open script home, an entity card's Add puts a drafted **entity** at the root of the open world, and Take Me There opens a screen (ADR-0015). A request carries the docs, the current **Surface**, and world text from the open world while Read the World is on: in the World Editor, the page of the item open in the editor and the sections of the **World Index** that match the question, unsaved edits included, in a world block with a budget of its own; in the library's entity and dictionary editors, the same from the open item alone, which replaces the World Editor's world while they show; in game, the matching rows of the **Player View**, the dictionary entries that fire, and the story so far in a block of its own. A **Formaquestion Tool** the player turns on and the code test, a fixed function offered on code turns that checks and test-runs the AI's scripts, read the open world too: the full world in the editor, the Player View in game (ADR-0011, ADR-0014).
_Avoid_: help chat, assistant, help bot, wiki (the web copy of the docs)

**Intent**:
What a **Formaquestion** question asks for, one of five: Chat (small talk, not about Formamorph), Help (a Formamorph question with no code), Code (scripts and stat code), World (the open world and its lore) and Create (a request to make an **entity**). The **Intent Classifier** gives it, and it decides which blocks and functions the answer request carries. A question has one Intent; one with two asks takes the first ask's.
_Avoid_: route, category, mode

**Intent Classifier**:
The **Formaquestion** request that gives a question its **Intent** before the answer request, sent alongside the pick requests. It reads the question, the last exchange and the **Surface**, and has its own prompt, sampler pins and endpoint. A reply that names no known Intent sends the full request. A setting turns it on; the player sees it as Sort Questions.
_Avoid_: router, sorter

**World Index**:
The open world's authored parts as sections in the **Docs Index** shape, one page per item: **entities**, locations, **items**, **Effects**, **Placeholders**, traits, stats with their code, world scripts, **World Tools**, dictionaries, dictionary entries and the world prompts, plus two shared pages: World details, and Equipment (slots, Bodies, Currencies and the player's starting items). While no item is open in the editor, a help request also carries one line with the names on the open tab; it is no page and no source. In text, a Placeholder reads as its authored chip, and its own page gives its values and what pins it. An **entity** or **item** page also lists its own, with their values and weights, and so does a dictionary page, which names its entries. **Formaquestion** ranks it with the same sources as the guide, as a second pool. Built from the World Editor's live world, and rebuilt when a slice changes. A library editor builds one from its live draft alone: the draft's own pages and the placeholders it carries, and a part the draft names but does not hold reads as not in this library item.
_Avoid_: world search index, lore index

**Player View**:
What the player has met in one playthrough, in player text only: the **Met** entities (an unmet **stranger** only under a scene alias the player saw, never its true name), the current location and every location a turn recorded, the items the player held or saw visible where they stood, the visible stats and the player's own active traits. It holds no AI description, AI summary, diary, script memory line or hidden content. It reads the current snapshot and the snapshots before it, so an undo moves it back. The in-game world that **Formaquestion** reads (ADR-0014).
_Avoid_: player world, known world, spoiler-safe world

**Mascot**:
The optional character beside the **Formaquestion** chat. It is a rig: a base image and an ordered list of layers, each an expression (one at a time, picked by the AI through the face call) or a state (any number stacked), each drawing its overlay images in order. The app sets its look at three moments through the Initial Look, Idle Look and Thinking Look rows, each a pick of one expression and one state. A Mask, dragged on the Preview, sets the head view. A transition (None, Dissolve or Jelly) moves it on each change of look. On by default, and it implies the minimal chrome. Exports as a mascot card.
_Avoid_: avatar, assistant character, sprite

**Voice**:
The **Mascot**'s prompt text, the **Voice** row of the Mascot tab: the line the Mascot Voice help chip sends while the mascot is on, so the answers sound like the character. Travels in the mascot card.
_Avoid_: persona (the player-slot entity), personality, tone setting

**Docs Index**:
The player docs bundled into the app, split into sections at their headings, with three operations: list the contents, search by keyword, and get sections by id. It needs no network and no model. Help topics are not in it.
_Avoid_: knowledge base, embeddings, docs database

**Search Source**:
One way a help question finds its docs sections, with its own on/off switch in the help session: Keyword (the **Docs Index** search), AI Search (one request in which the model chooses sections from the guide's headings), or Semantic (sections ranked by meaning, with the embedding model on the device). The rankings of the sources that are on merge into one. The Search tab uses Keyword and Semantic.
_Avoid_: retriever, provider, search mode, lookup (the docs lookup function of lookup mode)

**Surface**:
A screen, a dialog or a tab that a player can have open, named by one id. The surface registry holds the ids that are open now, and the surface map ties each player-facing id to the docs section that explains it.
_Avoid_: view, page, route (dev-router words), screen (one kind of Surface)

**Connection**:
An authored travel link between two locations — one-way or two-way. A Connection has one leg per direction of travel, and each leg carries its own optional Travel Hint. The narrator gets the hint of the leg the player travels. Where a Connection exists between a pair, it replaces that pair's **implicit navigation**.
_Avoid_: edge (internal only), path, route

**Auto Arrange**:
The explicit command that computes a fresh layout for a **Group**'s direct children, optimized for **Connection** readability. The only automatic layout — nothing on the **Locations Canvas** moves without it or the author.
_Avoid_: auto layout (as a live behavior), nudge

**Entity**:
Any world inhabitant the narrator can reference — person, creature, plant, or object.
_Avoid_: character (too narrow)

**Stranger**:
An **entity** the player has not met. Only an entity with a Stranger Name or a Stranger Description can be one. One with a Stranger Name hides its true name: the player sees it under the latest alias the story gave it, else its Stranger Name. When the alias and the Stranger Name are both blank it has no label and no player surface shows it, except the **map**, where it is an unknown "?" entry. One with only a Stranger Description shows its true name everywhere; only its description and the view that opens differ until met. User copy says "stranger" and "the name you know"; "label" stays internal.
_Avoid_: unknown entity, hidden entity

**Met**:
Whether the player knows who an **entity** is. An entity starts met in any of these cases:
- It has neither a Stranger Name nor a Stranger Description.
- It has a relationship with the played **persona**, on either side.
- One of its Known In picks is one of the persona's Locations or contains one. Nearby and Nowhere pick nothing.
- It is a runtime character.

Otherwise the player meets it when the story names it while it is here. A name inside dialogue counts. A met entity stays met. The Met set lists every met entity, wherever it is. The Help window lists every entity whose name the player knows: the Met set plus each unmet entity with no Stranger Name. The **map** follows **On Map**.
_Avoid_: known, discovered, revealed

**On Map**:
How the player's **map** shows an **entity**: Always (the default), Once Met, When Nearby, or Never. A **met** entity, or one with no Stranger Name, shows under its true name. An unmet **stranger** shows under its stranger label in the player's place and **Nearby** places, and as an unknown "?" elsewhere or when it has no label. Once Met keeps an unmet entity off the map. When Nearby keeps the entity off places outside that reach, met or not. Never keeps it off the map always.
_Avoid_: map visibility, map presence, hidden on map

**In Scene**:
The **entities** here that took part in the story in one of the last 3 turns. An entity takes part when the prose shows it or the planner casts it. A name inside dialogue does not count. When the player moves, only followers keep the turns from before the move. An entity that leaves the player's place is out of scene at once. The In Scene set feeds the stat picker, the Traits tab and Give.
_Avoid_: present, visible, participants

**Turn Participant**:
A character that a stored turn records as having taken part, known by its id, with the name it had then. After a rename it is still the same character. **In Scene** reads the Turn Participants of the last 3 turns.
_Avoid_: past cast, participant name

**Generic (entity kind)**:
An **entity** met in several places at once: a herd, a swarm, an enemy type, one Mimic in each dungeon. Every **Start** runs at the same time as its own **Generic Entity Instance**, each on its own **Schedule**, but it is one entity with one set of stats, inventory and memory. Two Generic Entity Instances in one place count once. It is never pulled and never follows.
_Avoid_: Group (entity kind), Everywhere Listed

**Unique (entity kind)**:
An **entity** that is one body in one place. One of its **Starts** is rolled per playthrough, and its **Schedule** moves it through the day. Not the Unique mode of a placeholder chip.
_Avoid_: Individual, One, random presence

**Routine**:
One way an **entity** with a kind lives: a name, a Requires gate, its own **Traversable** and its own **Starts**. An entity holds an ordered list of them, and in play the first whose gate holds applies. An entity with one Routine and no gate behaves as one set of Starts. Also the name of the editor's Routine view, which edits them.
_Avoid_: behavior, mode, schedule set

**Start**:
One beginning of an **entity**: a place plus a **Schedule**, in one **Routine**. At new game a **Unique** entity rolls one Start by weight for every Routine and keeps each roll for the whole save; when another Routine applies, it swaps to that Routine's roll and never rolls again. A **Generic** entity runs every Start of the applying Routine. A Start with an empty Schedule stays at its place.
_Avoid_: spawn, presence

**Generic Entity Instance**:
One standing body of a **Generic** entity: one per **Start**, at one place at a time. It is not a separate entity.
_Avoid_: presence (that is every place an entity can be), Instance, Generic Instance

**Position**:
Where an **entity** stands now in the running game. A **Unique** entity has one; a **Generic** entity has one per **Generic Entity Instance**. An entity with a kind and no Position stands nowhere.
_Avoid_: location (of an entity), current place

**Sample Placement**:
Where authoring places each **entity** at the start of the story, from the first **Routine** whose gate holds there: a **Unique** entity from its first **Start**, a **Generic** entity from all of them. It places at the world's Default Time, else 8 AM (the Test Bench's Opening Pool at each Opening's Time), and leaves out the locations that are off. Previews, the **Test Bench** and Test Code read it, so they show one stable cast.
_Avoid_: opening cast, preview position

**Presence**:
Every place an **entity** can be under any of its **Routines**, each with its reasons and the Routine each comes from: it begins there, a **Schedule** row names it, or **Traversable** lists it. Player's Starting Location counts as each starting location. A row place with no path from its **Start** is left out.
_Avoid_: reach, membership, locations (of an entity with a kind)

**Start places**:
The places an **entity** can begin: the place of each of its **Starts**, with Player's Starting Location counted as each starting location.
_Avoid_: spawn points

**Schedule**:
A **Start**'s daily routine: rows of a time and an action (**Stay**, **Wander**, **Patrol** or **Away**). A timed row beats the All-day row for its hours; in hours no row covers, the character stays at its Start's place.
_Avoid_: movement

**Stay**:
A **Schedule** action: the character is at one place for the row's hours.
_Avoid_: Stays Put

**Wander**:
A **Schedule** action: the character moves among weighted places, idling a fixed time at each before a new pick.
_Avoid_: Moves Between, roam

**Patrol**:
A **Schedule** action: the character walks a list of stops in order, idling at each, then loops to the first.
_Avoid_: route, circuit

**Away**:
A **Schedule** action with no place: for the row's hours the character has no **Position**, so it is in no scene, not here, not **nearby** and not on the **map**. It still exists: its stats, regen, traits and scripts run, and contexts that need no place, such as the entities known here, keep it. A follow already running continues, led anywhere its **Start** connects to; narration can't call it over and it won't start following. An **entity** whose **Routines** all fail is Away all day. To take an entity out of the world instead, use the **Enabled** gate.
_Avoid_: offstage (a stranded entity, which also leaves the known-entity lists), hidden, gone

**Strict**:
A **Schedule** row flag: during the row the character can't be called over by narration and won't start following the player. A follow already running continues.
_Avoid_: locked, busy

**Traversable**:
The places a **Unique** entity may go beyond its **Schedule**, or Anywhere, set per **Routine**. Pulls and follows reach only the places its **Start**'s Schedule uses, in any row, plus the applying Routine's list. An empty list means Schedule places only.
_Avoid_: range, Can Follow

**Hide**:
The player's temporary choice to treat an entity at one location as **Away**. It covers every copy of a **Generic** entity there. The entity keeps its true place, which only the position engine, the save and the Hide itself read; every other reader finds no **Position** there. A **Generic** entity's picture still follows the copy that stands there. The entity's **Routine** runs on. It ends when the player shows the entity or names it in an action, when the player leaves, when no body of the entity is left there, or when a **script** moves it or makes it follow. **Away** is authored in a **Schedule**; a Hide is the player's, and it is saved with the turn.
_Avoid_: Away (authored in a **Schedule**), Remove (deletes a runtime character), hidden entity (a stranger)

**Look Around**:
Everyone here the player would see if they looked around: **In Scene** first, then the quiet ones and the ones the player hides, in cast order, each under their label. It feeds the Entities tab.
_Avoid_: scene list, roster

**Item**:
An authored kind of object in the world's Items list, such as a sword or a potion. It has the **entity** description fields, images and **placeholders**, and its own Value in a **Currency**, Stackable, **Uses**, **When Empty**, **State**, Bound, Slot, Unidentified Name and Unidentified Description. An Item never joins the roster or the stat pass. Its placeholders roll once per playthrough, shared by every **Item Instance**.
_Avoid_: object, thing, entity (for an item)

**Item Instance**:
One item in play, kept in the save. It has an Owner or lies at a location, a quantity, an equipped state, a visibility, its uses left, its **State** and whether it is unidentified. Always written in full.
_Avoid_: Item Copy, copy (that is a placeholder Copy)

**Modifier**:
One change to a stat facet (value, min, max or regen), a trait or a **Body**: a holder, a target, an amount, a source and a lifetime (Instant, while its source holds, timed, or Permanent). One settle lands every Modifier, and the save keeps the timed and Permanent ones in one Modifier ledger as Modifier copies. A copy records the value it moved and reverses exactly that; min, max and regen derive from the copies in force. A named **Effect**'s application is an **Effect Copy**.
_Avoid_: buff, bonus, stat effect

**Effect**:
A named, timed condition in the world's Effects list, such as Poisoned or Blessed: a package of **Modifier** rows with identity. It has a description, a default duration (Instant, Permanent or story time), and one `modifiers` list in the author's order: stat rows that move a stat's value, min, max or regen, trait rows that hold a trait from the holder's own list, **Grant Skill** rows, and at most one **Body** row. The rows have no duration of their own. An Apply Effect row on an **item** or trait, or a **script**, applies it at a power that multiplies its stat rows, with an optional duration. Its per-source switch keeps one copy chain per applying holder. A Hidden Effect acts as any other, but no panel, tooltip or player log line names it, its diagnostics included. Each Effect's Tell the AI switch, on by default, sends its name and description to the narrator through the `<EFFECTS>` chip while the player or an **In Scene** entity holds it; a Hidden one goes marked unknown to the player. Effects live in the World Editor's Effects tab, under Combat.
_Avoid_: buff, debuff, status, condition (as a term), effect (lowercase: an item effect row)

**Skill**:
A named action in the world's Skills list, such as Heal or Drain Life. It has a description for the player and one for the AI, a cost in one of the user's stats, a cooldown in story time, a **Condition**, a target kind, a Where (Combat, Out of Combat or Both), a success chance and one list of result rows in the author's order. A result row changes a stat at once (value or max), applies an **Effect**, or removes Effects by Effect or by tag, and acts on the target or on the user. A stat amount or an Effect's power can grow with **Stat Terms**. Anything timed, and any trait or **Body** change, comes from an applied Effect. Its When Used **scripts** run once per **Skill Use**, on a hit and on a miss, after the turn's item scripts. The user is whoever uses it, and a Condition with no owner reads the user. An **entity** lists the ids of the Skills it has; the played persona's are the player's. A **Grant Skill** row gives one too. Skills live in the World Editor's Skills tab, under Combat.
_Avoid_: ability, spell, move, power (that is an Effect's power)

**Stat Term**:
One stat reading that a **Skill**'s result row adds to its base: whose stat (the user's or the target's), which stat, which part of it (value, max, missing amount or percent full) and a signed multiplier. A row's **scale** holds its terms, an optional At Least and At Most, and for a stat row the direction (raise or lower) and whether it rounds. The row's own amount or power is then the base. The sum stops at 0 before it rounds, and the limits apply last. A stat its holder lacks, a switched-off stat and a Global Stat read as 0. An entity's switches are those the turn was sent with; a use queued in the Skills tab reads them as they stand.
_Avoid_: formula, bonus, stat modifier

**Grant Skill**:
A row on a trait, an **Effect** or an **item** that gives its holder a **Skill** while the source is in force: the trait is on, the **Effect Copy** is held, or the item is owned or equipped. An item row takes only those two Whens. An Instant Effect keeps no copy, so its row grants nothing. What a holder has is worked out on each read and never saved: the row is not a **Modifier**, and a save's copy of a trait leaves it out. So a **Cooldown** outlasts a lost grant. A Skill from several places is held once.
_Avoid_: skill modifier, learned skill

**Skill Use**:
One use of a **Skill** by one user on its targets. The first check that fails refuses it, in this order: Where, no valid target, **Condition**, **Cooldown**, cost. A use that passes pays the cost, starts the Cooldown and rolls once against the success chance; a miss lands no result rows. A hit lands in a fixed order: the cost, then Remove Effects, then the other rows. Every **Stat Term** of one use reads the stats from before its cost, and each target gets its own result. A scaled result of 0 still counts as the Skill's change, so the stat pass does not move that stat that way. Out of combat it reaches over the player and everyone present. The roll comes from the **Playthrough Seed**, the turn number, the user and the Skill, so the same use on the same turn always rolls the same. A use the player queues in the Skills tab waits in the **Action List** and lands at Send, before the Before the AI scripts.
_Avoid_: cast, activation, skill check

**Skill Outcomes**:
What each **Skill** of the player and of everyone present would do if used this turn: hit, miss, or refused with its reason. The engine rolls them before the planning calls, again after an On Call write lands, and the narrator and the planning calls read them as the Skills block. A Skill already used this turn shows how that use ended.

**Skill pass**:
The request after the narration that names which **Skills** the story used, by whom and on whom (prompt "Skill Updates", request type `skillUses`). It goes out only when the **Skill Outcomes** hold a hit or a miss. The engine lands each use with the outcome the narrator was told, after the **Inventory pass**'s changes and before the stat deltas, with no second check. A refused Skill lands nothing and logs why. The turn keeps its landed uses, and a stat re-roll lands them again without the pass.
_Avoid_: skill detection, skill tracker

**Cooldown**:
The story time before one user can use one **Skill** again. The save keeps the time each one is ready, by the holder's Modifier ledger id and the Skill id. A Cooldown is ready at its exact time and is dropped once the story clock reaches it, as an **Effect Copy** ends: a clock edit forward ends the ones it reaches, and a clock edit backward changes none.
_Avoid_: recharge, timer

**Playthrough Seed**:
A random text a new game makes once and its saves keep, which every **Skill Use** roll and every start placement reads. A save without one gets one on load.
_Avoid_: world seed, RNG state

**Effect Copy**:
One application of an **Effect** held by one holder: a **Modifier** copy in the save's Modifier ledger, with its start, its end time (none for Permanent) and the value it moved. It ends once the story clock reaches its end time, in the **Turn Landing**, and reverses exactly the value it moved. Min, max and regen derive from the copies in force. A second application of a held Effect follows its **Stack Mode**.
_Avoid_: instance, stack, active effect

**Stack Mode**:
What a second application of an **Effect** does to a holder who has it. **Refresh** (the default) restarts the copy's time from the new duration. **Extend** adds the new duration to the time left. **Stack** starts a separate **Effect Copy** with its own time and rows, up to an optional max; at the max the oldest copy ends first, Permanent or not. Under Refresh and Extend a Permanent copy stays Permanent, and a Permanent application makes a timed copy Permanent. Under Refresh and Extend, an application with lower power than the held copy is refused; Stack gives each copy its own power. With the per-source switch, the mode applies within each source's chain. The Effects list shows a stacked Effect once, with its copy count, soonest end and total stat changes.
_Avoid_: stacking rule, reapply mode

**Action List**:
The player's panel actions since the last turn, newest last, shown in a tray above the action box. Its shown entries go to the narrator with the next action; the list then closes. Only the newest landed entry can be undone. A queued **Skill Use** waits in the list instead of landing: Undo, reversal and merge skip it, and it can be canceled anywhere in the list.
_Avoid_: action queue, pending actions, history

**Listed Action**:
One entry in the **Action List**: a panel action's facts, a hidden flag, a count of back-to-back repeats, and the game state from just before each repeat. Undo restores that state. An action that exactly reverses the newest entry undoes it instead of adding one. The clock kind records a story clock edit by its `from` and `to`; back-to-back clock edits merge into one entry, and a merge back to the entry's starting minute undoes it.
_Avoid_: action log entry, pending action

**Action List Runner**:
The module every listed panel action enters through. It refuses an action while the AI runs, a past page is open, or an earlier action's runs go on. It undoes the newest entry when the action reverses it, lands the action through its kind's handler, and adds the **Listed Action**. After a stat re-roll it lands the live list again through the same handlers.
_Avoid_: action list manager, panel action handler

**Use**:
The one action on an **Item Instance**: drink, read, blow, spend. It runs the **item**'s After Use effects and When Used scripts, then spends one of the instance's **Uses** when the item has them. An item can be used when it has Uses, After Use effects, an After Use Effect or a When Used script. A runtime item's use removes one.
_Avoid_: consume, activate

**Uses**:
How many times one **Item Instance** can be used before it is empty. Blank means unlimited. Each instance counts its own; an item with Uses 2 or more never stacks.
_Avoid_: charges, doses

**When Empty**:
What an instance's last use leaves: Stays (the instance at zero uses, ready for a recharge), Gone (removed), Becomes (one carried instance of another authored item for the same owner) or Changes **State** (the instance at zero uses with a new State). It applies only while **Uses** is set; blank reads as Gone.
_Avoid_: consumable, on empty

**State**:
A short free-text word one **Item Instance** holds, like an **entity**'s Type: sealed, lit, soaked. The **Item** holds the starting State. The Inventory pass and **scripts** change it; the Inventory tab only shows it. Instances with different States never stack; the compare ignores case and surrounding spaces. Blank means none.
_Avoid_: status, condition (that is a Requirement's)

**Unidentified**:
An **Item Instance** that shows the player its **item**'s unidentified face: the Unidentified Name and Unidentified Description, each falling back to the normal value when blank. An item with either field starts every instance unidentified. It is apart from visibility, so a hidden instance can be unidentified too. A reveal on a visible unidentified instance identifies it. Its effects apply; the narrator sees both faces.
_Avoid_: unknown, mystery, disguised

**Placement**:
An authored starting **Item Instance**: where it goes (the **Persona**, an **entity** or a location), a quantity, Hidden, and a source. The source is one **item**. A new game's seed turns each Placement into Item Instances.
_Avoid_: spawn, starting item

**Currency**:
A kind of money in the world's ordered Currencies list, with one **Backing**. An **item**'s Value is priced in one Currency, or none. The first in the list is the Default, which a new item takes. An item with no Currency has no price, whatever its Value holds.
_Avoid_: value unit, money type

**Backing**:
What holds a **Currency**: a stat, **Items**, or nothing, for a name only. A stat backing lists each stat once: a **Global Stat**, a stat a **Persona** links under its original id, or a Persona's own stat.

**Currency Item**:
A row of an Items-backed **Currency**: a Stackable **item** and its worth in the base unit. The smallest Currency Item is worth 1, no two share a worth, and an item is a Currency Item of one Currency at most. The Breakdown reads an item's Value as Currency Items, largest first, such as "1 Gold, 5 Copper".
_Avoid_: denomination

**Balance**:
What an owner holds in a **Currency**, or that the owner is untracked, which is never the same as 0. **Currency Items** count the visible, identified instances at the owner, and the player always tracks them. An **entity** tracks them when a **Placement** of one of the Currency Items starts at it. A stat counts for whoever has it, and a **Global Stat** counts for the player alone. A name-only Currency tracks no one. Players read it as **Money**.
_Avoid_: wallet, funds

**Slot**:
A name in the world's slot list where an **item** is equipped, such as Main Hand or Ring. A slot has no capacity of its own: each **Body** that holds it gives it one, and one capacity unit holds one **Item Instance**. One list serves every Body, so an item's slot works in any Body that has it.

**Slot Rule**:
An **item**'s **slots**, in order, and a mode. **Either of** takes one of them, the first free or the one named. **All of** takes one unit in each, and the owner's **Body** must hold them all. An **Item Instance** stores the chosen slot, or the first listed under All of; the rule says which slots it occupies. An item without one can't be equipped.
_Avoid_: slot size, two-handed flag

**Body**:
A named, ordered list of **slot** entries, each a slot and its capacity (absent = 1), such as Humanoid with Head and Hand ×2. The world holds an ordered Body list. An **entity** picks a Body, the Default, or None; None gives the owner no slots.
_Avoid_: body type, form, paperdoll

**Body Layout**:
A **Body**'s figure: its **Backdrop** and one **Slot Box** per capacity unit. It is display only: **scripts** and prompts don't see it.

**Backdrop**:
What a **Body Layout**'s boxes sit on: Humanoid, Quadruped, Plain or a Custom Image. Its size is an aspect ratio.

**Slot Box**:
Where one capacity unit of a **Body** entry sits on the **Backdrop**, stored as fractions of the Backdrop. A smaller box draws above a larger one.

**Default Body**:
The first **Body** in the world's list. Every owner without a pick uses it: an **entity** with no pick, a library character and a character the AI introduces. A world with no Bodies has no Default, so no owner has **slots**.

**Body in force**:
The **Body** an owner equips into right now, from the one resolver every slot reader uses. The latest-on active trait row wins, for Body rows as for **Slider Pins** and **Color Pins**, then a **script**'s base Body, then the authored pick. An **entity** reads its own pick. The played **Persona** reads a world persona's own pick, or the Custom Persona entity's under None or a library persona. A pick whose Body is gone reads as the Default.

**Slider Pin**:
A trait row that holds one **Avatar** slider at its Set To value while the trait is active, in place of the player's own value. Bound stats add on top. When two active traits pin one slider, the latest-on wins. A world trait pins the played **Persona**'s Avatar, as does a played **entity**'s own trait; any other entity's trait pins its own model. The editor labels the rows Body Sliders.

**Color Pin**:
A trait row that sets one **Avatar** color (skin, eye or hair) while the trait is active, in place of the player's own. Bound stats blend on from it in OKLab, in stat-tree order. When two active traits set one channel, the latest-on wins. Avatars only; a non-VRM model keeps its colors. The editor labels the rows Colors.

**Persona**:
The **entity** that fills the player slot for a playthrough. It comes from the player's library or from the world's entities that carry the Persona mark. A save names one, or an explicit None.
_Avoid_: player character, user, the Mascot's Voice

**Opening**:
One authored way to start a playthrough, with a draw weight. A world holds an ordered list of them, and a new game draws one by weight. With nothing to draw, the shipped default opening applies. Each Opening is an **Opening Action** or an **Opening Narration**, and an **Others Opening** or a **Self Opening**. An Opening can carry an optional code name, unique within its owner. Unnamed, the editor shows the derived label "Owner · Opening N", and code sees no name.
_Avoid_: cue, opening cue, greeting, first message (the SillyTavern term)

**Drawn Opening**:
The **Opening** a playthrough started from, recorded in the save by its owner and id. A page-one re-roll that draws another Opening replaces it. It reads against the current world, so a renamed Opening reads under its new name, and a deleted one, the shipped default opening, or a save without the record reads as none.
_Avoid_: chosen opening, starting opening

**Opening Record**:
What a playthrough keeps about its own start, so a page-one re-roll gives the same result after a load. It has two parts. The setup holds the player's picks, the ids the start minted and the number of log lines it wrote; only a new game's start writes it. The before part holds the state and the persona from just before page one was sent; every send from an empty history writes it, ahead of the **At Game Start** scripts. A save from before the record has neither, and a load never makes a setup for it.
_Avoid_: initial state, pre-game snapshot, start handle

**Opening Action**:
An **Opening** that fills the player's input box at Start Game. The player can edit it before they send it, and the AI writes page one from it.
_Avoid_: player action (unqualified), prompt

**Others Opening**:
The usual **Opening**: one of the world's own, or one in which an **entity** greets the player. An entity's Others Openings never draw while the player plays that entity. Every Opening is one unless it is marked Self.

**Self Opening**:
An **Opening** written for playing as its owner, an **entity** with the Persona mark. While the player plays that entity, its Self Openings replace every other Opening in the draw. An entity without the Persona mark keeps its Self Openings, but they never draw.
_Avoid_: persona opening, own opening

**Opening Narration**:
An **Opening** that is page one itself. Its text shows as written, and no narration request goes out for it.
_Avoid_: scripted opening, greeting

**Starting Location**:
A location where a new game can begin, flagged by its author. When no location is flagged, every location is one. An **entity**'s **openings** count only when the entity is at the player's Starting Location at the hour the story starts.
_Avoid_: start location, spawn point

**Avatar**:
A VRM 3D model — in the local Model Library, held in a world's Avatar store, chosen for an **entity**, or published as a listing. The kind id in code is `model`; "avatar" in code means **Profile Image**.
_Avoid_: model (in copy), VRM (the file format, not the thing)

**User's Default**:
The **Avatar** choice that shows the player's default Avatar: the library Avatar marked Default, then the first available library Avatar, then none. Device-local, never exported.
_Avoid_: default avatar (as the choice's name)

**Default Avatar**:
The library **Avatar** the player marks with **Set as Default Avatar**. **User's Default** shows it. Copy names it "Default Avatar", matching Default Persona.

**Profile Image**:
The image on an account, shown beside a username. Code calls it an avatar; copy never does.
_Avoid_: avatar (in copy), profile picture, user image

**Supporter**:
An account linked to a Patreon membership at the $5 tier. The server reads the tier from Patreon and keeps it current.
_Avoid_: patron, subscriber, donor, backer

**Supporter+**:
The $10 tier. It has its own badge style, its own name color, and the top section of the **Supporters wall**.
_Avoid_: premium, pro, supporter plus (in copy)

**Supporter Flair**:
What a **Supporter** shows to other people: a badge, a tier name color, a **Profile Image** ring, and a place on the **Supporters wall**. One toggle, **Show Supporter Flair**, hides all of it. No feature depends on it, and a staff account shows only its staff badge.
_Avoid_: perks, rewards, supporter status

**Supporters wall**:
The list of linked accounts with a tier, **Supporter+** first and longer tenure first. It is a page on formamorph.ai and a tab of the Credits dialog, and both render one component. It never lists a Patreon member who did not link.
_Avoid_: hall of fame, donor list, credits

**Supporter Copy**:
A world downloaded from a **Supporter**-only listing, or a library entry saved from one. It plays and edits like any copy, but nothing exports, duplicates, publishes or downloads its media, and backups leave it out. A local-only marker on the stored record carries the listing, the account and the revision.
_Avoid_: locked world, protected world, install (as a noun)

**Patreon link**:
The tie between one Formamorph account and one Patreon user, made in the account settings after the member approves it on Patreon. Unlink removes it at once.
_Avoid_: Patreon login, connection (the AI endpoint word), integration

**Formamorph AI**:
The built-in endpoint preset for **Supporters**, next to the Demo AI. Turns go through Formamorph's server to an AI provider, against a weekly allowance. Its model, context window and output limit come from the **Hosted state** and can't be edited. It is never stored and never probed. Background work pauses once the week's allowance is spent, and the allowance surface says so.
_Avoid_: hosted tier (in copy), premium AI, the proxy

**Hosted state**:
What Formamorph's server reports about one account's **Formamorph AI**: its tier, its state (ready, warned, exhausted, paused, unconfirmed, locked or age gate; unconfirmed keeps the tier and means Patreon has not confirmed the pledge for 7 days), its context window and output cap, its turn time limit, the served model and its capabilities, and the allowance used. The client sets the preset's state from it, and from the refusals the server sends.
_Avoid_: usage, quota, entitlement (the Patreon word)

**Allowance Ring**:
A small ring between Help and Send that fills as the week's **Formamorph AI** allowance is used. It shows while any prompt can send to Formamorph AI. Its figure holds during a turn and moves when the turn ends. Selecting it opens a popover with the usage lines and the **Usage breakdown**, or the state's reason and actions.
_Avoid_: usage meter, quota ring

**Usage breakdown**:
Where one week's **Formamorph AI** use went, as whole percents over seven groups (Narration, Story Planning, Choices, Stats and World Tracking, Inventory, Memory, Help and Editor) plus an Other row above zero. A single prompt at or above the server's breakdown threshold is named under its group. Shown in AI settings, and in the **Allowance Ring**'s popover.
_Avoid_: usage chart, cost split (it shows percents, never dollars)

**Spend subject**:
What **Formamorph AI** spend is counted against: the Patreon membership for a pledge, or the grant for a staff grant. It is not the account, so relinking Patreon or making a new account keeps the week's spend.
_Avoid_: account (for spend), payer, customer

**Formamorph AI turn**:
The calls one player action makes, named by a turn id the server issues on the first call and the client sends back on the rest. A first call is refused once the week's spend reaches the budget. A later call is refused once the week's spend, minus this turn's own, reaches the budget plus a grace of one whole turn's maximum cost, so a turn started under budget can finish and held turn ids buy no extra spend. A turn ends at its time limit or call cap. The client's clock starts when the first call is sent, and it clears the id slightly before the limit, so a late call opens a new turn and faces the first-call check. A null limit means no client expiry.
_Avoid_: session, request group

**Pause**:
The stop on **Formamorph AI** calls once the UTC day's spend reaches the daily ceiling. Every call is refused, started turns included, so a paused day can cut a turn short. A call already streaming finishes. An admin can lift it until 00:00 UTC, and the next day starts unpaused.
_Avoid_: outage, shutdown

**Permissive License**:
The verdict that a VRM's embedded 1.0 metadata grants every right the community catalog needs — everyone may use it, it may be redistributed, modified copies may be redistributed, and commercial use is allowed. Read from the file, never declared. A gate on publishing, not a badge.
_Avoid_: license check (the act), open license, free

**Group**:
The rendered frame of a location that contains child locations on the **Locations Canvas**. Containment is shown by the frame itself, never by lines.
_Avoid_: box, container

**Nearby**:
The distance of a link whose far end the narrator hears about: **entities** there reach context and can be called over. Every implicit link is Nearby, and so is a **Connection** with no distance. Nearby reach is one link from the player's place, in either direction, never chained.
_Avoid_: close, adjacent, reachable (the `<LOCATION|reachable>` chip lists the places one move away, Far ones included)

**Far**:
The distance of a **Connection** whose far end the narrator never hears about: no context, no pulls. Travel and following are unchanged. Stored on the Connection for the pair, both legs.
_Avoid_: distant, blocked, remote

**Implicit Navigation**:
The travel a location gets for free from containment — its parent, children, and siblings — without any authored **Connection**.
_Avoid_: tree edges, default connections

**Like**:
One account's revocable mark on a listing. The public count is the sum of Likes and **Anonymous Likes**. The room sees only that number; staff see the **Likers** behind it and can remove one.
_Avoid_: vote, favorite, star

**Install**:
One copy of the app's local storage, named by a random id. Made on first need, never shown, never put in a URL. It names a copy of the app, not a person and not a device.
_Avoid_: device, client id, install id (the id is the Install)

**Anonymous Like**:
One **Install**'s revocable mark on a listing, given without an account. It counts toward the public number exactly as a **Like** does. Code names the actor rather than the mark: a "guest like" is a press, an Anonymous Like is what it stores.
_Avoid_: anonymous vote, guest vote

**Claim**:
Moving an **Install**'s **Anonymous Likes** to an account, and linking the two. It runs when somebody signs in, and the link is what stops signing out from giving a second like.
_Avoid_: merge, migrate, transfer

**Liker**:
The account behind one **Like**, as the staff list shows it — with how old the account was at the moment it liked.
_Avoid_: fan, voter

**Hidden Gem**:
A world the server picks for its **likes** in the last 60 days, set against few downloads in that window. Up to three at a time, rotated every 12 hours. The app shows them in slots 3, 6 and 9 of page 1 on the Worlds tab, in the plain browse view only.
_Avoid_: featured, spotlight, trending

**Player Store**:
One kind of the player's own data that the app keeps on this device: worlds, saves, library entities, library dictionaries, **Avatars**, Code Templates, or the **Mascots** with their images. Backups and the merge of AppData data carry every Player Store. A cache, a setting and **Supporter** content are not Player Stores.
_Avoid_: category (the dialogs' rows), database, local storage

**Library Arrival**:
An **entity** or dictionary from outside that reaches the player's library: a download, an imported file, or an item a downloaded world requires. One set of rules matches it to the item the library already holds and decides whether it is new, the same, a replacement, or in conflict with the player's own changes. An **Avatar**, a preset and a Mascot do not arrive this way.
_Avoid_: import (files only), download (listings only), install (an **Install** is a copy of the app's storage)

**World Arrival**:
An **entity** or dictionary that reaches a world: from the library, from a file, or from the older copy of a world that an update replaces. One set of rules places its **Avatar**, images and sound in the world's stores. From the library or a file, it also binds its **Blueprints** and placeholders, and removes the chips its text can't hold. A copy the player keeps through a world update keeps its text as it is, and brings the **Blueprints**, **Skills** and **Body** it uses. A cast addition in Enter World does not arrive this way: it stays in the save.
_Avoid_: add, import (each names one path), placement (a **Placement** is a starting item)

**Listing Changelog**:
The author-maintained update history on a published listing (any kind) — a date-sorted list of **Changelog Entries**, newest first. Listing metadata, not world content: it never travels with downloads or exports, and editing it never marks the listing as updated.
_Avoid_: changelog (unqualified — that's the app's own changelog), version history

**Changelog Entry**:
One item in a **Listing Changelog**: an author-chosen title, a markdown body, and an author-set date. Fully editable and deletable by the author after the fact.
_Avoid_: release note, version

**Feature Release**:
A Formamorph release whose last version number is 0 (3.10.0), with or without a pre-release suffix. It ships a Release Summary, and What's New opens once for it.
_Avoid_: minor release, major release

**Patch Release**:
A release whose last version number is above 0 (3.10.1), with or without a pre-release suffix. It ships no Release Summary and shows its **Feature Release**'s in What's New, which stays closed unless the player never saw that Feature Release. The version number alone decides.
_Avoid_: hotfix, point release, bug-fix release

**Locations Canvas**:
The visual node-graph surface for authoring locations — containment as nested **Groups**, travel as arrows. The list view's spatial twin inside the same Locations panel.
_Avoid_: node graph, map view

**Map**:
The player-facing readonly twin of the **Locations Canvas**, shown during the game — same layout and arrows, no editing. Clicking a location travels there.
_Avoid_: canvas (authoring term), world map

**Local Map**:
The small **Map** in the Location tab. It frames the player's place and the places its **Connections** lead to, or the parent and siblings when it has none. A click travels, and the camera holds until a sent turn lands; a re-roll of its choices or stats, or a stopped turn, does not end the hold.
_Avoid_: minimap (the Locations Canvas's full-screen overview), mini map

**List Editor**:
The one editor shell every authoring list runs on: a filter box with the **+** control (a search box in the Entity Editor and Dictionary Editor modals), the tree (or a flat list of matches while a search is typed), and the selected item's detail. Each list plugs in what it shows and how it adds. A panel or modal shows the detail beside the list or pushed over it.
_Avoid_: list-detail (that is only the layout), master-detail, list manager

**Step**:
One entry in the World Editor's history: the records one author action rewrote, as they were and as they became. A typed run, a drag from press to release, and a multi-slice operation are each one Step. Undo and redo move the cursor across Steps. The **Saved marker** sits after the Step last saved.
_Avoid_: action (an author's act, not the record of it), command, undo entry

**History Popover**:
The app-bar control over the open world's **Steps**: a split pill (Undo, Redo, chevron) on desktop, one History icon on mobile. Its list holds the fixed **World opened** row, every Step, the **Saved marker**, and the undone Steps dimmed. A click on a row moves the world to that point.
_Avoid_: undo stack (the stack is the data, the popover is the view), timeline

**Saved marker**:
The row in the **History Popover** after the **Step** the world was last saved at. Saving places it and clears nothing; undo past it makes the world dirty again.
_Avoid_: save point, checkpoint

**World opened**:
The fixed head row of the **History Popover**. Not a **Step**: it does not count toward the cap, and selecting it restores the world as it was loaded.
_Avoid_: baseline (the dirty check's term), initial state

**Report**:
A signed-in user's one-shot ticket flagging a **Report Target** to staff — a category plus optional details. Never public, never a conversation; it ends in exactly one **Outcome**.
_Avoid_: flag, feedback (that's bug/suggestion/question)

**Votable board**:
The feedback types anyone signed in may reply to and vote on: suggestions and questions. A bug is not one: only its reporter and staff reply, and it takes no votes.
_Avoid_: public board (every feedback thread is readable), board post

**Report Target**:
The thing a **Report** points at — a listing (any kind), a comment, or a user profile — captured by snapshot at report time so the ticket outlives the content's deletion.
_Avoid_: subject, reported item

**Outcome**:
The recorded resolution of a **Report**: action taken, or dismissed. Delivered to the reporter as an inbox message with an optional staff note; never names the specific moderation action.
_Avoid_: verdict, resolution status

**Test Bench**:
The World Editor's testing surface hosting every authoring **instrument**, available in both editor modes. Reached through the **Bench Popover** for quick triage, or as a full panel that is either embedded in the editor's list panel or docked beside it (mobile: Sheet). Shows what the harness computes from the authored world, never what the AI will do with it.
_Avoid_: World Lab, dock (that's one chrome, not the feature)

**Bench Popover**:
The **Test Bench**'s quick-triage chrome — the flask button's first stop, hosting only the **World Doctor**'s findings list so an author with a few issues resolves them without opening the full panel.
_Avoid_: mini bench, quick view

**Instrument**:
One tool inside the **Test Bench** — the **World Doctor**, the **Activation Tester**, an inspector. Each answers one author question.
_Avoid_: tool (overloaded), panel

**World Doctor**:
The **Test Bench** **instrument** that lints the authored world's structure — findings grouped by severity, some one-click fixable, surfaced by a count badge. Never judges prose.
_Avoid_: linter (internal only), validator

**Activation Tester**:
The **Test Bench** **instrument** where an author pastes prose and sees what would fire — entity presence and dictionary activation — including non-activations with their near-miss reason.
_Avoid_: matcher preview, dry run

**Media List**:
A world's one store of images and sounds, each a **Media Entry** with a unique name. Entity, location, item, map, backdrop, cover and music fields link an entry by id, so one file can serve many places. Scripts switch what a field shows or plays by naming an entry. Library entities, cards and published entities keep their files embedded; a world converts at the boundary, the way it does **Avatars**. **Remove From Slot** unlinks one place; **Delete From World** removes the entry everywhere.
_Avoid_: asset list, media library (the library is the player's local collection), unlink (names a library entity's linked copy)

**Media tab**:
The World Editor tab that lists every media item in a world (images, sounds, 3D Models and **Avatars**) with its stored size. It shows and manages two stores, the **Media List** and the Avatar store, plus the fields that still embed their files (3D Models, dictionary covers). Copy names the entity, location or dictionary that keeps an item by its name, never as its owner; "owner" is the glossary term for traits, stats and placeholders.
_Avoid_: assets tab, files, owner (for the entity, location or dictionary that keeps a media item)

**Authoring Tour**:
A guided run through the World Editor's Simple tabs in which a new author builds a new world one field at a time, seeing each field's effect in the **In Game** pane.
_Avoid_: tutorial world, walkthrough, world-building tutorial

**In Game**:
The **Authoring Tour**'s pane for one field: the player surface it appears on and the text each AI prompt reads from it, with the author's own text marked. Shows computation only, never model output. Also the one term for "after the game has started": label form In Game, adjective in-game (hyphen only before a noun), prose "in game" or "during the game".
_Avoid_: In Play, in-play, during play, effect preview, preview pane

**Turn Pipeline**:
The module that runs one full turn — plan, AI requests, commit computation — behind one seam; React state stays outside it.
_Avoid_: turn handler, game loop

**Turn Plan**:
The pure, plain-value output of planning a turn: which passes run, with what prompts and token caps.
_Avoid_: turn config

**Turn Commit**:
The computed state delta a finished turn applies — history, clock, stats, discoveries.
_Avoid_: turn state, commit object

**Turn Landing**:
The ordered application of a **Turn Commit** to the game: output-script writes, the Inventory pass, stat changes and stat code, time, follower placement, the stored turn, script memory, the Effect step, settle, item events, the snapshot. One module with three modes: the live turn, the stat re-roll, and the clock edit, which lands a change to the story clock without a turn.
_Avoid_: apply step, turn apply, commit handler

**Running Turn**:
The record of one turn in flight, from send until its **Turn Landing** ends or it is discarded: where its scripts read the place, cast, clock, memories, Options and weather, the names its cast and places have now and had at send, the slices its runs wrote, which a discard puts back, and the run state it carries from one run to the next. None exists between turns or during a choices re-roll, where runs read the live game. A stat re-roll runs as one; a clock edit does not. A run whose Running Turn was discarded writes nothing. So does a run with no Running Turn, or a landed one, once a later discard puts an item slice back (Item Instances, item effects, Modifiers or Bodies). The Effect time, the held writes and the choices hold are not part of it.
_Avoid_: turn refs, current turn state

**Turn Replay**:
The re-making of the latest turn's runs up to its After the AI batch, from its pre-turn state: the start scripts on page one when the **Opening Record** has a setup, the before box, then each On Call write. It owns the stat re-roll, which replays, then calls the **Turn Landing** to land the During AI Output writes and the rest, all in one draft that a Stop drops. The choices re-roll uses its quiet replay, which also runs the During AI Output writes and writes nothing to the game.
_Avoid_: re-roll module, regen replay

**Playthrough Store**:
The module outside React that holds one playthrough's runtime state: every field a save records, the **Action List** included, plus the unsaved state the landings touch. One exists for each mounted game; tests and the **Test Bench** make their own. Landings write it directly. The stat re-roll works on a draft of it and commits once; a Stop drops the draft. Panels read it through per-value hooks. UI state, such as the open tab or the input box, is not part of it: that is in the **Game View Store**.
_Avoid_: game state store, gameplay state (for this module)

**Game View Store**:
The module outside React that holds one mounted game's UI state: the open tab, the input box and its attachments, the reveal flags, the page the player paged back to, and the read-aloud position and sentences. Nothing in it is saved. One exists for each mounted game; tests and the **Test Bench** make their own. Panels read it through per-value hooks, as they read the **Playthrough Store**.
_Avoid_: UI context, view state

**Editor View Store**:
The module outside React that holds what one mounted World Editor remembers but never saves: the open tab, each tab's selection and sub-tab, the Locations view, the folds of each tree, the list filter, the find bar's open state, the field a jump asks for and the open dialog. It also holds what the Test Bench and the Authoring Tour publish for their parts, such as findings, the publish size and the tour step. It holds no authored world data; an unsaved Tool draft stays here until Save Tool writes it to the world. Each mounted editor makes its own. Parts of the editor read it through per-value hooks.
_Avoid_: editor context, editor state

**Authored World Store**:
The module outside React that holds the open world as its author wrote it: the overview and each world list, one value each. A write applies at once, and the parts that read that value redraw together. The world's id, its last saved copy and the unsaved-changes flag are not in it. One exists for each loaded-world provider. World Editor parts read it through per-value hooks; the game reads the whole world through one hook. Undo, save and the unsaved-changes check read the world as last drawn, not the store. A library editor hides it from everything inside.
_Avoid_: world store, world state, game data store

**View Lifetime**:
How long one value of the **Game View Store**, or one run handle of the **Game Actions**, lasts: the session, the play or the turn. A session value stays until the player leaves the game. A play value ends when a load replaces the playthrough. A turn value ends when its turn stops being the latest one: at the next send, a roll back, a regenerate or a load. Every value has exactly one.
_Avoid_: reset scope, clear list, slice scope

**Game Actions**:
The action modules of one mounted game, in seven families: turn actions, scene image actions, page and history actions, clock and panel actions, narration tools, save actions, and new game actions. Each action reads the **Playthrough Store** and the **Game View Store** when it runs, never a render value. One context hands the panels the bound actions object, built once for the mounted game and stable for its life. The mutable handles of a run (abort controllers, the running turn, the re-roll handles, the held choices) live in a run-control holder that Game Actions own; the inputs that are in no store (the authored world, the library persona, the placeholder session) live in a play context that an action reads when it runs.
_Avoid_: handlers, game controller

**Save Actions**:
The **Game Actions** family that loads a save, saves from the menu and autosaves after a turn. A load takes a save id and an optional world id, decodes the save before it changes anything, then replaces the playthrough and ends the old play with no wait between them. A failed load leaves the open game as it was. See ADR-0025.
_Avoid_: load handler, save manager

**New Game Actions**:
The **Game Actions** family that opens a playthrough. A start takes the player's setup picks, builds the whole state with the drawn Opening settled in, then replaces the playthrough once. A start that throws while it builds changes nothing. It fills the input box with an Opening Action, or sends an Opening Narration as page one. The family also redraws page one's Opening, in a new game and on a loaded save, from the same list and with the same result as the first draw. See ADR-0026.
_Avoid_: start handler, game init

**Setup Gates**:
What every gate reads before turn one, under the player's setup picks: the persona, the trait picks, the **World Option** values, the cast, the stats those picks start with, the starting **Item Instances**, and the world's Default Time and Default Weather. A starting equip counts as worn, even when the item's own requirement then leaves it carried. The stat effects of starting items do not count. Enter World, the start of a new game and the **Test Bench** read the same Setup Gates, so they agree on which traits, characters and **Starting Locations** are open. A new game draws its **Drawn Opening** later, so these gates read none; the Test Bench can add the one the author picked.
_Avoid_: start gates, setup state, starting world

**Viewed Gates**:
What pictures, trait gates and Skills read for the turn on the page the player is viewing: that turn's traits, stats, **Item Instances**, clock, weather, **World Option** values and place, and the characters who were on at that turn. On the latest page that is the current turn. A picture, a trait gate or a Skill that reads a stat switched off at that turn fails its **Condition**; the Enabled and Lock gates still read such a stat by its value. The exits and locks that a past page shows are that turn's too. The **persona** is the one played now, because a save does not record it for each turn. Mention cards read the current turn on every page.
_Avoid_: turn gates (the gates a turn was sent with), page gates, live gates

**Save Codec**:
The module that turns playthrough state into a save record, and turns any stored save form back into playthrough state fitted to the open world. It also packs a save record for a file or a backup, and unpacks it. It reads and writes no storage, and it reports what a load did as notices.
_Avoid_: save loader, save serializer

**Stat Request**:
The stat pass's request, which asks the AI how a turn moved each **owner**'s stats. It has three owner kinds, each with its own reply key: the played **entities** (`Player Character`), the **Global Stats** no one owns (`Global Stats`), and each present entity that owns stats (its name). A **persona** with no stats has no block and no key. Owner keys stay unique across all three kinds. The stat pass renames each owned stat to its request key before any chip renders; narration keeps raw names.
_Avoid_: stat update (the prompt's name), player stats (for global stats), other stats

**Request Anatomy**:
The labeled map of one assembled request — every message split into runs and marked as either the player's own prompt text or context the app assembled. Rendered in the AI Context viewer for real turns, and in Settings → Prompts → Narration → Anatomy for an example one built under the player's live generation settings. A sidecar alongside the messages, never part of them, so it never reaches an endpoint.
_Avoid_: request breakdown, prompt map

**Locked Chip**:
A prompt chip whose value the app supplies and the author can't change. The author can move it or delete it, and with no chip the app sends nothing in its place. It looks and works like every other prompt chip. The Locked Chips are **Reply Format**, **Item Effects**, **Skill Effects**, **Equipment Slots**, **Skills**, **Turn Plan**, **Listed Actions**, **Held Effects**, **Recap**, **Last Narration**, **Character Identity**, **Character Stats**, **Character Diary**, **Character Stance**, **Scene**, **Intentions**, **Others Present** and **Item**. All but the first hold live data. The author can change the text around it, in the message or in the chip's Prepend and Append, and only the data is locked. A preset from before a Locked Chip existed gets the chip once, at the place where the app sent the same text.
_Avoid_: fixed chip, system chip, built-in chip (the Persona Name and Entity Name placeholders)

**Authored Run**:
A stretch of a message that came from one of the six prompt-editor surfaces a player can type in — System Prompt, User Message, Recap, Now, Recall, Direction. Highlighted and named by the field that owns it.
_Avoid_: user text, prompt segment

**Context Run**:
A stretch of a message the app assembled rather than the player writing — injected world data, condensed memories, a recalled scene, an earlier turn, the typed action. Muted beneath the **Authored Runs**, each explained in the player's own words.
_Avoid_: filler, scaffolding

**Scene**:
A selection of narration turns that happen at one location, or a similar stretch of the story. "In the scene" means inside that stretch. It is not the playthrough: "in the game" is every turn from Enter World on, and the stat-code roster means that whole set. Entity presence is its own system and is neither.
_Avoid_: in the scene (for the roster or the playthrough), in the game (for a stretch of turns)

**Chip Scene**:
The plain-value snapshot of one moment that chip values are built from: the world overview, the stats and traits in force, the **persona**, the location with its neighbors and connections, the roster with who is present and who is **in scene**, the lore entries, the notes, the time, and the **placeholder** resolution. Play supplies a live one, the editor an authored one, the Settings preview a sample one.
_Avoid_: context, view, snapshot (unqualified)

**Chip Values**:
The module that turns a **Chip Scene** into the value of any chip token, on demand, as a memoized lookup by token key. Per-turn tokens (Player Action, Narration, Character Name, Subject, activated lore) are not scene-derived and come from the pass records or the sample turn instead.
_Avoid_: context values, value map

**Chip Options**:
The centered dialog a placed chip opens, for prompt chips and placeholder chips alike. A prompt chip gets two panes: its rows on the left and **What the AI Reads**, the chip's value as the prompt sends it, on the right. A placeholder chip and a **Tool** argument chip get one column of rows. The Entities and Persona chips add three rows: **Only With** (keep only entities that own stats, traits or either), **Include** (each entity's traits and stats, on or off) and **Stat Detail** (Range, Descriptor and Description of each stat).
_Avoid_: pop-out, popover, chip menu (that is the editor's palette)

**Context Selection**:
The step that decides, in code and before narration, which world records the narration gets and at which **Tier**. Its keys read the player's action and the previous turn: Names (a record's name, aliases or keys), Pronoun (the entities the previous turn named), Carryover (the entities and lore the previous turn named, when the action names no record; off by default), Meaning (an entity or location close in meaning to the action), Semantic Lore, and Recall (earlier turns' digests). It calls no model. Each selected record keeps the keys that found it.
_Avoid_: focus, Focus Classifier, retrieval (for the app step)

**Tier**:
How much of a selected record the narration gets: **Full** (the whole block), **Summary** (the short form), or **Name Only** (the name alone). Names or Pronoun give an entity Full; Meaning or Carryover alone gives Summary; an entity here that no key found gets Name Only. The current location is always Full; another location a key found gets Summary.
_Avoid_: Focus, Mentionable, Unused, detail level

**Here mark**:
The line that marks a listed location as elsewhere: "Not here". Only locations carry it. An entity's entry says where it is in its Presence line, whatever its **Tier**.
_Avoid_: presence (that is **Presence**), in scene, on map

### Placeholders

**Placeholder**:
An author-defined named value with a list of values, placed into world text as **Chips**. Its kind is a Wildcard (one value drawn per playthrough) or an Object (every value shown); a single value makes it a Variable either way.
_Avoid_: variable (unqualified), template, macro

**Chip**:
One placement of a **Placeholder** inside authored text, carrying its own mode (World or Unique) and, optionally, a path into the Placeholder's Parts.
_Avoid_: token (internal only), tag, insert

**Chip Field**:
An authored text field that accepts **Chips**, such as a location's Locked Text or a stat band's description. An **Override** of such a field is one too. A field whose editor takes no Chips is not, even if a Chip was pasted into it.
_Avoid_: chip text, chip-bearing text, chip-capable field

**Roll**:
The value a playthrough draws for a Wildcard, made once at Enter World and kept for that playthrough. World **Chips** share one Roll per **Placeholder**; each Unique Chip draws its own.
_Avoid_: random value, draw (the act only), selection

**Pin**:
A source holding a **Placeholder** at one fixed value while the source is active: a trait that is on, the current location, the stat band a stat sits in, the current value of a **World Option**, or a Placeholder value that is the effective value of its Placeholder. A Pin masks the **Roll** underneath and never replaces it, so the Roll returns when the source goes off. A Code Pin outranks a stat band, a stat band a location, a location a trait, a trait a World Option, a World Option a value Pin. An **entity**'s own stat bands and traits are Pins in every text, for any **persona**, and hold while it is out of the scene. Inside one kind a global source wins, then the played persona's, then the entity later in the entity list. A **Blueprint** stat's band pins each **Owner**'s own **Copy**.
_Avoid_: override, lock, fixed value

**World Option**:
A player-facing setup switch on the world, authored on the Options tab: a choice of named values, a boolean, a whole number between a min and a max, or a **Preset**. The player sets the shown ones at new game; a hidden one serves as script and gate state. It acts only through **Pins**, stat Modifier rows and Starting Items (a choice value's or a boolean state's) and gates, never through AI text. A playthrough keeps one value per Option except a Preset, which keeps none; a missing or no-longer-valid value reads the Option's default.
_Avoid_: setting (the app's own), preference, toggle trait

**Preset**:
A **World Option** type whose values each set a bundle of setup values in one click. A snapshot Preset first resets the unlisted values to the world's defaults; an overlay Preset keeps them. It shows at new game only and stores no value, so no gate, **Pin** or script reads it. Its selected value is the one the current setup matches.
_Avoid_: macro, template, start profile

**Enabled** (entity):
An **entity**'s **Gate**: its **Requirements** keep it in play while any one holds; with none it is always on. A **Condition** with no **owner** reads the entity itself. Off, the entity is hidden from the player and the AI and inert: its stats, regen, traits, scripts and routine pause and resume where they paused. Every gate is read in one pass against committed state, an off entity's own state frozen. The played **persona** is always on.
_Avoid_: active, visible, spawned, present (that is presence)

**Enabled** (location):
A location's **Gate**: its **Requirements** keep it in the world while any one holds; with none it is always on. A **Condition** with no **owner** reads the played **persona**. Off, the location is absent with its whole subtree, and connections through it break. The player's place and its subtree stay while they stand there. An on **entity** whose every place is off is **stranded**: in no scene and out of the AI's reach, its stats and scripts still running.
_Avoid_: closed, hidden, locked (that is the Lock gate)

**Enabled** (stat):
A stat's **Gate**: its **Requirements** keep it live while any one holds; with none it is always on. A **Condition** with no **owner** reads the stat's holder: the player for a world stat, the **entity** for an entity's own or linked stat, and the entity that holds a **Blueprint** for its stats. Off, the stat is hidden from the player and the AI and its regen and scripts pause, as an off stat is. Read per holder in the same one pass as the entity gates, against committed state; a stat Condition reads another stat by its value whatever that stat's own gate says. A stat **Link** may carry its own Requirements, which replace the Blueprint stat's for that entity. Stat availability has no other home.
_Avoid_: available, active, Stat Availability, stat toggle, On by Default

**Locked** (location):
A location whose Lock gate fails, or one inside such a location. The Lock gate is a **Gate** (`unlockedWhen`): its **Requirements** let the player travel in while any one holds; with none it never locks. A **Condition** with no **owner** reads the played **persona**. Locked, it stays on and visible to the player and the AI, but the travel gate refuses every player move into it: the List, the **Map**, the Move-to chip, the router's walk and the start pick. A **script**'s `location.move` ignores it. A player already inside moves freely within it. The player reads its Locked text, else the nearest lock's line with hidden Options left out.
_Avoid_: closed, disabled, off (that is Enabled)

**Placeholder Set**:
The read side of a list of **Placeholders**, bound once to whichever list a text is read against: a world's, or the list an off-world **entity** or dictionary carries. It answers what a text describes at design time and, given a playthrough's **Rolls**, what it resolves to.
_Avoid_: placeholder list, defs, vocabulary (that is the editor's chip menu)

**Placeholder Store**:
The two sides of the same list, bound to whichever list is being edited. The write side holds the editing calls the placeholder widgets need, and they stay stable. The read side gives one value for each read, so a widget redraws only when what it reads changes.
_Avoid_: placeholder context, editor state

**Acquired**:
A trait the player has — chosen at creation or picked up during the game. A trait the player switched off is still Acquired.
_Avoid_: held

**Link**:
A node in an **entity**'s trait tree that points at an **Original** and reads it live until edited. The Original is always a **Blueprints** item; a top-level item dropped on an entity moves in instead. Its **Overrides** are its own: default-on, requirements, pins, Player Can Toggle and stat changes, per Original trait. A Link is not a trait. A stat Link works the same way in an entity's stat tree: it reads a Blueprint stat live, and every field but the name can be overridden. **Detach** turns a Link into the entity's own trait or stat.
_Avoid_: shared trait, reference, copy; linked copy (that is a library item's world copy)

**Blueprint**:
A world trait, stat or **placeholder** that exists to be linked or copied. A **Link** or a **Copy** reads its Blueprint live until edited. An **Original** is a Blueprint trait or stat. A Blueprint stat is never a **Global Stat** or a **Persona Stat**.
_Avoid_: template, master, source

**Copy**:
A **placeholder** in an **owner**'s list that reads a **Blueprint** placeholder live, under the Blueprint's value ids. Its **Overrides** reword, reweight or remove one value at a time; its own values sit beside. Always named after its Blueprint; one per Blueprint per owner.
_Avoid_: instance, clone

**Override**:
One field a **Link** or a **Copy** sets for itself, stored with the **Blueprint**'s value it was made against. A field with no Override reads the Blueprint live. **Reset** returns one field; **Reset to Blueprint** returns them all. An Override is stale when the Blueprint changed that field since.
_Avoid_: local value, patch, delta

**Owner**:
The **entity** or dictionary whose tree holds a trait, stat or **placeholder**, as its own item or through a **Link** or **Copy**. The played **persona** is the owner **Persona**; so is the entity with the **Custom Persona** mark under None and a library persona. Global scope is never an owner: an item with no owner is global. Requirements and pins resolve per owner. Where it matters, the editor says **Own** or **Linked**.
_Avoid_: bearer, holder

**Global Stat**:
A stat in the world's own list, not under an **entity** or a **Blueprint**. It has no **owner** and belongs to no one. The AI reads it under **Global Stats**, and a **script** reaches it as `stats`.
_Avoid_: player stat, world stat, other stat

**Global Trait**:
A trait outside every **entity**'s tree and outside **Blueprints**, including the root traits a player picks. It has no **owner**. A Global Trait never counts as the **persona**'s for a gate, and **Same Owner** never pairs it with an entity's trait. The AI reads picked ones under **Global Traits**.
_Avoid_: player trait, world trait, other trait

**Persona Stat**:
A stat of the played **entity**, kept under its entity id. The AI reads it in the **Persona** block, under the `Player Character` key. The Custom Persona entity's stats are Persona Stats too, under a library persona and under None.
_Avoid_: player stat (as the word for a Global Stat)

**`owner` (script global)**:
The **entity** that owns the running stat, with the same fields as an `entities` entry, so code reaches its own stats as `owner.stats`. For a **Blueprint** stat it is the entity the run is for. In a **Global Stat**'s **script** and in a world script it is an empty entry, and a write through it is dropped and reported.
_Avoid_: self (the running stat's own entry), persona (the played entity)

**Script**:
One box of JavaScript with a **Timing**, kept on a stat, on a trait, on the world or on an **item**. Its home decides what `self` is and when the script is in force; the surface is otherwise the same. It reads the world and writes through `self`, other stats, **placeholders** and traits. A script that names `player` can tell or ask the player.
_Avoid_: stat code, code box, formula (a returned number is one use), macro

**Script Name**:
A place where a **Script** names a part of the world: a map key such as `effects.Poisoned`, or text in a call, an assignment or a comparison, such as `location.name === "Cellar"`. One module says which kind of part it means. A name breaks when the part is renamed and the Script is not.
_Avoid_: reference, identifier, symbol

**Timing**:
When a **Script** runs: **Before the AI**, **After the AI**, **During AI Output**, **At Game Start** or **When a Trait Switches**. An **item**'s scripts have five Timings of their own, the **item timings**. The Timing menu is the only way to move a script between timings. Inside one timing, scripts run one by one in the Scripts tab's order, and an optional `order` decides who runs first.
_Avoid_: hook, phase, trigger (a Test Bench Instrument), event

**Script Chain**:
The **Scripts** of one **Timing** run one after another, each over the state the one before left. Its trait switches and inventory writes fire their own runs at once, before the next Script. Code and specs use the word; player-facing text says what happens instead ("the writes add up").
_Avoid_: script stack, pipeline

**Script Landing**:
One **Timing**'s run from start to finish: the state its **Script Chain** reads is built from the playthrough, the chain runs, and its writes land in one order, nested switch and item runs included. Stats and traits land first. Then one settle lands the items, Effects and Body, with item and Effect calls in the order the Script made them and each Script's Body write ahead of its own calls. One module with three modes: the live turn, the replay, and the runs between turns. The **Turn Landing** calls it. The **Test Bench**'s Skills instrument calls it on a store of its own. Its script check does not: it takes the chain's **Sandbox Snapshot** and walks the Scripts in its own loop.
_Avoid_: stat code run, script apply, finish step

**Sandbox Snapshot**:
A frozen read of one playthrough state that one **Script** runs against: the stats and which are on, the **Owners** and their stats, the traits in force, the **placeholders**, the dictionaries, the places, the discovered cast and the clock. Play takes one per Script, over what the Script before it left. Test Code and the **Test Bench** start from the authored world at turn one, so an editor run and a real turn read the same board. Taken once per Script, read by that Script alone.
_Avoid_: sandbox context, run options, script world, code scene

**Gate World**:
The one set of values that every **Gate** a **Script** meets reads: the traits and which are on, the stats, the **Item Instances**, the **World Options**, the weather, the time of day, and the authored world behind them. The **Script Chain** lays each Script's writes on it before the next Script runs, so all Gates agree.
_Avoid_: trait world (its type in code), gated world, gate input

**Before the AI**:
The **Timing** that runs at the start of a turn, before the prompt is built. Its writes are in that turn's prompt. No AI change, regen or clock time exists yet, so `previous` reads as the stat when the Timing began and `delta.ai` and `delta.regen` read zero.
_Avoid_: pre-turn, before box

**After the AI**:
The **Timing** that runs after the AI's stat changes and Regen apply. It reads the AI's change, this turn's regen, what the **Before the AI** scripts set and what the After the AI scripts above it wrote.
_Avoid_: post-turn, after box, stat code (the old name of the whole feature)

**During AI Output**:
The **Timing** that runs once for each completed narration sentence, never for each token. The script reads `narration` and rewrites the sentence through `narration.sentence`. The rewrite is the one copy that the screen, the save, read-aloud and the AI's recap carry. It has no `player`.
_Avoid_: stream hook, token hook, live edit

**At Game Start**:
The **Timing** that runs once for each new playthrough, on the opening turn, before the **Before the AI** scripts. A page-one re-roll restores the state from before it and runs it again, live or loaded. It never runs in a playthrough whose **Opening Record** has no setup.
_Avoid_: on load, setup script, init

**When a Trait Switches**:
The **Timing** that runs once for each trait that turns on or off in play, whatever switched it. The **script** reads `trait`, the trait that switched, with `enabled` as its new state. A script's switch runs it before the next script, nested; a **During AI Output** switch waits for the **After the AI** landing. Setup picks fire nothing.
_Avoid_: on toggle, trait hook, trait event

**Item timings**:
The five **Timings** of an **item**'s scripts: When Gained, When Lost, When Equipped, When Unequipped and When Used. Each runs once for each event of one of the item's **Item Instances**, from the Inventory pass, the panel or a **script**. `self` is the item and `owner` is the Item Instance's Owner, empty while it lies at a location. A script's inventory write runs item timings up to 3 levels deep; past that the write still lands and no timing runs. Starting items run none.
_Avoid_: item hook, item trigger, on pickup

**Original**:
The world trait, group or stat a **Link** points at, at the root or under **Blueprints**. An Original is a Blueprint trait or stat. An **entity**'s own trait or stat is never an Original.
_Avoid_: source (a listing's term), template, parent

**Automatic**:
A trait Mode. The trait is active exactly when its gate holds, and no one can switch it: not the player, not a **script**. With no **Requirements** it is always active. A curse is an Automatic trait that requires the cursed **item**. Automatic traits count toward their group's **Pick Count**. The stored value stays `alwaysOn`.
_Avoid_: Always On (the old name), forced, mandatory, locked (a Locked trait is one whose gate fails), permanent

**Gate**:
Any place that holds **Requirements**: a trait's, Skill's or **Routine**'s Requires, an entity's, stat's or location's Enabled, a location's Lock gate, an item's Equip Requirements, and the **Visibility rule** of an image or a **Variant**. A Gate is open while any one of its Requirements holds, or when it has none. A **Link**'s **Override** of a Gate is a Gate too. Our word only: the app shows each Gate's own name.
_Avoid_: lock (a Locked trait is one whose Gate fails), host (that is the record a Gate is on), requirement (that is one alternative in a Gate)

**Requirement**:
One alternative in a **Gate**. It holds when every **Condition** in it holds ("and"). Requirements join by "or". A Requirement has at least one Condition; removing the last one removes the Requirement. The editor reads each as one sentence. The muted "and…" at the end of a sentence adds a Condition to that Requirement, and the muted "or…" after the last one adds a Requirement. The player reads a trait's Gate as the lock line, such as "Requires: you have Knight and you don't have Paladin, or you have Mercenary."
_Avoid_: Requirement Row (the old name), clause, branch, group (a group is a trait group), prerequisite, rule (a rule is Test Bench's word)

**Condition**:
One check in a **Requirement**: a trait, any trait in a group, a **persona** the player plays as, a stat, or an **item**, with an optional **owner**, or the time of day, or the weather, or a **World Option**. A Condition can carry the Not flag, and then it holds while its target is off. Not is a flag on a Condition, not a separate item. On a Time, Weather or Opening Condition it inverts the set test.
_Avoid_: exclusion, negation, rule, requirement (a Requirement is one or more Conditions)

**Stat Condition**:
A **Condition** that compares an **owner**'s stat to a number with one of six operators (`>`, `<`, `>=`, `<=`, `=`, `≠`). The number is raw, in the stat's units, or a percent of the stat's min-to-max span; the author picks per Condition. Traits and image **Visibility rules** share it. The game reads stats at the **turn commit**, after the stat pass, and again after a **Script** that moves a stat a Condition reads. A Condition on an inert or missing stat does not hold.
_Avoid_: stat gate, stat requirement, threshold (a descriptor's word)

**Item Condition**:
A **Condition** that holds while an **owner** has an **Item Instance** of an **item**, owned (carried or equipped, hidden instances included) or equipped. Traits and image **Visibility rules** share it. With no owner it reads the host's owner; on a global trait or a location rule that is the **Persona**. On an item's rule it reads the Item Instance's owner, and never holds while the instance lies at a location, Not included. It can also require a **State** word (trimmed, any case) and require the instance identified or unidentified. Owner, status, State and identity must all hold on one instance. Its text reads the checks in parentheses after the name, "owning Lantern (lit)", and names the item's unidentified face while the owner holds no visible identified instance.
_Avoid_: item gate, inventory check

**Time Condition**:
A **Condition** that holds while the story clock's daypart is one of a set: night, dawn, morning, midday, afternoon, evening. Dayparts split the day by fraction, as the narration's do. With Not it holds in every other daypart. An empty set never holds, Not or not. It has no **owner**, and it never tests the day number or an hour. The game reads it at the **turn commit**, after the turn's time passes, and again after a **Script** that changes the time. Outside play it reads the opening hour, which is morning. Traits and image **Visibility rules** share it.
_Avoid_: time gate, schedule, hour condition

**Weather Condition**:
A **Condition** that holds while the World Weather is one of a set of kinds, Clear included. With Not it holds under every other kind, over all kinds and not just the allowed ones. An empty set never holds, Not or not. It has no **owner**. It reads the World Weather, not the experienced weather, so a Sheltered player still holds it. The game reads it at the **turn commit**, after the Weather Pass, the nightfall rule and script sets, and again after a **Script** that sets the weather. Outside play it reads Default Weather, or Clear when that is unset. The editor offers it only while Weather is on. Traits and image **Visibility rules** share it.
_Avoid_: weather gate, climate condition

**Opening Condition**:
A **Condition** that holds while the **Drawn Opening** is one of a picked list of **Openings**, stored by owner and id. With Not it holds for every other Opening and with no Drawn Opening. An empty list never holds, Not or not. It has no **owner**. It holds for the whole game; a page-one re-roll settles the starting traits again under the new draw. Outside play it reads the shared Opening pick, else no Opening. The editor offers it only while the world has an Opening. Player lines leave it out. A listed key whose Opening is gone reads unresolved and drops on the next edit. A character card keeps only keys on its own Openings; one left with none stays unresolved, so an import never widens a gate. Traits and image **Visibility rules** share it.
_Avoid_: route condition, start gate

**World Option Condition**:
A **Condition** on a **World Option**. On a choice it holds while the Option holds one value; on an On or Off it holds while the Option is on; Not flips either. On a number it compares with the six stat operators and has no Not. It has no **owner**. In play it reads the playthrough's value; at Enter World, the player's pick; in **Test Bench**, the author's pick; elsewhere outside play, the default. Player lines leave out a Condition on a hidden World Option. Traits and image **Visibility rules** share it.
_Avoid_: option gate, setting condition

**Visibility rule**:
The **Gate** on one gallery image. In play the image shows while any **Requirement** holds, and an image with none always shows. The primary is the first visible image in author order. Outside play slot 0 shows and rules are ignored. The summary reads "Shown while …".
_Avoid_: image condition, hide rule (a rule only shows; Not covers hiding), image requirement

**Hidden (trait)**:
A trait Mode that is **Automatic** and never shown to the player. The AI reads it like any active trait. Only dev tools, the Prompt viewer and **Test Bench** show its name. Its Stat changes apply.
_Avoid_: secret, invisible, silent

**Pick Count**:
A trait group's minimum and maximum number of picks, counting only traits placed directly in the group. The presets are Any, Exactly One, Up to One and Custom. Up to One is a maximum of 1 and renders radio buttons.
_Avoid_: exclusive (the old flag), limit, quota, selection count
