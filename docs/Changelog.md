# 📝 Changelog

All notable changes to Formamorph. This fork's first line is **2.0.0** — a full TypeScript rebuild of the upstream JavaScript app ([FieryLionite's Formamorph](https://fierylion.itch.io/formamorph), ~v1.2) — with feature parity as the baseline plus new features on top.

> ✅ **3.0.0 – 3.12.0 are released** (collapsed below). Releases 2.0.0 – 2.19.x are in [Changelog-v2](Changelog-v2). New work lands under **🚧 In Progress** — an unnumbered section, so changes accumulate without pinning a version. When a batch earns a release its section is marked **Released** and collapsed, and a fresh In Progress opens. `package.json` reads **3.12.0** — the latest released version.

Each release groups changes as **Major** / **Minor**, then **Added** / **Removed** / **Fixed**, and within those by audience: 👤 user-facing · 🛠️ developer tooling · ⚙️ backend. Where two or more additions touch the same feature, they sit together under that feature's name. Fixes sit under the part of the app they touch, such as **In Game** or **World Editor**.

---

## 🚧 In Progress

_Unreleased — new work accumulates here until it earns a version bump. The next batch will pin its own version; `package.json` reads **3.12.0** (just released below)._

### Major Changes

#### ➕ Added

- **👤 User-facing**
  - **Skills:**
    - **Create Skills in the World Editor's new Skills tab and give them to entities.** Set each Skill's cost, cooldown, target, success chance and results.
    - **Traits, items and Effects can give a Skill in the World Editor, for as long as they last.** Select **Add Skill** on the **Modifiers** tab. An item gives it while equipped or owned.
    - **Skills work in play: when the story uses one, its cost and changes happen once.** Write that you use a Skill, or let another entity use one. The **Logs** tab shows each hit, miss and Skill that couldn't be used.
    - **A new Skills tab shows the Skills you hold.** Each shows its cost, cooldown time left and why it can't be used. An entity’s popup lists its Skills too.
    - **Use a Skill from the Skills tab, and it takes effect when you send your action.** Pick a target if it needs one. Until you send, **Cancel** takes it back. Then the Skill hits or misses, and the narrator writes what happened.
    - **A Skill can run a script after each use, on a hit or a miss.** Write it on the Skill's new **Scripts** tab in Advanced mode. Any script can also read which Skills an entity has and whether they're ready. **Test Code** and the Test Bench run it.
    - **Emberwatch's classes now give Skills, such as Smite, Mend Wounds, Firebolt and Sneak Attack.** Nearly every entity there has Health, so a Skill can heal or hurt it. The barrow dead have a Skill too. A game you already started gets the Skills.
    - **The assault drone world's chassis and modules now give Skills, such as Barrage, Brace and Siege Shell.** Every drone has Cannon Shot and Overdrive Burst. Eight of its fighters now have Health, and most have a Skill. At high Firepower, the cannon Skills hit harder. A game you already started gets the Skills.
    - **A Skill's stat changes and the Effects it applies can now grow with stats.** On the Skill's **Results** tab, select an amount or a power, then **Add a stat…**. Use the user's or the target's stats, set limits, and preview the result.
    - **Formaquestion now shows how a Skill's amount grows with stats.** It lists the rounding and limits too. An entity kept through a world update also brings the stats those amounts use.
    - **When a Skill's stat change comes out at 0, the AI's stat changes don't add their own.** A target whose armor stops a whole hit loses nothing, even if the story describes a wound. The same goes for an Effect that is too weak to apply, or that only renews.
- **🛠️ Developer tooling**
  - **Skills:**
    - **The Test Bench has a Skills tab that shows what a Skill does and why it can't be used.** Pick who uses it and on whom, then read the cost, the roll and each change. Your world stays the same.
    - **Two probes measure whether the AI follows Skill results and whether the game finds each use.** `skill-outcomes-probe.cli.ts` plays turns in every Thinking Mode. `skill-pass-probe.cli.ts` checks which Skills a story used, and whether stat updates repeat their changes.

### Minor Changes

#### ➕ Added

- **👤 User-facing**
  - **Chat Layout:**
    - **Chat now shows the actions you sent with a turn, under your message.** Click the count to read them. A turn sent without text shows the count instead of an empty bubble.
    - **Chat now lists your actions between turns in Since Last Turn above the action box, as Pages does.** Hide or undo any. With **Thinking** set to **Native**, Send tells the AI the rest, even with an empty box. **Regenerate Narration** returns the list and text.
  - **First-Time Setup:**
    - **Emberwatch now fills the screen for new players after the intro.** Play Emberwatch starts the world, and Browse Worlds leaves you on the main menu.
    - **The first step after the intro now shows the Semantic Model download, with a checkbox to turn it off.** The model helps the AI recall earlier events and lore. A story no longer downloads it before you see this. Cancel in Downloads now turns off every setting that uses it.
    - **The desktop app's first launch now helps you choose an AI model, then play now or wait for it.** Setup shows the model that fits your GPU and its download. Choose **Later** to start on the Demo AI instead.
    - **A card on the main menu tells existing players once that the Semantic Model downloads, with a Turn Off button.** The model helps the AI recall earlier events and lore. Turn Off also turns off the settings that use it. The card doesn't show if you already have the model.
    - **The app now counts the setup steps new players reach, as anonymous daily totals.** Each step counts once per device, with no address, Install id or account. The privacy policy lists every step that counts, the Semantic Model card included.
  - **Backups:**
    - **Backups now keep your Code Templates.** Manual and auto backups hold them, and you choose which ones to restore.
    - **Backups now keep the Mascots you made or downloaded, with their images.** Manual and auto backups hold them, and you choose which ones to restore. Supporter Mascots are not in a backup.
  - **Prompts:**
    - **A prompt's Options in Settings now have a Reset button.** A preset's **Reset** also clears every option and endpoint.
    - **Formaquestion Settings prompt Options now have a Reset button, and Add New Preset… starts from Default.** Reset asks first and clears only the options of the prompt on screen.
    - **Seven prompts now show their reply format as a chip you can read, move or delete.** They are Stat Pick, Item Pick, Inventory Updates, Skill Updates, Clock, Weather and Entity Move. Your own presets get the chip where its text was. Older versions can't import a preset you export now.
    - **A prompt that lacks its Reply Format chip now shows a warning below the text.** Select **Add Reply Format** there to put the chip back where the built-in prompt has it. Until then, the prompt is sent as written.
    - **Three notes the app added to the stat and inventory prompts are now chips you can reword, move or delete.** World authors: a custom **Stats** prompt now needs the **Item Effects** chip, or the AI may count an item's changes twice. **Skill Effects** does the same for Skills. **Equipment Slots** is the third. Your own presets get the chips.
    - **The World Editor now warns when a world's own Stats prompt lacks the Item Effects or Skill Effects chip.** The warning shows only if the world's items or Skills change stats. The button below the prompt adds the chip with its instruction.
    - **You can now read, change or clear everything Narration sends after your action.** Its **Messages** page adds **Skills**, **Inline Plan** and **Turn Plan**. The lists of your actions, Effects and Skills, and the plan, are chips. A note marks each message the current **Thinking** mode skips.
    - **Planning, Character, Storyboard and Diary now each have a User Message you can edit.** Chips hold what the AI reads there, such as **Last Narration** and **Intentions**. Every chip's **Prepend** and **Append** can now hold double quotes. Older versions can't open a world that uses them.
    - **Request Anatomy shows the JSON shape a prompt asks for.** It sits after the messages on prompts such as **Stat Pick** and **Weather**. In a game, the chips there now use that game's equipment slots, Skills, Effects and present entities.
    - **Item Descriptions is now its own prompt in Settings, under Trackers.** It writes the description of each new item the story adds. Edit its text and options there, or clear it to turn it off. Your own presets start with a copy of their Inventory Updates options.
    - **The World Editor's ✨ description and summary buttons have prompts you can edit.** In Advanced mode, select the arrow beside a button. Change its text, endpoint and options there. They are saved in your active prompt preset.
    - **Edit the image tag prompt and its user message from the image tags button or Settings.** In Advanced mode, the button's arrow opens both. An empty prompt turns the button off.
    - **Every Thinking mode now tells the AI what you did between turns.** Before, only **Native** did. Every mode also sends your Narration User Message, and the messages for your bracketed directions and your persona's Effects. Send works with an empty action box when **Since Last Turn** lists an action.
  - **Skills:**
    - **The log now says when an Effect dose was too weak to apply.** This covers items, Skills, and scripts. The stronger dose stays as it is.
    - **Emberwatch's Firebolt, Smite, Lay on Hands and Mend Wounds now grow with Mana or Faith.** At 50 they hit and heal as before. A game you already started gets the change.
  - **Scripts:**
    - **World Editor code boxes now suggest item, currency, Effect, Skill and World Option names.** They also follow a variable set to a list, such as `owner.traits`.
    - **A script name's hover card now says when two entries share that name.** **Same Name** counts them. The card shows the one the script reads. If only play can decide that, it shows the count alone.
    - **Hovering over an item, Effect, Skill, currency, World Option, Body or slot name in a script now opens a card.** The card shows the settings a script needs. For an item, Effect or Skill, it also says where it comes from. **Open** and **Find All Uses** work as they do for stats.
    - **Quoted text in a script now suggests the right names.** Calls, assignments and comparisons suggest only the matching kind, such as locations for `location.move("")`.
    - **The script editor underlines misspelled world names, including names written as text, and offers a fix.** This covers locations, items, Effects, Skills, Currencies, Bodies, Equipment Slots and more, with one click to correct.
    - **Renaming an item, Currency, Body or slot now offers to update the scripts that name it.** **Find and Replace** offers it too when **Replace** changes the name of an item, Effect, Skill, Currency, Body, slot or World Option. A placeholder rename also covers Body and slot names that hold it.
    - **A name that a script writes in quotes, such as "Brave", now opens a card on hover.** This covers comparisons and calls such as `give`. **Find All Uses** lists these lines too. A call counts only for the entry the script reads.
    - **Find and Replace in the World Editor now finds names of Currencies, Bodies, Slots and World Options.** It also finds World Option texts. A replace that would cause a syntax error leaves that script as it is and tells you.
  - **World Doctor:**
    - **World Doctor now checks every name in every script of your world.** A world that looked clean can show new findings. A compared stat name is now a warning, so a finding you dismissed can return once.
  - **The welcome intro is now one of three new animations that spell out Formamorph.** A drop of color changes shape and bursts into the name, a quill writes it, or it stands up in a pop-up book. Your first launch is random, then each replay shows the next. The book needs a graphics card.
  - **You can play on the Demo AI while the desktop app downloads your own model.** The game switches to your model when it is ready, from your next turn, with a notification. The AI setup dialog also has **Resume** and **Retry** for a stopped download.
  - **World Doctor now reports a requirement for a trait that its owner doesn't have.** It covers traits, Skills, items, Layered Images and every other requirement.
  - **The World Editor now refuses a trait or stat drag that would break any requirement on it.** This covers moves into Blueprints and between owners, and requirements on traits, stats, entities, locations, items, Skills and images.
  - **Rewind to Here now puts your next action back in the action box, with its images.** Change it and send it again. It replaces the text and images already there.
- **🛠️ Developer tooling**
  - **Steam Build:**
    - **One command builds the Windows Steam app.** `npm run steam:build` turns off community features, the Demo AI and self-update, then fails on forbidden content.
    - **The website has Steam terms of use and a Steam privacy policy.** They are at `/steam/terms` and `/steam/privacy`. Each page names its version, and no other page links to them.
  - **Request Anatomy:**
    - **The World Editor now shows the Anatomy of each custom prompt.** Select **Anatomy** above the prompt to see the whole request, with your world's data and unsaved edits.
  - **Prompts:**
    - **A new probe measures what the narration messages do in each Thinking Mode.** `thinking-messages-probe.cli.ts` plays the same turns with and without them. It counts directions, listed actions and Effects that reach the page, and plans the story leaves.
  - **The test gate's run log now records slow tests and new tests over their time budget.** A test counts as new when its file changed and it has under five recorded runs.
  - **`node scripts/specListGate.mjs <commit>` checks that every browser spec still loads.** It runs `npx playwright test --list` when a spec, the Playwright config or app source changed since that commit. Any other change skips it.
  - **The test suite now names each test file that got slower than its first five suite runs.** It is a file to time alone. More than 10 at once print one line. The recorded times moved to the git folder, so a dependency install keeps them.
  - **A mutation check command lists the faults that no test catches on changed lines.** `scripts/mutationCheck.mjs` breaks each changed line once and runs its tests.
- **⚙️ Backend**
  - **A new game starts through a Game Actions module that builds its whole state first and replaces the store once.** A start that throws while it builds changes nothing. After a failed load from the main menu, the Avatar no longer keeps the last game's look.

#### ➖ Removed

- **👤 User-facing**
  - **Formaquestion no longer shows a Semantic Search card.** Semantic Search still turns on by itself when its model is on your device, unless you turned it off.

#### 🔧 Fixed

- **👤 User-facing**
  - **Library:**
    - **Importing one entity or dictionary file asks before it replaces a library copy that has changes.** The update review also says so when worlds use the copy.
    - **Importing one card over a library entity now keeps its Routines and relationships.** A card also keeps the **Time** and **Weather** of each opening. A file with only a changed Placeholder value now counts as different, not the same.
    - **Importing several files now keeps your library copies with changes, and names each file it skipped.** The summary counts files you already have separately. A newer version of a file replaces the one you never edited.
    - **Importing in the World Editor no longer makes a second copy of a library item you already have.** It asks before it changes that item, and saves nothing if you cancel. **Connect World References** no longer shows **Back** for a file.
    - **Check for Updates now finds a library entity or dictionary that you edited and then downloaded again.** Before, your worlds got no update for it. A listing whose file has no name now downloads under the listing's name instead of failing.
    - **A library entity's requirements now keep their item or World Option when you add or update it in a world.** Before, the target could go blank, and saving the world could blank it in the library. **Save to Library** also stores the item's name, so another world can match its own. Pick the item again where it is already blank.
    - **A library entity's Visibility rules on Layered Images now keep their item or World Option.** This covers each Variant's rules. Before, saving a world without that item or option could blank them in the library.
    - **An entity you keep when you update a world now keeps its media, linked traits and stats, Skills, and Body.** This covers **Keep Mine** and **Unlink**. Before, it lost any that the new version didn't have. Files already lost don't come back.
    - **Updating a linked entity from your library no longer changes the Body you picked for it in the world.** Saving an entity to your library now leaves its Body out, so pick one in each world you add it to.
  - **Scripts:**
    - **Requirements now count the items and Options that scripts changed earlier in the same turn.** A trait no longer switches off right after a script gives its item. Requirements also count the Health loss from low Hunger.
    - **A World Option a script sets now counts for the rest of the turn.** After the AI scripts read the new value. Later prompts, the placeholders the Option pins, and Skill results use it too.
    - **A weather that a script sets now counts for later scripts and requirements in the same turn.** A trait or item that requires Storm works at once. Regenerate Stats counts that weather, and so does Regenerate Choices unless a trait that an item gives set it. Both need a turn played from this version on.
    - **Skill cooldowns, Effect hours and time-of-day requirements now follow each `clock.advance` in your scripts.** Requirements in After the AI use the turn's end, as `clock` does. Time a script adds during the reply now counts there too, and sets the turn's Regen and Hunger loss.
    - **A trait whose requirement breaks now turns off and runs its scripts before the next script.** A trait's script can now switch that trait off. An image from a trait switch in Before the AI now shows above the narration.
    - **An item now unequips before the next script when a change breaks its equip requirement.** An After the AI script that restores the required stat is too late. The item does not equip again by itself.
    - **After the AI scripts now wait for the trait scripts that the story's item changes and Skills start.** They read the Options, weather and stats those scripts set, in Regenerate Stats too. The next prompt also waits after a Before the AI script or an On Call Tool.
    - **When a script uses an item, the log now shows each Effect and stat change once.** Before, each line appeared twice. The stats themselves changed only once.
    - **An entity or location that a script renames before the reply now stays in the scene that same turn.** The game finds it by its new name and its old one. This covers Before the AI scripts, On Call Tools, and names that an Option or a placeholder pin sets.
    - **A script's item and Effect calls now apply in the order you wrote them.** This covers On First Obtain, which starts at the call that brought the item. A later Skill script's Body also wins over an earlier script's item. Regenerate Stats follows the same order, except for calls saved in older saves.
    - **An item that an After the AI script uses now keeps its stat change.** This holds when the script also applies an effect or changes a Body. When a Trait Switches scripts no longer run twice, and the Traits banner says when a script turned a trait off.
    - **The log no longer shows a trait turning off and on when one script also gives the item it requires.** The trait turns on once. This also covers a script that takes off an item the trait forbids.
  - **Openings:**
    - **A new game's opening now fits your setup.** Entities you turned off can't greet you, and ones you turned on can. The log and page one match the opening.
    - **Regenerating page one draws from the same openings as your start, and keeps traits you switched before your first action.** The draw follows those switches. Page one's changes no longer drop or add openings. The log matches the new opening, also after loading a save.
    - **Regenerating page one restores the persona you started it with, and a loaded save runs At Game Start scripts again.** Script changes from the first try no longer stay. Page one also waits for a library persona to load. Saves from older versions keep the start they had.
    - **A new game now places entities by the hour the story starts at, not 8 AM.** A page-one regenerate places them again. In worlds that start at another hour, some openings will start to draw and others will stop.
    - **The No Starting Location badge and opening chances now follow entity schedules at each opening's start time.** An entity that only visits a starting location at night counts for Night openings, not Morning ones.
    - **The Test Bench, previews and Test Code now place entities at the hour the story starts.** They leave out locations that are off, and Test Code's clock reads that hour. The Test Bench says when a game's opening chances can differ, and places entities by the trait and persona you pick.
    - **Regenerating page one after your first persona is deleted now keeps your new persona's starting items and traits.** Switching away and back no longer gives the items again.
  - **Test Bench:**
    - **The Test Bench now starts with the same traits, stats and entities as a new game.** Starting items, Default Time and Default Weather count. Editor previews follow too, and code hover cards list the entities that start at a place.
    - **The Test Bench's Opening tab grays out a Starting Location no new game can use and says why.** Off and locked starts look the same, with the Condition each one needs. The start count leaves them out.
    - **World Doctor now counts starting items and Default Time when it checks default traits.** It no longer reports a trait or a trait group that a new game starts correctly, and it catches ones it missed.
    - **World Doctor now finds a requirement that names something missing on more than traits and entity images.** It also checks entities, Routines, stats, locations, Skills, equip requirements, and item, location and Map Background images. It reports a missing item, World Option, trait, stat or opening, and a time, weather or opening with nothing picked.
    - **World Doctor no longer reports a requirement on the player's stat when a persona has that stat.** This applies to traits, images and Layered Images.
    - **World Doctor no longer calls a placeholder unused when a field, pin or script uses it.** Its Fix could delete one. A pinned placeholder in no text now gets a warning that names each pin. When a script can read any placeholder, there is no Fix.
    - **World Doctor now reports missing placeholders in location openings, locked text, unidentified items, stats and overrides.** Dragging a placeholder that one of those uses onto another now shares it instead of moving it.
  - **Placeholders:**
    - **Random placeholder text on locked locations, unidentified items and entity stats now stays the same all game.** This includes text pinned by a World Option or a linked stat. An older save gets its values when you load it.
    - **Duplicated and imported entities and duplicated items now use their own placeholders in every field.** Stranger text, unidentified text, own stats, traits and pins no longer point at the original's. **Save Connections** updates them too.
    - **Exported characters and dictionaries now carry every placeholder their own content uses.** This includes pinned placeholders and ones used only in a character's traits or stats. Card replacement and library updates keep them too.
    - **Moving a placeholder into or out of Blueprints is now refused when it would break a chip or pin.** Items, Travel Hints, stat groups and World Options now count, and the notice names them.
    - **Find and Replace now puts placeholder chips in Image Tags, placeholder values, and regex entry names and values.** Every Unique chip shows its letter. In the character editor, a drag keeps a placeholder shared when an Opening or Stranger Name uses it.
    - **A read-only field in the World Editor no longer takes a chip from the palette.** An example is the Name of a linked trait.
    - **Every option in a pin's Kind of source list now shows its name.** Before, all but Placeholder Value were blank.
  - **Welcome Intro:**
    - **The welcome intro now spells Formamorph in the logo's colors, matched to your Theme Color.** Graphite shows the logo's own violet to rose. Monochrome shows grays, and every other theme shifts the colors to its own.
    - **The typing cursor in the welcome intro now disappears once “Welcome To…” is typed.** Before, it kept blinking until the intro ended.
    - **The welcome intro now starts as soon as your worlds load, even on a screen below 50 fps.** Remote Desktop is one example. Before, the Getting Ready bar stayed up for four seconds there, on a replay too.
  - **Personas:**
    - **Switching to a persona for the first time mid-game now applies its default traits to its own stats.** Before, only the world's stats changed, and turning such a trait off took away points the persona never got. In an older save, play a turn as another persona, then switch back to get the missing points.
    - **Switching to another persona and back no longer lowers a stat whose maximum a trait raises.** Before, the stat dropped to its normal maximum while you played someone else. Points already lost in a save don't come back.
  - **In Game:**
    - **Past pages now show each turn's own images, from the background and map to entities and items.** World authors: an image whose condition reads a turned-off stat now hides on every page.
    - **On a past page, the Traits and Stats tabs now show that turn's trait locks and stat rows.** Lock lines still name any entity that is off or deleted today.
    - **On a past page, the Skills tab now shows what you and each entity could use on that turn.** The reasons on blocked Skills come from that turn too, so they match the Traits tab.
    - **Past pages now stay in their own location, even when that location is now off.** The background, ambient sound, weather and Location tab match that turn. Lock lines now show each placeholder's value, not its raw code.
    - **A save you make right before loading another one now keeps the story you saved, not the loaded one.** It happened when a script was still running. Loading also stops the old story: its voice ends, and its late narration and choices no longer show in the loaded one.
    - **A loaded save now opens clean, without leftovers from the game you had open.** The action box, your Traits search and the AI Context list start empty. An old offer to move is gone.
    - **After you load a save and rewind, AI Context no longer shows the removed turns as current.** They are hidden while **Current context only** is on.
    - **Scripts in play now reach a location with a placeholder in its name by one fixed name.** "{{Town}} Gate" is `"Town Gate"`. The rolled name no longer matches, and text a script builds from `location.name` shows the fixed one.
    - **An entity you remove during the game now stays out of the scene when the AI plans a reply.** Before, with **Thinking** set to **Planning** or **Staged**, it could show under **In Scene** again.
    - **The narrator, the choices and Planning now know every place one step away from you.** Before, they didn't get a place that only a Connection joins to yours. A prompt's **Location** chip set to **Reachable** now sends those places too.
    - **When a stat rises, the green part of its bar now stays green to the end.** Before, a thin light line showed at its end at some panel widths.
    - **When the AI's stat reply is cut off, the stat changes it finished now still count.** Before, that turn's stat changes were all lost. It happened most on Formamorph AI with a custom Stat Updates prompt. A cut reply can't change a stat's maximum.
  - **Prompts:**
    - **Duplicating a prompt preset now keeps all its settings, and updating or overwriting one keeps each prompt's endpoint.** An overwrite with the tuning checkbox cleared now keeps your tuning. **Add New Preset…** now starts from **Default**.
    - **The preset import dialog now shows the tuning checkbox on every overwrite.** It also shows the checkbox for files that hold only a reasoning budget.
  - **World Editor:**
    - **The World Editor no longer freezes in large worlds after it opens and when you pause editing.** A test world with 400 entities froze for about 20 seconds each time. Now a short pause remains only while Formaquestion is open.
    - **The World Editor now does less work when you type, select or fold, most of all in large worlds.** A change redraws little more than the parts that show it. Your selection and folded groups stay as before.
    - **On mobile, the World Editor's Options, Tools, Scripts and Media tabs now show a back arrow.** It returns you from an open item to the list. A new, unsaved Tool has **Cancel** instead.
    - **On mobile, Remove Pin and Cancel New Pin no longer run off the screen in the World Editor.** Before, a long name beside them pushed them past the edge.
    - **A long Placeholder Pins list in the World Editor now scrolls in its pop-up.** Before, it ran off the screen.
    - **On mobile, the World Editor's Authoring Tour no longer loses its card after you add an item.** It goes back to the list, so you can select **Next**. **Back to Tour** does the same.
    - **Updating code references after a rename now saves every World Tool it changes.** Before, only the last Tool kept the new name.
    - **Renaming a trait or placeholder now updates scripts on an entity's own stats and traits.** Stat and trait link scripts change with them. Entity, dictionary, World Option, and Effect renames do the same.
    - **Renaming a trait that belongs to an entity now offers to update the scripts that name it.** Before, the World Editor made no offer, and the scripts kept the old name.
    - **Renaming in the World Editor lists unclear code references for you to check.** This covers shared names and `owner` code. A placeholder rename also updates code that names anything holding its chip.
    - **World Doctor no longer reports a location name that a script compares as an unknown stat.** It now knows which kind of name the script compares.
    - **The World Editor no longer marks your entities’ stats and traits as unknown in item, Effect and Skill scripts.** `owner` and each entry of `args.targets` can use stats that your entities hold. An `owner` name that no entity has shows a warning.
  - **Replace from Library now brings the item's Avatar, and library updates remove blueprint chips from text that can't use them.** A notice counts the removed chips. An update no longer clears another entity's Avatar pick. An edit you make while an update loads now stays.
  - **Regenerating page one of a loaded save no longer brings in traits and stats from the game you left.** It happened when you loaded the save from inside another game. **Regenerate Stats** on page one did the same.
  - **Limit Memories is now on by default, at 100, and leaves out minor moments such as small talk.** This update turns it on once, even if you turned it off. Half the memories are now the ones closest to your action. The on-device model that finds them, about 23 MB, downloads by itself.
  - **Semantic Lore is now on by default, so dictionary entries also activate by meaning.** Write "the ruined tower", and an Old Beacon entry can activate with none of its keywords. This update turns it on once, even if you turned it off.
  - **Measured Clock is now on by default, so a short talk takes minutes instead of an hour.** The AI judges how long each turn's events last. It adds one small request per turn. This update turns it on once, unless you changed **Time Per Turn**. In a story you already started, past turns keep their time.
  - **With Measured Clock on, falling asleep now takes minutes when the scene stops there, instead of a whole night.** A time of day that someone only mentions, such as “come back in the morning”, moves the clock there less often. A prompt preset you saved keeps its old **Clock** prompt.
  - **In the desktop app, a model that finishes downloading no longer loads after you switch to another AI.** Before, it took GPU memory you weren't using. It also no longer replaces a model you loaded yourself during the download. It stays in your model list, and you can load it there.
  - **On your own AI server, a long action no longer pushes a turn over the Context Window.** The game now counts your action, the turn plan and Tools before it sends. If they don't fit, it leaves out older memories and turns. The Built-In Engine does this too.
  - **When NovelAI or an OpenAI-compatible image server refuses your API Token, a link now opens that field in Settings.** NovelAI also tells you when no token is set. When your own AI or image service limits your requests, the message says so. **Report Bug** no longer shows for either, because only you or the service can fix them.
  - **Changing the Provider of an image preset now clears its API Token, so no service gets another one's key.** Before, the new service got the old key with your next image. If you change back, paste the token again.
  - **A stat's default descriptors keep up with its name when you type fast.** Fast typing could leave half a name in them. Stats already saved that way don't change.
  - **On Windows, a copy missing the main Formamorph.exe now says how to replace it, instead of failing to update.** **Download** opens the full version in your browser. Your worlds and saves carry over.
  - **A long Since Last Turn list now scrolls, so it no longer pushes the story off the screen.** It shows five rows, or fewer on a short screen. The newest row and its Undo stay in view.
  - **Restoring a backup now finishes if you leave the main menu.** Before, the restore could stop partway and bring back only some of your items.
  - **On desktop, merging your old profile now keeps a default world you edited or downloaded.** Before, an untouched copy added later could win over yours.
  - **The log no longer names a hidden stat when an Effect changes it.** The stat still changes.
  - **The log now shows names, not raw ids, when an item changes a stat or trait its owner doesn't have.** The same goes for a trait or an Effect that gives a trait. These lines no longer give away hidden stats, traits and items, or an unidentified item's Effect.
  - **Describe New Characters no longer adds an entity again after you rename or delete it in the World Editor.** New replies leave deleted entities out. A script, World Option or placeholder pin rename counts too. In an older save, changes count once you load and save it. A duplicate in your save stays until you delete it.
  - **An entity you rename during play or in the World Editor keeps its diary and stays In Scene.** New replies with the old name count it too. An entity you delete and build again under the same name gets its turns and diary back. **Regenerate**, scene images and stat re-rolls find those turns.
  - **Formaquestion now gives a stat's new Base Value after you change it in the World Editor.** Before, it could read out the old one.
  - **Formaquestion now says “a deleted stat” where a World Editor row points at a stat you deleted.** Before, it read out a raw id. The same goes for traits, Effects, Skills, locations and bodies.
  - **Recenter on the Local Map stays correct when you move the map and then resize the panel.** Before, it could stay on with the map already centered.
  - **The desktop and Android apps no longer start the same auto backup each time they reload after a crash.** Before, a crash during the backup could repeat until you turned auto backups off. The next try now waits an hour, and longer after each crash in a row. **Settings** > **Data** says when a backup didn't finish.
  - **Auto backups now keep your last good backup in more cases.** They try a failed startup check again after a minute, remember it if you close the app, and pass over a backup with a future date.
  - **Backup & Restore now says when the app can't read your library.** Before, it showed “Nothing to back up yet”.
  - **Restoring a backup now brings back only as many autosaves per world as Autosaves Kept allows.** Before, all of them came back, then the next autosave deleted the extra ones. Now the older ones show grayed out with the reason. To restore more, raise **Autosaves Kept** first.
  - **Restore now reads a backup that holds a long save much faster.** Before, **Reading the backup…** could stay for 10 seconds or more, even for a small file.
  - **The app now tells you when your sign-in expires while it's open.** Before, it still showed you as signed in, but your messages stopped updating. A publish window you have open keeps what you entered.
  - **A download from Community Creations now tries once more by itself when the connection drops or goes silent.** It starts over and shows a message. Before, it failed and you had to select **Download** again. This covers worlds, what they require, add-ons and Supporter content.
  - **Community Creations pictures now load once on devices that can't show saved copies.** Before, some Android devices and headsets downloaded each picture twice. After two such pictures, the app stops saving copies until you restart it.
  - **On AI servers that refuse JSON replies, Stat Updates no longer fails when Stat Pick names only other entities' stats.** The game now asks about your stats as text instead. **Regenerate Stats** does the same.
  - **Starting items now open the locations and default traits that need them before a new game.** Enter World and Quick Start count the items the player starts with. A library entity's trait that needs an item or a World Option now stays on.
  - **Enter World now shows Random when a later choice closes your picked Starting Location.** Your pick returns when it reopens. Picking a persona now preselects the start that persona opens, and counts a library persona's default traits.
  - **Offer cards and the like prompt now show at least 5 turns apart.** The like prompt now shows under the latest narration, where the other cards show.
  - **World Doctor now checks weather and percent requirements wherever your world can hold them.** A stat or Skill that asks for a weather your world doesn't allow now gets a warning.
  - **Duplicated entities now read their own traits and stats, and Detach keeps requirements working.** Before, a copy's requirements could check the original's traits, and Detach could remove an entity from play.
  - **On desktop, merging your old profile now keeps autosaves as autosaves, up to Autosaves Kept per world.** Before, each one became an ordinary save. The merge offer says how many won't be merged. To merge more, select **Not Now** and raise **Autosaves Kept** first.
  - **A deleted default world gets updates again after a restore or a data merge brings it back.** The fix applies the next time you start the app.
  - **On desktop, merging your old profile now brings each Mascot with its images.** Before, only the images came over. If you merged earlier, the dialog opens once more for Mascots.
  - **A Main Menu import now adds an entity's Avatar, images, and sound to each world.** One message counts the chips removed from all the worlds.
  - **Keep Mine on an entity or dictionary now holds through later world updates.** Before, a second update could replace it without asking. Two copies of one item also get their own answers.
  - **The World Editor puts your library Avatars that a world's entities use into the world, so other players see them.** It checks each time you open a world, and a message says how many. Save the world to keep them. If this device doesn't have an Avatar, its entity keeps the pick.
  - **Escape now closes only the suggestion list in World Editor code boxes, tags, placeholder pins and AI Language.** Before, it could also close the window or full screen.
  - **Enter and Tab now keep a value you type in full when a field suggests values.** Before, they could pick another one. This covers placeholder pins, AI Language and image model fields.
  - **Escape now closes Settings and other windows while a tutorial note shows.** Before, it did nothing until you closed the note. In the World Editor and Community Creations, it goes back as usual.
  - **A tooltip now stays open while you point at its button, even when another button turns off.** Before, it could close in Formaquestion as an answer finished.
  - **A rename updates scripts that write the old name as text.** Find All Uses lists those lines too, such as a location check or a give call. Backtick text updates as well.
  - **Renaming in the World Editor now updates more of your scripts.** A renamed blueprint renames its copies. Rename offers also follow names a script reads through lists or sets later. `options.hasOwnProperty` is no longer an error.
  - **The version number and Update Available tag on the main menu are now readable over the winter scene.** They turn dark where snow lies behind them.
  - **The World Editor now checks every script before a stat drag, and refuses one that would break it.** Item, Effect, Skill and World Tool scripts count now. So do names read through a variable, such as `const o = owner`.
  - **A save from a very long game now exports.** The file is also much smaller, and so is a backup that holds the save. Formamorph 3.12 and older can't use a save exported from this version.
  - **Exporting a save from Formamorph v1.2 now keeps every page.** Before, the newest page lost its saved state when you imported the file. If you still have the original save, export it again.
  - **One item that's too large to back up no longer stops the whole backup.** Manual and auto backups now leave that item out, save everything else, and tell you how many items they left out.
- **🛠️ Developer tooling**
  - **The prompt probes fill every chip and score stat replies the way the game does again.** Before, most sent raw tags, and the stat probes read JSON replies as empty. Now a probe stops when a chip has no value, and eight more turn model reasoning off. The dialogue, bold and choices probes save run records.
  - **A new bench measures how much longer a turn takes with Measured Clock on.** `turn-cost-bench.mjs` captures turns from the real app, then replays them with and without the clock's requests.
  - **The story clock probe saves run records and has 70 new scenes for sleep, spoken times and longer turns.** `time-delta-probe.cli.ts` takes `--arms` to pick the requests and `--parallel` to run several at once.
  - **A new probe measures whether the AI can tell which old memories a new one replaces.** `memory-group-probe.cli.ts` plays labeled stories in order, and counts the finished memories removed and the current facts lost. `memory-group-rank.cli.ts` replays those answers through the game's own memory list, with replaced memories ranked lower.
  - **The slow-test history now keeps its records when two test runs end together.** Before, a run that read a half-saved file replaced the whole history with its own tests.
  - **The slow-test report at the end of a full test run now takes a few seconds.** Before, it took about half a minute, and Vitest printed "Timeout terminating forks worker" for a test file that had already stopped.
  - **The test files for the scripts and the desktop app now run faster.** They no longer load a browser they don't use, and a new one gets a browser only when it asks. The tests that scan the repo now do that work once.
  - **Tests that draw the app now find a button by its name about six times faster.** They run on jsdom 31. `npm install` and the tests now need Node 24.15+ or 22.22.2+.
  - **A new probe measures what the AI does with the places around the player.** `reachable-places-probe.cli.ts` runs narration, choices and planning with and without the places a Connection joins, and counts the places each reply names.
- **⚙️ Backend**
  - **The app no longer asks the server for your Supporter content every minute after your sign-in expires.** It asks every 30 minutes, and also when you return to the app. The same applies until you accept a new Privacy Policy. Signing in or accepting brings your content back as fast as before.
  - **Pictures in Community Creations now take one request each instead of two.** The app no longer adds its own headers to them, so the browser skips its permission check.

---

<details>
<summary><strong>✅ 3.12.0 — Released 2026-12-21</strong> — a map of where you are in the Location tab — wait or set the time from the story clock — auto backups on desktop and Android (click to expand)</summary>

### Minor Changes

#### ➕ Added

- **👤 User-facing**
  - **Formaquestion:**
    - **In the World Editor, ask Formaquestion to check your placeholders, or why one always shows one value.** It reads each one's type, values, weights and what pins it. It also now reads Regen in the unit you chose, and whether an item stacks.
    - **In the World Editor, Formaquestion now answers "What does this do?" about the item you have open.** Your AI always gets an open entity, location, item, trait, stat, dictionary entry, World Option, World Tool or world script, even one with no name. With **Use the Open Screen** off, it goes only when it matches your question.
    - **In the World Editor, Formaquestion now reads facts under the tab names you see, and sends the open tab first.** Your AI then gets each other tab that fits, and the names of the tabs left out. It also now gets Quote Color, wander weights, idle times, allowed parameter values and a World Tool's Reply and Stack Calls.
    - **Formaquestion now reads Effects and answers what gives them.** It also reads every Modifier on traits and how long an item's Effect lasts.
    - **Ask Formaquestion why a dictionary entry doesn't activate, or what a dictionary holds.** It reads the entry's matching settings, and the open dictionary's description, placeholders and entry names.
    - **In the World Editor, you can ask Formaquestion why something is locked, hidden, off or not equippable.** It reads what each rule needs, an item's slots, locked text and every Routine.
    - **In the World Editor, you can ask Formaquestion about an entity's or a location's whole setup.** It reads Persona, Relationships, linked traits and stats, Starting Items, Placeholder Pins and Openings, so it can tell why one opening starts more often. It tells apart openings with no name by their first words.
    - **Ask Formaquestion how far the AI can move a stat, what uses a trait, or what your entities link.** In the World Editor, it also reads thresholds, groups, Appearance and Placeholder Pins, so it can tell why a trait can't be picked. It also finds **Map Background** Visibility rules.
    - **In the World Editor, ask Formaquestion what a tab lists, such as "What items do I have?".** On **Overview** and **Openings** it reads your world's details. On **Equipment Settings** and **Currencies** it reads your slots, currencies and starting items.
    - **Formaquestion now reads what each World Option value and Preset sets.** In the World Editor, ask what a value pins, changes or gives, or what a Preset sets.
    - **Ask Formaquestion about the entity or dictionary you edit in your library.** It reads your unsaved edits, the open stat, trait or entry, and the placeholders the item carries, as it does in the World Editor.
    - **Ask Formaquestion who has an item when the game starts.** It names each holder, the count, and any World Option that places the item.
  - **Backups:**
    - **Backups now save as a smaller `.json.gz` file, and backing up a large library uses far less memory.** Restore still reads your older `.json` backups. Older versions of Formamorph can't read the new file.
    - **Backups now hold the Avatars you added, and a restore gives your entities their Avatars back.** Avatars that come with the app stay out. A backup with Avatars in it is larger.
    - **The desktop app backs up your worlds, saves, library and Avatars to your Documents folder on its own.** It runs at startup once a day, and up to once an hour while you play or make changes. It keeps the last 2 backups. In **Settings** > **Data**, keep up to 7 or turn them off.
    - **The Android app backs up your worlds, saves, library and Avatars on its own.** It runs as often as on desktop. On Android 11 and newer the files go to `Documents/Formamorph/Backups` and survive an uninstall. Older versions keep them in the app's storage.
    - **A cleared or damaged library never replaces your last good auto backup.** The desktop and Android apps keep that backup until you restore one and a new backup reads everything. A backup that can't read some items is saved and shows an error that counts them.
    - **On the web and on Android 10 and older, a card reminds you every 7 days to save a backup.** The card is on the main menu, and shows only when you have something to back up. To stop it, go to **Settings → Data**. On the web, turn off **Backup Reminder**. On Android, set **Auto Backups Kept** to **Off**.
    - **The desktop and Android apps list your auto backups to restore, and offer the newest when your library is empty.** The offer opens at startup. Pick a backup by date and size, or choose a file. The Avatars that come with Formamorph also return to an empty library.
  - **Inventory:**
    - **Items the story invents can now be worn or wielded, when the world has Bodies.** The AI picks the slot when you find, receive or buy the item. It stays unequipped until you equip it or the story puts it on.
    - **Items the story invents now have an Edit button in their popup, for the description and slot.** An edit changes every copy of the item, and the AI reads it from the next turn. The slot is locked while anyone has a copy equipped. Undo is in the tray above the action box.
    - **Redo in the item's popup puts back an item edit you undid.** Redo stays until you edit the item again, finish a turn, or switch persona. Loading a save, rewinding or regenerating also clears it.
    - **The Inventory tab can delete the items lying at your location.** The AI is never told. Undo in the tray above the action box brings them back. On a stack, Delete asks how many.
    - **A turn that moves no item and no money now skips the Inventory Updates request.** A short new prompt, **Item Pick**, names the item and money changes first. On Formamorph AI, those turns use less of your weekly allowance. The Inventory prompt is now called Inventory Updates.
  - **Memory Settings:**
    - **You can now limit how many memories the AI reads, and choose between the newest and the most relevant.** In **Settings → Output**, **Limit Memories** and **Memory Priority** replace Semantic Memory and Memory Cap, and keep your choices. When a story outgrows the context window, the opening now stays in and the next oldest memories leave.
    - **You can now limit how many diary entries each character reads, and choose between the newest and the most relevant.** In **Settings → Output**, **Limit Diary Entries** starts at 5. Drag **Diary Priority** left to send more of the older entries closest to your action. It replaces Diary Recall.
    - **Scene Recall now works by itself, and it can find a scene whose memory the AI didn't get.** It needs only Memory Summaries and the on-device model. In a full context, the scene takes the place of some memories. If it was on without Semantic Memory, where it did nothing, it is now off.
    - **The recall Tool and Regenerate for an invented entity's description now find memories by meaning, with no setting.** They use the on-device model if you already have it. Without it, recall matches by words, and Regenerate uses the diary, newest memories or newest turns. Recall finds diary entries by meaning while Character Diaries is on.
    - **A new on-device model finds the right memory and lore more often.** Memory Priority, Diary Priority, Scene Recall, Semantic Lore and Semantic Search use it. It downloads once, about 23 MB. In the Test Bench, **Semantic** stays off for a world until you play it once with **Semantic Lore** on.
  - **Downloads:**
    - **Settings now shows how much space Character Mentions and your linked images use, and lets you delete them.** Open Data › Downloads. Deleting a download turns off the setting that uses it. The list replaces Clear Cached Images, and Storage is now called Reset.
    - **A round button shows the progress of your downloads on the main menu and during a game.** Select it to cancel a download or try a failed one again. A red dot marks a download that failed. In a game on mobile, the progress shows on the ⋯ button.
    - **Settings can download the Text to Speech voice model before you play, and delete it.** Open Data › Downloads. A download that starts in the Text to Speech window appears there too, and continues after you close the window.
    - **On Windows with an NVIDIA card, Settings can download and delete the CUDA files of the built-in engine.** Open Data › Downloads. The row shows the same download as the engine's own settings. If you cancel it, the next download continues where it stopped.
    - **Settings can download and delete the Semantic Model, which finds memories, lore and help sections by meaning.** Open Data › Downloads. Before it deletes the model, it names every setting that turns off. The round button shows the model's progress when it downloads by itself.
  - **Wiki:**
    - **The wiki sidebar now marks the page you are on and lists its sections.** Page groups open and close. Longer pages also start with an On this page list, which helps on mobile.
    - **The wiki's Scripts Reference and World Format pages now start with their sections closed.** Select a heading to open its section. Scripts Reference starts with a table of common tasks and groups its sections by topic. Links from the wiki, the help window and the Discord help bot open the right section.
    - **The wiki and help window now list what a rewind puts back and what it keeps.** The How to Play page covers stats, World Options, items, memories, your own edits and script changes.
  - **Hide Entities:**
    - **Hide an entity under Also Here in the Entities tab with its new eye button.** The AI, the map and scripts then treat it as not at your location. Select the button again to show it. It also shows again when you leave the location.
    - **A hidden entity keeps to its routine, so it can walk off while you stay.** It then shows as usual where it goes. A script that moves it or makes it follow you also shows it again.
    - **Name a hidden entity in your action to show it again.** The same turn treats it as here. The story naming it keeps it hidden and out of the scene.
  - **Story Clock:**
    - **Select the status panel's clock to wait an hour, a day, or until a time of day.** Time passes at once: stats regen, characters move, and Effects that run out end. The wait shows in the tray above the action box, and Undo reverses it.
    - **Set the story clock to an exact day and time from the clock's new Set Time tab.** Setting it back fixes a wrong clock without regen or ending Effects. Setting it back to where it started undoes the change.
    - **Regenerate Stats and Regenerate Choices keep a clock change you made after the turn.** The time passes again after the new stats, so regen counts it once. Undo still reverses it.
  - **Local Map:**
    - **The Location tab shows a small map of where you are.** It draws your place and the places it connects to, in the author's layout, and follows you when you move.
    - **Select a place on the Location tab's map or its list to travel there.** A list choice moves the map to your new place. Otherwise the map and the list stay put until the narrator answers your next action. **Recenter Map** moves both sooner.
    - **Drag the Location tab's map with any mouse button to see places outside it.** On a touch screen, use two fingers. One finger still scrolls the tab. **Recenter Map** brings the map back.
  - **Prompts:**
    - **Settings → Prompts now has a Movement group, with a new Player Move: Check prompt you can edit.** Location Change is now Player Move: Action, Narrated Move is Player Move: Narration, and Entity Location is Entity Move. The new prompt asks if the narration took you out of your location. Clear it to skip that question.
    - **The narrator now reads where each character is: here, nearby, elsewhere, or away.** The default narration prompt lists everyone in one Entities block with that line. In Custom Prompts, the Entities chip adds a **Roster** scope and a **Presence** option. The Test Bench's **AI Context** tab shows the block as **Entity Roster**.
    - **The choices request now sends less of your world, so it costs less in worlds with many characters and places.** It lists who is here, plus anyone related to them or you, or named in the latest action or narration. Other places go by name. In Custom Prompts, this is the Entities chip's new **Involved** scope.
  - **Stat Updates:**
    - **A turn that changes no stat now skips the Stat Updates request.** A short new prompt, **Stat Pick**, names the changed stats first. On Formamorph AI, those turns use less of your weekly allowance.
    - **When a turn changes stats, Stat Updates now asks only about the stats Stat Pick named.** The request leaves out every other stat, so it costs less on Formamorph AI. Regenerate Stats works the same way.
  - **Quote Colors:**
    - **Automatic quote colors change in your existing worlds, so two speakers are easier to tell apart.** A large cast now repeats colors only after 21. Authors can also pick from 12 new entity quote colors, for 32 in all.
    - **In the World Editor, Quote Color now opens a grid of color dots, so authors compare all 32 at once.** A sample quote takes the color you point at. Arrow keys move through the grid.
  - **A message now tells you when Formamorph finds at start that its saved data was cleared.** The browser or the desktop app clears damaged data by itself, for example after a forced shutdown. To get your data back, use Backup & Restore.
  - **The location background now fades to the new picture when you travel or step through images.** The new image fades in over the old one in 0.6 seconds. Reduced motion, a loaded save and a newly opened game still change at once.
- **🛠️ Developer tooling**
  - **Context Selection:**
    - **Context Selection picks each turn's world records in code, with a tier per record.** The retrieval probe scores this module's picks. Nothing in play uses it yet.
    - **The Entities, Location and Dictionary chips offer a Selected scope that renders the turn's selection.** Each record shows at its own detail. With no selection, the Entities chip renders the Roster scope, and the other two render the scopes they replace. No default prompt uses it yet.
    - **The narration A/B probe replays captured turns with today's context against Context Selection's.** `npm run probe:narration-ab` scores coverage and tokens on every captured turn, narrates a fixed 40-turn sample, and labels fact errors blind.
    - **The narration A/B probe tests one-line entries for the records the selection leaves out.** A third arm lists each one as a single line marked not here. The report counts fact errors on not-here records and stars the evidence turns.
    - **The presence layout probe tests two ways to give every listed person a presence in the narration prompt.** `npm run probe:presence-layout` narrates scripted Emberwatch turns against today's prompt, labels presence errors blind, and stars one example per case and arm.
    - **The narration A/B probe scores requests without narration calls and gives each missing record's cause.** `--requests` runs the sample on Layout H, with recall digests in the recap and top cosines logged. Records count only through their own entry. The selection module gains a Carryover key and an ungated Pronoun setting.
  - **Probe Viewer:**
    - **Probes can now write a run record that the Probe Viewer page shows.** Run `npm run probe-viewer` to list runs and see each case's arms, metric tooltips, request sections and measured token counts.
    - **The Probe Viewer compares two arms word by word and highlights the scorer's evidence.** Cases sort by gap, worst or best on the primary metric, and narrow windows or runs with three or more arms show one arm at a time, under tabs.
    - **The Probe Viewer shows starred cases with their reasons and exports a run as one HTML file.** Star a case with `--star`, filter to starred cases, and write a self-contained page with `--export`.
    - **The retrieval probe plays a world on the cloud endpoint and writes its scored turns to the Probe Viewer.** Run `npm run probe:retrieval -- --world emberwatch` to capture and score the name and role-word scripts.
  - **Game View Renders:**
    - **The game panels read their own state, so a store write no longer renders the whole game view.** Left, Middle and Right take layout props only, and each slot reads its stores and Game Actions itself.
    - **Send and Stop run as Game Actions, so the baseline probe hook plays scripted turns without a render wait.** A send keeps the settings and play state it started with for every request and landing of its turn.
    - **Regenerate, rollback and both re-rolls run as Game Actions over the stores.** A regenerate sends again in the same call, and the Turn Replay reads the stores when it runs.
    - **The AI Context dialog reads the captured turns itself, so a request capture no longer renders the game view.** The dialog keeps its page, search and folds in the Game View Store and renders only while it is open.
  - **Story Planning:**
    - **The planning probe fixes 50 test turns and lists the world records each story has not used yet.** `npm run probe:planning -- requests` writes each turn's Thinking off request to the Probe Viewer without a network call.
    - **The planning probe compares five planning setups, from Thinking off to a planner that reads an index of the world.** `npm run probe:planning -- smoke` plans and narrates five turns under each one. Its report lists incomplete replies and the cost of each setup.
  - **Formaquestion:**
    - **The new open-item probe asks Formaquestion 48 questions about the World Editor, against requests saved before the editor changes.** Run `npm run probe:world-open` for a score per group and the pass bar. Every help probe works again: they now start with the English text.
    - **The open-item probe can compare Formaquestion's World Editor rules with those of an earlier commit.** Run `npm run probe:world-open -- --old-rules <commit>`. Both arms send the same request, apart from the rules. `--rescore` takes several runs and scores them as one.
  - **The change gate probe tests whether one short AI call can spot turns that change no stat or item.** Run `npx vite-node testing/baseline/harness/change-gate-probe.cli.ts`. It scores 211 labeled turns for changes caught and idle turns skipped. Nothing in play uses the gate yet.
  - **The stat invention probe counts how often the AI changes a stat on a turn that moved none.** Run `npx vite-node testing/baseline/harness/stat-invention-probe.cli.ts`. It also scores real changes caught and Script Tool calls, so a fix for one can't hide a loss in another.
  - **The stat pick probe tests a short call that names which stats a turn moved before the Stats pass runs.** Run `npx vite-node testing/baseline/harness/stat-pick-probe.cli.ts`. It compares a JSON list, a yes/no per stat and plain text lines.
  - **Equip, Body changes and the AI's inventory list now read a slot on items the AI creates.** A save keeps a valid slot and drops a malformed one.
  - **The choices context probe compares the shipped choices prompt with the fuller one it replaced.** `choices-context-probe.cli.ts` replays captured turns and scores format, talk, gestures and names. The Probe Viewer shows each reply.
  - **The narrated move probe now has a town of 25 places and an arm with the yes-or-no check.** Run `location-narrated-probe.cli.ts` with `--arms narrated,checked` to compare them. The Probe Viewer shows each reply.
  - **The new diary use probe checks whether characters act on older diary entries that don't fit the action.** Run `diary-use-probe.cli.ts` to compare the newest five entries with three newest plus the two closest older ones. The Probe Viewer shows each reply.
  - **The app, the help vector build and the probes now load the embedding model through one module, `src/lib/embedder.ts`.** Each call says whether its texts are queries or documents. Seven `.mjs` probes now run with `npx vite-node`, and the diary use probe picks entries with the app's model.
  - **A probe now measures how often narration brings back a hidden entity.** `testing/baseline/harness/hidden-return-probe.cli.ts` compares a hidden arm with a control.

#### ➖ Removed

- **👤 User-facing**
  - **The story no longer lets memories go, so every memory stays until you forget it.** Memories an older save let go come back, and ones you forgot stay forgotten. Each turn sends one request fewer. In scripts, `kept` now means not forgotten.
  - **The Milestone Select prompt is gone from Settings → Prompts, since the story no longer sends it.** Presets you saved or imported still load, without its text and settings.

#### 🔧 Fixed

- **👤 User-facing**
  - **In Game:**
    - **The portrait of an entity with several images is now centered in the left panel.** Before, a tall picture sat against the left edge.
    - **Regenerate Stats now keeps the stat edits, trait switches, item actions and travel you made after the turn.** Each one happens again after the new stats. One that can't leaves Since Last Turn, and the log names it. Until the new stats land, your stats, traits and items stay as they were.
    - **A new story now starts at the time of day its opening action names, such as "two hours past noon".** Before, the AI read the time from the first page alone, and that page often left the time out or changed it.
    - **You can now undo a use of an item that never runs out.** It joins Since Last Turn like any other use.
    - **Persona can no longer change while you read an earlier page.** The Change button beside your persona turns off there, as the other panel controls do. Go back to the newest page to change it.
    - **A turn that ends before its reply now undoes only what its scripts changed.** A trait you switched while the AI was thinking stays switched, unless a script of that turn changed your traits too.
    - **Memory rows in the Memory tab and Manage Memories now show fewer buttons, and they stay in place.** Each story memory has one pin button that shows your choice and opens **Pin**, **Default** and **Forget**. In Manage Memories, **Regenerate Memory**, **Revert to the Original** and **Delete This Memory** are in the **More** menu.
    - **A save that fails to load leaves your current game, its world and its Save box as they were.** A save from another installed world now loads with that world's stat groups and character traits, and places its characters by that world's rules.
    - **On desktop, the collapsed Stats, Traits and Inventory icons show no dot right after you load a save.** Before, a save that plays as a character from your library could show dots for changes the load made itself.
    - **The story now moves you only when your character leaves their location, not when someone mentions another place.** A short yes-or-no question goes to the AI after the narration. Only a yes asks where you went. It covers **Move Automatically** and the **Move to…?** offer.
    - **Stats no longer change on quiet turns, such as Emberwatch's Renown while you talk with the captain.** A character's regard changes only their own stats, and only when you help, give to, save, harm, insult or betray them. Worlds with a Tool for stats check each change twice.
    - **A purchase with no price in the story now costs the item's worth, not a price the AI made up.** A made-up price above your money stopped the purchase. The check reads English stories only.
    - **Choices now know about a character who came with you when the story moved you to a new place.** The choices request read where everyone stood before the move, so it left companions out on that turn.
    - **New games now offer starting locations that need the world's starting time or weather.** Before, a world that starts at night left out a location open only at night, and offered one open only in the morning.
    - **The game stutters less when a turn ends, and large worlds no longer stall for seconds each turn.** Less of the screen redraws. In worlds whose characters and places appear only under conditions, the game works out who is present once per change.
    - **When your AI server refuses your API Token or is down, the error now says which.** A refused token links to the connection guide. For a server that isn't responding, it says to try again later. Before, both said only "Failed to process AI request".
  - **Scripts:**
    - **Sending an action no longer freezes the game for seconds in worlds with large After the AI Scripts.** A 339 KB Script now takes milliseconds to check, not five seconds.
    - **The game no longer stalls while a turn's Scripts run, even in worlds with many or very large Scripts.** The avatar keeps moving. Stat edits and item actions you make meanwhile wait, then apply in the order you clicked. If Scripts stop partway, a message says so, and the story stays.
    - **Turns now end sooner in worlds with many Scripts.** In a world of many small Scripts, they run in about half the time. A Script that only shows you a message or a picture runs faster too.
    - **Scripts now run faster in worlds with many stats.** Each Script loads only the stats its code names. In a large test world, After the AI Scripts took half the time.
    - **Scripts that read only their own entity through `owner` now run faster in large worlds.** Such a Script now loads only that entity, not every entity, item and place. A Script that never calls `roll()` also skips loading the world's placeholder rolls.
    - **Scripts now start again on the next turn after they fail to load, without a reload.** Before, a failed load, such as on a dropped connection, applied only part of a turn's Script changes and broke Scripts until you reloaded. Now none of those Scripts' changes apply, and a message says so.
    - **A Script's `layers`, images and Placeholders now follow World Option, trait and stat changes from earlier Scripts that turn.** Before, they showed the values from before the turn's Scripts ran.
    - **A script that applies an Effect or changes an item no longer undoes the turn's other stat changes.** Before, an **After the AI** script that applied an Effect dropped the AI's stat changes and the regen of that turn. Stop now also takes back what a script changed if you press it while scripts run.
  - **Formaquestion:**
    - **Answers offer Insert only on script blocks.** Other code blocks, such as settings or plain text, now show Copy alone.
    - **An entity an answer writes in the World Editor now always shows as a card, never as code.** Long ones, AGE: or SEX: lines, bold labels and a Name below the description now get Add. One with no name, two names or no AI description keeps Add off, and its tip says what's wrong.
    - **In the World Editor, Formaquestion's links open World Options and custom prompts, and answers use new names after a rename.** A renamed effect, body or currency no longer shows its old name. In Simple mode, a link to something only Advanced shows, such as a World Script, switches the editor to Advanced.
    - **Formaquestion's ⋮ menu now opens beside the button, so a held press no longer picks an option.** Before, near the bottom of the screen, the menu slid over the button, and releasing the press chose the option under it.
    - **Formaquestion now reads very long paragraphs.** Before, a paragraph over 6,000 characters with no line break gave the AI only a message that the text was cut.
  - **Memory Settings:**
    - **Semantic Lore and the choice of relevant memories now work from your first action after you open a story.** Before, they started only after that first turn, so the AI got the newest memories instead of the ones that fit.
    - **The on-device model's download progress and Retry now show in the setting you turned on.** Each setting that uses the model also shows its size until you have it. With Semantic Search on and the model missing, opening Formaquestion now downloads it.
    - **The AI still gets the memories most relevant to your action after you edit one.** Before, one edited memory switched that choice off for the whole story, so the newest memories went in.
  - **Character Mentions:**
    - **Character Mentions keeps working with your earlier model when a change of Mentions Model fails.** The setting gives the reason, with Retry beside it. If a model downloads but can't start, the message now says so instead of calling it a failed download.
    - **Character Mentions now loads its model again after a crash during a story.** It then reads the same passage once more. On Auto, it now uses Small when Big can't run on your device, instead of showing an error. A passage read during the speed test no longer makes Big look slow.
    - **Character Mentions no longer stops naming characters and coloring quotes after you stop a reply.** Before, pressing Stop and then Regenerate could break it until you reloaded the app.
  - **Backups:**
    - **A backup you save now tells you how many items the app couldn't read.** Before, the file missed those items with no message. If the app can read none of the items you select, it shows an error and saves no file.
    - **Restoring a backup after your library was cleared now brings back the default worlds you changed.** Before, the restore skipped your copy, because Formamorph had already added the original world again. Worlds that you downloaded over a default also come back.
    - **Importing a backup as a world, save, dictionary or entity now points you to restore it in Settings → Data.** Before, the world import said the file wasn't a valid world file.
  - **What's New now shows its whole introduction above the highlights.** Before, every paragraph after the first appeared below them, in smaller text.
  - **The avatar pauses after a game stall instead of snapping.** Hair and skirt no longer fling out when the game moves again after a freeze.
  - **The "Can't apply" warning on a Preset value in the World Editor now follows the world's starting time and weather.** Before, a world that starts at night got a wrong warning on a trait that needs night.
  - **App updates no longer replace a world that came with Formamorph after you update it from Community Creations.** You can also publish that world again, and its details now warn you when it runs scripts.
  - **German menus and settings now use wording that players corrected.** New text in this version is also in German, Spanish and Russian, as AI drafts you can correct.
- **🛠️ Developer tooling**
  - **The affected-test gate no longer runs the full suite when a ticket edits UI text.** It runs the tests of the sources that name the changed keys, plus the catalog tooling tests.
  - **Screen tests run about 5% faster.** The test setup now reuses one computed style for all reads in the same step, instead of computing it again for each property.
  - **The affected-test and lint gates no longer run on everything when `package.json` gains only an npm script.** A dependency, module type or override change still runs everything.
  - **Vite no longer leaves a dependency cache behind for each finished worktree and port.** Each Vite start now deletes cache folders in `node_modules/.vite` that nothing used for 7 days. Before, about 180 GB built up in three weeks.

</details>

<details>
<summary><strong>✅ 3.11.1 — Released 2026-12-10</strong> — personas you play own their stats, items and traits — old saves load only their own story — the Test Bench never freezes the World Editor (click to expand)</summary>

### Minor Changes

#### ➕ Added

- **👤 User-facing**
  - **The formamorph.ai header now has a language menu.** It lists each language in its own name. On the home page it opens that language's version. On account pages it switches the page, and your choice also sets the game's language.
  - **With the UI hidden in a game, arrows at the screen edges now switch between the location's pictures.** They appear when more than one picture shows, and fade in when you point at them. The picture you pick stays until you load a save or start a new game.
  - **The music button in a game now opens a volume slider for the background music.** A button beside the slider turns the music off and on. The same slider is in Settings under Display, below Background Music.
  - **Long lists in the World Editor, Entity Editor and Dictionary Editor now open with their groups folded to fit.** A list that fits opens fully, and the group that holds your selected row stays open. Until you open or close a group yourself, resizing the window folds the list again to fit.
- **🛠️ Developer tooling**
  - **Lint now fails on a backtracking regex in Test Bench code.** eslint-plugin-regexp's two backtracking rules are errors there and in the helpers it runs regexes from, and warnings elsewhere in `src`. ESLint is now 9.39.
- **⚙️ Backend**
  - **Each release now writes a help pack for the Discord help bot.** `npm run build:help-pack` writes `helpPack.json`: Morphie's help prompts, the guide sections with their wiki links and vectors, and the last 10 releases.

#### 🔧 Fixed

- **👤 User-facing**
  - **In Game:**
    - **Stats that belong to the persona you play now change its Avatar or 3D model.** Before, only the world's own stats moved an Avatar, and a model ignored them. Stats it links from Blueprints, item effects on them and your trait sliders count too.
    - **When you play a library persona, scripts now find money held in a stat of your Custom Persona.** Before, a script read no balance there and could not pay from it, while the Money list showed it.
    - **Your Custom Persona no longer turns off from its Enabled condition while you play a library persona.** Its stats, scripts and regen stopped while the condition failed.
    - **The Edit Avatar window now names a trait linked from Blueprints when the trait holds a slider.** Before, it showed the trait's id.
    - **Loading a save from another world no longer adds that world's Blueprint stats to your stats.** It now also adds the stats an entity has linked since the save, with their current slider and color settings.
    - **A stat added to the world after a save now keeps its placeholder name when you load the save.** Before, it kept the name the placeholder showed at load time.
    - **An item's stat change now reaches whichever of your two personas owns the stat.** With a library persona and a Custom Persona, each item row moves the stat on the persona that has it.
    - **The Inventory, Money and Equipped views now show an earlier page's items.** Paging back lists what you carried, owned and wore on that page, beside that page's stats.
    - **A persona with its own Hunger and Health now starves when its Hunger runs low.** Its own Hunger counts over the world's, and the loss comes from the Health it owns.
    - **Changing persona mid-game now swaps items: you get the new persona's items, and the old one keeps yours.** Equipped items stay equipped when the new Body has room for them. A persona you play for the first time gets its starting items, coins and default traits, once.
    - **An entity's own traits now keep their stat changes in a saved game after the world is updated.** Before, an update could change your persona's or another entity's stats mid-game, while global traits kept theirs. Trait names and descriptions still update.
    - **A library persona you switched away from now keeps its items, stats and traits after you save and load.** Before, loading the save removed them, so switching back gave you nothing.
    - **A save from an old version of Formamorph now loads only its own story.** Before, it kept the last game's memories, notes, scene images and Wildcard values. Rewind to Here works on the oldest saves, and "Processing save file" closes when a save can't convert.
  - **World Editor:**
    - **A world trait's stat list no longer shows Blueprint stats, which it can't change.** A trait inside Blueprints still lists them.
    - **The Test Bench no longer hangs on scripts with many backslashes.** Its Issues list now finishes on scripts that build regex patterns in strings or hold a regex with an apostrophe.
    - **A broken or stuck Test Bench check no longer freezes the World Editor or hides other issues.** The Issues list names that check, with **Copy Details** and **Check Again**, and lists the rest. If no check can run, it says so.
    - **The Test Bench's trait requirement and Pick Count checks share one row when they run too long or fail.** Your other issues still show, and **Check Again** runs them again.
    - **The Test Bench's trait checks now finish much faster on worlds with large trait groups.** This matters most when entities hold a linked trait group.
  - **The wiki now matches the newest release.** Docs changes appear there once they ship.

</details>

---

<details>
<summary><strong>✅ 3.11.0 — Released 2026-12-08</strong> — Russian, Spanish and German translations you can correct — a Christmas and New Year main menu — long games that fit Formamorph AI's window (click to expand)</summary>

### Major Changes

#### ➕ Added

- **👤 User-facing**
  - **Christmas Main Menu:**
    - **In December, fir trees now stand along the bottom of the main menu.** The trees and the glow behind them take their colors from your color theme. The rest of the year, the menu looks the same.
    - **A decorated tree with twinkling lights and a star now stands in the main menu's bottom-left corner in December.** A string of lights hangs along the top edge of the menu. The lights hold still when your system reduces motion.
    - **Snow now falls on the main menu in December.** It piles up in the bottom corners and on top of your world tiles, a little deeper each day until Christmas. With reduced motion on, the snow lies still.
    - **Large six-armed snow crystals fall among the main menu's snowflakes.** They match the crystals you see when it snows in a world.
    - **On December 25, three presents sit in the snow under the main menu's decorated tree.** Their colors come from your color theme.
    - **A new Seasonal Scenes setting in Display turns off the main menu's holiday scenes.** It is under Appearance.
  - **New Year Main Menu:**
    - **On December 31 and January 1, a sign of gold lights shows the year on the main menu.** It shows the old year on December 31 and the new year on January 1. The snow and the fir trees stay; the Christmas tree, its lights and the presents are gone.
    - **In the last minute of December 31, the main menu's year sign counts down the seconds.** A ball of lights comes down a line from the top of the window and lands on the sign at midnight.
    - **At midnight on New Year's, fireworks and confetti play over the main menu for about 15 seconds.** If you missed midnight, they play the first time you open the menu on January 1. They play once a year, and not when your system reduces motion.

### Minor Changes

#### ➕ Added

- **👤 User-facing**
  - **Russian Translation:**
    - **Formamorph's screens are now available in Russian, as an AI draft you can correct.** A device set to Russian starts in Russian, and App Language in Settings switches it. The landing page is at formamorph.ai/ru/.
    - **Settings shows an App Language picker once a second language ships.** Each language shows its own name, an AI Draft mark and how much of it people have checked.
    - **When your app language is a new translation, the main menu shows a card about it until you close it.** It shows while people have reviewed under half the text. It links to corrections and App Language, and can set AI Language to match.
    - **Mail and inbox notices from formamorph.ai now come in your account's language, Russian included.** Contest results now list tied worlds with a serial comma: A, B, and C.
    - **The font picker marks fonts with no Cyrillic.** Russian text shows in your chosen font when it has Cyrillic, and in Inter when it doesn't.
    - **Russian text fits its buttons, menus and settings on every screen.** Pickers widen to their longest option, and rows of buttons wrap on narrow screens.
  - **Translation Corrections:**
    - **You can now correct Formamorph's English text and vote for other people's corrections.** Open Correct Text in the Feedback window, or go to formamorph.ai/translate. My Corrections shows whether each one was accepted. Your first correction asks you to accept the contributor agreement.
    - **Right-click any text in the app and choose Correct Text to correct it right there.** On a touch screen, press and hold the text. Vote for a correction someone already sent, or write your own.
    - **My Corrections says when another text was accepted instead, and shows what you sent when a reviewer edited it.**
    - **People who corrected Formamorph's text can now be named in the Credits, if they choose.** Turn on Show My Username in the Credits in My Corrections once a correction of yours is accepted. Names show per language in the Credits window and at formamorph.ai/translate/credits.
  - **Formamorph's screens are now available in Spanish, as an AI draft you can correct.** A device set to Spanish, from Spain or Latin America, starts in Spanish. The landing page is at formamorph.ai/es/.
  - **German speakers can now play Formamorph in German, as an AI draft you can correct.** A device set to German starts in German. The landing page is at formamorph.ai/de/.
  - **Dates, times and numbers in the app and on formamorph.ai now follow your device's region.** With English text on a device set to Germany, a date reads 4 Dec 2026 and a number reads 1.234,5.
  - **Save counts and game time in Load Game now follow your device's region, so 1000 saves reads 1,000 saves.** On a device set to Germany it reads 1.000 saves. Password length messages follow it as well.
- **🛠️ Developer tooling**
  - **Translation Corrections:**
    - **Each language's catalog now records which strings a person reviewed, and marks them for review when their English changes.** `node scripts/catalog/cli.mjs` reports the states, a summary per language and the snapshot body. `src/i18n/README.md` explains the status file.
    - **Accepted translation corrections now go into the catalogs with one export command before a release.** It writes a change report that names the tests of each changed English sentence. `upload` then sends the committed snapshot. `src/i18n/README.md` lists the release steps.
    - **Strings with no translation can now be drafted before a release, and each exported change gets a back-translation.** `missing`, `draft` and `backtranslate` in `node scripts/catalog/cli.mjs` do it. `src/i18n/README.md` says how to open a language.
  - **Russian Translation:**
    - **A new browser check finds text that overflows its box on every screen in one UI Language.** Run `npm run test:e2e:overflow` with `OVERFLOW_LANG` set. `e2e/README.md` explains the report and the allow list.
    - **The catalog tooling now reads the server's mail and notice text from the FormamorphServer folder beside the repo.** Drafts, review marks, exports and the snapshot cover it. Requests to the Formamorph API now send the UI Language as `Accept-Language`. `src/i18n/README.md` explains both.
  - **App text can now come from an English catalog with typed keys, in `src/i18n/`.** A misspelled key fails typecheck, and a catalog edit runs only the tests of the code that names a changed key. `src/i18n/README.md` shows how to add a string, a value and a plural.
  - **The formamorph.ai landing page is now built from `landing/template.html` and the landing catalog.** The deploy and the site's dev server build it, and visitors see the same page. `src/i18n/README.md` says how to change its text.
  - **The app now picks a UI Language per device from a saved choice, the device's language list, then English.** It sets the page's `lang` and `dir`. `#dev?uiLanguage=qaa` switches a dev build to the test language. `src/i18n/README.md` has the rule.
  - **The formamorph.ai landing page's tour and hero text now comes from the landing catalog.** Visitors see the same English. `src/i18n/README.md` says how to add a line to those scripts.
  - **The desktop app's dialogs now take their text from the shell catalog, in the app's UI Language.** The unsaved-changes prompt is the first. `src/i18n/README.md` says how shell text differs from app text.
  - **The formamorph.ai account pages now take text from the site catalog, in the same UI Language as the app.** They load only the shared, site and error namespaces. `src/i18n/README.md` names them.
  - **Server errors whose code is in the errors catalog now show the catalog sentence in the app and account site.** Other errors keep the server's English sentence. `src/i18n/README.md` says how to add a code.
  - **The formamorph.ai landing page builder now writes one page per language, with English at the root.** Each new language gets its page under `/<language>/`, and the header follows the page's language. English visitors see the same page. `src/i18n/README.md` says how to add one.
  - **The lint now fails on inline player-facing text anywhere in the app, account site and desktop shell.** It replaces the hardcoded-string check. `src/i18n/README.md` says how to exempt a string.
  - **The affected-test gate runs each test file named with `--also`, whatever the change reaches.** The named files run in one extra Vitest call, in any project, and share the final failed-test list. A file the selection already ran does not run again.
  - **The test and lint gates now leave a note in the gate run log.** It names the failed tests, the selection reason, the tests a timeout rerun turned green, and a lint run on every file.
  - **Ticket gates now run the type snapshots a type edit reaches, and a type edit no longer runs most tests.** A world types edit runs 30 test files, not about 1,700. A lint rule keeps runtime values out of `src/types`.
- **⚙️ Backend**
  - **Your account now learns which interface language the app shows.** The app tells it when you sign in, change the language, or open a saved session.

#### 🔧 Fixed

- **👤 User-facing**
  - **In Game:**
    - **Regenerate Stats and Regenerate Choices now give scripts the weather the turn started in.** A script that read `world.weather` saw the turn's new weather and could act differently. Each Turn scripts still read the new weather.
    - **Regenerate Stats and Regenerate Choices now give scripts the characters the turn started with.** Before, a character the turn's story introduced already showed in `entities`. A character you edited since keeps your edit, and one you deleted stays gone.
    - **After the AI scripts now see a placeholder value that a Before the AI script set in the same turn.** When the AI answered quickly, a dictionary entry, place name or item worth could show the value from before that change.
    - **Regenerate Stats and Regenerate Choices now show the script text the turn showed.** A choice a script built from a dictionary entry could show a placeholder value the script set later in that turn.
    - **Placeholders in a library entity or dictionary now show their values in saves from before 2.16.** Before, an entity you added when you entered the world, or a dictionary you picked, showed blank text where its placeholder was.
    - **A save now uses the world's current dictionary entries, so edited keywords and text work in games already started.** Books you added from your library keep the copy you started with.
    - **The Planning and Staged thinking modes now plan the first turn from the opening your story starts with.** Before, they planned from "START GAME" and could set a scene and cast the world doesn't have.
    - **Diaries, summaries and character descriptions now catch up four at a time in the background.** Turning on Character Diaries in a long game sent a request for every past turn at once, so Formamorph AI could refuse your next turn. After too many requests, they now pause for a minute.
  - **World Editor:**
    - **Saving a world right after you open it now updates your own library dictionaries and entities that it uses.** Before, that first save could leave the library copy unchanged until the next save.
    - **The Authoring Tour no longer covers the + menu on its add steps for entities, stats, traits and dictionary entries.** Before, the tour's note hid the menu's Add button, so the tour stopped at that step.
  - **Formamorph AI:**
    - **Long games on Formamorph AI keep going instead of stopping with a window error.** The oldest story drops first, so the turn fits your tier's window. Help and the turn plan fit the same way, and your tier's whole window now holds story.
    - **Formamorph AI now names the tokens a prompt needs and your context window's size when the prompt doesn't fit.** In a game it names the opening turn or your location, and Open in World Editor opens the Test Bench readout with that number. A link to the tiers on Patreon shows when a larger tier exists.
  - **Desktop App:**
    - **The built-in engine now names the tokens a prompt needs and the room it has when the prompt doesn't fit.** This replaces the HTTP 400 error. **Open Engine Settings** shows **Context Size** and **Max Output Tokens**, even while another preset is active. A llama-server endpoint you run yourself names its context size.
    - **On the built-in engine, Help and the turn plan now shorten their story to fit instead of failing.** Help drops its oldest questions first. When the world text and your turn alone are too long, the message naming **Context Size** shows at once. On a llama-server you run yourself, older story in a turn shortens too.
  - **The bar above a built-in prompt or mascot preset now fits on one line on any screen.** It reads Read-Only, and its tip names the preset.
  - **The Endpoint tab of Formaquestion Settings scrolls as one page on mobile, so Endpoint URL and Model Name show.** The four endpoint pickers scroll away with the rest of the tab.
  - **Library entities now have an Image Name field and a Remove Image button under each picture.** The name stays with the image when the entity moves into or out of a world. Before, the Visibility Rule button covered the remove button.
  - **Requests to Novita, Anthropic, Google and Moonshot now leave out a repetition penalty field that only LM Studio reads.** A Novita model that rejects unknown fields answered "unsupported parameter" to every request.
  - **Importing a character card now keeps each trait's Mode, scripts, Sliders and Colors.** A trait link also keeps its own scripts. Before, the import dropped them with no message.
  - **The Test Bench's Check Scripts and Test Code now run scripts in the world play gives at turn one.** Scripts read each character's Body and the placeholder values the starting location sets. After the AI scripts read stats after the hour's regen, and an item unequips when an earlier script breaks its requirement.
  - **A main menu window that the World Editor covered returns keyboard focus to its button when you close it.** The same holds under Community Creations. Before, focus left the page, so Tab started over from the top.
- **🛠️ Developer tooling**
  - **`npm run gen-notices` now runs without a `NODE_ENV` setting.** Its builds use production mode, so they pass the bundled world check.
  - **Every browser test file loads again, and CI fails when one stops loading.** Specs read app values from leaf modules or the running app, never the app's import graph.

</details>

<details>
<summary><strong>✅ 3.10.1 — Released 2026-12-04</strong> — sign in with your email or username — Text to Speech fixed on some AMD graphics cards — library downloads and saves recover in Safari (click to expand)</summary>

### Minor Changes

#### ➕ Added

- **👤 User-facing**
  - **You can now sign in with your email or your username.** The Login dialog and the Sign In page on formamorph.ai take either one in the same field.
  - **Text to Speech now shows how much of its voice model has downloaded.** The first load shows the megabytes so far in place of a bar with no amount.
- **🛠️ Developer tooling**
  - **A red test run now ends by naming each failed test and its first error line.** The list stops at 20 tests. Each slow-test list stops at 10 lines.
  - **A repeated test gate in a ticket worktree skips the test files that passed and that the fix cannot reach.** The output counts the skipped files and names the tree they passed on.
  - **`renderGameViewer` tests now play a turn without waiting for the narration reveal or the action row.** `realRevealTiming` brings back the app's own timing for a test about the reveal or the turn end.
  - **Tests skip React's stack recording for each element, cutting World Editor test time by about a fifth.** `FORMAMORPH_ELEMENT_STACKS=1` turns the recording back on for a run that needs `captureOwnerStack()`.
  - **`node scripts/patchKokoroModel.mjs` rebuilds the hosted Text to Speech model from the official file.** It rewrites one layer and prints the checksum of both files.
- **⚙️ Backend**
  - **A release whose last version number is above 0 needs no Release Summary.** The release workflow rejects one and builds the GitHub release notes from that version's changelog section.

#### 🔧 Fixed

- **👤 User-facing**
  - **Downloading or saving a dictionary, entity or Avatar no longer fails after the browser closes the library's storage.** Before, each try showed an error such as "Failed to download dictionary" until you reloaded the page. Safari was the browser that reported it.
  - **Signing in no longer depends on capitals or stray spaces in your username.** Mobile keyboards also stop capitalizing and correcting names on the sign-in and register forms.
  - **Text to Speech no longer plays garbled audio on some AMD graphics cards.** It now loads a corrected copy of the voice model. If you used Text to Speech before, the model downloads again one time, about 310 MB.
  - **What's New stays closed after an update that only fixes bugs.** It still opens once if you skipped the release those fixes belong to.
- **🛠️ Developer tooling**
  - **Dev servers, debug builds and Playwright runs no longer add to the live Active Installs and funnel totals.** Only production builds send the Daily Check-In and the funnel steps.
  - **A build whose output folder is on another drive now keeps its source maps.** Before, it emptied `sourcemaps/` and then failed on the first map.

</details>

<details>
<summary><strong>✅ 3.10.0 — Released 2026-12-03</strong> — timed Effects on items and scripts — Modifiers read as sentences — newer content names the version it needs — a Scripts tab with four views — help behind an ⓘ in the World Editor (click to expand)</summary>

### Major Changes

#### ➕ Added

- **👤 User-facing**
  - **Effects:**
    - **Items can apply named Effects that change stats or give traits for a set story time.** Make them on the **Effects** tab, under **Combat** in the World Editor. Each one undoes its change when it ends.
    - **The World Editor's Effects tab can sort Effects into nested groups and make preset Effects.** Drag an Effect into a group to move it. The **+** button makes damage or healing over time, a stat buff or debuff, or instant damage or healing.
    - **Each Effect can refresh, extend or stack when applied again, and each dose can set its own power.** Pick it under **When Applied Again**, and a stack can have a limit. Power multiplies stat changes, and Refresh and Extend refuse a weaker dose.
    - **An Effect can be Hidden from the player.** A Hidden Effect still changes stats and gives traits, but no panel or log line names it.
    - **In a game, Effects have their own tab between Traits and Inventory, and Inventory lists only items.** Expand an Effect to see what it changes. A companion's popup lists its Effects too. When an item, an Effect or a script changes a stat, a bubble over that stat names the cause.
    - **The AI that writes the story now hears about the Effects you and the entities in the scene are under.** It gets their time left but no numbers, including timed item boosts such as a potion. Yours come with each action. Uncheck Tell the AI to keep an Effect out.
    - **Scripts can give, end and read Effects, and end every Effect with a tag at once.** Add tags to an Effect on its **Profile** tab. Test Code lists each call, and renaming an Effect updates the scripts that name it.
    - **An Effect can run a script each turn it lasts, once per copy, such as poison that hurts over time.** Add it under **Scripts** on the Effect. The script reads the story minutes the turn took, so a long rest runs it once for the whole rest.
    - **A world's timed After Use item rows now become Effects named after the item.** Saved games keep their running boosts. An Effect from a hidden or unidentified item keeps that item's hidden or unidentified name.
- **🛠️ Developer tooling**
  - **Effects:**
    - **Effects, items and traits now settle through one Modifier settle.** Saves keep held Effects in one Modifier ledger (`modifiers`), and each stat carries one `modifierDelta` for min, max and regen.
    - **AI stat changes, regen ticks and script stat writes now land through the Modifier settle as Instant writes.** Each names its source, and the log shows AI and script changes ("Narration: Health -5"). Saves fold `aiMaxDelta` into `baseMax`.

### Minor Changes

#### ➕ Added

- **👤 User-facing**
  - **Update Required:**
    - **Worlds, entities, dictionaries and saves in your library now record the oldest Formamorph version that opens them.** Restore a backup or merge a profile into an older version, and anything it can't open stays locked.
    - **World file imports refuse a world made for a newer version of Formamorph, and add nothing to your library.** Worlds you export or publish now record the oldest version that opens them.
    - **Worlds made for a newer version of Formamorph show as locked tiles in your library, with an Update button.** Downloads refuse them, and restored backups keep them locked. A locked world opens once you update, and you can still delete it.
    - **Entities and dictionaries from a newer Formamorph version are refused at import and download, and show as locked tiles.** A world that requires one is refused whole, and such an add-on is skipped and reported. Entities and dictionaries you export or publish now record the oldest version that opens them.
    - **Save files from a newer Formamorph version are refused at import and show as locked in Load Game.** A locked save offers Update, Export and Delete, and loads once you update.
    - **Community Creations shows the Formamorph version a listing requires, disables its Download, and offers Update.** A copy you already have offers no update that you can't open. Older released versions now get the Update Required dialog for content they can't read.
    - **New mascot card, prompt preset, Tool pack and Formaquestion preset files don't open in older Formamorph versions.** Older files still import. A mascot card, preset or pack made by a newer version is now refused.
    - **A Supporter Mascot update from a newer Formamorph version now shows in the Mascot tab with Update.** Your current mascot keeps working until you update.
  - **World Editor Help:**
    - **Requirement fields in the World Editor now say what no requirements means, such as Always on or Never locked.** The paragraphs moved behind an ⓘ beside the label. An inner location reads Follows and the name of the location it depends on.
    - **A location's Locked Text is now disabled in the World Editor until an Unlocked requirement can lock that location.** A requirement on a location above it counts. Text you already wrote stays and can still be edited.
    - **Item, Effect, placeholder and dictionary panels in the World Editor show their fields without help paragraphs.** Detail is behind the **ⓘ** beside a field. Some blank fields show what blank means, such as *Unlimited* for **Uses**.
    - **Entity, location, stat and trait panels in the World Editor put field details behind an ⓘ.** **Placement**, **On Map**, **Known In** and **Can Also Go** each explain every choice there. A trait's **Availability** shows one short line for its **Mode**.
    - **The Scripts, Tools, Options and Openings tabs in the World Editor no longer open with paragraphs of help.** The detail is behind an ⓘ, and script help is in the ? beside Scripts, which now explains every timing and the tab's four views.
    - **The World Editor's Overview tab, Test Bench, stat Preview and Code Templates put their help behind an ⓘ.** **Starting Persona**, **Weather**, **Readme** and **Custom Prompts** each explain themselves there.
  - **Modifiers:**
    - **Item, trait, Effect and Option value rows in the World Editor read as sentences, such as "Modify Vigor by +2."** The item, trait and Effect tabs are now named Modifiers. Click a part of a sentence to edit it. On an item, **Add a modifier…** asks for the When first.
    - **Items and traits now share one list of stat, trait and Effect rows.** An item's Modifiers tab groups them by When, and timed rows run beside earlier uses. A trait's Modifiers tab holds the same rows while the trait is active. Worlds and saves convert on load.
    - **Items and Effects can set a Body, as traits do, and the newest Body wins.** Add a Body row on an item's or an Effect's Modifiers tab. A trait's Body row moves to its Modifiers tab. Worlds and saves convert on load.
    - **Hover or tap a stat in the Stats tab to see what changes it, with each amount and time left.** Expanding a trait shows what gives it, and the Inventory tab names what set your Body. Before a game, Option lists show each change once, with its characters.
    - **An expanded trait in the Traits tab lists its stat changes as "Max Strength +2", in green or red.** Regen changes read in the stat's Regen unit, such as "Health -2 / h" or "Heat -5 / min".
    - **A Regen row in the World Editor's Modifiers lists now sets its amount per minute, hour, day or week.** Click the amount to pick the unit. A row you turn to Regen starts on its stat's unit, and rows you already made stay per hour.
  - **Scripts Tab:**
    - **The World Editor's Scripts tab switches between Turn, Each Turn, Items and Owners views.** Owners groups scripts by what holds them: the world, a stat, trait, entity, Blueprint, item, Effect or Tool. The tab opens on the view you picked last.
    - **The World Editor's Scripts tab now lists and edits item, Effect and World Tool scripts.** Items shows each item timing by item, Each Turn lists Effects' scripts, and a World Tool's script is pinned at the top of its timing.
    - **Drag an Effect's script in the Scripts tab's Each Turn view to change which Effect runs first.** Each entity then runs its Effects in that order, so poison can hurt before regeneration heals. An Effect's scripts move together.
    - **Drag an item's scripts in the Scripts tab's Items view to change their order within one timing.** The scripts run in that order. A drag stays within its item. Worlds without a set order run as before.
    - **Add Script on the World Editor's Scripts tab now adds stat, trait, item and Effect scripts.** Pick the kind, the owner, then the timing. An entity's own stats and traits are one level down.
  - **Lists:**
    - **World Editor groups and owner headers that only sort lists now show as short divider rows.** Sorting groups show counts; select one to delete or duplicate it from its panel. Placeholder groups only delete. Owner headers keep their icons and clicks. Stat groups, trait groups and Blueprints keep their full-size rows.
    - **Clicking the selected row in a World Editor or Library list now deselects it.** On the Openings tab, the World shows again, and a click anywhere on a location or folder header folds it.
    - **World Editor and Library trees now draw a line down the left of each group, closing at its last row.** A selected nested row highlights from its own indent, so the line stays visible beside it.
    - **World Editor and Library row buttons lose their outlines, and rows that hold others draw a line after their name.** Buttons still fill on hover, and Delete still turns red.
    - **The Collapse All button beside a World Editor list's filter now matches the Add button's size, with an outline.** It still switches to Expand All when every group is folded.
  - **SillyTavern Import:**
    - **A SillyTavern card now keeps its example dialogue, Character's Note, nickname and group greetings.** A warning lists dropped fields, such as the system prompt and creator notes.
    - **The World Editor now warns you when a card import leaves out the card's lorebook.** The warning names the lorebook.
    - **You can import Agnai, NovelAI and RisuAI lorebooks as dictionaries.** NovelAI lorebooks work as `.json` or `.png` files. A warning names probability when a RisuAI activation chance is below 100%.
  - **Weather Masks:**
    - **A location image in the World Editor can get its own copy of a shared Weather Mask.** **Copy for This Image** in the Weather Mask menu keeps the original on the other images and opens the brush editor on the copy.
    - **The Weather Mask brush editor shows the mask in magenta, cyan, or black and white.** Magenta is the new default, and Show Mask in the Weather Mask menu also tints in magenta. An eye button hides or shows the mask.
  - **Presets:**
    - **Preset buttons in Settings and Formaquestion now match the height of the preset list beside them.** The action icons and the Preset Actions button are 40 pixels tall, like the list.
    - **The preset Delete button in Settings and Formaquestion now has a red icon and turns red on hover.**
  - **A stat in the World Editor can now have Enabled requirements that keep it active while any is met.** Find them under **Availability** in Advanced mode. A trait row can switch a stat on and off as the player gains and loses that trait.
  - **Find All Uses now lists the lines in item and Effect scripts, and a click opens that script.** An item's row opens its Scripts tab. An Effect's row opens that Effect's Scripts tab.
  - **Each script's Test Code now has its own Test Opening, below the Test Code button.** It shows when the script uses `opening`. A pick there changes no other script or the Test Bench, and the result names the Opening it ran as.
  - **Buttons now change color while you press them, and stay highlighted while their menu is open.** This works in every theme, on colored buttons too.
  - **Menus and pick lists now open on mouse press, so you can drag to a choice and release.** A second press closes them. Touch and keys still open them with a tap or Enter.
  - **Settings in a game shows Backup & Restore, which exits to the main menu before it opens.** The rows on the Data tab now appear wherever Settings opens.
  - **User Profile, Feedback and Login now open in a game without leaving it.** Help's links reach them from a game, and the game stays as it was behind them. A listing link inside them still asks before you leave the game.
  - **Daily Check-In now sends your device language and AI Language choice.** The AI Language goes as a listed language or "other," never your typed words. Turning the switch off stops the whole send.
  - **Bug reports now name your browser's version.** Samsung Internet and in-app browsers on Android show as themselves, not as Chrome.
- **🛠️ Developer tooling**
  - **A dev route previews the stat breakdown, trait sources, Body line, Effects tab and callout on fixture data.** `#dev?modal=modifierDisplay&tab=<state>` shows the player and an entity side by side.
  - **`narration-layout-probe.mjs` measures whether moving the changing scene blocks after history costs narration quality.** It replays captured requests in three layouts and reports the shared prefix between turns, reply metrics, and blind pairs for judging.
  - **`memory-story-probe.cli.ts` measures what choosing memories costs a 50-turn story.** It compares keeping every memory with the shipped memory selection, one turn or four at a time, on facts recalled, dialogue and tokens.
  - **A new prompt probe measures whether the story AI mentions a timed item boost, such as a potion, later on.** It compares the Effects line against a run without it and against a named Effect, and counts any hours or amounts that leak.
  - **An App-shell test harness renders the whole app on the main menu.** Tests move between screens, send surface requests and the back button, count main-menu renders, and read service call records.
  - **World files store an Option value's stat changes as Modifier rows, like those of items, traits and Effects.** A world from 3.9.0 or earlier converts when you open or import it, and plays the same.

#### ➖ Removed

- **👤 User-facing**
  - **The Blueprints group's panel on the World Editor's Traits and Stats tabs now shows only its name.** Its descriptions, pick count and AI heading never reached play. Its name stays Blueprints, as on the Placeholders tab.
  - **Stat Availability is gone from traits and Option values; each stat's Enabled requirements now decide when it is active.** Worlds and character cards that used it, or a stat's On by Default box, open with those settings as Enabled requirements. A stat link can override Enabled for its entity.

#### 🔧 Fixed

- **👤 User-facing**
  - **In Game:**
    - **Regenerate Choices now runs a turn's After the AI World Tool calls again.** A script that reads a Tool's write edits the new choices as it edited the old ones.
    - **Regenerate Stats and Regenerate Choices now match a turn whose After the AI script advanced the clock.** Scripts read the same hours, and regen lands in the same order. Extra time from such a script now applies regen and starvation to the same stats every time.
    - **Stopping Regenerate Stats or Regenerate Choices puts the turn back as it was.** Stats, traits, items, stat bar changes and choices could stay half undone, and either one could still finish over your next turn.
    - **Loading a save while a turn runs now cancels that turn.** It could finish inside the loaded save, replacing its last turn and changing its stats, time and memories.
    - **Stopping a turn whose results are being applied now keeps Send locked until they are in.** A slow script's results could overwrite your next turn, and memory lines from other scripts could be lost.
    - **A stat re-roll now gives later scripts the choices an earlier script set.** Before, they read the AI's own choices. A re-roll now matches the first roll.
    - **Regenerate Stats now matches a turn that switched a stat on or off or changed Hunger.** It applies the regen, starvation Health loss and payments the turn had, and asks the AI about the same stats. Scripts that run on Regenerate Choices see the same.
    - **Regenerate Stats now makes the memories of a turn's scripts again.** Pins, diary lines and `meet()`, `edit()`, `remove()` and `forget()` calls follow the new stats. A memory you changed stays as you left it. Turns saved earlier keep theirs.
    - **Regenerate Stats now keeps what During AI Output scripts and On Call World Tools changed in the turn.** Before, an output script's stat, trait, placeholder and item changes disappeared, and so did a Body that either one set. Scripts on Regenerate Choices read them. Older saves re-roll as before.
    - **Regenerate Stats keeps the turn's value for a World Option that a script switches each turn.** Regenerate Stats and Regenerate Choices give scripts the World Options the turn had. An Option you changed after the turn goes back when you regenerate the stats.
    - **A stat or choices re-roll shows scripts the location and entity positions that the turn showed them.** Before, a re-roll read where everyone stood when you re-rolled. A script that relied on that now reads the places from the turn itself.
  - **World Editor:**
    - **Undo and redo of an item or item group change now open the Items tab.** The item or group is selected.
    - **Stat amount fields on items, traits, Effects and Options now accept a minus sign or an empty field while typing.** The saved amount changes once the field holds a number.
    - **Typing in World Editor fields is faster on large worlds.** The main menu behind the editor no longer redraws on each keystroke.
    - **The World Editor opens and closes without a pause on worlds with many Layered Images.** The Test Bench now reads image sizes in the background, so the main menu responds at once after you close the editor.
    - **A Community Creations link opened from the World Editor asks about unsaved changes before the editor closes.** The age check comes first, so declining it keeps the editor open.
    - **A checked Custom Prompt with no text now reads Default in the World Editor.** Its row said Custom, though the game uses the player's own prompt there.
    - **The import dialog in the World Editor no longer shifts when you check Link through my library.** It moved on narrow screens, where the line under the checkbox wraps.
    - **The weather preview in the Weather Mask brush editor now stops at the mask's edges.** It also stays inside them while a stroke paints.
    - **The Test Bench no longer crashes on a world whose stat has a descriptor with no description.** The AI reads no status for that stat while its value sits in that descriptor's range.
  - **Community Creations:**
    - **Open Listing in an entity or dictionary import now asks Adult Content Ahead first.** Every way into Community Creations asks it before anything opens.
    - **Community Creations keeps its cards in place while its window zooms closed.** While the catalog loads or refreshes, a full page of full-size placeholder cards shows instead of four. The page buttons and each card's tags no longer shift the cards as they appear.
    - **Community Creations downloads now show their progress.** The progress bar fills as a world, entity or dictionary arrives.
    - **Community downloads no longer stop while Formamorph is in the background.** A download that gets no data for 30 seconds now says so, in place of "The user aborted a request."
  - **Library:**
    - **A SillyTavern card's lorebook that fails to import is now named in the import message.** The entity still imports. A card's lorebook also lists the card's creator as its author.
    - **SillyTavern lorebooks keep their Secondary Keywords and entry settings when you import them.** Keywords match as SillyTavern matches them, and entries go to Background or Foreground Lore as SillyTavern places them. A warning names the settings Formamorph can't apply.
    - **The main menu announces updated default worlds once per launch, not after every game.** Default worlds update when you start Formamorph.
    - **The main menu no longer crashes on a world whose library card has no usable cover.** The card shows its placeholder art until the world is saved again.
  - **Avatars:**
    - **Character Customization now shows pop-up messages.** If an Avatar can't be saved, you see the error and its details.
    - **Avatar Customization zooms open and closed over the main menu, as the World Editor does.** Opened from Help's **Take Me There**, **Finalize Avatar** now sets your Default Avatar and returns you to the menu instead of starting a game.
    - **Leaving a screen while its Avatar is still loading no longer shows an error.** An Avatar that was loading when the graphics driver reset no longer stays blank.
  - **Desktop App:**
    - **macOS no longer says the Mac desktop app is damaged.** On first launch, open it from Privacy & Security in System Settings with Open Anyway.
    - **The built-in engine is back on the llama.cpp build of 3.8.0, which avoids a Vulkan bug on AMD cards.** A CUDA engine you installed is replaced to match.
    - **The CUDA engine now installs on drives formatted as FAT32 or exFAT.** A File Explorer window open in the engine folders no longer stops the install either.
  - **The desktop, Android and web builds of Formamorph are smaller.** 3.9.0 carried about 130 MB of bundled world art that the game never loads.
  - **A world save that fails because the disk is full or blocked now offers Export World.** The message says the disk may be full, or security software blocked the file. Autosaves, world downloads and imports name the same causes.
  - **Copy Error Details on the crash screen now works in the itch.io web build.** When the copy still fails, the details show below the message, ready to select and copy.
  - **A save moved to another device now loads with its world there.** Import or download the world, then import the save. Saves already imported this way find their world the next time Load Game opens. When two of your worlds share the name, the save still asks for its world.
  - **A dropped connection in the web build no longer shows an error or crashes the game screen.** Code then shows without colors and code fields edit as plain text. Text to Speech and the date picker say they couldn't load.
  - **The unread messages notice no longer repeats each time you return from a game.** It shows once per launch or sign-in. A new message that arrives during a game shows its notice when you're back on the main menu.
- **🛠️ Developer tooling**
  - **The release smoke browser tests pass again and ignore a developer's `.env.local` AI defaults.** The test servers blank every `VITE_DEFAULT_*`, so a personal endpoint no longer hides the Demo AI or reaches a run.

</details>

<details>
<summary><strong>✅ 3.9.0 — Released 2026-11-25</strong> — Weather with Weather Masks — Requirement Sentences — Layered Images — Opening names and times — character diaries in Memories (click to expand)</summary>

### Major Changes

#### ➕ Added

- **👤 User-facing**
  - **Weather:**
    - **Every world now has weather, and locations can be Sheltered.** Pick one kind for weather that never changes, such as endless rain, or several to let the story change it. There are 11 kinds, from Fog to Sandstorm. New worlds start Clear. Openings can set their own Weather.
    - **The current weather now shows behind the game panels.** Each kind has its own motion over the location image, such as wind-driven storm rain, swirling blizzard snow or drifting fog, except in Sheltered locations. Turn it off with Weather Background in Display settings.
    - **An icon beside the in-game clock now shows the current weather.** Clear shows a sun by day and a moon at night. Hover the clock to read the weather's name, and whether you are sheltered from it.
    - **The AI now changes a world's weather when the story does, and tells the narrator the weather every turn.** In a world with two or more kinds, the AI picks the new weather from them after each turn. Bright Sun turns Clear at nightfall. With no Default Weather, the AI reads the start weather from page one.
    - **Scripts can read and set the weather with `world.weather`.** A set from an item or switch script between turns changes the weather at once; a set during a turn lands when the turn ends. A kind the world doesn't allow stops the script with an error.
    - **Traits and image Visibility rules can now require the weather.** Pick Weather under Add Requirement, then turn on the kinds that count. Require it to be off makes it Not. It shows while the world allows two or more kinds.
    - **A short effect now plays over the game when the weather changes.** Raindrops run down the screen, a blizzard whites it out, a dust wall sweeps across or the sun breaks through, then it stops. Turn it off with **Weather Foreground** in Display settings.
    - **A location's background image can carry a Weather Mask, a grayscale image that sets where the weather shows over it.** Day and night images can share one. The Media tab lists masks.
    - **Each location image in the World Editor has a Weather Mask button that holds every mask action.** In Advanced mode, paint, upload, choose or remove a mask there. Show Mask tints the image blue where the weather shows.
    - **Paint a Weather Mask over a location's background image in the World Editor.** Paint opens the image full screen with a brush, eraser, soft edge, fill, clear and invert. Edit reopens a mask; a shared mask changes for every image that uses it.
    - **See live weather through a Weather Mask while you paint it, and open any mask from the Media tab.** Pick any weather to check the mask. The Media tab's Edit button opens the brush editor over an image that uses the mask.
    - **Zoom in with the mouse wheel while you paint a Weather Mask, and switch tools with B and E.** Ctrl+wheel sizes the brush, a middle-button drag pans, and 0 or Fit shows the whole image.
    - **The weather shows through a window in a Sheltered location whose image has a Weather Mask.** In open locations, the weather stays off what the mask hides.
    - **The Test Bench warns when a Weather Mask has a different shape from its picture.** In Advanced mode, the Issues tab names the location, the image and the mask, because the mask would stretch.
  - **Requirement Sentences:**
    - **The World Editor's Requires field reads each row as a sentence.** Select an owner, a verb or a target to change it in place. A new condition starts with no owner.
    - **The World Editor's Requires field edits stat and World Option conditions one word at a time.** Change the owner, stat, comparison, number or unit in place. A World Option swaps for another Option.
    - **Item, time, weather and Opening requirements in the Requires field read as sentences with tokens.** An item has an owner, a verb with four forms, a target and its State and identity checks. A time, weather or Opening sets its choices in one token.
    - **A Blueprint's Requires field now reads its own traits and stats as "This entity".** Every Requires field lists Blueprint traits and stats under Blueprints, apart from Global. A condition on one has no owner unless you pick an entity.
    - **The Requires field's add menu now has the same pages for traits, groups and stats.** Global replaces World, and Persona adds "The player has …". A pick from an entity's page names that entity. Owner lists offer only holders, and a condition without a valid owner shows red.
    - **Code cards, library updates, image rules and the Test Bench read a requirement in the Requires field's words.** A rule has one wording everywhere. A broken on/off World Option value shows red with a warning.
    - **An image rule's "Shown while" line ends with a period, and a refused equip joins its rows with a comma.** A world trait on a location's image rule reads "Paladin is active". A broken World Option value says why.
    - **A trait's or location's lock line now reads as full sentences.** It says "you have Knight and you don't have Paladin" where it said "Knight and not Paladin". Your persona reads as "you", and other entities keep their names.

### Minor Changes

#### ➕ Added

- **👤 User-facing**
  - **Layered Images:**
    - **A character's gallery can show a Layered Image, a picture stacked from parts that change with the story.** Each part shows its first version whose rule holds. The character panel, mention cards and full-size viewer draw the stack.
    - **A location or item image slot can choose a Layered Image.** The location background, the Inventory, the equipped lists, the Inventory figure and the item popup draw the stack. Gallery strips and frames show each Layer's first image.
    - **Build a Layered Image in the World Editor's Media tab and pick it in a character's gallery.** Add Layers, give each Layer images with Visibility rules, and preview the picture as any character. A warning marks an image whose size differs from the bottom Layer.
    - **A Layer in a Layered Image has a Tint and a Blend Mode.** Tint a gray drawing any color. Blend with Normal, Multiply, Screen or Add. The Media tab editor and the game picture show both.
    - **Scripts can set which image each Layer of a Layered Image shows, and its opacity and tint.** Each copy of a character and each item keeps its own settings. Setting `null` hands the Layer back to its rules.
    - **A Layer in a Layered Image can fade or bounce when it shows another image.** Pick None, Dissolve or Jelly, with the Mascot's sliders, and press Play in the editor. Jelly fades instead under reduced motion.
    - **A character keeps its Layered Images in the library, in published listings and in exported cards.** Its tile, listing and card show each Layer's first image.
    - **The Test Bench flags Layered Images that break.** Four findings name the image and the Layer: a size mismatch, a bottom Layer that can show nothing, a rule naming a missing trait or stat, and no Layers.
    - **Renaming a Layer updates the scripts that name its Layered Image.** When another Layered Image has a Layer of that name too, **Update Code References** lists the references it can't tell apart, and you check the ones to change.
    - **Edit Layers opens a Layered Image from an entity's gallery, in the Media tab and the entity editor.** It is a button on the large image's corner. In the Media tab its slot shows its name, Layer count, size and Download, like an image.
    - **Deleting a Layered Image in the World Editor deletes the images only it uses.** The confirm names them first. An image stays when another Layered Image uses it or any slot or gallery links it. One undo brings it all back.
    - **The Media tab hides images that only a Layered Image uses.** They show inside the Layered Image's editor, and a search for their name lists the Layered Image.
  - **Drawn Opening:**
    - **Openings can have names.** Type a name at the top of an opening's card. A blank name shows the owner and place, such as "Aki · Opening 2".
    - **Openings can set the time of day a story starts.** Each opening has a Time, and the world has a Default Time. The AI no longer reads the time when one is set.
    - **A saved game now remembers which opening started it.** Re-rolling page one onto another opening updates it. If the author later deletes that opening, the save reads it as none.
    - **Time conditions can now be Not.** Select Require it to be off on a time chip. "Not night" holds at every other time of day.
    - **Scripts can read which opening started the game with `opening`.** It holds the opening's name, owner, kind, time, weather and text on every turn. Pick the opening to test with beside Test Code or in the Test Bench, on every tab but Opening.
    - **Renaming an Opening updates the scripts that compare `opening.name` with its old name.** When another owner has an Opening of that name, **Update Code References** lists the comparisons it can't tell apart. The code editor marks a name no Opening has.
    - **Traits and image Visibility rules can now require the opening a game started from.** Pick Opening under Add Requirement, then check the openings that count. It holds all game, and players don't see it in requirement lines.
  - **Memories:**
    - **The Memories dialog shows each character's diary.** Pick a character beside **Story** to read their entries, oldest first, each under its turn's memory. Entries that say *Nothing notable* stay hidden until you turn on **Show Hidden Entries**.
    - **You can edit, delete and regenerate a character's diary entries in Memories.** The character acts on your version from the next turn. Show Hidden Entries lists deleted entries, with Restore. Reset All My Changes resets only the open diary.
    - **A character's popup links to their diary.** A line under the description, such as "Bram's diary · 5 entries", opens that diary in Memories. It shows only when the diary has entries the AI reads.
    - **Regenerating a memory in Memories shows the new text first.** Keep stores it. Discard leaves the memory as it was.
  - **Script entries now tell you what they are.** Every entity, location, item, stat, trait and other entry in a script reads a read-only `category`, such as "entity" or "itemInstance".
  - **Edit your Avatar's look during play from the pencil on your Avatar.** Change sliders, colors and hair, or switch Avatars when the world allows it. The new look stays after a rollback or a regenerate.
  - **Strangers show their image in the entity view, under the name you know them by.** Click one in the Entities tab to show them, and click again to open their popup. With no one picked, the view can open on a stranger.
- **⚙️ Backend**
  - **Character Mentions:**
    - **The Mention Reading now records how each quote speaker was found.** Each quote keeps its rule, rule mention and first-person spans, with a reading version.
    - **A sent correction now carries the player, the cast and every quote's speaker.** It adds each quote's rule and mentions, and the client and reading versions. A save keeps the quote records, the reading version and the cast ids.

#### ➖ Removed

- **👤 User-facing**
  - **The World Editor's Overview tab no longer has Allowed Personas, so players can always pick any persona.** Starts On is now Starting Persona. A World Only world starts on its first persona when its old start was one World Only hid.

#### 🔧 Fixed

- **👤 User-facing**
  - **In Game:**
    - **A character who agrees to come along now follows you to any location in their routine, at any hour.** They no longer stay behind just because their routine has them elsewhere at that time. The story can also call them over to those locations. Can Also Go adds more, and a lock still keeps them in place.
    - **Clicking Go on a suggested move before the story finishes now brings the characters who agreed to come along.**
    - **With Character Mentions on, more quotes in the story now show in their speaker's color.** A quote with no "she says" takes the color of the quote before it in the same paragraph, or of the last character the paragraph names.
    - **The arrows on a character's picture now stay in place as you page through pictures of different shapes.**
    - **The Previous and Next buttons on a turn's scene images now stay in place as you page through them.** An image narrower than the turn's widest shows with bars at its sides.
    - **With Character Mentions on, a quote speaker you fix now carries over to later turns.** When the story calls that character by the same title, like "the Alpha", their quotes take their color. A title you gave to two characters is not used. Undoing the turn takes it back.
    - **In Memories, a memory's buttons stay in place when you pin, edit or rewrite it.** Before, a new button pushed the others aside.
  - **World Editor:**
    - **Renaming a stat, trait, placeholder or location in the World Editor now updates the item scripts that name it.** When another character that can hold the item has a stat of that name, you check which `owner` references to change.
    - **The tile strip in a World Editor image gallery now stays still as you select tiles.** The name row stays on every slot. The Visibility rule is now a button on the large image's corner, and its tooltip reads the rule.
  - **Community Creations:**
    - **Large Supporter-only worlds, such as Sunmeadow Town, now download from Community Creations.** The download no longer times out, and the installed world stays close to the author's size.
    - **A world download that runs out of storage now says the storage is full.** The message shows the space Formamorph uses and the space left, and asks you to delete worlds or saves you no longer need.
  - **Auto-Load in the desktop app now loads the top model in the Installed list.** An Auto-Load tag marks it. Drag a model to the top to choose it, including a model from an Additional Search Folder.
  - **The help window no longer runs out of tokens on the built-in engine while the model thinks.** With Reasoning off, the model now answers at once. If another AI thinks too long, the error says to raise Max Output under Options in the help window's Prompts settings.
  - **On mobile, an open Sections list now scrolls when it's taller than the screen.** Before, the last sections were cut off in Settings, the World Editor and Community Creations.
  - **The World Editor and Community Creations section rails scroll on short windows.** Every tab stays reachable, and the collapse button stays at the bottom.

</details>

---

<details>
<summary><strong>✅ 3.8.0 — Released 2026-11-19</strong> — World Options set up a game — Character Mentions color each speaker — Supporter worlds — a shared Media List — scripts show images in the story — What's New after each update (click to expand)</summary>

### Minor Changes

#### ➕ Added

- **👤 User-facing**
  - **World Options:**
    - **Worlds can offer World Options at new game.** Authors add choices, switches and number sliders on the new Options tab; the player sets them above the traits, and choices and switches pin placeholder text.
    - **Players can change a World Option during play on a new World Options tab.** It lists the Options the author allows to change. A change applies at once and **Undo** reverses it.
    - **Authors can switch an entity on and off during a game with its new Enabled requirements.** Set them on the entity's Presence tab. While off, it's hidden from the player and the AI, and its stats, scripts and routine pause until it returns. Requirements read each entity's starting traits, in the Test Bench too.
    - **Traits and images can require a World Option, and scripts can change one.** A Requires row checks a Choice value, On or Off, or a Number. Scripts read and write `options`, and the Test Bench lets you pick each value. A default trait starts on when the Option's default meets its Requires.
    - **Authors can switch a location and the locations inside it on and off during a game with Enabled requirements.** Set them on the location's Presence tab. While off, it's gone from the map, the list and the AI, and no new game starts there.
    - **Authors can lock a location with Unlocked requirements, so the player can't travel in until one is met.** Set them on the location's Presence tab. The map and the list show a lock and the reason. The AI never moves the player in; a script still can.
    - **Open Chat sets Reply Length, Style and Pacing as World Options.** They show at new game and change in the World Options tab. Old saves start on the defaults.
    - **Preset Options set several World Options in one click at new game.** Authors list the values each Preset value sets, and choose whether it resets the other Options or keeps them. The selected value shows while the setup still matches it.
    - **Preset Options can turn traits on or off and choose the persona and Starting Location at new game.** A value applies in one click even when your current picks would block it. A notice names what changed. Reset to Defaults keeps your persona and Starting Location unless it sets them.
    - **The Options tab warns on a Preset value with rows that can't apply at new game.** It names each row, such as an Always On trait, a full category or a deleted trait.
    - **World Options can change stats, like a trait, without sending text to the AI.** A value can change a stat's starting value, range, regen and availability on a world or entity stat, and players see it before picking. A change during play moves the range at once, never the value.
    - **A World Option value can give items at new game, each with a quantity and who gets it.** Add them under Starting Items on a choice value, or When On or When Off on a switch. Players see them before picking. Changing the Option during play gives nothing.
  - **Character Mentions:**
    - **A new setting works out who each “she”, “he” or “the courier” in English narration means.** Turn on Character Mentions under Display › Accessibility. It downloads a model once and runs on your device. Turning it off deletes the download.
    - **With Character Mentions on, each character's quotes show in their own color.** A character keeps one color in every turn. In “Wait.” Mira grins, the quote is Mira's. Quotes with no known speaker keep your Quote Color, and turning Quote Color off turns these off too.
    - **Names and pronouns in narration open a card when you hover, tap or focus them.** The card shows the name, description and picture you know, and a hidden picture stays hidden. Clicking a colored quote opens its speaker's card.
    - **With Fade-in Narration on, each quote shows in its speaker's color as it first appears.** The reveal slows a little ahead of a quote whose color isn't ready. If your device can't keep up, the reveal keeps its usual pace and colors fade in when ready.
    - **Authors can pick an entity's quote color in the World Editor.** Quote Color offers 20 colors that read well in light and dark themes. Auto keeps the color Character Mentions gives it.
    - **A character the story calls only “she” or “the courier” now counts as in the scene.** The stat picker, Traits tab and Give list them, and they get diary entries. Memory summaries name who acted.
    - **A new character who speaks now shows in the Entities tab sooner when the story calls them "she" or "he".** Character Mentions counts those pronouns toward the name. A misspelled name counts as the same character.
    - **"Wrong character?" on a card lets you pick who a name or quote really means, or choose Not Listed.** It lists everyone at that turn's location. The quote color, card and In Scene change at once, and your save keeps the fix. A quote with no speaker opens the list. Press Enter on a name to reach its card.
    - **"Wrong character?" on a name offers Not a Character.** The pick removes the link and the card from that word. Your save keeps it, and it counts as a fix when you contribute corrections.
    - **Your character's quotes and mentions in narration get a color and a card, like the rest of the cast.** On Auto, your quotes use your Quote Color. The "Wrong character?" list puts you first and shows each character's picture. A character you can't name yet gets no color or card.
    - **Signed-in adults can send their "Wrong character?" fixes to help train the mentions model.** Turn on Share Corrections under Character Mentions. Each fix sends the whole passage, and accepted passages are kept for training. It's off until you turn it on.
    - **A card in the story offers to turn on Character Mentions after your first few turns.** It shows once, when AI Language is English. Show Me opens a sample passage, and Turn On shows the download's progress in the card. Signed-in adults are asked once whether to contribute corrections.
  - **Supporter Worlds:**
    - **A Supporter world plays and edits like any world, but its export, Duplicate, Publish and media Download are disabled.** Point at a disabled button to see why. Backups leave Supporter worlds out. Their saves can't be exported, and AI Context export stays disabled for them in any world.
    - **A character, dictionary or Avatar saved from a Supporter world stays in that world.** Its Export, Publish and Duplicate are disabled, and it can only be added back to that world. AI Context export in Formaquestion is disabled while a Supporter world is open.
    - **Supporters can download a Supporter-only world from its listing.** It lands in your Worlds list as a Supporter world. A newer revision shows Update Available. A plain copy you already have stays as it is. Public sources download with it; Supporter-only ones are left out and named.
    - **Patreon items wear a heart where a lock used to show.** Supporter Mascots in the Mascot tab and Formamorph AI in every endpoint list now carry the Patreon heart.
    - **Supporter-only listings can show when they open to everyone.** Community Creations cards and details windows say "Supporter-only until" and the date. After it, the listing shows the normal Download.
    - **Supporter-only listings show when each tier can get them.** Cards and details windows list each tier's date and the public date. A Supporter whose tier isn't open yet sees an Upgrade button that opens Patreon.
    - **Supporter worlds leave your Worlds list when your support ends.** Copies of listings that opened to everyone stay while you support. Your saves stay. Copies from another account are hidden, then removed.
    - **An installed Supporter Mascot stays while you support, even after its listing opens to everyone.**
    - **Optimize Images is disabled in a Supporter world.** Point at the button to see why.
    - **Import Media and New Layered Image are now labeled buttons at the bottom of the World Editor's Media list.**
  - **Media List:**
    - **Worlds that reuse a picture are smaller: each entity and location picture is stored once.** Several entities or locations showing the same picture now share one copy in the world file.
    - **Entity and location image slots in the World Editor can reuse any image the world already has.** An empty slot offers Import, Choose and an image URL. A filled slot names its image, with Remove From Slot and Delete From World.
    - **Item, map, body backdrop and world cover pictures in the World Editor can reuse any image the world already has.** Their slots offer Import, Choose and an image URL, and share one stored copy with the entities and locations that show the same picture.
    - **Entity sounds, ambient sounds and background music in the World Editor can reuse any sound the world already has.** Import a file, Choose one by name, or paste a sound URL. Two rooms can share one ambience, stored once. A link that can't load shows as broken.
    - **The World Editor's Media tab imports images, sounds and Avatars, and Group by Type shows each shared file once.** Each card lists the places that use it, with Delete From World. Files nothing uses show as Unused, and a filter finds them.
    - **Scripts can now switch an entity's, location's or item's picture, or any sound, by naming a Media List entry.** Set `image`, `sound`, `ambience` or `world.music`, and assign `null` to go back to the Visibility rules. The change saves with the game and rewinds with its turn.
    - **Renaming a Media List entry offers to update the scripts that name it.** Update Code rewrites `image`, `sound`, `ambience` and `world.music` assignments and comparisons. The Test Bench flags scripts that name an entry the world lacks.
  - **Scripts:**
    - **Scripts now add a turn's memory line with `memories.append`, which replaces `memories.add`.** It works as `add` did, and worlds with `memories.add` are rewritten when they load.
    - **Item scripts can tell who caused an item event, and where the item came from or went.** `args.by` reads story, player, script or rule. `args.from === persona` means the player gave it, so a gift script can skip shop buys and pickups.
    - **When a Trait Switches scripts can tell what switched the trait.** `args.by` reads player for a Traits tab switch, script for a script's write, and rule for gates, group picks and persona or World Option changes.
    - **Item scripts read `args.purchase` when an item is bought, with its price and Currency.** A gift script can skip shop buys and sales. Item boxes get a **Templates** menu, with a **Gift Raises a Stat** template.
    - **Item scripts read their event's Item Instance as `instance`, and its quantity and use target from `args`.** Every script has `args`; it's empty where nothing passes one. Worlds that use `self.event` or `.copies` are rewritten when they load.
  - **Entity Routines:**
    - **World files keep each entity's Starts and Can Also Go inside a Routine.** A world from 3.7.0 opens with one Routine per entity and plays as before.
    - **An entity's routine row can be Away, taking it off the map and out of every scene for those hours.** Its stats and scripts keep running, and the AI still knows of it where Known In says. Saves can now hold a Generic entity at no place.
    - **An entity's Presence tab in the World Editor can hold several Routines, each with its own starts, schedule and Requires.** Add, rename, reorder and delete them in a list above the starts. Library updates list each Routine's changes.
    - **An entity switches routine in play when the world changes.** The first routine whose Requires holds applies. Each routine keeps the start it picked at new game, and saves keep every routine's start. A follower leaves when the new routine can't reach the player.
  - **Script Images:**
    - **Scripts can show Media List images in the story with `player.show`.** At Game Start and Before the AI put the image above the narration, and After the AI below it. Pick small, medium or large. The save keeps it, and selecting it opens it full size.
    - **During AI Output scripts can place an image right after the sentence they run on.** It appears as the narration reveals that sentence, in Pages and Chat. A stopped reply keeps none of its images.
    - **Item and Tool scripts can show images in the story.** Item images appear below the turn, Tool images show when the Tool runs, and a reload keeps item messages and images.
    - **A During AI Output image can float left or right with the text wrapping around it.** Set `wrap` to `'left'` or `'right'` in `player.show`. On a narrow screen it becomes a block.
  - **What's New:**
    - **The version number on the main menu opens What's New, a short summary of the installed release.** Big changes show as tiles with an icon, beside a related change. Recent Changes lists every change, and update controls stay in the same dialog.
    - **The update banner links to a preview of the new version's summary.** Select Preview to read the newest release in the same layout, and Back to return to your own version. The link shows only when the summary loads.
    - **What's New opens by itself once after each update.** It waits for the welcome intro and setup steps, and event posters and the main menu tutorial wait until you close it. A new install skips it.
    - **What's New's Recent Changes tab lists the last three versions' changes and works offline.** It shows each change's short title under Added, Removed and Fixed, for your version and the two before it.
  - **Enter World:**
    - **Clicking an entity or a group opens one page with every trait inside it.** Each group within it sits under a labeled divider with its own rules. A row's count covers everything inside it, and a dot marks a group that needs more picks.
    - **The category list folds an entity or group with its arrow, and folds itself to fit your screen.** Clicking a folded row still opens its page. Collapse All and Expand All sit on the Starting Traits line. Once you fold a row yourself, the list keeps your choice.
    - **On the Enter World dialog, a trait's stat condition counts the stat changes of your other picks.** Picking Bodybuilder (+3 Strength) opens a trait that needs Strength 7, and a trait's own changes never count toward its own condition, in play too. Option values count, and Starting Locations, Routines, Presets and library characters follow the same numbers.
  - **Named Memories:**
    - **Scripts can keep one Custom memory up to date under a name.** `memories.pin("Nursery", text)` adds it or replaces its text, and `memories["Nursery"]` reads it. A rewind brings back the earlier text.
    - **Your Memory Manager edits to a named memory stay when you rewind a turn.** The script's next update starts from your text. After you delete the memory, the script starts a new one.
- **🛠️ Developer tooling**
  - **Saves rename their Item Copy keys to Item Instance keys on load.** `itemCopies`, `copyId` and `targetCopyId` become `itemInstances`, `instanceId` and `targetInstanceId`. An older save loads with every item where it was.
  - **A mention-tag probe measures whether the narrator can mark each name, pronoun, and description of a character inline.** It compares two tag shapes and a user-turn reminder against untagged narration, scoring coverage, wrong pronouns, and broken tags.
  - **A Visual Novel format probe measures whether the narrator keeps every paragraph to narration or one `Name: "words"` speech line.** It plays a 16-turn session with history and compares prompt placements, scoring format compliance by session third, speaker labels, dialogue volume and stranger-name leaks.
  - **`npm test` now warns when a new test runs past its level's time budget.** A test is new when it is missing from the merge base with main. Budgets are each level's slowest 1% today. The warning never fails a run.
- **⚙️ Backend**
  - **The release workflow publishes each version's Release Summary as its GitHub release notes, plus a Full changelog link.** It fails before anything publishes when `docs/whats-new/<version>.md` is missing or invalid, and prints its warnings.

#### 🔧 Fixed

- **👤 User-facing**
  - **In Game:**
    - **A stat change at Start or Before that renames an entity now reaches the AI on that turn.** Before, the AI read the old name and Stranger Name until the next turn.
    - **Choices no longer give away the real name of someone you haven't met.** They see that person only by their Stranger Name. In Custom Prompts, any Entities chip can do the same with **Known Name Only** in Chip Options.
    - **Narration that fits Max Output Tokens now keeps its last paragraph.** Before, the app cut long replies short, even when the AI finished inside the limit.
    - **Narration keeps its line breaks when the words finish fading in.** Words wrap the same way while they appear as after. With Move or Scale on, a line can still shift now and then.
    - **"The Captain's Hall" no longer links to or counts as Captain Hall in narration.** A possessive now closes only the last word of a name, so "Captain Hall's sword" still matches.
    - **Narration no longer adds a duplicate entity when it calls someone by an alias or Stranger Name.** Before, a name like "the Kangaskhan" could become a new entity next to the character it already belonged to.
    - **A new character whose name is one of a placeholder's values now shows in the Entities tab.** Before, a townsperson who introduced herself with a rolled name, such as "I'm Cinder," was never added.
    - **Scripts now run faster on large worlds.** Each script pays only for the entities, placeholders, items, locations, dictionaries and currencies it reads, so a large world no longer slows every turn.
    - **Each autosave now holds the turn it is named for.** Before, when the next turn finished before an autosave was written, that autosave held the newer turn. With Autosaves Kept above 1, you then had one fewer turn to go back to.
    - **Loading a save now sets each stat's limits from the world as it is now.** A stat's Max, Min and Regen follow the traits and World Options in force, and a value above the new max drops to it.
    - **Regenerate Stats keeps the messages from a World Tool's On Call script.** Item and trait switch scripts replace their messages, so each shows once.
  - **Test Bench:**
    - **In the Test Bench, stats now start where a new game starts them, so Placeholder text matches play.** Every character's starting traits and your picked World Option values count.
    - **The Test Bench no longer calls a placeholder unused when its only chip is in a stranger field.** That covers Stranger Name and Stranger Description, which play already fills in.
  - **Enter World:**
    - **At new game, a trait group fills again when another pick locks its trait.** It takes the group's default, or else the first trait you can pick. Before, the group stayed empty and Begin stayed off.
    - **In Enter World, a click anywhere in a trait, option or location box now selects it.** Before, the box's edges and corners lit up on hover but ignored the click.
  - **On desktop, the main menu no longer shows "Your model didn't load" while the Built-In Engine is starting.** It waits until your model finishes loading, and shows the message only if the load fails.
  - **After an update from 3.2.0 or older, one damaged world no longer stops your world library from opening.** Before, every world failed to save with an AbortError. Now the damaged world shows in the repair notice.
  - **A bug report from Error Details now names what failed, such as a save, and where it failed.** Before, some reports showed only the browser's error.
  - **The World Editor's Starts On list shows a persona's placeholder name as a chip.** Before, a persona named with a placeholder showed its raw code.

</details>

---

<details>
<summary><strong>✅ 3.7.0 — Released 2026-11-12</strong> — entities keep daily routines — a Since Last Turn tray with undo — stats and traits change your Avatar — an Openings tab and Connections tab in the World Editor (click to expand)</summary>

### Minor Changes

#### ➕ Added

- **👤 User-facing**
  - **Since Last Turn:**
    - **A tray above the action box lists what you do in the Inventory tab between turns.** Undo the newest action to put the game back as it was, the item's scripts and effects included. Repeats share one row.
    - **Stat edits you make in the Stats tab list in the Since Last Turn tray.** Each shows the old and new value. It starts hidden from the AI, and you can show it or undo it.
    - **When you send, the AI hears what Since Last Turn lists, so the story reacts to those actions.** Hidden rows stay with you. Send works with an empty action box, and each page keeps its list under your action.
    - **Trait switches, map travel and persona changes list in the tray above the action box.** Undo puts the game back as it was. Turning, traveling or switching straight back clears the row. These controls wait while a turn runs.
    - **Saves keep the Since Last Turn tray, so a loaded game shows the same rows and can still undo them.** Hidden rows stay hidden. Manual saves and autosaves both keep it.
    - **What you do in the Inventory tab is not repeated when the story describes it.** A second use you type still counts when the story describes both. A hidden row never blocks the same action typed in the box.
    - **Regenerating a turn keeps the actions its Since Last Turn tray listed, and the tray comes back.** Your action returns to the box. Hide or undo rows, then press Send. Regenerate Stats keeps those actions too.
    - **The Since Last Turn tray comes back when a turn fails or you stop it before the story appears.** Send again and the AI hears its rows once.
  - **Website:**
    - **The formamorph.ai pages use a violet-to-rose accent and the same Formamorph wordmark as the game's title screen.** The home, privacy, sign-in and community pages share it in light and dark.
    - **The formamorph.ai home page plays an example turn on a real game screen, then tours six features.** An action types in, the story appears word by word, Faith and Renown change, and a map lands in the inventory. A tour below shows six features and sweeps through the color themes. Reduced motion holds everything still.
  - **Avatar Look Bindings:**
    - **Avatar customization and the model library show Head Features sliders for a model's face and hair shapes.** A slider such as Ear Shape runs from 0 to 1 and moves the face and the hair together. Expression and lip-sync shapes stay hidden.
    - **Aurelia, the default Avatar in release builds, now has Ear Shape, Tusks, Fox Ears and Fox Tail sliders.** Worlds can set them from traits, such as Fox Ears and Fox Tail for a Kitsune.
    - **A stat can now bind to an Avatar's Head Features, such as Ear Shape.** The stat's Sliders list, on its new Appearance tab, splits each model into Body Sliders and Head Features.
    - **In the World Editor, a stat can now grow or shrink each Avatar slider by its own Change By amount.** Several stats can share one slider, and their changes add up. An amount of 1 keeps the look worlds have today.
    - **In the World Editor, a trait can now set an Avatar slider while active, such as an Elf's Ear Shape.** Stats still add on top, and the player's own setting returns when the trait ends. Body, Sliders and Colors sit on the trait's new Appearance tab.
    - **In the World Editor, stats can now shift an Avatar's skin, eye or hair color, and traits can set one.** A stat blends toward its target as it rises, from the player's own color. Face and body skin each shift from their own tone.
    - **Avatar Customization now locks the sliders and colors that a trait you checked sets.** A note names the trait. Your own values come back when you uncheck it.
  - **Openings Tab:**
    - **The World Editor's Overview tab puts Custom Prompts on a tab of its own.** In Advanced mode, the right column has Details and Custom Prompts tabs. Custom Prompts lists Narration, Choices and Stats with a checkbox each and shows which are Custom.
    - **Openings have their own World Editor tab, after Overview.** In Advanced mode, it lists This World and each location and entity with openings, nested as on their own tabs. Select one to edit its openings, or search their text.
    - **The Openings tab's + gives a location or entity its first opening.** Pick Location or Entity, then find it in its folders or inside other locations. It's listed and selected with one blank opening.
    - **In the World Editor, Find and undo now open the Openings tab on the opening's owner.** The Overview tab's right column keeps Details and Custom Prompts. Help's Take Me There for openings lands on the Openings tab too.
    - **On the Openings tab, a parent row folds its rows away, and Collapse All folds every parent at once.** A search still shows its matches. In a world with several starts, an Others chance shows a dash.
  - **Formamorph AI:**
    - **Set up your AI offers Formamorph AI first on AMD, Intel and integrated GPUs, and on computers without a GPU.** It reads the GPU the built-in engine uses. A card with 8 GB of memory or less still counts.
    - **After 10 turns on the built-in engine with little GPU memory, a card offers Formamorph AI once.** It sits under the story and compares Formamorph AI with the model on your computer. Not Now hides it for good.
  - **Connections:**
    - **In the World Editor's Locations Canvas, a Connection can now be Nearby or Far.** The AI hears about entities one Nearby link away, and nothing across a Far one. Travel still works. Far links draw dotted on the Canvas and the Map. Nearby Through Connections is gone.
    - **The World Editor's location panel has a Connections tab, with one folding row per Connection.** Each row starts closed and shows the direction, the other location and the distance. Open it to edit Travel, Distance and the Travel Hints. A Connection you add opens.
    - **In the World Editor, a Connection's Travel and Distance choices now have labels, on its location and on the Canvas.** On a location, Travel reads Both Ways, To There or To Here. Nearby and Far each show a line, and the ⓘ explains them.
    - **The World Editor's Connections tab now lists a location's links with no Connection under Automatic Links.** The closed group shows its parent, children and siblings. Select **+** on a row to make it a two-way, Nearby Connection.
  - **Entity Presence Tab:**
    - **An entity's Presence tab in the World Editor sets where it starts and its daily routine.** Each start shows its chance. Rows stay at, wander or patrol locations by time of day or by hour, and a lock keeps the entity from being called over.
    - **In the World Editor, an entity is Unique or Generic, and a Generic one gets a routine per start.** A Generic entity, such as a crowd or a herd, begins at every start at the same time. Start chances, locks and Can Also Go are for Unique entities.
    - **An entity's Presence tab shows the day as a bar of colored bands above the sentences.** Drag a band's ends to change its time, drag the band itself to move it, click a band to find its row, or click free time to fill it.
    - **An entity's Presence tab in the World Editor sets Known In under its routine.** Choose Nearby, Nowhere or Picked Locations. For Picked Locations, add and remove locations in the tab or by clicking on the full-screen Locations Canvas.
    - **The full-screen Locations Canvas draws an entity's routine when you pick it.** Each location takes its action's color, and a bar on it shows when the entity is there. A Patrol draws arrows in order. Select a row to see only its locations, with Wander chances and Patrol stop numbers.
    - **The full-screen Locations Canvas shows a key for the colors and marks of an entity's routine or Known In locations.** It lists only what is on screen, and it folds to its title.
    - **Select a routine row on the full-screen Locations Canvas to edit its locations by clicking or dragging.** A line over the map says what a click or a drag does. With no row selected, a click adds the location to Can Also Go or removes it.
    - **The full-screen Locations Canvas now shows and edits a Generic entity's routine, one start at a time.** A ring marks where its other starts begin. With no row selected, a click adds a start or removes the starts there.
    - **The full-screen Locations Canvas now shows where a Nearby entity can be known.** Its routine locations are marked, and the locations one Nearby link away are marked lighter. Far links stay unmarked.
    - **In the World Editor, undo and redo of a routine edit open that entity's Presence tab again.** You land where you made the change, even from another section.
    - **World files now save a Unique or Generic entity's places as its routine alone, with no location list.** Formamorph 3.6.2 and older open such a world but show those entities nowhere. The Custom Persona keeps its list.
  - **Presence Tab:**
    - **Select an entity on a location's Presence tab to edit its routine and Known In under the list.** The tab lists each entity that can be there and why. The Locations Canvas beside the panel shows the selected entity's routine. Click another location, and the entity stays selected where it can be too.
    - **A location's Presence tab adds and removes entities from its list.** Choose a Unique or Generic entity under **Add an entity here**. Remove a Generic entity with the button on its row. Known Here rows now remove with an icon button.
    - **A location's Presence tab marks the routine parts that name it.** A pin shows on each Start, routine row and Can Also Go entry for this location, and the editor opens on the first Start with a pin.
    - **Undo and redo of an edit made under a location's Presence list bring you back to that entity there.** The location and the Presence tab open, and the entity is selected. Undo an added entity, and the tab stays with no one selected.
  - **Routines:**
    - **In game, entities now move about while you are elsewhere and stay put while you are with them.** Opened worlds keep their cast where it was. An entity listed at several locations at once can no longer send one copy along with you.
    - **In the World Editor, an entity's Presence tab can start it at the Player's Starting Location, beside you each game.** A Unique entity there can follow you from the first turn. Its routine can use any location.
    - **In play, a follower can now wait for a set time or part ways with you.** Ask one to wait, and they stay about an hour, to the end of this part of the day, or to the end of the next. Then they return to their routine, or at once if you part ways.
    - **In game, the AI now reads which characters follow you, wait for you, or can't leave right now.** It's the Entities chip's Movement option, on by default in every prompt. Turn it off in Chip Options.
    - **In play, asking one entity to come along now leaves the other entities here where they are.** The game asks about all of them in one request per turn, not one request each.
    - **In older worlds, an entity with pronouns listed at several locations now wanders between them, one at a time.** So it isn't always where you look. An entity at every location follows you. One with no pronouns or "it/its", such as a monster, becomes Generic. Change it on its Presence tab.
    - **In the bundled worlds, named people with several locations now keep one place at a time, on a daily routine.** Coach Daizen and Rin Hayama patrol the school, and Emberwatch's captain takes the evening watch. Crowds such as the Swarm still fill every place.
    - **Scripts can read an entity's kind, routine and Known In, and how far and which way each exit goes.** Check `kind` to skip a Generic entity before `move`. `action` reads stay, wander or patrol, and `held` says the narration called it over or a script moved it, so it is off its routine.
    - **A library update now brings an entity's routine to each world that links it.** Starts, rows and Can Also Go land on that world's locations. A location with no match there is left out. **View Changes** lists the routine first, because the update replaces your own routine edits.
    - **The Test Bench now warns when a routine row names a location its start can't reach.** Such a location is left off the Presence tab, so the warning is where you find the row.
    - **The help pages now explain entities that keep a daily routine, follow you or wait.** The Glossary defines the routine terms. The Entity Movement setting now says one request covers every entity.
  - **Collapse All:**
    - **The World Editor's Locations list can close every group of sub-locations at once.** Select **Collapse all locations**, right of the filter box, and again to open them all. Groups stay closed when you switch tabs, until you close the World Editor.
    - **The Entities, Stats, Traits, Placeholders, Dictionary and Scripts lists can close every group at once.** Select **Collapse all**, right of the filter box, and again to open them all. Each list keeps its groups closed until you close the World Editor.
    - **The World Editor's Items list can hold items in groups, and close every group at once.** In Advanced mode, choose **Add Group** from the + menu and drag items into it. Groups only organize the editor; the AI and the player never see them. **Collapse all items** closes them all.
    - **The character and dictionary editors in your library can close every group at once.** Select **Collapse all**, right of the filter box, and again to open them all. Groups stay closed until you close the editor.
  - **Avatar Pick Rules:**
    - **You can delete your last Avatar, and the bundled Avatar is your starting Default.** A new install marks it as your Default Avatar. An update marks it once, when you had none.
    - **In the World Editor, an entity set to User's Default now lists your Default Avatar's sliders and colors.** A library Avatar you deleted lists your default instead. With no Avatar and no 3D model, the Appearance tab asks you to pick one.
    - **In the World Editor, a world stat or trait now lists only the Avatars its players can have.** It lists each playable persona's Avatar once. A bound slider the list lacks stays on the row.
  - **Appearance Preview:**
    - **Every slider and color in Avatar Customization and the model details panel has its own Undo button.** It puts the control back to the model's own value and is disabled while the control is unchanged.
    - **Color pickers can take a color from anywhere on the screen.** A **Pick From Screen** button shows only where the system allows it. In Avatar controls, the Avatar holds still during the pick.
    - **Traits and stats that change your Avatar now show an Avatar icon.** It shows in trait selection, on the Traits tab and on the Stats tab. Hover it to see which sliders or colors change.
    - **In the World Editor, a trait's Appearance tab has a Preview that shows the trait on its Avatar.** Preview sits at the bottom left of the panel. Drag sliders and pick colors there, then Save writes them to the trait's rows. One Undo takes the whole change back.
    - **A trait Preview in a world with several playable Avatars has an Avatar menu to switch between them.** Your unsaved changes stay when you switch. Save writes the changes you made on every Avatar.
    - **In the World Editor, a stat's Appearance tab has a Preview of the stat's look at Max on its Avatar.** A scrubber shows the look from Min to Max. Save writes each slider's Change By and each Target Color.
    - **In the World Editor, a linked stat now has Edit Blueprint, and a linked trait no longer has Link To….** Edit Blueprint and Reset to Blueprint sit at the bottom right of the panel.
  - **Map Strangers:**
    - **The Map counts entities you haven't met, under the name you've heard nearby and as unknowns elsewhere.** A box's count splits into named entries and unknowns marked ?. An entity with no heard name stays unknown everywhere. The tip lists names, then unknowns.
    - **Each entity has an On Map setting, under Placement, that sets how the Map shows it.** Choose Always, Once Met, When Nearby or Never. Once Met applies only to an entity with a Stranger Name. Entity cards carry it.
    - **Bundled worlds hide hazards on the Map and show roaming threats only nearby.** Hazards use Never. Wandering threats use When Nearby.
  - **Persona Start Locations:**
    - **A Persona-Only entity and the Custom Persona show one Start Locations field on their Presence tab.** Pick where the player can start as that persona. Changing an entity's Persona keeps its places, and undo brings the routine back.
    - **Enter World offers a persona's Start Locations.** Pick a Persona-Only entity, or None or a library persona in a world with a Custom Persona, and its places join Starting Location with the first one selected.
  - **Prompts:**
    - **The Traits chip can send Global Trait names without their descriptions.** In Chip Options, set Content to Name. Names list one per line under their group headings.
    - **Stat chips can send stat names only.** In Chip Options, uncheck Range, Descriptor and Description on the Stats, Persona and Entities chips. Owned stats then read as one line, `stats: Nerve, Patience`, or one per line under their stat groups.
  - **In the World Editor, an entity with only a Stranger Description now starts as a stranger.** In play, you see its Name and that description until you meet it. Stranger Name now sits beside Name, and Stranger Description under Player-Facing Description. Items' Unidentified fields match, and each field has its own help button.
  - **Choices cost less on Formamorph AI in worlds with many stats.** The choices prompt now keeps its fixed parts first and the stat lines last, so the AI reuses more of it each turn. Choice quality held in testing.
  - **In the World Editor, Formaquestion now reads each entity's routine and each location's Connections.** It sees kinds, starts, rows, Can Also Go, Travel, Distance, hints and who can be at a place.
  - **The Open Chat world now joins your Worlds once your library holds an entity.** It stays after that, even when you delete every entity. Installs that already have Open Chat keep it.
  - **Your account settings now say when email to your address bounced or was marked as spam.** The game and formamorph.ai both show it, with the fix: save a different address, or ask in Feedback if the address is correct. A verification link for that address says so as well.
  - **The Time prompt chip can now send a 24-hour or 12-hour clock, like "19:00" or "7:00 PM".** Pick it under Format in Chip Options. Turn off Include Day to send the time without "Day 3". Prompts send the time of day until you change it.
- **🛠️ Developer tooling**
  - **`pov-rewrite-probe.mjs` measures whether the character and diary passes mix up the player's acts with their own.** It compares the player's words as typed, with today's note, and with "I" or "you" rewritten to the persona name.
  - **`movement-tag-probe.cli.ts` measures whether the narrator keeps a character with a strict shift where they belong.** It compares the Entities chip with and without its Movement tags on take-along, neighbor and ordinary turns.

#### 🔧 Fixed

- **👤 User-facing**
  - **Avatars:**
    - **The Skin Color picker now tints an Avatar's body and face to the same tone.** Before, an Avatar with dark clothing on the body, such as Aki, could get a pale yellow body.
    - **Avatar hair, eye, skin and clothing colors now open the app's own color picker.** You can type a hex color there. Before, these rows opened the browser's picker, which did not match the theme.
    - **An entity set to User's Default no longer brings back an Avatar you deleted.** With no default, it shows another Avatar in your library. With an empty library, it shows none.
    - **A new game with no Avatars in your library no longer asks you to customize one.** The Avatar step is skipped. When a persona's library Avatar is gone, you pick another one.
  - **In Game:**
    - **Items the story gives or takes now reach an entity it calls by an Alias or a Stranger Name.** Before, an entity named by a title, such as "The Captain", got none of the items the story gave it by its first name.
    - **Each part of the day now starts on a whole hour, such as Midday at 11:00.** Before, some started a few minutes early or late, so a Time of Day requirement or a script could miss an hour you expected it to cover.
    - **A character the story calls over from one Nearby link away now joins the scene.** That includes the place around yours and the other end of a Connection. Their item changes land that turn. Nobody comes across a Far link.
    - **The story no longer moves you to a nearby place when you stay where you are.** Before, a place whose name held a nearby place's name, such as "Academy Dorms" next to "Academy", could send you to that nearby place on a turn where you never moved.
    - **A turn that fails now puts your action and images back in the action box.** Before, an endpoint error emptied the box, so a failed first turn lost the opening text.
    - **With Measured Clock on, a scene that runs until a time of day now ends the clock at that time.** Sleeping until dawn costs nine hours from 21:00 and four from 02:00. Where the endpoint allows it, the AI also answers in a fixed form, so a short conversation rarely jumps the clock an hour.
    - **The narrator and the choices no longer read stat numbers for you or the characters around you, only their descriptors.** This applies to the built-in prompt presets and the Open Chat world. Your own presets and other worlds' own prompts keep their text.
  - **World Editor:**
    - **Templates, hover cards and the Time of Day picker now say "time of day" instead of "daypart".** The templates are now Time of Day Modifier and Placeholder by Time of Day. Scripts still read `clock.daypart`.
    - **The Sliders list on an entity's stat now shows the entity's Avatar sliders.** An entity with only an Avatar can bind its Body Sliders and Head Features.
    - **The Test Bench no longer counts the Custom Persona as an entity at a location.** The persona is the player. A location with only the persona now gets the warning that it has no entities.
    - **An entity you link to a matching library item now reads Linked, even when its locations differ.** Each world keeps its own locations for an entity.
  - **In game, Formaquestion's code test places a character where it stands now.** A character a script moved no longer reads as still at its listed places.
  - **A world's written openings now always draw, even in a world that had them switched off.** The world file no longer stores an openings on/off setting.
  - **The Sign In and Create Account pages on formamorph.ai now ask the Adult Content Ahead question first.** Before, a new account saw it only after the Privacy Policy. Your answer saves to the account you sign in to or create.
  - **A text or image endpoint typed without `http://`, such as `127.0.0.1:1234`, now reaches your server.** Before, the browser version sent it to formamorph.ai and showed an "Unexpected token '<'" error. An image server that answers with a web page now says so.
  - **The color picker in Settings now keeps up with a drag.** Before, every small move saved the color and redrew the screen, so the picker fell behind the pointer.
- **🛠️ Developer tooling**
  - **The affected-test gate now runs the tests that import a deleted file.** Vitest can't follow an import to a file that is gone, so the gate adds each file that imports it or matches it through `import.meta.glob`.

</details>

---

<details>
<summary><strong>✅ 3.6.2 — Released 2026-11-08</strong> — the built-in engine loads models on Linux and macOS again (click to expand)</summary>

### Minor Changes

#### ➕ Added

- **🛠️ Developer tooling**
  - **The dev router starts a new game in any bundled world with `fixture=bundled-<world id>`.** Page one is the world's first Opening Narration, so release screenshots show real art and text without a model.

#### 🔧 Fixed

- **👤 User-facing**
  - **The built-in engine loads models again in the Linux and macOS desktop apps.** In 3.6.1, every Load stopped with "The llama.cpp pin file is missing from this build."

</details>

---

<details>
<summary><strong>✅ 3.6.1 — Released 2026-11-08</strong> — Edge To Edge Window on Windows — the CUDA engine for NVIDIA cards — collapsible game panels — Merge Your Other Data — the story moves you up to three steps (click to expand)</summary>

### Minor Changes

#### ➕ Added

- **👤 User-facing**
  - **Edge To Edge Window:**
    - **The Windows desktop app now fills the whole window, with its minimize, maximize and close buttons over the content.** Drag the window by the empty parts of the header. Every screen's top row now lines up at one height, on the web too, and toasts start below it. The window stops shrinking at 800×600.
    - **The game's panels reach the top, with Save, Load and Settings as direct buttons.** Back and Music move to the left panel's top row. Edit World, AI Context and Send Feedback move to a `...` menu.
    - **The main menu has Load Game and Settings buttons, and the Settings Data tab has Back Up and Restore buttons.** A narrow window folds the action buttons, Load Game and Settings into one **More Actions** menu at the right. On mobile they stay in the menu at the left. The World Editor's search centers whenever both sides have room.
    - **The Windows desktop app's window buttons stay readable over bright world art, and fade behind popups.** A soft shade sits behind them in game. They return to full color once every popup closes.
    - **The Entity View slides open and shut in game.** Its arrow turns as the section moves, and the tabs below follow. With reduced motion, it changes at once.
    - **Full screen in the Windows desktop app uses the whole width, with Exit Full Screen in More Actions.** The layout matches the browser. **F11** still works.
  - **CUDA Engine:**
    - **On Windows with an NVIDIA card, the Local Model panel can download NVIDIA's CUDA version of the engine.** The CUDA row shows the size, progress and **Cancel**, and resumes a stopped download. A card or driver that can't run it shows why. **Remove** frees the space, even after support ends.
    - **After an app update, CUDA downloads its new files in the background.** The engine uses Vulkan until they're installed. **Cancel** stops it until you choose **Download** or **Resume**. Once the engine stops, CUDA files from other versions are deleted, except the newest of them.
    - **With CUDA downloaded, the built-in engine runs on CUDA from its next start.** A **Backend** setting beside **GPU Device** picks Auto, Vulkan or CUDA. A model running on Vulkan when CUDA finishes offers **Restart on CUDA**.
    - **The main menu offers the CUDA engine once, the first time the engine starts on an NVIDIA card.** **Download** starts the install and **Not Now** closes the card. It waits while a dialog is open. The CUDA row stays in Local Model either way.
    - **When CUDA can't load a model, the engine loads it on Vulkan and says so in the Local Model panel.** **View Details** shows why. Auto then stays on Vulkan until a driver or app update, or until you click **Retry CUDA**.
    - **With Backend on Auto, setting GPU Device to your integrated graphics keeps the engine on Vulkan.** The Local Model panel says why. Pick your NVIDIA card in **GPU Device** to use CUDA.
  - **Game Panels:**
    - **In game on desktop, each side panel collapses to a rail of labeled tab icons.** Use the thin strip on the panel's inner edge to collapse it or dock it again. Each device remembers its choice, and the story stays centered at a comfortable reading width.
    - **In game on desktop, a collapsed panel's rail icons open their tab in a drawer over the story.** Click the icon again, press Escape, or click elsewhere to close it. The strip on the drawer's edge docks the panel on that tab.
    - **Take Me There and tutorial steps into a collapsed side panel open that tab's drawer.** A request for a tab on a docked right panel now selects the tab too.
    - **In game on desktop, pick how wide the story is in its ⋯ menu.** Full Width and Full Height fill the space a collapsed panel leaves, and Reading Width keeps it centered. Each device remembers its choice.
    - **In game on desktop, a dot on the collapsed Stats, Traits or Inventory icon shows that tab changed.** The dot stays until you open that tab.
    - **In game on mobile, swipe left or right to move between Story, Game and Status.** The panel and the tab highlight follow your finger, and a quick flick is enough. A tap on a tab slides across too.
  - **Merge Your Other Data:**
    - **Windows now tells you when you start Formamorph from the file inside the app folder.** A message box shows the main Formamorph.exe path and offers Show in Folder, then the game opens.
    - **On Windows, the main menu offers to merge worlds, saves, entities and dictionaries left from starts outside the app folder.** Where both copies hold an item, the newer one stays. Choose **Merge**, **Not Now** or **Don't Merge**. A stopped merge is offered again.
    - **On Windows, the merge brings over your settings, sign-in and chosen model folder.** A setting you already have stays. Restart Formamorph when the merge asks, to use the settings that came over.
    - **On Windows, the merge brings over Avatars, stat templates and Mascot images left in the AppData profile.** The newer Avatar stays. Stat templates and Mascot images you already have stay as they are.
    - **The merge moves your downloaded local models.** Models in the other copy's folder move beside the main exe, smallest first. A model you already have stays.
  - **Scene Presence:**
    - **An entity joins the scene when the narration uses its full Stranger Name.** One word of the Stranger Name never counts on its own.
    - **An entity the narration names in a location just inside yours now joins your scene.** Its Movement decides, for a location inside yours or beside it. Stays Put never comes, and Moves Between Its Locations comes only into its own locations.
    - **With Move Automatically on, the game moves you when the narration ends with you somewhere new, the opening included.** Followers come along, and an entity told to stay stays. Without it, the **Move to…?** offer reads the narration too.
    - **When the narration takes you somewhere the game can't follow, you stay where you are.** With Move Automatically on, you and your followers stay. Without it, no **Move to…?** offer appears.
    - **In play, the story can now move you up to three steps away in one turn.** "Walk to town and step into the store" puts you in the store, with your followers. A place four or more steps away, or back through a one-way Connection, leaves you where you are.
  - **Library:**
    - **The Entities library has one Personas button in place of the All and Personas switch.** Turn it on to show only your personas, and off to show everyone.
    - **Right-click an entity or dictionary in the library and choose Duplicate to make a copy.** The copy stays in the same group as the original. A duplicated world now stays in its group too.
  - **Stats Panel:**
    - **In game, point at the day and time of day above the Stats panel to see the exact clock time.** For example, *Day 3, evening* shows *Day 3, 19:15*.
    - **The Regenerate Stats button in the game's Stats panel now names the endpoint it sends to.** It matches the other regenerate buttons.
  - **A Getting Ready bar shows whenever Formamorph takes a moment to start, and before the first launch's welcome animation.** On a fast computer it never appears.
  - **An entity's Relationships field in the World Editor has a `?` with a worked example.** It shows which way a row reads, so *son* beside Tom on Mara means Tom is Mara's son.
  - **The Supporters list in Credits and on the Supporters page shows names in a grid under each tier's badge.** The grid fits as many columns as there is room for. Point at a name to see how long that person has supported.
  - **Settings and Formaquestion Settings tabs now have icons, and on mobile a Sections list replaces the dropdown.** On a wide screen the highlight slides to the tab you pick. On mobile, tap **Sections** to see every tab in groups, as in the World Editor.
  - **Community Creations places up to three well-liked worlds with few downloads on page 1 of the Worlds tab.** Each one carries a **Hidden Gem** badge, and the picks change every 12 hours. Turn them off with the **Hidden Gems** checkbox at the end of the filter row.
  - **The app tells the Formamorph server once a day that it was opened, with a Settings switch to stop it.** The counts show how many players return and on which platforms. The server keeps a scrambled ID, never play, worlds or account. Turn off **Daily Check-In** under **Settings → Data → Privacy**.
- **🛠️ Developer tooling**
  - **The llama.cpp pin now holds the CUDA 13.5 asset digests.** `npm run llama-server:bump -- <tag>` writes them, and the desktop build fails when the release lacks an asset or a digest differs.
  - **Enter World and help answer tests now mount their panels instead of the menu or window, halving their time.** 76 of 89 tests moved with coverage held. Age gate tests stay on the menu.
  - **`scripts/selectionReplay.mjs` scores affected-test selection with injected bugs.** It replays landings on their older tests and samples mutants, then reports misses, precision and an upper bound on the miss rate.
  - **Six World Editor tabs' tests now mount the panel, not the whole editor, and take half the worker time.** 124 of 177 test rows moved with coverage held. The tabs are Entities, Dictionary, Placeholders, Locations, Overview and Tools.
  - **Game view tests for bundled saves and the Demo AI card now take under half the worker time.** Every bundled save loads and settles in `GameplayContext.bundledSaves.test.tsx`, and five cases still play a turn in the view.
  - **Test files now spend about 14% less time importing and 30% less in setup.** Node-environment tests skip Testing Library. The date field's calendar loads when a pointer or focus reaches its button.
  - **The Focus Classifier probe scores entity tiers and trimmed narration against hand labels.** It reports Focus recall, tier match, parse failures and tokens saved, and compares full and trimmed rosters on continuity.
  - **`npm run title-card -- --layout cover` captures a 1260x1000 itch.io cover image.** It uses the title card's wordmark and app shots, with the model on the right.

#### ➖ Removed

- **👤 User-facing**
  - **The language box no longer sits above the game's Stats panel.** Set the language the AI writes in with **AI Language** in **Settings** → **Display**.
- **🛠️ Developer tooling**
  - **Rename guards and parity tests for released changes no longer run in the gates.** 122 tests go, with three always-run entries, and coverage held on every module that stays.

#### 🔧 Fixed

- **👤 User-facing**
  - **In Game:**
    - **The game's last choices and a script's question no longer hide behind the status strip.** You can always scroll the last row clear of it. A script's question stays in view as text appears, and the strip shows **Waiting for your answer…** until you answer.
    - **A script's `inScene` now matches In Scene on the Entities tab.** An entity also listed at your new location no longer reads true after you move.
    - **An avatar now loads in game without freezing the page for a second or more.**
    - **An avatar with an image that can't load now still loads.** It shows without that one image instead of failing.
    - **Waiting at a place's door, steps or ladder no longer moves you inside it.** You move once your action goes in. Calling across to a place, pointing at it or waving someone over from it also keeps you where you are.
    - **Placeholder pins on an entity's own stat bands now apply in play.** They apply in every text, whoever the player plays. An entity's trait pins now reach every text too, not only its own. A Blueprint stat's band pins each owner's own copy.
  - **Desktop App:**
    - **The welcome animation at first launch no longer stutters in the desktop app.** Your local model now loads after it ends, and it starts once the main menu behind it has loaded.
    - **Update & Restart in the Windows desktop app now works when you start Formamorph from a taskbar pin or shortcut.** Formamorph opens through its main `Formamorph.exe`, so your saves and models stay in its folder.
    - **The update window now says whether checking, downloading or installing failed.**
  - **Library:**
    - **One save, entity, dictionary or avatar with a missing or damaged file no longer empties its list.** The others keep loading, and Backup & Restore can still back them up.
    - **A world your library can't read now shows one notice with a way to fix it.** Review lists each damaged world, and you can restore, download again or remove it. Your other worlds keep loading, including when a world's stored file is missing.
  - **Popup titles, their icons and the close button now line up on one line.** Controls in the title row, such as the Simple and Advanced select in **Settings**, line up too.
  - **Picking a level on the Formamorph AI levels screen no longer stutters the first time.** Morphie's look for every level loads while you read, most visibly on mobile.
  - **Windows and popups on Android no longer sit under the status bar or the gesture bar.** This fixes the World Editor, full-screen editors, Edit Text, bottom sheets and windows that fill the screen. Popups stay clear when the keyboard opens.
  - **Editing a big world in the World Editor no longer freezes the page for seconds after each change.** The Test Bench checks your world in the background again.
- **🛠️ Developer tooling**
  - **Items tab tests now mount the panel, not the whole World Editor, and take half the worker time.** 82 of 88 tests moved with coverage held. `src/test/panelBench.tsx` is the helper for the next batches.
  - **Media, Stats and Traits tab tests now mount the panel, not the World Editor, and use half the test time.** 159 tests moved with coverage held; the editor view keeps the cross-tab cases.
  - **The location router probe now shows the model the destination list again.** It renders headed location chips, runs the cloud endpoint without a profile, and compares two prompt versions in one batch. New cases cover waiting at a doorway.

</details>

---

<details>
<summary><strong>✅ 3.6.0 — Released 2026-11-03</strong> — Items, Inventory and Bodies — Currencies you can spend — strangers you meet in the scene — the Formamorph AI endpoint for Supporters — Formaquestion answers about your world (click to expand)</summary>

### Major Changes

#### ➕ Added

- **👤 User-facing**
  - **Inventory:**
    - **The World Editor has an Items tab for the objects of your world.** Each item has images, descriptions, placeholders, a value, Stackable, Uses, When Empty, Bound and an equipment slot. Equipment Settings, at the top of the Items list, holds the world's slots.
    - **The player and each entity have a Body setting their equipment slots, with a figure you lay out.** Traits and scripts can change a Body; items it has no slot for stay carried. In Equipment Settings, pick Humanoid, Quadruped, Plain or your own picture, then drag a box for each slot.
    - **Worlds can place starting items on the player, on entities and at locations.** Set them under Persona Items in Equipment Settings, or on an entity's or location's Items tab. Check Equipped to start an item worn. Saved games never gain them.
    - **The game's right panel has an Inventory tab to equip, unequip, drop and give your items.** Changes apply at once and are off while a turn runs. Drop and Give on a stack ask how many.
    - **Selecting an item in the Inventory tab or an entity's Equipped list opens a popup with its image and description.**
    - **The narrator knows what you and the people near you carry, through the Inventory prompt chip.** It sends equipped items with their AI Summary, carried items by name, and the items lying here, with hidden ones marked. Built-in presets hold it; add it to your own from the chip bar.
    - **Items can change their owner's stats, grant traits and set what their owner needs to equip them.** Effect rows on the Effects tab raise or lower a value, minimum, maximum or regen. Ending an effect gives back exactly what it gave. An item unequips on its own once its requirement stops holding.
    - **Items can be used from the Inventory tab, and each item sets what remains when its uses run out.** An empty item stays, vanishes or becomes another, like a potion leaving a bottle. After Use effects last a set story time or for good. The story can also use one item on another.
    - **Items can run scripts when an Item Copy is gained, lost, equipped, unequipped or used.** Scripts read who owns what through `items` and can give, take, move, equip, use, reveal and recharge items.
    - **Items have a State word, such as sealed or lit, shown beside the name in the Inventory tab.** The story and scripts change it, so opening a letter or lighting a lantern keeps the item. Copies with different States never stack.
    - **Items can be unidentified, showing the player only an Unidentified Name and Description until the story reveals them.** The narrator sees both faces. Effects apply as usual. Scripts read both faces and can reveal.
    - **Optimize Images now shrinks item images, and the Test Bench flags oversized ones.** One undo reverts them with the rest of the run.
  - **Currencies:**
    - **World authors can define Currencies on the Items tab and price each item in one.** A Currency is a stat, items or a name only. A new item takes the first Currency, and the item popup shows its worth.
    - **Bribes, fees and bounties in the story move your money when the turn ends.** The game makes exact change, and a payment you can't afford changes nothing.
  - **Supporters can play on the new Formamorph AI endpoint preset with no key or setup.** Select it next to the Demo AI in Settings. Your Patreon support sets the context window.
  - **Scripts now run one by one, and each script reads what the scripts above it wrote.** Two scripts that each take 5 Health now take 10, so worlds with stacking writes play differently. To check a world, read the rows on the Test Bench's **Issues** tab in Advanced mode.
- **🛠️ Developer tooling**
  - **World files now list Bodies, and each entity equips into the slots of its own Body.** A slot is a name only; each Body entry gives it a capacity. An entity picks a Body, the first one, or None. See World Format.

### Minor Changes

#### ➕ Added

- **👤 User-facing**
  - **Formamorph AI:**
    - **Formamorph AI shows your allowance, warns you twice, and offers one click back when it runs out.** Settings shows the percent used, about how many turns are left and the reset time. A new Supporter device switches to it once.
    - **The Formamorph AI section on your formamorph.ai account page shows your allowance.** It shows your Patreon support, percent used, about how many turns are left and the reset time.
    - **Your Formamorph AI allowance resets every week, and Formamorph shows the reset in your local time.** Settings and your formamorph.ai account page name the weekday and time. One notice appears at the highest warning level each week.
    - **The ring beside Formamorph AI in AI settings shows where this week's use went.** Seven groups appear by percent, and any single prompt with a large share is named under its group.
    - **A ring beside Send shows how much of this week's Formamorph AI allowance you've used.** Select it for the percent used, about how many turns are left, the reset time and where your use went. A **?** in its header explains how the allowance works.
    - **Formamorph AI shows Reachable and Recheck in Settings, like other endpoints.** Checking it spends none of your allowance.
    - **On mobile, the action field now fills the row while you type.** Help and the allowance ring hide until you leave the field. Send stays in place.
    - **Formamorph AI tells you when Patreon can't confirm your pledge.** The status, ring and account page say so, and service returns on its own.
    - **Formamorph AI starts again on its own when your allowance resets or a pause ends.** An open app checks at the reset time, and a send that a block refuses checks first.
    - **Scene images, diaries and character descriptions on Formamorph AI start a new turn when a turn's time runs out.** Background requests pause when you've used this week's allowance, and the allowance display says so.
    - **Formamorph AI has the same sampler sliders and Max Output as other endpoints in Settings.** They start on the model's recommended values. Max Output goes up to the server's limit, and Reset to Defaults brings the starting values back.
    - **When a Formamorph AI call fails before any reply text, the server tries it once more.** You don't have to send the action again.
  - **Formaquestion:**
    - **Formaquestion Settings gain a Read the World switch and two world rules prompts.** The switch is on by default. Custom presets can edit the **Editor World** and **Game World** prompts. Older preset files still import.
    - **In the World Editor, Formaquestion answers about your open world as well as the guide.** It reads your unsaved edits. Each world source under an answer opens its item in the editor.
    - **In game, Formaquestion answers about the story so far and the characters, places, items and lore you have met.** It never reads AI descriptions, diaries, hidden stats or the entries of characters you haven't met. Sources show as plain names.
    - **In game, Formaquestion Tools and the code test see only what you have met.** They read player descriptions and visible stats, never AI descriptions, diaries, hidden stats or unmet characters and places.
    - **With an AI Language set, Formaquestion keeps names from your world as the world writes them.** This works even after you clear the world rules prompts.
    - **Formaquestion's new Sort Questions setting sends small talk, how-tos, code and world questions only what each needs.** It's off by default; turn it on in Formaquestion Settings → General, and pick a small model under Sorting Endpoint.
    - **Formaquestion Tools now choose which kinds of question get them.** Pick the kinds in Sorted As; new Tools go to How-to, Code and Your world.
    - **In the World Editor, Formaquestion can draft entities as cards, and Add puts one in your open world.** Turn on **Creation** in Formaquestion Settings → **General**, then ask for an entity. Placeholders in the draft arrive as chips. Undo removes it.
    - **With Sort Questions and Creation on, Formaquestion drafts entities from your world's names, description and two sample entities.** Off the World Editor, your mascot tells you to ask there. Pick a **Creating Endpoint** and edit the **Creating** prompt in Formaquestion Settings.
  - **Scene Presence:**
    - **World Editor entities have a Stranger Name and a Stranger Description, in Advanced mode.** The player sees them in place of the Name and the Player-Facing Description until they meet the entity.
    - **The narrator calls a stranger by its Stranger Name until you meet it.** You meet it when the narration uses its Name. The narrator doesn't use the stranger's first name before then.
    - **The Entities tab lists every entity at your location, and shows a stranger under the name you know.** **In Scene** lists those who took part in the last 3 turns, and **Also Here** lists the rest. Select a stranger to see that name, its image and its stranger description.
    - **Give lists only the entities in the scene, and shows a stranger under the name you know.** A stranger with no name to show isn't listed.
    - **The stat picker and the Traits tab list only the entities in the scene.** A stranger shows under the name you know, in its stats and traits too.
    - **The Stats, Traits and Inventory tabs now show the entity you select in the Entities tab.** Each has the same picker, for **In Scene** entities. Traits shows that entity's traits, and Inventory lists what it visibly wears.
    - **The Map and the Help window show only the entities you've met.** An entity with no Stranger Name shows from the start. An entity at several locations shows at each one.
    - **Scripts can read whether the player has met an entity, and can make the player meet it.** Read `entities.<Entity>.met`, or call `entities.<Entity>.meet()`. `met` never turns false.
    - **The Test Bench's opening preview and the AI Context show a stranger under its Stranger Name.** The true name stays beside it, as in the first turn of play.
  - **Inventory:**
    - **The Inventory tab lists items lying at your location, and the story can reveal hidden items.** They show in a card named for the location. Hidden items stay out of every panel. Entity dialogs list what the entity wears.
    - **The Inventory tab can pick up the items lying at your location.** Pick Up works on Bound items too, and on a stack it asks how many.
    - **The Inventory tab draws what you wear on a figure, above Carried.** An item that takes two slots shows in both boxes. Select a filled box for Use and Unequip, or an empty one for its slot's name.
    - **After each turn, the story updates your inventory: items picked up, given, used, equipped or found.** Names the world lacks become plain usable items. The stat changes never count an item's own effect twice. An item you carry stays one item when the story mentions it again, and an item someone hands you leaves their inventory.
    - **Items the story makes up now get a short description, shown in the Inventory tab and sent to the narrator.** An item keeps the first description it gets. The description tells what the item is and how it looks, not where it lies.
    - **Requirement Rows can require an item.** Traits and image rules can check that an owner has an item, owned or equipped, with Not.
    - **Requirement Rows can require an item's State word and whether it is identified.** Both combine with Not. A lantern can grant Darkvision only while it is "lit".
    - **Emberwatch now has 35 items: starting gear for each hero, cold iron, remedies, grave goods and the broken crown.** Search the keep and the barrow for hidden finds, some unidentified. Lay both crown halves on the king's bier to end the Wight. The heroes and cast start wearing their gear.
  - **First-Time Flow:**
    - **A new player can start Emberwatch with one click after the intro.** Play Emberwatch skips the Enter World steps. Browse Worlds leaves you on the main menu.
    - **After five turns on the Demo AI, a card under the story offers a look at the Formamorph AI levels.** See Levels opens a full-screen scene and Not Now closes the card for good. The Demo AI dialog's See Levels opens the scene after that.
    - **The Levels scene shows real replies from the Demo AI and Formamorph AI to the same moment in Emberwatch.**
    - **Set up your AI offers Formamorph AI first on desktop GPUs with 8 GB of memory or less.** See Levels opens the levels scene. The local model download stays below the card.
    - **Support on Patreon in the Levels scene opens a checklist that takes you to Formamorph AI.** It covers sign-in, your pledge, linking Patreon and switching. Each step shows when it's done, and Finish Later keeps your progress.
    - **Formamorph AI in AI settings shows Morphie and the three levels when you can't use it yet.** A fire changes with the level you pick. See Levels opens the scene, and Support on Patreon opens the checklist.
    - **Every Formamorph AI offer leads with sharper narration and no setup.** The levels screen says higher levels add more turns each week, then more room for large worlds. It also says your pledge helps fund updates.
  - **Currencies:**
    - **World authors can back a Currency with items, such as Copper, Silver and Gold.** An item priced in it has one Value field per Currency item, and players read "1 Gold, 5 Copper".
    - **The Inventory tab lists your money, and the AI reads each item's worth and how much money each entity has.** Items and stats both show. Hidden and unidentified items don't count.
    - **Deleting a Currency's stat, one of its items or the Currency updates everything that used it.** A confirm names the Currency or the item count, and item prices stay.
    - **Scripts can read what an entity holds in a Currency and pay with it.** `currencies.Gold.balance(persona)` and `pay` follow the game's rules: exact change, and a refusal the script can read.
    - **Players can type a purchase or sale, and the money and the item move together when the turn ends.** A price the story states counts. Without one, the item costs its Value. A trade the buyer can't afford moves nothing.
    - **Emberwatch now pays in Copper, Silver and Gold coins, and its Gold stat is gone.** Each hero starts with a purse to spend at the keep's shops. Rogues and Halflings start with extra coins. A script's `give` or `pay` to a Custom Persona reaches a library persona.
  - **Body Layouts:**
    - **A Custom Image Backdrop has an Opacity slider.** Fade a bright image in the Body Layout editor and on the Inventory figure. It starts at 100%.
    - **Item icons show on the Inventory figure, Inventory rows, the entity popup's Equipped list and the item popup.** Each icon comes from the item's name, then its slot. Item images show in the item popup.
    - **The Inventory panel lists equipped items beside the figure, each with a one-click Unequip button.** Each row shows the item's icon, name and slots. Select a row to open the item's details. A figure wider than tall sits above the list.
    - **An item's Icon field in the World Editor picks what the Inventory tab shows for it.** Auto gives an icon from the name. Search the grid for a specific icon, or pick None to show the item's image.
  - **Listing Comment Links:**
    - **Listing comments in Community Creations show `@name`, `#123` and pasted listing links as chips.** Old comments show them too, and a new or edited comment shows them at once. On the website, author and commenter names now open their profile pages.
    - **Typing @ or # in a listing comment lists matching players and threads.** Pick one to insert `@name` or `#12`. It works when you write a comment and when you edit one.
    - **Clicking a thread link in a listing comment opens that thread in the Feedback window.** Bug threads open too. **Back** closes the window and returns you to the listing.
    - **Preview in listing and feedback comment boxes shows `@name`, `#123` and pasted listing links as chips.** Check a link before you post. If the lookup fails, **Preview** shows your text as written.
  - **Items:**
    - **Items in the World Editor can equip into either of several slots, or all of them.** A dagger fits either hand, and a greatsword takes both. In the Inventory tab, Equip lets you pick the slot.
    - **Scripts can name a slot when they equip, and a starting item can name its slot.** Call `copy.equip("Off Hand")`. An item that takes both hands reads under each hand in `body`. In a placement, pick a slot for an Equipped item that fits several.
    - **When the story puts an item in a certain slot, your Inventory shows it equipped in that slot.** The AI sees every slot an item fits, such as either hand for a dagger or both for a greatsword.
  - **Credits:**
    - **The Main Menu footer now has a Credits line that opens a Credits window.** It names Jake James, FieryLionite, the item icon artists and, on desktop, llama.cpp.
    - **The Credits window has a Supporters tab that lists the game's Patreon supporters.** It shows once you've accepted the adult content warning. Select a name to open that profile.
    - **The Credits window has a Licenses tab that lists the license text of everything the game ships with.** Select an entry to read it, or type in Filter by Name. It works offline.
  - **Text to Speech:**
    - **American Text to Speech voices now pronounce fantasy words such as wyvern and place names such as Emberwatch correctly.** They also read numbers and abbreviations aloud.
    - **British Text to Speech voices now pronounce fantasy words such as wyvern and place names such as Emberwatch correctly.** They keep their British pronunciation.
    - **American Text to Speech voices now say words such as read, lead, and wound to fit their sentence.** "She read it" and "I will read it" now sound different.
  - **Avatars:**
    - **New installs now start with Aurelia as the bundled Avatar.** If you already play, your current Avatars stay in your library.
    - **The Avatar library now includes Praline on the desktop, web and Android builds.** If you already play, she joins your library and your default stays the same. Sugarscape now shows a Player Avatar dropdown when you start a new game.
    - **A build with no bundled Avatar shows an empty state in the Avatar library and Avatar Customization.** Each has an Import Avatar button for a .vrm file, and you can finish customizing with no Avatar.
  - **Supporter Flair:**
    - **Supporter Flair now covers a third Patreon tier.** The new tier gets its own badge and ring color in the app, and lists first on the Supporters page.
    - **Supporter badges, the Supporters page and the account page show each tier's Patreon name.** A tier with no known name shows Member.
  - **Main Menu:**
    - **The Main Menu's library tabs show every label when they fit, and fold to icons when they don't.** With less room only the selected tab keeps its label, then icons alone show. A highlight slides to each new pick. Hover an icon to see its name.
    - **The Main Menu top bar folds library tabs first, then action buttons, then event badges, when space runs out.** Nothing overlaps or shrinks out of view. Event badges fold into one chip with a count, which lists them.
  - **Tabs in editors and game side panels show every label, then only the selected tab's, then icons as room shrinks.** Each strip folds by its own width, not the window's, so no label gets cut off. Hover an icon to see its name.
  - **AI Context now shows how fast each AI request ran, how long it took, and whether it reached Max Output.** Each request also shows its prompt name and the samplers it sent, with icons in place of repeated labels. Hover a value to see its full name.
  - **The game's Send and Stop buttons are now narrower on larger screens, leaving more room to type.**
  - **The entity popup shows the picture beside the text on large screens.** The text scrolls on its own, so long descriptions and Equipped have more room. Smaller screens keep the picture above the text.
  - **Your first game on the Demo AI opens straight into the story, with a short line instead of a dialog.** The Demo AI badge still opens the longer explanation.
- **🛠️ Developer tooling**
  - **Inventory:**
    - **`inventory-pass-probe.cli.ts` scores the Inventory pass and the stat request's item line.** It checks seven item operations and two no-change guards in both reply modes, and a potion double-add beside a runtime item.
    - **`inventory-regain-probe.cli.ts` scores the Inventory pass on items the player already carries.** It replays five real duplicate turns, checks retouch cases and two take-another guards, and scores runtime item descriptions for place words.
    - **`inventory-chip-probe.cli.ts` scores the narration Inventory chip against the prompt without it.** It checks carried items named, AI Summary use, hidden-item leaks, reveals on search, and a panel change with and without an event line.
    - **`inventory-leak-probe.cli.ts` scores how often the narrator names an unidentified item's true name.** It runs five scenes against a control that holds only the unidentified face, and reports name and nature rates per arm.
    - **A new inventory slots probe measures whether the Inventory prompt equips only into an owner's slots.** It runs the prompt before slots, with slots, and with the equip clause, each in the same batch.
  - **A narration probe measures how often an unmet stranger's true name reaches the prose with Thinking Mode Off.** `narration-stranger-probe.mjs` scores name leaks and label use per case, and a guard case where the stranger gives their name.
  - **Trailer:**
    - **The trailer stacks its cards: a five-card build stack, the turn with its stats, the entity with its chat.** Each card lands on the last and holds 2 s or its caption's reading time. A title card introduces the community; the traits title card is gone. The wide cut runs 83 s and the tall cut 67 s.
    - **The trailer render fails any text that leaves the frame's 4% margin, by shot and frame.** It measures headlines, caption pills, the typed panel and the end card on every frame. The captions it caught, like the chat caption below the frame, now sit inside.
  - **`world-question-probe.cli.ts` scores Formaquestion's world answers on the bundled worlds, editor and game apart.** Game cases ask on hand-written saves. It scores grounded facts, leaks of unmet or hidden text, and opinion phrasing, against a Read the World off arm and a full-world arm.
  - **`affectedTests`, `changedLint` and `buildGate` accept `@<file>` in place of a git base.** The file lists the paths to check, so a shared checkout can gate one session's files without a peer's edits.
  - **Tests and builds now run on Vitest 5 and Vite 8, and affected-test gates finish about a quarter faster.** Building from source now needs Node 24 or 22.12+.
  - **`npm run test:ledger` writes one record per test, with its time, coverage, failure history and a stale check.** Raw output stays untracked in the git folder, so every worktree reads the same ledger.
  - **Eight source-scanning tests are now ESLint rules.** They leave the always-run test list, so every gate runs fewer tests, and a reintroduced problem fails lint on the file that holds it.
  - **Kept-protection check for moved and deleted tests.** `scripts/keptProtection.mjs` compares ledger coverage and Stryker kills before and after a change, and exits 1 on any loss.
  - **`npm run title-card` captures the title card and YouTube banner with Aki, Aurelia and Praline.** The title card page takes `avatar=praline`.

#### ➖ Removed

- **🛠️ Developer tooling**
  - **Text to Speech no longer bundles the GPL phoneme engine, and a build check now fails if it returns.** Builds carry our own dictionary and model. The Licenses tab lists CMUdict, the pronunciation model, and the adapted Kokoro client code.
  - **Removed the hidden Load World file input from the World Editor.** No button opened it, so the input and its handler never ran.

#### 🔧 Fixed

- **👤 User-facing**
  - **In Game:**
    - **Entities set to Moves Between Its Locations now walk between those locations and come along with you into them.** Before, they stayed where the new game placed them.
    - **The Entities tab now highlights the selected entity, and its rows work from the keyboard.** The first click selects any entity you've met, even one with no art, and the next opens its details.
    - **A world with a stat-pass Tool now sends one stat request per turn, not two.** The stat tracker may list only the stats that moved. Before, that reply was thrown away and asked for again, which could drop a real change.
    - **The Entities tab now clears when you move to a new place, and keeps your followers.** The last room's people no longer stay listed until the next narration.
    - **Text to Speech now reads a world's written first page, not "Hello World" or text from your last game.**
    - **Loading, exporting or deleting a save, and loading the Text to Speech model, now show an error when they fail.** View Details shows the cause.
    - **Reset All My Changes in the Memories dialog no longer deletes the memories you wrote.** It clears your edits, deletions and pins only.
    - **Two scripts that run in the same moment no longer draw the same random numbers.** Every script run now gets its own `Math.random` seed, not only Tools.
    - **Scripts now skip dictionary entries that have no name, and entities or places whose name is only spaces.** Before, all unnamed entries shared one blank name, so a script reached only one of them. A name of only spaces now counts as blank.
    - **A world whose only choice is its Custom Persona opens Enter World instead of skipping it.** You can type your **Name** and **Description** before the game starts.
    - **A failed autosave now says why, and a full disk now reports the failed save.** The message says when the storage is full. Other failures show their cause under View Details.
    - **A World Tool that switches a trait now runs once, and that trait's When a Trait Switches scripts run.** Before, the Tool's script ran twice, so its stat changes counted twice, and an On Call Tool skipped those scripts.
    - **A persona you play no longer runs its scripts before the other characters.** Scripts now run in the order the Scripts tab lists them, whoever plays.
  - **World Editor:**
    - **The Scripts tab now lists scripts where they run.** A Blueprint script is one row that runs for all its owners together. Timings follow the order of a turn.
    - **A damaged WebP image no longer freezes Formamorph during Optimize Images.**
    - **Optimize Images now keeps the Map Background images it re-encoded.** Before, only the thumbnail came back, and one undo now reverts the map with the rest.
    - **The World Editor's Search World now finds text on the Items, Scripts and Tools tabs.** A match opens its item, script or Tool, and Replace works there too. Replace skips a Tool name another Tool uses, and the notice says why. Simple mode leaves out item scripts.
    - **The entity Avatar dropdown now shows in Simple mode.** You can assign an Avatar you upload in the Media tab without switching to Advanced mode.
    - **The World Editor marks Others openings that can never draw with a Never Draws badge and no draw chance.** This covers the Custom Persona and Persona-Only entities. Other rows' chances, the Openings checkbox and its hint no longer count them. The entity's Openings tab says only Self openings draw.
    - **The 🔗 marker on a World Editor row now reads Link pending save until you save the world.** Before, only the footer button showed it, and the row always read Linked.
  - **Avatars:**
    - **An Avatar's Generated thumbnail now has a white background.** Before, the background was see-through. A thumbnail generated earlier keeps its old look.
    - **An Avatar's Generated thumbnail now shows a close-up of the head.** Tall ears and hats no longer pull the view back to the waist. A thumbnail generated earlier keeps its old view.
    - **Skin color now looks the same on Body and Face.** Body no longer comes out paler than Face for the same skin color, on models with dark areas in the Body texture.
    - **Avatar color pickers now open on the color the model shows.** Before, some models opened the picker on a brighter color, and touching it changed their look.
    - **Avatar color pickers now keep the model's shadow colors on skin and clothing.** Before, any picked color flattened those shadows. Colors you already saved now show them too.
  - **Test Bench:**
    - **Testing As now picks a persona instead of a trait.** It starts on the persona a new game would, and it replaces the Persona pick on the Opening tab. Picking a persona moves **at** to its start until you pick a location yourself.
    - **The tabs now have icons and a sliding highlight.** When the panel is narrow, they fold down to the selected tab's label, then to icons.
    - **Closing the World Editor while the Test Bench is still checking a large world no longer freezes Formamorph.** The check stops when the editor closes.
    - **The Test Bench Opening tab no longer shows the "at" location pick.** Opening starts at its own Starting Location pick, so the unused pick is gone.
  - **Community Creations:**
    - **Mascot cards in Community Creations now use tall art beside the text, like Avatars and entities.** The listing details show the tall art too.
    - **Avatars with added license restrictions can't be published.** A model that limits sexual, violent, political, hateful, credited or commercial use is refused, and the Model Library lists each reason.
    - **Prompt presets and Mascots downloaded from formamorph.ai now import into the app.** A preset saves as a `.preset.json` share file, and a Mascot saves as its card image.
    - **A failed publish or a too-short password now shows the reason the server gives.** Before, both showed a generic "Failed" line. Several reasons show together on one line.
  - **Library:**
    - **Dragging a tile onto another tile now gives the new Group its own name.** A drop names it *New Group*, then *New Group 2*, and so on. Rename also refuses a name another Group has, and a red line says why.
    - **Importing an entity card keeps each opening set to Self.** Before, every Self opening came back as an Others opening.
    - **World tiles on the Main Menu now appear faster each time it opens.** The bundled worlds load only when one is new or has changed.
    - **A failed world, dictionary, entity, save or player avatar import now names the file and says why.** With several failed files the count stays, and **View Details** lists each one. Declining a duplicate avatar is no longer a failure.
  - **Desktop App:**
    - **The update dialog no longer says "You're up to date" while an update downloads.** It names the version, keeps the new-version notes marker, and offers Close instead of Check for updates.
    - **On a Mac, Download now returns the version number to Update Available once the .dmg opens in your browser.** The update dialog says the download opened in your browser, with no stuck progress bar.
  - **Formaquestion's replies no longer stop short or come back empty after your mascot changes her face.** Some models, such as the default cloud model, started thinking again after the face change and ran out of room for the reply. AI Context still lists the face change, struck through, since the model no longer sees it.
  - **Help text across Formamorph now says what each control does, in plain words.** The rewrite covers Settings, the World Editor, the game screen, Community, Formaquestion and the help topics. Scene Images points at the turn's More menu, Face Fix lists SD2, and confirm buttons name their action.
- **🛠️ Developer tooling**
  - **CI tests run through the logged runner, and every timeout rerun leaves a record.** A timeout beside an unhandled error stays red, and pinned commits live in one list that CI fetches.
  - **The third-party notices file now lists what every build ships, and a build fails when it is out of date.** `npm run gen-notices` rewrites the package list. The account site ships the file and links it from its footer.
  - **The affected-test gate now runs a path trigger's tests when a matching file is deleted or renamed away.** Six files that tests read by path also gained triggers: the llama-server asset list, three avatars, the site config and the notices map.

</details>

---

<details>
<summary><strong>✅ 3.5.2 — Released 2026-10-29</strong> — The built-in engine on Linux — a world library that keeps your worlds when one can't be read (click to expand)</summary>

### Minor Changes

#### 🔧 Fixed

- **👤 User-facing**
  - **The built-in engine starts and finds your graphics card in the Linux desktop app.** Before, it failed with error 127 because its libraries were missing from the download.
  - **The world library no longer goes empty when the browser can't read one world.** Your other worlds show, and a launch never replaces an edited default world it can't read.

</details>

---

<details>
<summary><strong>✅ 3.5.1 — Released 2026-10-28</strong> — Mascots in Community Creations — Supporter Mascots for Patreon Supporters — Publish updates your linked listing — feedback statuses that show Pending Release (click to expand)</summary>

### Minor Changes

#### ➕ Added

- **👤 User-facing**
  - **Mascots:**
    - **Publish a custom Mascot from the Mascot tab to share it in Community Creations.** The thumbnail shows the Initial Look with any expression you pick, or an image you upload. A Mascot over 10 MB is refused with its size.
    - **Community Creations has a Mascots section, and you can download a Mascot as your own.** A download becomes a custom Mascot that you can select, edit, duplicate and export. Downloading again replaces the copy, and the card shows Update Available after a new version.
    - **The Mascot tab lists Supporter Mascots, which Patreon Supporters install and select in one step.** Others see a locked entry that opens its Community Creations listing. A Supporter Mascot is read-only, and Morphie returns when the pledge ends.
  - **The Publish dialog selects the listing your copy is linked to, so publishing again updates it.** This works only when the listing is yours. Select Publish as new to make a separate listing.
  - **Feedback bugs and suggestions show Pending Release when the change is done but not yet in an update.** Bugs can also be marked Duplicate. Resolved now reads Fixed, Done reads Added, and Need Info reads Needs Info.

#### 🔧 Fixed

- **👤 User-facing**
  - **Saving a world works again after the browser closes its storage connection.** Before, every save failed with "The database connection is closing" until you reloaded the page.

</details>

---

<details>
<summary><strong>✅ 3.5.0 — Released 2026-10-27</strong> — Bigger bundled worlds with art for every location and entity — Avatars for every entity — the World Editor's Media tab — the bundled llama-server engine with vision models — community questions and listing review — scripts that edit choices and read the clock (click to expand)</summary>

### Major Changes

#### ➕ Added

- **👤 User-facing**
  - **The seven bundled worlds are about twice as big, and every location and entity has art.** They also show newer features: World Tools, Relationship labels, Time of Day gates, Image Visibility rules and Map Backgrounds.

### Minor Changes

#### ➕ Added

- **👤 User-facing**
  - **Scripts:**
    - **Scripts can now read the hour and minute of the story clock, with `clock.hour` and `clock.minute`.** `clock.previous` has both for the start of the turn. They match the clock in the panel, and trait gates change daypart on the same minute. Hover cards and the Variable menu list them.
    - **Scripts can now read the player's action and the turn number, with `turn.action` and `turn.number`.** The number matches each memory's turn, and undo and re-roll rewind it. Between turns, the action is empty. Test Code reads a sample action.
    - **Scripts can now hide or show a stat during play, with `hidden`.** The stat leaves or joins the panel with this turn's changes. Undo reverses the change. Hover cards and the Variable menu list it.
    - **Scripts can now read a location's parent, children and exits, with `location.parent`, `.children` and `.exits`.** Each exit has the place's name and travel hint, from the same list the AI picks a move from. Hover cards and the Variable menu list them.
    - **Scripts can now switch dictionary entries on or off during play, with `enabled` and `constant`.** A Before the AI write reaches this turn's narration, and undo reverses it. `entries` lists disabled entries too. The Test Bench doesn't report a disabled entry that a script switches on.
    - **Scripts can now switch a whole dictionary on or off during play, with `enabled`.** A dictionary you ship off is listed as off, so a script can switch it on later. Undo reverses the change. Picked library dictionaries work too.
    - **Scripts can now read a stat's active band text, with `descriptor` and `previous.descriptor`.** The second reads the band at the turn start. It matches the band the AI reads, chips filled in, and reads empty when no band applies. Hover cards and the Variable menu list it.
    - **After the AI scripts can now read the turn's page and read or change its choices, with `turn.narration` and `turn.choices`.** The page includes During AI Output rewrites. Assign a choices list, or use `push`, `splice` or an index; each script reads the edits of the scripts before it. Earlier timings read both empty.
    - **In a world whose After the AI scripts use `turn`, choices show once those scripts finish.** The scripted list shows once and never changes after it appears. Other worlds show choices as soon as the narration settles.
    - **Re-generate Choices now runs a world's After the AI scripts again, so a choice a script removed stays removed.** Only their choice edits apply. A `player` call shows nothing on that run, and the new list shows once the scripts finish.
    - **The script editor now underlines a write to `clock`, `location` or `notes`, which a run ignores.** It also underlines a `push`, `splice` or other in-place edit of `turn.choices` outside After the AI. `location.move` and `clock.advance` stay valid.
  - **Entity Avatars:**
    - **A world holds several Avatars in its Media tab, and each world entity picks one in its Avatar dropdown.** Upload or copy one from your library, then rename, replace, download or delete it. A delete names the entities that use it.
    - **Mark one library Avatar as your default from its tile menu, and User's Default shows it.** The tile gets a **Default** badge. With no default, User's Default shows the bundled Avatar.
    - **Library entities pick an Avatar from your Avatar library, and a library persona shows it while you play.** Adding one to a world copies its Avatar into the world once. Deleting a library Avatar names the library entities that use it, and they show no Avatar.
    - **Enter World shows the avatar step when the persona you pick has an Avatar.** The button switches between **Continue to Avatar** and **Start Game** as you change persona. You pick a library Avatar only under User's Default, starting on your default.
    - **In play, one entity view shows each entity's Avatar, 3D model or image, and replaces the separate Avatar tab.** It shows the Avatar first, then the model, then the image, unless you pick another with **Display by Default**. Select an entity to see it. On mobile, the **View** tab holds it.
    - **Exported character cards and published entities carry the entity's Avatar, and importing one adds it to your Avatar library.** Importing the same Avatar twice keeps one copy. Publish counts the Avatar toward the 25 MB entity limit before upload.
    - **The World Editor's Import Entity adds a card's Avatar to your library only when you confirm the import.** Cancel the import, and your Avatar library stays as it was.
    - **A library entity's Avatar dropdown shows Missing Avatar when its Avatar isn't on this device, as the link review does.** Pick another option to replace it.
    - **Each Avatar in the World Overview has a Preview button that shows it in 3D, with Export.** Export saves the file under the Avatar's name. History names the Avatar you add, rename or delete.
  - **Media Tab:**
    - **The World Editor's new Media tab shows every image, sound, 3D Model and Avatar in the world, with sizes.** Cards sit in sections that follow your groups and locations, and an entity's images stack into one card. Entity and Avatar cards are tall; other cards are wide. Select a card to preview, download or go to it.
    - **The Media tab header shows Publish Size and lets you group, sort and filter the gallery.** Group by type, show the largest files first, or filter to linked, embedded, rule-bearing or over-budget images. An over-limit world's warning now opens this tab.
    - **The Media tab's panel replaces or removes a sound, 3D Model, background, thumbnail or cover image.** A replaced file keeps its slot, and each change undoes in one step.
    - **Optimize Images moves into the World Editor's Media tab header in both modes, and now shrinks dictionary cover images.** The app bar no longer has the button. Sizes and the meter update when a run ends.
    - **An entity's or location's image opens one Media tab panel with its gallery, and the framed image's actions sit below.** Reorder, generate, replace, download or remove images there. Each image also gets its Visibility rule editor, and an entity's links to its Avatar.
    - **The Media tab's No Images filter lists entities, locations, the thumbnail and the Map Background with no image.** Select a blank card to add its first image. Dictionaries without a cover image stay out.
    - **Trait requirements and image Visibility rules can check the time of day, such as evening or night.** Pick **Time of Day**, then turn on the dayparts. The game checks once per turn, after the turn's time passes.
    - **In the World Editor, a location's background is now a gallery, and each image can take a Visibility rule.** In play the backdrop shows the first visible image. A condition with no owner reads your persona. Older worlds load with their background first.
    - **The Locations canvas can show a Map Background image, and the in-game Map draws it behind the locations.** Right-click the canvas to set it, then drag, resize and fade it under Adjust Background. In the Media tab, add more map images with Visibility rules so the map changes in play.
  - **Local Model:**
    - **Unified KV Cache is on by default, so parallel requests share one context.** Turn it off in **Advanced** to give every request the full Context Size.
    - **K Cache Type, V Cache Type and KV Cache in RAM give you more control over the context's memory.** Q8_0 or Q4_0 shrink the context. KV Cache in RAM moves it out of VRAM, but replies get much slower. Find them in **Advanced**.
    - **Local vision models see the images in your story when their projector sits beside the model.** Recommended vision models download theirs with them and show a **Vision** badge. A text-only model still drops images.
    - **Context Overflow chooses what happens when a story is longer than Context Size.** Truncate Middle keeps the system prompt and your first message. Rolling Window keeps the system prompt and drops the oldest messages. Stop at Limit shows an error. Find it in **Advanced**.
    - **World Tools work on the desktop engine, and the model reads each Tool's result before it answers.** Context Overflow keeps the current Tool round whole and drops an older round only as a unit.
  - **Feedback Questions:**
    - **Feedback has a Questions tab, where you ask the community, reply and vote on questions you share.** It opens on everyone's unanswered questions, most voted first. **Ask a Question** opens the form.
    - **While you type a question's title, the Feedback dialog lists Similar Questions.** Select one to read it, vote and reply in the dialog. **Back** returns to your draft.
    - **The asker can mark one reply as a question's answer, and the thread pins it under the question.** The reply keeps an **Accepted** mark in place. Clearing it reopens the question.
    - **Each Formaquestion answer has an Ask the Community button, which opens a new question titled with what you asked.** If you have an unsent draft, the dialog asks before it replaces it.
  - **Listing Review:**
    - **Your listings show a Pending Review or Resubmitted badge while they wait for review.** After you publish, a message says when your listing went to review. The badges show on the card, the details window and your profile's creations.
    - **A live listing with an update waiting for review shows Update Pending, and you can compare or discard the update.** A changelog entry you add to a live listing shows as Pending until it is approved.
  - **Feedback Links:**
    - **Every feedback thread shows its number, and #23 or a pasted thread address in a post shows as a chip.** The chip shows the thread's type, title and status, and opens it in the app or on formamorph.ai. A thread you can't read shows as **Unavailable thread**. Text in code stays plain.
    - **A listing address in a feedback post now shows as a chip with its image, title and kind.** Select it to open the listing. A hidden or deleted listing shows as **Unavailable listing**.
    - **Typing @username in a feedback post shows the player as a chip that opens their profile.** On suggestions and questions it also badges them. Type `_` for a space in a name. A name with no account shows as **Unknown user**. A post over your mention limit is refused.
    - **Typing @ or # in a feedback post suggests players or threads to link.** Players in the thread come first. Pick one with the arrow keys and Enter, or select it. Text in code gets no suggestions.
  - **Request Status Strip:**
    - **The request status strip shows a small animated icon for each request, such as a compass for Plan.** The icon holds still when your system's reduced-motion setting is on.
    - **The request status strip shows a quill for Narration, a forking path for Choices, and masks for Cast and Motivation.** Between turns, memory and diary passes show a book. The Thinking header shows a thought cloud in place of its pulsing dot.
    - **The request status strip shows how long the turn has run, after 3 seconds.** The timer counts the whole turn, not each request. Background passes show no timer.
  - **Placeholders:**
    - **An entity's Pronouns field now takes placeholder chips.** Type `{` or drag a chip in. The AI and play-time scripts read the pronouns the entity's own placeholders resolve to.
    - **A connection's Travel Hints now take placeholder chips in the World Editor.** Linked hints share one roll both ways. Unlink them, and each direction rolls on its own. The editor's map shows the values in braces.
    - **An entity's Relationship labels now take placeholder chips.** Type `{` or drag a chip in. Each label resolves with the entity's own placeholders, even when its line prints on the persona's block.
  - **Usernames:**
    - **New usernames are 3–20 letters, numbers, spaces, `_` or `-` on the game's Register dialog and website's Create Account page.** Both show the rule under the field, trim the ends and join double spaces. A space and `_` count as the same character, so "That username is taken" shows for "Jake_James" when "Jake James" exists.
    - **An account whose username breaks the rule chooses a new name in a rename dialog after login.** The field suggests a free name. Select Later to keep playing; likes, comments and publishing stay locked until you rename.
    - **The website asks an account with a rule-breaking username to choose a new name.** Sign-in and any refused action open the **Choose a New Username** page. Select Later to leave it; account actions stay locked until you rename.
  - **Website Feedback:**
    - **The Suggestions and Questions boards are now readable on formamorph.ai/feedback.** No account is needed to read. Sign in to vote or reply. Each thread has its own link.
    - **Signed-in visitors can vote, reply and edit their own posts on formamorph.ai/feedback.** A failed vote, reply or delete shows its message under the control.
    - **File suggestions and questions from the website.** Press New on the feedback board, fill in the form, and land on your new thread. Similar questions show as you type, and bug reports point to the app.
  - **The Requires picker in a large world opens on Traits, Any Trait in a Group and Stats.** Each list splits by owner and shows a count of targets you can still add. Search still finds every target.
  - **The World Editor's Downscale now turns every PNG, BMP and lossless WebP image into a smaller lossy WebP.** It works at any size. The size budgets changed too: thumbnail 200 KB, entity 1280 px and 250 KB, background 900 KB, map 1.5 MB.
- **🛠️ Developer tooling**
  - **Typing `/turn test` in the action box plays a real turn on canned replies, with no model.** Its two-sentence narration keeps the choices in view. The turn lands in the story, so Rewind removes it. Add a profile such as `slow` to change the pace.
  - **Web, Android and desktop builds ship the bundled worlds downscaled, re-encoded from the lossless files in the repo.** Set `FORMAMORPH_LOSSLESS_WORLDS=1` to ship the lossless files instead. `npm run fingerprints` records both forms, so the publish check knows each one.
  - **`node scripts/affectedTests.mjs <base> --project node` runs only the node share of the affected tests.** It passes when no node test is related. The ticket review gates use it to catch guard-test failures before prepare.
- **⚙️ Backend**
  - **Llama Server Engine:**
    - **The desktop build bundles a pinned llama-server.** One llama.cpp release tag names the version, and a fetch step downloads its Windows, macOS and Linux builds.
    - **The desktop engine now runs models through the bundled llama-server instead of node-llama-cpp.** Every engine setting maps to a server flag. A failed GPU load retries once on the CPU, and the server exits with the app, even on a crash.
    - **The engine's proxy shapes each chat request the way node-llama-cpp read it.** It merges system messages at the top, sends the last message as a user turn, drops images a text-only model can't see, and passes the model's thoughts in a separate reasoning field.
    - **The VRAM viewer reads the engine's share from llama-server's own load log.** The share sums the model, context and compute buffers on the GPU. The device line shows the free VRAM llama-server saw at load.
  - **The app runs on React 19.** React, React DOM and their types move to 19.3, with next-themes 0.4.6 and react-resizable-panels 2.1.9. The code editor keeps newer keystrokes when a render lags, and surface requests reach dialogs that mount late.

#### ➖ Removed

- **👤 User-facing**
  - **Entity Avatars:**
    - **The 3D Player Avatar checkbox and the Custom Player Avatar uploader leave the World Overview.** An older world that had the checkbox on still shows the same Avatar. Its old Avatar now sits in the world's Avatars.
    - **The Enter World avatar step no longer has a Delete button.** Delete an Avatar from its tile menu on the library's **Avatars** tab, which names the saves and entities that use it.
- **⚙️ Backend**
  - **The desktop build no longer ships node-llama-cpp.** Its dependency, its prebuilt packages and its packaging rules are gone, and the Windows payload is 4 MB smaller.

#### 🔧 Fixed

- **👤 User-facing**
  - **World Editor:**
    - **The code editor's Variable menu lists groups first, then fields, then verbs.** Timing groups such as Narration and Player now sit right after This Stat or This Trait.
    - **Editing a stat's or trait's script on the Scripts tab no longer slows down per keystroke and crashes the editor.** Each edit nested the script's stat and owner inside the script, and the next edit nested that again. A long edit ran the browser out of memory.
    - **Test Code on a linked stat now routes writes through `owner.stats` to the stat itself, as play does.** The stat panel and the Scripts tab now give one report for one script. A Blueprint trait's script cards and Find All Uses now list the entities that link it.
    - **One drag of a World Editor slider or color picker now undoes in one step.** A drag that started while another field had focus used to split into many undo steps.
    - **The Test Bench's AI Context tab now reads each entity's text with that entity's own traits and placeholders.** Descriptions, pronouns and relationship labels show what play shows, and Character Name shows the entity's name. A location's pins still win, as in play.
    - **The Test Bench now accepts an entity whose images cover every pick of a required group.** A group with a minimum and maximum of one always has one pick, so one image always shows. Rows that pair picks of two such groups count too.
  - **In Game:**
    - **Indented lists and paragraphs in narration and model thoughts now show as text, not as code blocks.** A model that indented its outline by four spaces got a code box. Fenced code still shows as code.
    - **Choices now stream word by word at the end of a turn in long stories, instead of appearing at once.** Long stories re-read the whole history on each narration sentence and choice word, which froze the screen. A row that still shows late keeps its pace.
    - **The turn's action row now slides open after the narration finishes, and the choices stream in after it.** Before, the row appeared mid-stream and pushed the choices down, and numbered choices showed all at once. **Continue the Story** now comes last.
    - **The request status strip floats over the bottom of the narration, so the Pager and the action box stay still.** It works the same in Pages and Chat. A fade keeps the label readable over the text.
  - **Desktop App:**
    - **Turning off Flash Attention in the Local Model panel now turns it off when the model loads.** A box you unchecked before stays unchecked. A quantized V Cache Type needs Flash Attention on.
    - **The bundled model's out-of-VRAM error names your Context Size and Parallel Requests settings.** It said "sequences" before and gave no next step. Now it tells you which setting to lower.
    - **The desktop app now connects to ComfyUI without the `--enable-cors-header` flag.** Before, ComfyUI refused the app unless you added it. In the browser, **How to Set Up** now shows the flag with the app's address, so other websites can't send ComfyUI work.
  - **World Tools:**
    - **A world Tool on the narration or choices prompt no longer puts the model's planning into the story or choices.** Gemma models sometimes write a thought block first when a Tool is offered. It now shows as reasoning, and a thought that runs out of room retries without Tools.
    - **A world Tool offered to the stat pass now gets called.** The stat reply's strict format blocked every call. The Tool round now runs first, and the reply still follows the format.
  - **Settings:**
    - **Unchecking Native Reasoning under Settings → Output now turns reasoning off on every prompt.** Before, only prompts set to Global followed it, so planning prompts kept reasoning at Low. Each prompt keeps its own setting for when you check it again.
    - **Settings copy reads one way on every tab, and four labels drop their asides.** Context Window, Portrait Size, Landscape Size and Workflow now name the field, and the unit or format moves into the line beside it. Section hints and notes follow the same shape as row descriptions.
  - **The Hidden list in Community Creations now scrolls, so you can unhide one world from a long list.** With many hidden worlds, the list grew past the screen and you couldn't reach most of them.
  - **In the Feedback dialog, a list that fails to load says so and offers Try Again.** It no longer shows the message for an empty list.
- **🛠️ Developer tooling**
  - **`tool-spill-probe.cli.ts` replays captured world requests with a Tool offered or withheld.** It counts reasoning spills, Tool calls and usable replies per arm. On the cloud model, stat-pass calls went from 0 of 20 to 20 of 20.
  - **`npm test` passes on a busy machine and lists slow tests with how much load slowed each.** Timeouts now catch only hangs. Delay checks run on a fake clock, and speed checks compare sizes instead of timing a budget. A file that only timed out reruns alone once.

</details>

---

<details>
<summary><strong>✅ 3.4.0 — Released 2026-10-22</strong> — Entities that follow you, move between locations and stand at random starts — entity relationships the AI reads — scripts that read locations, memories and dictionaries — NovelAI character prompts — the You pill (click to expand)</summary>

### Major Changes

#### ➕ Added

- **👤 User-facing**
  - **Entity Presence:**
    - **An entity can stand at one random location from its list in each new game.** Set **One, at Random** under **Entities Here** on a location's **Presence** tab. Saves keep where it stands.
    - **The AI can know of an entity anywhere inside the locations you pick, without placing it there.** Set it under **Known Here** on a location's **Presence** tab. **Nearby Through Connections** lets entities one Connection away reach the AI as nearby.
    - **An entity set to Can Follow the Player comes with you when you invite it, and keeps following.** It travels with you on every move, Map travel too, until it stays behind. Each such entity adds one short AI request per turn. **Entity Movement** turns the requests off.
    - **An entity set to Moves Between Its Locations walks between them, one Connection at a time.** The AI moves it when the story sends it to one of its locations. It comes along with you only into its own locations, and it never keeps following.
    - **Pick an entity on the full-screen Locations Canvas to place it and set where the AI knows of it.** Click a location to add or remove it. In **Known In** mode, a pick covers every location inside it. The card also sets **Presence** and **Movement**, and warns when a moving entity can't reach one of its locations.
    - **The Entities tab marks who follows you, and the Map shows where the entities you've met are now.** A footprints icon marks each follower. Each Map location shows a count of the met entities there, and its tip names them. Entities you haven't met never show.
    - **Scripts can now move any entity, make it follow the player, or send it away.** Call `entities.<Entity>.move()`, `.follow()` or `.unfollow()`. The writes apply when the turn ends, after the AI's answers, and a moved **Free** entity keeps its position.
    - **One member of an entity listed in several places can follow you, and so can entities added in play.** The original stays at every listed location. One member follows at a time; once it stays behind, another can come.
    - **In the bundled worlds, the AI now knows who is one Connection away from you.** Every location that a Connection leaves turns on **Nearby Through Connections**.
  - **Entity Relationships:**
    - **Entities can list their relationships in the World Editor, and the AI reads each one as a sentence.** On an entity's **Profile** tab, pick another entity and type its role, such as mother. The AI reads "Kate is Tera's mother" once per prompt. When two entities list each other, the AI reads one: the persona's if either is.
    - **Absent relatives of anyone in the scene join Entities Known Here, so the AI knows who they are.** When Tera is present, Entities Known Here lists her mother Kate with her summary. The AI doesn't put Kate in the scene.
    - **Relationships can target Persona, and the AI knows the played persona's relationships in every scene.** Pick **Persona** in the list, and "Kate is Rowan's mother" uses the name of the persona the player picks. A persona the player doesn't pick sends none of its relationships.

### Minor Changes

#### ➕ Added

- **👤 User-facing**
  - **Scripts:**
    - **Scripts can now read every location and who stands at each one.** `locations.<Location>.present` lists the entities there, the persona first. `location` has the same fields. Each entity reads its `location`, `following`, `description`, `summary` and `aliases`.
    - **Scripts can now read the story's memories as the Memory panel lists them, with `memories`.** Each memory has its turn, story time, daypart, text and pins. `memory.add` and `memory.pin` are now `memories.add` and `memories.pin`, and worlds are rewritten when they load.
    - **Scripts can now pin, forget, edit or remove a memory, as the Memory Manager does.** Call `memories[0].forget()` or another verb on an entry. The change lands when the turn ends and shows in the Memory Manager. A pin or forget on a Custom memory is ignored and listed.
    - **Scripts now add a diary line through the entity, with `entities.Mira.diary(line)`.** A world that calls `diary("Mira", line)` is rewritten to the new form when it loads. The Variable menu inserts a one-item call, such as `discover`, directly.
    - **Scripts can now read a dictionary's entries by name, with each entry's Trigger Keywords and Value.** Use `dictionaries.Lore.entries["Iron Crown"].keys` or `.value`. A disabled entry isn't listed. Hover cards and the Variable menu show them.
    - **Your own Tools' scripts now read the world as a Script does, with the same names and no writes.** Use `entities`, `locations`, `memories`, `stats` and the other Script names. `world` and `scene` are gone. Scripts and Tools also read the player's notes as `notes`. Try It lists each write a Tool ignores.
    - **Formamorph now rewrites your own Tools' scripts that read `world` or `scene` to the new names when it loads them.** It rewrites only where the result stays the same. The editor marks every other old read and names what to use instead. It rewrites imported Tool packs too.
    - **Script hover cards now explain one memory or one entity in a list, as in `memories[0].text`.** Cards also work in `find` and `filter` callbacks and `for` loops. The Variable menu lists a memory's fields and a `present` entity's fields.
    - **The Variable menu now lists each group's fields first and its calls last.** Entities, memories, **Clock**, **Location** and placeholders keep each set in its old order, so `move` or `pin` sits at the bottom.
    - **The Variable menu now shows each row's type, and marks the rows that scripts can only read.** A lock marks a read-only row. A call shows its form, such as `(line) => void`. The menu is wider.
    - **The Scripts Guide and the Tools guide now document the new script names and how old Tool scripts move.** Read the locations, memories and dictionary entries sections. Help answers from the new text.
  - **NovelAI Character Prompts:**
    - **On NovelAI V4 and later, a `|` in an image prompt now starts a separate character prompt.** The first part describes the whole image. Other providers read a ` | ` with spaces as a comma, and NovelAI V3 keeps its own Prompt Mixing.
    - **Scene images on NovelAI V4 and later now send each entity as its own prompt, so their looks don't mix.** The scene tag line under the image shows each entity's part after a `|`. Edit one part to change only that entity.
  - **You Pill:**
    - **Your persona now carries a You pill after its name in the side panel, the Traits tab and Enter World.** It replaces the "(You)" text and the colored "You" word, including in the Stats panel picker.
    - **A requirement on your persona's traits now reads your persona's name with the You pill.** In the World Editor, the owner list and the condition read **Persona** instead of **You**. Worlds and saves don't change.
  - **Library:**
    - **A new tile in your library now pulses once, the first time it is on screen.** It shows a world you just downloaded or made. Tiles you already had don't pulse after the update.
    - **A downloaded world's library tile now shows its image optimizing, and the world opens once that finishes.** You can't delete it until then either. The world's card in Community Creations shows the same bar.
  - **The Stats tab in the game's side panel now lays out stats the way the Traits tab lays out traits.** Each owner's stats sit in a card that folds. Groups show as headings, with ungrouped stats first.
  - **The Player Name chip is now called Persona Name in the World Editor and the wiki.** Type `{{user}}` or search "player name" to find it. It still reads "you" or "the player" with no persona.
  - **A world persona's Locations are now where you can start as it, and its Starting Location dropdown is gone.** Enter World lists each of them beside the world's starting locations. It picks the first that is a starting location, else the first listed. A world that named a start loads without it.
  - **Image presets can now keep weights and NovelAI syntax in your entity and location tags.** Turn off **Clean Up Tags** in the image preset. Scene images and AI-generated tags then keep `{tag}`, `1.5::tag ::` and `source#hug` as written.
- **🛠️ Developer tooling**
  - **A new probe measures the entity location request against the player's location request on the Emberwatch cast.** It reports reply accuracy, false and missed moves, and how long the fan-out adds to the stage.
  - **The relationship probe measures whether narration uses an absent relative without placing them in the scene.** It runs an A/B, relationship off vs on, on the shipped prompts.

#### ➖ Removed

- **👤 User-facing**
  - **Stats no longer cap the AI's change at 20 per turn.** A big reward or loss moves a wide stat, such as gold, in full. Each stat still stays inside its own minimum and maximum.

#### 🔧 Fixed

- **👤 User-facing**
  - **In Game:**
    - **The token-limit error now names the prompt that failed.** Error Details show it on a Prompt line. For a prompt with a Max Output setting, they also tell you to raise it.
    - **The status bar now names the request a turn is still waiting on.** After choices land, it shows the memory or diary pass that is still running.
    - **In the Chat layout, you can pick a choice as soon as choices land.** The pick fills your action. You can send it when the turn finishes.
    - **Narration now bolds only loud words, and thinking models spend less of each turn's thinking on formatting.** The Markdown Guidance chip now has one form. Prompts that used Definitions keep working.
    - **A stat now opens at its authored value everywhere, and an authored zero stays zero.** Play, the Test Bench, Test Code, the trait picker, code cards, new Link Base Values and older saves agree. No change shows on turn one. A value outside the range opens at the nearest edge.
    - **The Stats panel picker now lists an absent entity only once the story has named it.** Absent entities you haven't met no longer show as Unknown.
  - **Settings:**
    - **On NanoGPT, Native Reasoning now knows which models think and which strengths they take.** Short prompts such as Choices give a thinking model room and no longer fail with "The model reached its token limit before it wrote an answer."
    - **Summaries and Diary now ship with Native Reasoning off, so turns finish sooner on a thinking model.** Prompts you already set keep your setting.
    - **The Default preset's narration prompt is shorter and states each rule once.** It no longer repeats the ban on option menus at the end, or asks for concise prose next to the length setting.
    - **The default prompts now call their entity sections Entities and tell the AI what each section holds.** A Known Here entity reads as elsewhere right now. People in the scene may speak of it.
  - **Scripts:**
    - **A script asks the player for typed text with `player.input`, renamed from `player.askText`.** Worlds and Tools that call the old name load with the new one.
    - **A trait you toggle keeps the memory, pinned memory and diary lines its When a Trait Switches script writes.** They land on the latest turn, and a rewind past that turn removes them.
    - **Script and Tool script hover cards now read in one voice.** Card lines open with their subject, the Variable menu's **Owner** line matches its card, and each memory and entity field is one sentence.
  - **World Editor:**
    - **The Test Bench's Openings preview now names the persona you pick, or says no persona under None.** Code cards mark an entity you can play as **Persona: Playable**. The author-note ⓘ line in Settings says "your persona".
    - **Test Code and the Test Bench now check a Script against the same turn-one world as play.** They read `clock` by timing and a switched-off stat as off. Test Code's `entities` holds a new game's cast, without persona-only entities. An unknown `diary` name warns. A trait Script whose entity is gone reads `self` as not held.
  - **Library:**
    - **A new item in your library now lands after your last tile, not in a gap between your tiles.** It goes right of the last tile on the bottom row, or starts a new row when that row is full. Every tile you placed stays where it was.
    - **A downloaded world now shows in your library even when you close Community Creations before the download finishes.** You no longer have to reopen Community Creations to see it.
  - **Error Details and bug reports now show a server's HTML error page as one line: its title and Ray ID.** A report from **Report Bug** keeps its details in a code block, so markup in them shows as written.
  - **Close buttons on dialogs and panels are now easier to tap on mobile.** A dialog's close button takes a 44-pixel tap area, and every close icon is a little larger. Nothing else moves.
  - **Full-screen fields, panels, the Locations map and the Guide now exit from one button in the top-right corner.** The button sits in the same place as a dialog's close button and has the same 44-pixel tap area.

</details>

---

<details>
<summary><strong>✅ 3.3.3 — Released 2026-10-18</strong> — Native Reasoning and Tools that follow the loaded model — Edit Stats for entity and persona stats — saves that survive an unreadable record — Blueprint stat gates in the Test Bench (click to expand)</summary>

### Minor Changes

#### 🔧 Fixed

- **👤 User-facing**
  - **In Game:**
    - **Edit Stats in the Stats panel now edits every visible stat, entity and persona stats included.** It now works in a world whose only visible stats belong to entities. Your edit doesn't count as the turn's change.
    - **Autosave and the save list no longer crash on a save the browser can't read.** The unreadable save stays stored but doesn't show, and your other saves load and autosave as usual.
  - **The Test Bench no longer flags a Blueprint trait whose requirement reads a Blueprint stat its entities hold.** It checks each entity that links the trait, and names one that lacks the stat.
  - **Native Reasoning and Tools now match the model LM Studio or llama.cpp has loaded when you use `default`.** Switching back to a model reuses its answer with no request. Both rows get Recheck and name the model they describe.
- **⚙️ Backend**
  - **The built-in engine updates to node-llama-cpp 3.22.2 with llama.cpp v0.7.0.** The update brings two llama.cpp releases of Vulkan fixes, including a fix for device start-up.

</details>

---

<details>
<summary><strong>✅ 3.3.2 — Released 2026-10-18</strong> — World Tools that run scripts and change the game — scripts that move the location, advance the clock and write memories — code templates for every timing — timed suspensions — a llama.cpp Reasoning Budget fix (click to expand)</summary>

### Minor Changes

#### ➕ Added

- **👤 User-facing**
  - **World Tools:**
    - **Worlds can now hold Tools, which every playthrough of the world offers to the AI.** Add them in the World Editor's new Tools tab, in Advanced mode. A World Tool replaces a same-name Tool in its world. The Tool status line now names the Tools the AI calls.
    - **Scripts can now move the location, advance the story clock and discover a new entity.** Call `location.move`, `clock.advance` or `discover` from any script. Each write replaces the AI's answer for that turn and drops with a regenerate. Test Code lists them.
    - **Scripts can now add a memory line, a pinned memory or a diary line for the turn.** Call `memory.add`, `memory.pin` or `diary`. Lines join the AI's summary and diary, a pin is sent with every request, and a regenerate drops all three.
    - **A World Tool's script can run when the AI calls it, or after the AI, and change the game.** An On Call Tool returns its script's value. An After the AI Tool sends its Reply, and its script runs with the After the AI scripts. A regenerate drops the changes.
    - **A During AI Output World Tool rewrites every narration sentence after the AI calls it.** Called Tools run in Tools-tab order, before the world's output scripts. The rewrite is what the screen, the save and read-aloud get.
    - **You can test a World Tool in the editor, and renames and Find All Uses cover its script.** Try It lists the reply and each staged write, and applies none. Renaming a location also updates its `location.move` calls. Test Code warns on a diary name the world lacks.
    - **A stat re-roll keeps the changes a World Tool made during the turn.** An After the AI Tool runs again with the AI's call. An On Call Tool's changes come back as they were, so a random result still matches the story.
    - **A script's clock advance shows in the prompts the turn builds after it.** A Tool the planner, the director or a character pass calls changes the place, time and stats that later passes and the narration read. The turn charges its time, regen and starvation once.
    - **The drone world ships lock_target, a World Tool that marks the enemy the AI locks onto.** For the rest of that reply, the target shows in bold with a reticle. The Tools page and the Scripts Guide explain World Tools.
    - **Try It in the Tool editor becomes a tab when the editor is narrow.** It keeps your values and last result when you switch tabs. It returns to its column when the editor widens.
  - **Code Templates:**
    - **A code template can now run in several timings, and each script box lists the templates for its own timing.** At Game Start, During AI Output and When a Trait Switches no longer show the After the AI set. When you save a template, pick each timing under **Runs**. Older template packs still import.
    - **Seven new code templates fit At Game Start, When a Trait Switches and During AI Output.** They set a random or trait-based starting value, react to a trait switch, and replace, count or bold a word in narration.
    - **A World Tool's Script box has a Templates button that lists starter code for the Tool's timing.** A parameter input picks one of the Tool's Parameters, or its **New** row adds the Parameter the template reads. Save, export and import your own World Tool templates beside your stat templates.
    - **Code templates can now pick an entity's or persona's stats, and an entity stat's trait inputs list its own traits.** In your own templates, `{{s:stat(who)}}` lists the stats of the entity picked in `who`, and `{{s:stat(persona)}}` lists persona stats. Owner traits show first, under **Owner**.
    - **A world script's box now has a Templates button with eight starter templates.** They set the opening location, advance time, pin memories and diary lines, and replace words. Save, export and import your own beside the others. A new location input picks one of the world's locations.
- **🛠️ Developer tooling**
  - **The During AI Output run takes a Narration Stream listener that drops a retracted round's writes.** A sentence run still in progress at the retract leaves no write either. Output triggers build on this seam.

#### 🔧 Fixed

- **👤 User-facing**
  - **World Editor:**
    - **Test Code now reads the clock as play does in every timing but After the AI.** At Game Start, During AI Output and When a Trait Switches read a zero `clock.deltaHours`. Test Code ran them as a one-hour turn, so it could show a change that play never makes.
    - **Test Code now reads an entity's `type` and `pronouns` as authored.** A script that read them in Test Code got empty text. Play read them correctly.
  - **On a llama.cpp server, a prompt's Reasoning Budget slider now sets how long it thinks.** The budget is a percent of Max Output, as on other servers. Before, a model whose template had no strengths was stuck at Model Default's room.

</details>

---

<details>
<summary><strong>✅ 3.3.1 — Released 2026-10-16</strong> — Scripts with five timings on stats, traits and the world — scripts that ask the player questions and rewrite narration — refreshed bundled worlds — Extra Parameters per endpoint — Native Reasoning Thinking Room — a long tail of fixes (click to expand)</summary>

### Major Changes

#### ➕ Added

- **👤 User-facing**
  - **The eight bundled worlds now have new writing and show scripts, trait gates, trait modes, pick limits and weighted openings.** Each world keeps its title, hook and core cast. Each file is stored the way the World Editor saves it. A save of an older bundled world still loads and plays.

### Minor Changes

#### ➕ Added

- **👤 User-facing**
  - **Scripts:**
    - **Stats, traits and the world now hold Scripts: code boxes with a timing, replacing a stat's two code tabs.** Add Script adds a box; its dropdown picks Before the AI, After the AI, During AI Output, At Game Start or When a Trait Switches. A trait's scripts run only while it is active. Old code loads as scripts.
    - **The World Editor's Scripts tab lists every script by timing in run order and edits it in place.** Drag a script within its timing to set the order. Add Script there makes a world script that belongs to no stat or trait. A link jumps to the script's owner.
    - **Selecting a timing on the Scripts tab describes it, and the Scripts help has four tabs.** A timing's panel says when it runs and what it is for. The help tabs are Overview, Timings, Variables and Stat Writes.
    - **A script with the When a Trait Switches timing runs when a trait turns on or off in play.** A trait's own script sees its switches, its switch-off included. A stat or world script runs on every switch and reads `trait`, with `enabled` as the new state. Setup picks and loading a save fire nothing.
    - **A script with the At Game Start timing runs once before a new game's opening.** Its writes shape the opening prompt. Loading a save never runs it, and a regenerated page one on a save skips it.
    - **A During AI Output script rewrites each narration sentence as it completes.** Assign `narration.sentence` or return a string, and read `narration.sent` and `narration.buffered` for the sentences around it. The reveal, read-aloud, save and next request carry the rewrite.
    - **A script can ask the player a question with `player.ask`, `player.confirm` or `player.askText`.** The script waits for the answer with no `await`. Closing the prompt fails that script and drops its writes. `player.tell` and `player.toast` show the player a message. During AI Output refuses every `player` call.
    - **Script prompts show as a line under the narration, in play and in the editor.** Pick a pill, the dropdown or the text field, then OK where shown. Cancel or Escape closes it. A `player.tell` stays with its turn, survives save and load, and never reaches the AI.
    - **A trait you switch during a script prompt keeps your setting, and scripts read a changed persona's cast.** After a persona change, `persona` and `entities` show the new cast; the left persona's traits switch off. A library persona's scripts wait for it to load.
    - **Test Code, the Test Bench and the help's script test run every script timing on stats, traits and the world.** A During AI Output box shows a Sample Sentence's rewrite. Tests show script prompts, and findings name the script. The bench flags unknown stat names and reading delta before the AI. Moving a stat stops when any script reads it.
    - **The help window, Scripts Guide and hover cards now explain each script timing, `narration`, `player` and `trait`.** The Stat Code Guide is now the Scripts Guide, and searching "stat code" finds it. The Variable menu lists each name for its timing. A world script's `self` card reads empty.
    - **The help window writes scripts for every timing, and Insert adds them to the open stat, trait or world.** On a trait's or the world's Scripts tab, every question is a code question, and the code test runs there. Naming a timing also counts. A block's tag, such as `start`, picks the timing.
  - **Image Generation:**
    - **ComfyUI's Model row shows the model a workflow loads itself.** A workflow without `%ckpt%` ignores the Model setting, so the row shows its own model file, grayed out.
    - **ComfyUI's File Name setting sets the folders and name for each saved image.** By default, images go in `formamorph/<world>/`, named for their entity, location or turn. A `/` in the pattern makes a folder. A custom workflow needs `%prefix%` in its save node.
  - **Endpoints:**
    - **Buttons and menu items that send an AI request now show which endpoint gets it.** **Send** and the World Editor's generate buttons show it in their tooltip. **Re-generate Narration**, **Re-generate Stats**, **Re-generate Choices** and **Write Scene Tags** show it as a second line in the More and right-click menus.
    - **Each text endpoint has Extra Parameters: a JSON object added to every request sent to it.** A field the app sets for a request wins. You can't set `model`, `messages`, `stream`, `tools`, `tool_choice`, `response_format`, `n` or `stop`. If the text has an error, requests go out without it.
  - **A setting, Strip Links And Images, sends past narration without markdown links and images.** It's under Settings → Display → Narration in Advanced mode, and on by default. A link becomes its text and an image goes. It covers the last story, memory summaries, diary entries and recall results.
  - **A prompt's Native Reasoning now shows its Thinking Room beside the strength, such as "Low · 1,024 tok".** The readout updates when you change the strength. With Max Output off, it replaces the Reasoning Budget slider and its note.
  - **A disabled stat now reads "Off" and dims on the Stats tab and on its rows in the Scripts tab.** The marker shows in the world and entity stat trees.
- **🛠️ Developer tooling**
  - **`projectDrop` in `src/lib/treeProjection.ts` finds where a dragged row lands in the group, location and placeholder trees.** Each tree passes the rule for which rows can take children. The same file hides collapsed rows and reads a missing parent as the top level.
  - **`planTreeDrop` in `src/lib/treeProjection.ts` runs the shared start of a drop in the group, location and placeholder trees.** It projects the drop, refuses a hidden target or a cycle, and moves the row. Each tree writes the result to its own data.
  - **`applyOwnerTreeDrop` in `src/lib/ownerTree.ts` runs drops in a tree with entity nodes, and the Traits tab's tree runs on it.** An owner adapter gives the item lists, the entity rows, the refusals and the write-back. Trait drops give the same result as before.
  - **The Stats tab's tree now runs its drops on `applyOwnerTreeDrop` in `src/lib/ownerTree.ts`.** A source can name entity rows its own way, so stat rows keep their `entity/id` ids. Stat drops give the same result as before.
  - **The trait and stat trees now share one copy of each owner-tree helper in `src/lib/ownerTree.ts`.** This covers Blueprints groups, node placement, links in tree order, picker rows and list writes. The stat-only copies are gone.
  - **`world-probe.cli.ts` plays a bundled world against an older revision of itself in the real app.** It interleaves the arms on the cloud endpoint, scripts included, and reports leaks, choices, stat passes and placeholders per arm. Blind transcripts feed the baseline rubric. It replaces `world-narration-probe.mjs`.

#### 🔧 Fixed

- **👤 User-facing**
  - **World Editor:**
    - **Duplicating a location from the filtered list now gives the copy its own Unique chip rolls.** The copy no longer shares the source's values, the same as in the tree.
    - **A library entity with two links to one stat now uses the same link in the editor and in play.** Play keeps the link higher in the stat tree, and adding the entity to a world now keeps that one too.
    - **Deleting an entity, trait, location or placeholder group keeps your item order.** The group's items take its place in the list.
    - **Arrange on the location canvas no longer freezes on a world whose locations hold each other in a loop.** Every walk up the location, group and placeholder trees now stops at a loop.
    - **Undo no longer empties a name field that loaded after you opened it.** Chip name fields now treat a late-arriving value as the starting text, not as an edit.
    - **Pressing Enter while a keyboard suggestion is open no longer saves a chip you are still editing.** Editing a chip on Android now finishes the word first, like the tag field.
    - **Stat code templates load again after a failed first open.** The template list now retries the database on the next use instead of staying empty until you reload.
    - **Load World in the editor now accepts the same file twice.** Player avatar uploads, event images and profile images reset the same way.
  - **Native Reasoning:**
    - **Models that always reason now have room to answer small prompts like Location Change.** Each strength gives a fixed Thinking Room, from Minimal at 128 tokens to Max at 16,384. Max Output limits only the answer, so turning it off no longer shrinks the room.
    - **With Max Output off, models that take a thinking budget now get the strength's Thinking Room as that budget.** Before, no budget went out, so the model could think without a limit.
    - **On a llama.cpp server, a looping thought now stops at the Thinking Room and the model writes its answer.** Switching Native Reasoning off now stops thinking for every llama.cpp model.
    - **A thought that uses its whole Thinking Room now says so in the error.** Error Details list the room and its strength beside `max_tokens`.
  - **In Game:**
    - **World music or ambient sound your browser can't play now stays silent instead of showing an error.** This covers a new game, a loaded save and a move to a new location.
    - **Story export now leaves out turns that can't be read, so no error text lands in your story.** The history size estimate also counts turns saved in a looser format.
    - **Editing narration now updates the turn's entities and the Entities tab, and discovers new ones.** A name that only appears in dialogue no longer counts as present. A new name you write in becomes an entity.
  - **Community Creations:**
    - **Signed out, the app no longer sends a login token with community requests.** Every community service now shows the server's own error text. The world list and comment list used to hide it.
    - **Login now shows the server's reason when it refuses you.** A login or password change that gets an error page shows "Login failed" or its own fallback, not a parse error.
  - **ComfyUI with an empty Model now uses the first checkpoint the server lists.** It used to send an empty checkpoint name, which ComfyUI rejects. The Model placeholder says which one is used.
  - **The world library now opens when one stored world can't be read.** An unreadable world stopped the library's one-time update, with the error "Cannot read properties of null", on every launch. The update now skips that world.
  - **Formaquestion's code test function is now named `test_script`, and its description and code rider say "script."** They said "stat code" before.
  - **A stuck semantic search no longer hangs Help or the Test Bench.** Every embedding call now gives up after a set time and leaves no timer running.
  - **A failed share-code copy shows an error, Copy Paths resets, and Community sorts server dates as UTC.** Listings keep their order in every time zone.
- **🛠️ Developer tooling**
  - **Tests run on half the hardware threads, and the ticket test gate retries a `findBy` or `waitFor` that gave up.** One fork per thread ran the 5-second tests at 4.6 s idle, so a peer's load timed them out. The retry alone still fails on a real miss.

</details>

---

<details>
<summary><strong>✅ 3.3.0 — Released 2026-10-14</strong> — Entities own stats — stat code reads and writes any stat through `owner` — hover cards in every code editor — global stats and traits — Visibility rules and stat Conditions — Formaquestion Semantic Search and a full-screen Guide — a long tail of fixes (click to expand)</summary>

### Minor Changes

#### ➕ Added

- **👤 User-facing**
  - **Entity Stats:**
    - **Entities can own stats, set on a Stats tab in the entity panel in Advanced mode.** The tab works like the Stats tab, with the same search, **+** menu and stat fields. Stats save and export with the world.
    - **Stats now go in groups on the Stats tab and on each entity's Stats tab.** Groups nest, reorder and take a description. The stat panel shows each group as a collapsible heading. Clear **Show Heading to AI** on a trait or stat group to group only for yourself.
    - **The Stats tab shows a node for each entity that owns stats, and Blueprints give one stat to many entities.** Drag stats and groups between owners, or drop a Blueprint on an entity to link it. **Link Stat** and **Link To…** follow the Blueprint live; **Detach** makes it the entity's own. A note explains a refused move.
    - **An entity's own traits and trait links now change its own stats, in the World Editor and in play.** They never change the player's stats. The Issues tab warns about a change to a stat the entity doesn't own. The Test Bench lists each entity's starting stats, and world setup lists each trait's stat changes.
    - **An entity stat's Body Sliders now shape that entity's own 3D model in play.** The picker lists the entity model's sliders. The entity view, its model window and the entity card show the stats of the turn on screen.
    - **Library characters keep their stats on a character card, and the library editor has a Stats tab.** The card carries stats, stat groups and stat links, and a library character then acts like an authored entity. A link stays dormant until a world has its Blueprint.
    - **Stat code now reads and writes any stat, and `owner` holds the entity that owns the stat.** `stats` is the world's stats in every box. Reach the others through `owner.stats`, `entities.Bram.stats` or `persona.stats`. Writes apply in owner order, and the last one wins. A dropped write is reported.
    - **Stat code tools now follow `owner` and writes to any stat: the editor, Test Code, Issues, renames and the guide.** The Variable menu and templates pick owner or world stats. Test Code lists every write and drop. Renaming a stat updates the code in every box. The Stat Code Guide has an Owner section.
    - **Entity stats change during play: regen and both code boxes run each turn for every entity, present or not.** A save keeps the values.
    - **The Stats tab shows the selected entity's stats under yours, with a picker at the top.** Pick an entity, or **(None)** to hide the section. Each entity stat shows its change this turn with the same timing as yours. Hidden stats stay hidden.
    - **Your played entity's stats now join yours in the stat panel, the AI's stat updates and the Stats chip.** A stat that shares an earlier stat's name stays separate and reads with a number, such as "Trust (2)". Each entity keeps its values when you switch persona.
    - **The AI now updates every entity's stats with yours, in blocks for your persona, each entity and global stats.** Bundled worlds give their persona stats and traits to a Custom Persona. An older save of a bundled world shows both stat sets and loses its trait picks until a new game.
    - **A refused stat request falls back to stat-change lines in your preset's style, updating your persona's and loose stats only.** Custom prompts and a world's own Stats prompt go as written.
    - **The Entities chip sends each present entity's stats, in their groups, to the AI.** The **Include** row in the chip's Chip Options turns it off. Stats are on for the Here and In Scene scopes and off for Sub-Locations and Reachable until you turn them on, with Full or Summary content.
  - **Code Hover Cards:**
    - **Hovering a name in stat code, a Tool script or the template editor now shows a card that explains it.** It shows the name's kind, type, a Writable or Read-Only badge and a description. The completion list shows it beside the selected option. The first Escape closes the card.
    - **The Variable menu and the Tool script reference now state whether each field is writable or read-only.** Help lines for stat code, Tool script and completion names also follow one writing style.
    - **Press Ctrl+K Ctrl+I in a code box to open the card for the name at the caret.** Tapping a name on a touch screen opens it after a short pause. Typing closes it, and a screen reader announces a card opened from the keyboard.
    - **A stat's hover card in stat code now shows its range, start value, regen, owner and who sees it.** A Link's card shows its own Overrides. Cards on `self` and `owner` name this box's stat and owner, and a Blueprint stat's card lists its owners.
    - **Hovering a declared name or template slot in the code editor now shows a card.** A declared name shows its kind and a Go to Line link. A slot shows its type and default.
    - **Hover cards in stat code now show a trait's requirements and effects, and a placeholder's values and weights.** Entity, dictionary and `persona` cards list what they hold. Faded values never roll. Completion offers the owner's traits and placeholders after `owner`.
    - **A hover card in a stat's code now has Open, which jumps to the item in the World Editor.** An entity's own stat or trait opens on that entity's Stats or Traits tab with its row selected. Open leaves full screen first. The template dialog, the Tool editor and the library editor show no Open.
    - **A code error with a near name now offers a fix, such as Change to Health for `stats.Helth`.** Click it in the error card or press Ctrl+. at the caret. In full screen, a lightbulb beside the line lists the fixes.
    - **A hover card on `self`, `stats`, `clock` and the other code globals now has Read in the Guide.** It opens the global's section. Tool script globals link to new headings in the Tools doc.
    - **Hover cards in stat code now have Find All Uses, listing every line that uses that exact item.** It works for stats, traits, placeholders, entities and dictionaries. Each row names the box and line, and a click opens that box at the line. Same-named items on other owners stay out.
    - **Hover cards on `persona` and Blueprint `owner` names now show the item each reached entity holds.** Where those entities hold different items, the card lists only the entities. With one playable entity, a `persona.stats` card shows that entity's own values.
  - **Formaquestion:**
    - **The Formaquestion Search tab finds guide sections by meaning while Semantic Search is on.** Word matches show at once, and meaning matches join them when you stop typing. Until the model is on your device, the tab uses words alone. In Ask, weak meaning matches stay out.
    - **A card on the first open of Formaquestion offers Semantic Search, with Turn On and No Thanks.** Turn On downloads a small model once and shows its progress. A model already on your device turns Semantic Search on with no card.
    - **Formaquestion's search now finds partial words and words with typos, on the Search tab and in Ask.** Type the first letters of a word, or the word with one letter wrong, to find its sections. A word spelled as you typed it still ranks first.
    - **You can now read the Guide full screen from the help window.** Select **Open Guide** in the **⋮** menu, or the button beside it in the title bar. The window and the full screen show the same section, and Esc closes it.
    - **You can now open the wiki from the help window, on the page and heading you're reading.** Select **Open Wiki** in the **⋮** menu or the full-screen Guide. Check **Don't Ask Again** to skip the confirm, and turn it back on in General settings.
    - **The Guide reader has Back and Forward buttons in Wide View and the full-screen Guide.** They step through the sections you opened, and restore your scroll place. Alt+Left, Alt+Right and the mouse side buttons do the same.
    - **The Formaquestion wiki page now covers Open Guide, Open Wiki, Back and Forward, and the Semantic Search card.** It adds steps for each, a title-bar row, a **General** settings row and a section on the card.
  - **Global Scope Split:**
    - **The Traits and Stats tabs now list global traits and stats under a Global heading.** Your persona's stats stay under its own name. A global trait's hover card reads `(global trait)`.
    - **The trait editor now lets any entity's trait change a global stat, played or not.** Stat rows have a **Global** group on every entity. A row acts once for each entity that holds the trait.
    - **A trait requirement that names a global trait, group or stat now checks global scope from any owner's trait.** **You** reads the played entity and is unmet with none. **Same Owner** on a global trait never reads the persona's traits, and the Test Bench warns on that row. The picker lists **Global Stats** with no owner.
    - **The AI now reads global traits and stats under Global headings, before your persona's block.** Your persona's block holds the stats and traits of every entity you play. Under a library persona, that includes the Custom Persona entity. Saved custom prompts keep their own headers and order. A world with none drops the heading.
    - **World, character and library files now store a trait stat row's target as `global`.** Files with `player` load as `global`. A requirement that names a global item drops its stored owner. New exports write `global`, so apps older than this change misread those rows.
    - **The wiki and help window now say global stats, global traits and persona stats.** The Glossary and the Traits, Stats, Persona, World Format and Stat Code pages explain the split and its gate change. Ask the help window about a city stat.
  - **Persona:**
    - **A chip's Header can now hold the Player Name built-in, in every format.** It reads your persona's name, or "the player" with no persona. The default prompts keep the plain "Player Character" heading, since the block opens with the name.
    - **The AI's notes now list your persona's own stats inside its block, and your world's global stats under Global Stats.** The **Persona** chip gains a **Stats** toggle. The choices prompt now reads your persona's summary, with its traits and stats.
    - **Under Staged thinking, each character now plans its turn with its own stats in view.** Its planning request lists its stats after its background, as the narration sees them. It still never sees your stats.
    - **The Test Bench's AI Context tab now lists a Persona block, before Stats and Traits.** It shows your Custom Persona entity's traits and stats as the AI reads them. A world with no Custom Persona entity shows it empty.
  - **Visibility Rules:**
    - **Each gallery image now has a cog that sets its Visibility rule.** A badge marks an image with a rule, and a "Shown while" line reads it under the framed image. The primary image warns that it ignores its rule outside play.
    - **An entity's image in play now follows its Visibility rules as the story changes.** The panel, zoom viewer and persona row show the first visible image and page through visible images only. A past turn shows that turn's images.
    - **Test Bench warns when a Visibility rule names something missing or every image of an entity can hide.** It also warns on a percent of a stat with no range. Two images with opposite conditions, such as Health < 20% and Health >= 20%, never both hide.
    - **The wiki and help window now explain Visibility rules and stat Conditions.** Ask how to show a portrait only when hurt. Take Me There opens the entity's Profile tab and a trait's Availability tab.
  - **Stat Code:**
    - **A stat code bound write sets the number, and traits and the AI move it from there.** A code bound no longer hides trait changes. Deleting the code keeps the bounds. Saves keep the bounds they show.
    - **A new Dice Roll With Consequences template rolls a d20, pins a placeholder, and changes two other stats.** Find it in the **Templates** menu of the **After the AI** box. A 1 halves one stat and a 20 adds 1 to another.
    - **A stat's code now keeps a value above its old max when other code or a trait raises that max.** A code min no longer drops below the authored min. The Test Bench warning skips writes inside strings and stats switched off, and reads a duplicate stat name as stat code does.
  - **Stat Conditions:**
    - **The Availability tab can gate a trait on a stat, such as Rage >= 80.** Pick a stat from the **Requires** picker, then pick the operator from a list and set the number and Raw or %. **Not** flips it.
    - **Stat-gated traits turn off and return in play as their stat crosses the threshold.** Each turn reads the stats once, after AI changes, regen and stat code land. A trait's own effects never flip it back that turn. Hand switch-offs stay off.
    - **Test Bench warns when a trait requires a stat it changes, or a percent of a stat with no range.** A Condition on a stat its owner lacks shows as an unresolved requirement.
  - **The World Editor now says Owner, not Bearer, for the entity or dictionary that holds a trait, stat or placeholder.** The picker says **Same Owner**, and hover cards show one Owners row. World files save a requirement's owner under `owner`; files with `bearer` still load. Apps from v3.1 and v3.2 misread these requirements until they update.
  - **Selecting a placed chip now opens Chip Options, a dialog that shows what the AI reads as you pick.** Entities and Persona chips gain **Only With**, **Include** and **Stat Detail** rows, and a filter icon when Only With is on. Those picks show as raw text in older versions.
  - **The AI now updates your stats with fewer wrong-direction and made-up changes.** It answers with a change for every stat, 0 included. An endpoint that can't take that format gets the old reply style, and the AI context viewer notes it.
  - **The World Editor's Content group now lists Entities first and Stats last.** The order is Entities, Locations, Traits, Stats on the side rail and the mobile Sections list.
  - **A new Time Per Turn setting sets the story time each turn adds while Measured Clock is off.** It's under **Output** → **Time**, one hour by default. Enter an amount and pick a unit, or enter 0 to hold the clock still. The Time section now shows without Memory Summaries; only Time in Memory needs them.
  - **The stat panel's Regen field now takes a unit, so a stat can regen 1 per day.** Pick **Minute**, **Hour**, **Day** or **Week** beside the number. Hour is the default, so existing stats don't change. Initial Value is now **Base Value** and comes first in the row, since traits can still change where a stat starts.
  - **A new Autosaves Kept setting keeps the last few autosaves for each world, named by turn.** It's under **Data** → **Saves**, and starts at one, as before. Each turn adds an autosave until the world has that many, then replaces the oldest. A re-generate replaces its turn's autosave.
  - **Four bundled worlds now show placeholder ownership on the World Editor's Placeholders tab.** Drone, Slime and Valentines give a placeholder to the entity or dictionary book that uses it. Slime's neighbor now rolls a name and a matching habit. Open Chat's five style placeholders sit in a Chat Style folder.
  - **The Tool script's Variable menu now works like stat code's, one level at a time down to a field.** It lists the arguments, the scene, and the world's entities, locations, dictionary entries and placeholders by name. Pick a field to insert its full path.
- **🛠️ Developer tooling**
  - **Entity Stats:**
    - **`entity-stats-probe.cli.ts` compares three request shapes for entity stats against today's stat pass.** One call with text lines, one call per entity, and one call with a JSON schema run on Sedge Landing cases with shared stat names. It reports exact replies, misses, invented and misattributed changes, latency and tokens.
    - **`entity-stats-chip-probe.cli.ts` compares the Entities chip with its stats piece on and off.** It runs narration, planner and choices cases on Sedge Landing and reports uptake, leaks, choice contract and dialogue share.
    - **`entity-stats-probe.cli.ts` names each missed and invented change, and tests stat prompts from any git ref.** The `S0` arm sends the stat prompts as committed at `--s0-ref`. A cell table lists each case's missed and invented changes per arm.
    - **`persona-stats-chip-probe.cli.ts` compares the Stats chip with and without the played persona's stats.** It runs narration, storyboard and choices cases on Sedge Landing, with a name clash, and reports uptake, leaks and numbered names.
  - **The Design System page and showcase now document the code hover card and the Find All Uses list.** The showcase shows the card for each kind of name, and the list, in the light and dark themes.
  - **Trait Availability rules can compare a stat to a number in world and card JSON.** Six operators, raw or percent of the span, any owner. Setup reads each stat's authored start.
  - **Gallery images in world and card JSON are now objects that can carry a Visibility rule.** Each `images` element is `{ data, requires? }`, and string galleries migrate on load. A card's `extraImages` follow, and `primaryImageRequires` holds slot 0's rule.
  - **The player name header probe compares the narration prompt with and without the player's name in its persona heading.** It scores name leaks and stat tabulation on the default endpoint.
  - **The Likers dialog now removes Anonymous Likes with the same icon button as account likes.** An address with one like shows the button on its row. An address with more shows it on a frame around its rows. A like too old for an address shows the button dimmed, and its tip says why.
- **⚙️ Backend**
  - **Request Anatomy:**
    - **Digests and diaries now show their Request Anatomy in the AI-context viewer.** The Background Pass Queue builds them from the same pass records as a live turn, so each request is labeled.
    - **Re-rolled choices and stats now show their Request Anatomy in the AI-context viewer.** A re-roll builds its request from the same pass record as a live turn, so it sends the same prompt and cap.
  - **Saves now write global stats and global traits under their own names.** Older saves load with the same values. Apps on v3.1 to v3.2 load a new save without them.

#### ➖ Removed

- **🛠️ Developer tooling**
  - **Code now holds global stats and traits in their own `global` slot, with no player owner key standing in.** Gates, the trait runtime, stat requests and stat change chips read the slot beside the entity owners. Code names say global where they said player.

#### 🔧 Fixed

- **👤 User-facing**
  - **In Game:**
    - **A new turn no longer shows the previous turn's thought while it waits for its own.** The thought panel clears when you send an action, re-generate or rewind, and fills again as the new reasoning streams. Each saved turn keeps its own thought. A loaded save or a new game starts with none.
    - **The in-game Map no longer shows Connection travel hints, only the lines.** Hints often hold clues or spoilers about a route. The World Editor canvas still shows them.
    - **Loading a save in game no longer shows stat changes from the turn before the load.** Your stats and every entity's stats start with no change shown.
    - **Regenerate Memory and a character's Regenerate wait for background passes, with a spinner you can cancel.** Each button waits its turn instead of staying unavailable or racing a pass. Leaving the game or loading a save also stops them.
    - **A prompt routed to an endpoint now uses that endpoint's detected context window in game.** Before, it could fall back to 10,750 tokens while Settings showed the right size. A server you start after Formamorph is now found within two minutes.
  - **World Editor:**
    - **A dictionary entry's Whole Words checkbox now works with Regex keywords.** `wands?` no longer matches inside *wander*. Letters with accents now count as part of a word, so *caf* no longer matches inside *café*. Imported SillyTavern regex entries with whole words on now match whole words only.
    - **The World Editor refuses a drag into Blueprints while something still reads the trait or stat.** That is a requirement, a stat change or toggle, or stat code. A note names the reader.
    - **The World Editor's Auto Save setting is now Autosave, the name the game's saves use.** The Save menu, Settings, the unsaved-changes prompt and the Guide all say **Autosave** and **Autosave Pause**.
    - **Code completion now lists members after chains with spaces or `?.`, and nothing in comments.** `stats . Health .` and `scene?.location.` list their members.
    - **Escape in a code box inside a dialog now closes only the completion list.** The next Escape closes the dialog, as before.
  - **The placeholder and tag suggestion lists of an editor field no longer cover the help window.** A click where a list and the help window overlap now reaches the help window.
  - **Compare shows a changed line as the old line over the new one, marking only the words that differ.** Both lines are faintly tinted and the reworded words are solid. A line rewritten from scratch is tinted whole, and its replacement starts on a line of its own.
  - **A click or Escape in the help window no longer closes a menu, popover, list or dialog below it.** A menu inside the help window still closes when you click elsewhere in it.
  - **An image request that can't reach the image server now names the server and what to check.** The toast's Fix Connection link opens that server's setup guide. Before, it showed only "Failed to fetch". A dropped connection while ComfyUI draws no longer stops the image.
  - **Community Creations thumbnails now show in browsers that can't cache them, such as Safari.** When the thumbnail cache fails, the image loads straight from the server. Before, the card showed its placeholder.
- **⚙️ Backend**
  - **Background Pass Queue:**
    - **Backfilled digests and character descriptions now run oldest turn first.** The oldest turn leaves the context window first. In serial mode, a new character can wait behind older unknown names.
    - **Background passes now wait while a scene render runs.** A pass no longer competes with the image server for one graphics card. It starts again when the render ends.
    - **Background passes between turns follow Concurrent Requests, and a failing pass no longer stalls the ones behind it.** With the setting off they run one at a time, and with it on they run together. Leaving the game or loading a save stops a running pass.
    - **A new character's diary now carries its description, and a name that never becomes a character gets no diary.** Descriptions and diaries run in the background queue, and the status bar shows "Describing character…". A short name like "Aldric" now finds "Sergeant Aldric" for its diary.

</details>

---

<details>
<summary><strong>✅ 3.2.3 — Released 2026-10-10</strong> — Undo, redo and History in the World Editor — World Editor Auto Save — trait requirement rows with And, Or and Not — choices stream in word by word — tooltips close on scroll and press — a long tail of fixes (click to expand)</summary>

### Minor Changes

#### ➕ Added

- **👤 User-facing**
  - **History:**
    - **The World Editor has undo, redo and a History list for your world's edits.** Press Ctrl+Z, or open History in the app bar to jump to any earlier point.
    - **Undo in the World Editor returns you to the tab where you made the edit.** An edit made on another tab's record, such as a location's entities, opens that tab with the same record selected.
    - **Undo in the World Editor returns you to the sub-tab or view where you made the edit.** An edit on an Overview or entity tab, or in the Locations list or canvas, opens that same tab or view.
    - **Undo and redo in the World Editor restore every location you had selected on the canvas.** Locations that no longer exist drop out of the selection.
    - **Undo and redo in the World Editor scroll to the text field you edited and pulse it.** It pulses on every press, even when you're already on the field. Keyboard focus stays where it was. With reduced motion, the field shows a still ring.
    - **Typing in a different field, tab or selection starts a new undo step in the World Editor.** Undo then takes you back to the field you edited. Typing in one field joins into one step.
    - **Undo and redo in the World Editor pulse the checkbox, select or option group you changed.** A chip's pop-out edit pulses the prompt field that holds the chip.
  - **Auto Save:**
    - **The World Editor's Save button now has a menu with Export World, and Optimize Images is its own icon.** Select the arrow beside **Save** to export, even when Save is dim. In Advanced mode, the **Optimize Images** icon shows a spinner, and its tooltip shows progress. The **More world actions** menu is gone.
    - **The World Editor's Save button shows Saving…, then Saved, and fades back to a dim Save.** A failed save shows **Failed** in red until a save works; select it to try again. On mobile, the Save icon changes the same way. A good save no longer shows a pop-up message.
    - **The World Editor saves on its own after about 300 characters or 30 actions, or after a 30-second pause.** Turn it off with **Auto Save** in the **Save** menu. A new world waits for its first save by hand. A failed auto save pauses until you save. History keeps its Saved mark.
    - **Settings now has Auto Save and Auto Save Pause for the World Editor.** Under **Authoring**, turn Auto Save on or off and set the pause from 10 seconds to 5 minutes.
    - **The World Editor asks which copy to keep when another tab saves or deletes the same world.** Auto save stops until you answer. After a save, **Reload** opens the other copy and **Keep Mine** keeps yours. After a delete, **Keep Mine** saves it back.
    - **The World Editor asks before you close or reload the tab with unsaved changes.** It works in the menu and in the in-game editor, and in the desktop app's window close.
    - **Leaving the World Editor waits for a save that is still running.** A failed **Save & Exit** in the in-game editor keeps it open with your changes. The prompt says **Auto Save** kept your changes only after an auto save ran.
  - **Traits:**
    - **The Requires field in the World Editor takes rows: a row unlocks the trait when all its requirements hold.** **And** adds a requirement to a row, and **Or Another Way** adds a row. The lock line reads the same rule. Existing worlds and character cards open with one requirement per row.
    - **A requirement can require a trait to be off: flip its chip to Not.** The lock line reads "not Paladin". Picking an excluded trait turns the other off with the banner, and dropping the pick brings it back.
    - **The Availability tab shows Mode, Starts and In Game as three rows with one rule sentence.** **Automatic** is the new name of Always On. Starts and In Game dim under Automatic and Hidden. **Requires** adds a world trait at once when only You can hold it.
    - **Test Bench flags requirements that loop through Not and rows that can never hold.** A loop such as "A requires B, B requires not A" is an error. "Paladin and not Paladin" is a warning. Two traits that exclude each other pass.
  - **Keyboard Shortcuts:**
    - **Ctrl+S saves the world in the World Editor.** On a Mac, use Cmd+S. It works while you type in a field, and the **Save** tooltip shows it.
    - **Ctrl+B and Ctrl+I make text bold or italic in fields with a formatting toolbar.** On a Mac, use Cmd+B and Cmd+I. Press the key again to remove the formatting. The **Bold** and **Italic** tooltips show the shortcut.
  - **Choices stream in word by word, one choice after another, once the narration finishes.** They use your narration reveal effects and pace. A choice's row appears with its first word. Choices you page back to show at once.
- **🛠️ Developer tooling**
  - **Trailer:**
    - **`marketing/trailer/` renders the trailer: a wide Steam cut under 90 seconds, a 60-second tall cut and a poster.** It is a Remotion package with its own dependencies and scripts. `npm run render` checks each file's size, frame rate, length and 6-second loop.
    - **`npm run capture` in `marketing/trailer/` writes the trailer's UI frames from the real app, and `capture:diff` flags UI changes.** It sets up each shot in `captures.json` on its own dev server. A clip capture fails on a jump in motion.
    - **Every trailer shot floats as a tilted glass card over one glowing stage, with word-by-word headlines and pill captions.** Each card holds one crop. The cut opens on the goo wordmark and ends on "Play free at formamorph.ai". `npm run sheet` writes a contact sheet per cut.
    - **The trailer shows the real narration reveal, stat-bar animation, traits, travel, the desktop engine, the community and Morphie.** Title cards come before the traits and help shots. The README lists the Steam checks and the steps to re-render after a release.
    - **The trailer render checks each line's reading time, each dense card's hold and each card's camera.** It fails a line under 1.5 s or over 12 characters per second, a dense card under 5 s, and a card that zooms or loses its subject. `npm run check` runs the checks without a render.
  - **Slash Commands:**
    - **Typing `/` in the action box lists the commands, and each later word lists its own options.** The list opens under the word you're typing. Arrow keys move through it; Enter or Tab picks.
    - **Typing `/choices test` in the action box plays a scripted turn with one paragraph and 4 choices.** It plays in the Pages or Chat turn layout, with a live turn's timing. Add a profile name such as `slow` or `burst` to change the narration's pace.
  - **The ticket test gate reruns files that failed only by timeout, alone, once.** A run starved by another session's gates is not a verdict. Any other failure stops the gate as before.
  - **The changelog lint lets a feature group hold one entry under In Progress.** The first ticket of an effort names the group. The release lint still needs two entries, and close-spec drops a header that stayed alone.

#### 🔧 Fixed

- **👤 User-facing**
  - **Tooltips:**
    - **A tooltip now closes when you scroll.** It no longer stays on screen after its control moves. Scrolling a page, list, panel or scrollbar, or scrolling by keyboard, closes it. It opens again on the next hover or focus.
    - **A tooltip now closes when you press, right-click or start a drag.** None opens while you hold a mouse button, so dragging across the library board or the Trait Tree opens none.
    - **A tooltip now closes when focus moves elsewhere, the window loses focus or the tab is hidden.** Tabbing to another control still opens that control's tooltip.
    - **The Copied bubble on a help code block now closes when you scroll, press, right-click or start a drag.** It no longer floats in place when its button scrolls away. Each copy shows it again.
  - **World Editor:**
    - **Exit Without Saving in the in-game World Editor now drops the edits you made since the last save.** After Auto Save saved the world, the prompt says so.
    - **Test Bench now names the right requirements when a linked trait's default starts unselected.** The message names the entity, quotes the link's rows and opens the link.
    - **The markdown Preview now shows every edit inside a list, a quote or a multi-line paragraph.** Formatting and text changes in a list item, for example, now show at once instead of keeping the old text.
    - **Player Name and Character Name chips line up with other chips, and the Values tab shows what they become.** Values shows each one locked, as Preview reads it, instead of an empty box that broke the line. The chips carry a pencil icon, so they no longer look like AI generate buttons.
  - **Narration:**
    - **Paging away from narration that is still fading in, then back, now shows all the text that has arrived.** It no longer fades in again from the start. Text the AI writes after you return fades in as usual.
    - **Fade-in narration now keeps an even pace with slow models.** The first sentence is timed from the stream, so no long pause follows it, and the last sentences no longer speed up.
    - **The narration card now grows with the words as they fade in.** It no longer shows blank lines ahead of the text.
  - **The app and the wiki now say In Game for the time after a game starts.** The trait toggle, the Authoring Tour pane and the Entities page use the same term.
  - **A supporter's profile image sits centered in its ring in comments and notifications.** The image no longer covers the bottom of the ring. Supporter badges are the same height on every screen.
  - **A toast's close button and View Details link now work while a dialog is open.** Before, a click went through the toast to the dialog behind it.
  - **The Open External Link confirm on a markdown link now works over a dialog.** Its buttons take your click, Esc closes only the confirm, and focus goes back to the link. It now matches the app's other confirms.
  - **The ring that undo and Take Me There draw around a field shows in full at a scroll area's edge.** The ring follows the field as it scrolls.
  - **On Novita, GLM-5.3 and GLM-5.3 Flash now get room to think on prompts with Native Reasoning off.** These models always think and ignore Novita's off switch. Short passes such as Location Change no longer fail with "The model reached its token limit before it wrote an answer." They use the prompt's kept strength.
- **🛠️ Developer tooling**
  - **The dev held-updates bar shows the full file paths in a themed tip, not a native tooltip.** The bar now runs in its own React root, so it still works after the app crashes.

</details>

---


<details>
<summary><strong>✅ 3.2.2 — Released 2026-10-07</strong> — Safari and iOS load without an error — Text to Speech loads on first use, so every browser starts faster (click to expand)</summary>

### Minor Changes

#### 🔧 Fixed

- **👤 User-facing**
  - **Safari and iOS open the app without an error toast on every load.** The text-to-speech engine now loads when you first open Text to Speech, not at startup, so every browser starts faster. Text to Speech also works in Safari 26 and in older Android web views.

</details>


<details>
<summary><strong>✅ 3.2.1 — Released 2026-10-07</strong> — Side rail and one app bar for the World Editor and Community Creations — large worlds open, edit and save fast — crash recovery screens — Clear Search on every search box — a long tail of fixes (click to expand)</summary>

### Major Changes

#### ➕ Added

- **👤 User-facing**
  - **Side Rail:**
    - **The World Editor and Community Creations move their sections to a collapsible side rail.** Lines split the rail's groups, and the rail remembers if you collapse it.
    - **The World Editor and Community Creations keep the back arrow in the same place on every screen.** Every header now shares one back button, one height and one side spacing.
    - **In the World Editor, the side rail sits inside the list.** It shows only icons when the list is narrow, and stays in place but unavailable while the Test Bench fills the list.
    - **In Community Creations, the side rail sits below a full-width header.** The sort select, the order toggle and refresh now end the header row.
    - **On desktop, one World Editor bar above both panes holds the world's name, Search World, the world actions and Save.** A long name cuts off with "…" and shows in full on hover. The mode select, Export World (or the More world actions menu in Advanced), the Test Bench and Save end the bar. It has no help button.
    - **On desktop, type in the World Editor's Search World field to search the whole world.** It shows the match count, and the arrows, Enter and Shift+Enter step through the matches. **Ctrl+F** focuses it and Escape clears it.
    - **On desktop, the World Editor's Search World field expands into Find and Replace over the bar.** Select its expand button or press **Ctrl+H**. **Match case** and **Match whole word** stay on when you collapse it, and an icon in the field shows each one.
    - **On mobile, the World Editor's header holds the mode select, the Test Bench and Search, with no help button.** Search and the Test Bench sit at the right. The Sections list splits its groups with lines, in the same order as the desktop rail. Morphie and the guide answer questions about each tab.
    - **On mobile, Community Creations picks its section from a Sections bar under a one-row header.** The header holds back, search and a Filters icon with a count of active filters. Refresh moves into the Filters panel, beside sort.
  - **Settings swaps its Simple/Advanced switch for a mode select that says what each mode shows.**

### Minor Changes

#### ➕ Added

- **👤 User-facing**
  - **Crash Recovery:**
    - **A crash of the whole app now shows a recovery screen with Copy Error Details, Export World and Reload.** Export World appears when you have unsaved edits. A toast with View Details now shows unhandled errors.
    - **A crash in one World Editor panel shows a card there, and the rest of the editor keeps working.** Your unsaved edits stay. **Try Again** remounts the panel, and **View Details** opens the error with Copy and Report Bug.
  - **A placeholder's panel in the World Editor splits into Details and Pins tabs.** The Pins tab lists every pin aimed at the placeholder. It needs Advanced mode. The tab you pick stays open as you select other placeholders.
  - **The World Editor's list boxes now read Filter, such as Filter Stats and Filter Entities.** Typing still narrows the list, and the **+** button still adds the typed name.
  - **On Entities and Dictionary, the + menu now holds Add From Library and Import.** The footer's Add Entity and Add Dictionary buttons are gone. The + is a menu in Simple mode too.
  - **On mobile, the World Editor's footer now fits on one row, and a selected item's detail fills the full height.** Save is an icon in the bottom-right corner, next to the world actions. Overview shows Export World once.
  - **Search boxes now show a Clear Search X while they hold text.** Select the X to empty the box and show the full list again. The cursor goes back into the box.
- **🛠️ Developer tooling**
  - **CI splits the test suite across four parallel runners, so a check takes about 5 minutes, not 20.** A tag push runs the checks once, through the Release workflow. A **Build Android APK** run skips them.

#### 🔧 Fixed

- **👤 User-facing**
  - **World Editor:**
    - **The Locations Canvas opens fast on large worlds, and shows dashed travel arrows only for the hovered or selected locations.** Click a dashed arrow to author a Connection. Arrows hide while you drag. A selected location keeps its arrows on touch screens.
    - **A failed world save always shows an error, and full storage shows the space left with an Export World button.** Saves never hang. Save & Exit in play and the Authoring Tour show the same message. Linked library items change only after the world saves.
    - **Editor lists on large worlds draw only the rows on screen and redraw only the rows that change.** Typing a name and dragging a row in the Entities, Locations, Traits and Placeholders lists stay responsive with hundreds of rows. A drag starts without a pause and still scrolls to any row. The lists look and work as before.
    - **Dragging a location on the Locations Canvas checks drop targets faster on large worlds.** The canvas no longer rechecks every location's ancestry on each pointer move, and group frames redraw only when the drop target changes.
    - **The World Editor uses far less memory on large worlds while you edit and save.** It no longer keeps extra copies of the world to track unsaved edits. Saving a large world also finishes faster.
    - **The location and persona pickers stay quick while you type in a large world.** The Connect To, Starting Location and Starts On lists redraw only the items that changed. They look and work as before.
    - **Opening and typing in the World Editor stay responsive on large worlds.** The Test Bench checks the world in the background, and its badge shows a count once the first check ends.
    - **The Test Bench checks pin conflicts quickly on placeholders pinned from hundreds of sources.** The check and the conflict note under each pin read a placeholder's pins once. They report the same conflicts and winners.
    - **A trait or location that pins hundreds of placeholders opens its Pins tab faster.** Each pin's picker builds its list only when you open it, and an edit updates only the pin you changed. Pins look and work as before.
    - **A placeholder's Placeholder Pins section opens quickly with dozens of pins.** Each pin's source list loads when you open or focus it. The lists look and work as before.
  - **In Game:**
    - **The Map shows travel arrows from your location, and from the one you hover on a desktop.** Arrows draw on the Map again. The Map renders only the boxes in view.
    - **A picked choice in Chat stays filled, and a hovered choice shows only a light tint.** Keyboard focus looks like hover with a ring.
  - **The Main Menu lists your worlds without loading each one in full.** Large libraries open faster and use less memory. Your library updates itself once; older Formamorph builds can't open it afterward.
  - **The desktop app recovers from a crashed or frozen window, and Android gives the app more memory.** The desktop app shows a message, then reloads. When the window hangs, you can wait or reload.
  - **Importing a large world and publishing one no longer freeze the app.** The Main Menu reads and upgrades the world file in the background, and Publish builds its upload there too. Messages stay the same.
  - **On the Mascot tab of Formaquestion Settings, a dragged overlay stays inside its layer and drops in place.** It no longer jumps back to its old slot and slides to the new one.
  - **The selected tool in Settings and the selected code template now stand out from the hovered one.** Both lists fill the selected row with the primary color.
  - **Dialogs no longer open with an outline around the close button.** The ring still shows when you reach the button with the keyboard.
  - **The selected section in the World Editor and Community Creations side menus now stands out from the hovered one.** The selected section takes the primary color. Hover keeps the softer accent color. Enter World categories and the mobile Sections bar match.
  - **A list row's delete button now turns red on hover.** It applies to World Editor lists, library lists and Formaquestion Mascot lists. A selected row shows a red chip.
  - **Each world element type now shows the same icon on every screen.** Traits, entities, stats, worlds, Blueprints, Personas and Avatars no longer change icon between the editor, the game panels and the library.
  - **Right-click menus inside a window, like the Locations Canvas menu, now highlight the row you hover.** The arrow keys move through the rows again.
- **🛠️ Developer tooling**
  - **The multi-select and the endpoint badge cancel their updates at unmount, so the full test suite exits 0.** The pin picker test, which opens four heavy pickers, has its own 20-second limit.

</details>

---

<details>
<summary><strong>✅ 3.2.0 — Released 2026-10-05</strong> — Formaquestion, the in-app help window with its mascot Morphie — stat code reads any entity, persona and dictionary — Patreon Supporter flair — new wiki pages — Bug and Suggestion search and filters (click to expand)</summary>

### Minor Changes

#### ➕ Added

- **👤 User-facing**
  - **Formaquestion:**
    - **Press F1 or select the Help tab to open Formaquestion, a help window that answers your questions from the guide.** On the **Ask** tab, your AI answers from the matching guide sections, and **Sources** opens each one. Ask follow-ups, or attach up to four screenshots. An answer from outside the guide is marked.
    - **Formaquestion finds guide sections from the words players use, and its Search and Guide tabs work offline.** Search matches player words such as "folder" for a Group. Before each answer, your AI also picks sections from the guide's headings. With no AI connected, **Ask** shows the matching sections.
    - **Formaquestion knows the screen, dialog and tab you have open, so "what does this tab do?" works.** **Help for This Screen** opens the guide section for where you are. The request names what you have open by label and holds no text from your worlds or saves.
    - **The Formaquestion window stays open above dialogs and across screens, and it moves, resizes and remembers its place.** Drag the **Help** tab to any screen edge. **Chat Style** picks **Full**, with a title bar and **Wide View**, or **Minimal**, a bare column over a **Backdrop**. On mobile it opens as a full-screen sheet.
    - **Formaquestion Settings set the search sources, History Length, Reasoning, Answer Reveal and the endpoints for help questions.** Open them from **Settings** in the **⋮** menu. **Answer Endpoint** and **Search Endpoint** each default to your game's endpoint, so AI Search can use a small, fast model.
    - **The Prompts and Tools tabs of Formaquestion Settings edit help prompts and help Tools apart from the game's.** Prompts open in the chip editor with **Reset** and **Compare**, and a preset exports to one file. Turn on **read_guide** for more guide lookups or **roll** for dice, or make your own Tools.
    - **Morphie, the Formaquestion Mascot, stands beside the chat, answers in a playful voice and changes her face as she works.** She waves before your first question and shows her thinking look while your AI works. **Mascot Position** and **Mascot Scale** on the **General** tab place and size her.
    - **The Bubble chat style shows Morphie speaking each Formaquestion answer from a speech bubble.** **Auto** picks **Bubble** while the Mascot is on. **Previous Answer** and **Next Answer** step through the conversation. Drag Morphie to move the window.
    - **On the Mascot tab of Formaquestion Settings, build your own mascot from layered images, with its own looks and voice.** Choose its head, its **Initial**, **Idle** and **Thinking Looks**, and a **Transition** between them. **Morphie** is read-only, so **Duplicate** her to start. **Export** shares a mascot as one `.webp` image.
    - **AI Context, in the Formaquestion ⋮ menu, shows what each question sent and what came back.** It lists the sections each search source ranked and the sections that reached your AI. **Export** downloads every trace as a `.json` file for a bug report.
    - **Select Take Me There under a Formaquestion answer to open the screen it describes and point at the control.** It needs no AI call, so every endpoint gets it. It asks first before it leaves a game or unsaved World Editor changes.
    - **Formaquestion answers stat code questions with tested code that Insert writes into the open stat's code box.** Each code block has **Copy** and **Insert**. When your endpoint takes function calls, **test_stat_code** runs the code once on your open world, and your AI fixes what the test finds.
  - **Stat Code:**
    - **Stat code reads the story clock from one read-only `clock` object.** Use `clock.day`, `clock.daypart`, `clock.deltaHours` and `clock.elapsedHours`, and `clock.previous` for the start of the turn. The old names and `currentStatId` are gone; use `self.id`. Loaded worlds move to the new names.
    - **Stat code reads and switches any entity's traits through `entities`, as in `entities.Mira.traits.Wounded.enabled`.** `entities` lists the cast, the played persona and the library entities you add at Enter World, by code name. `persona` is the played persona's entry. The code editor completes entity and trait names.
    - **Stat code reads read-only identity and state fields on entities, traits, placeholders and stats, such as `entities.Mira.inScene` and `traits.Oath.available`.** A trait entry has `available` and `playerToggle`, so a script can see why a switch had no effect. A write to a read-only field is ignored and logged to the browser console.
    - **Stat code reads and pins an entity's or a dictionary's own placeholders through its entry, as in `entities.Molly.placeholders.Hair` and `dictionaries.Weather.placeholders.Sky`.** `dictionaries` lists the dictionaries in play by code name. `placeholders` holds only the world's own placeholders. Loaded worlds move to these paths, so `placeholders.Molly.Hair` becomes `entities.Molly.placeholders.Hair`.
    - **Stat code flags a `clock` field that does not exist.** In a stat's Code tab, a field such as `clock.time` or `clock.previous.hour` shows an error underline with the closest real field when one is near. Test Code reports the same error.
    - **Stat code flags a whole stat used as a number.** In a stat's Code tab, `stats.Courage >= 50` shows an error underline that suggests `stats.Courage.value`. Test Code reports the same error.
    - **In the Code Templates dialog, stat, trait, entity and placeholder slots open a searchable list with each name's group.** Type a name, or a group or folder name, to narrow the list. The Preview tab of the template editor uses the same lists.
    - **The Variable menu in each stat code box opens level by level, down to your world's names and their fields.** Select a field to insert its whole path at the caret, such as `stats.Health.value`. Hover a field to read what it holds. A list of names opens with its search box ready.
    - **The Stat Code Guide documents `persona`, `entities` and `dictionaries`, and two new templates read them.** **Bonus From Persona Trait** and **Penalty From Entity Trait** are in the **Templates** menu of the **After the AI** box. In your own templates, `{{who:entity}}` picks an entity and `{{t:trait(who)}}` picks its trait.
    - **The Stat Code Guide has a Quick Reference table of every object that stat code reads or writes.** Each row lists the object's members with one line to read it and one to write it. Formaquestion sends the Quick Reference with every question about code.
  - **Help and Wiki:**
    - **The wiki has a new Settings page that explains each setting in the Display, Output, Endpoints and Data tabs.** It marks the settings that show in Advanced mode only, and gives numbered steps for common changes, such as the narration font.
    - **The wiki's new How to Play and Starting a Game pages explain how a game starts and how turns work.** Starting a Game covers Enter World, Quick Start and Library Additions. How to Play gives numbered steps to take an action, re-generate, rewind and export the story. The **?** help beside the action box links to it.
    - **The wiki has new Prompts and Tools pages that explain the Prompts and Tools tabs in Settings.** Prompts covers presets, the chip editor and per-prompt options. Tools lists each built-in Tool and gives numbered steps to turn on, make, try and share a Tool.
    - **The wiki has new pages, Saves and Backup and Library, that explain saving, backups and the main menu's library.** Saves and Backup gives steps to save, load, back up and restore, and says where each platform stores your data. Library gives steps to import, export and group items.
    - **The wiki has a new Community Creations page that explains browsing, downloading, Likes, publishing, contests, Reports and your account.** It gives numbered steps to download, publish and report a listing, enter a contest and delete your account.
    - **The wiki's new Test Bench page and longer World Editor page explain world checks and the editor.** Test Bench gives steps to check a world for issues and test dictionary triggers. World Editor gives steps to switch editor mode, find and replace text, and save changes.
    - **The wiki's new Avatars and Image Generation pages explain your 3D player model and how to connect an image server.** Avatars gives steps to import, customize and export an Avatar. Image Generation gives steps to connect ComfyUI, InvokeAI, Automatic1111 / Forge, NovelAI and OpenAI-compatible services.
    - **The wiki has a new Glossary page that defines each Formamorph term, such as Persona, Blueprint and Pick Count.** Each term links the page that explains it. The wiki's home page lists every page.
    - **The wiki has a new Formaquestion page that explains the help window, its settings and the Mascot.** It has how-to sections for Chat Style, Backdrop, the down arrow, Scale, the Mask handles, the Endpoint editor and the prompt Options.
  - **Presets:**
    - **The preset header in Settings → Prompts and the text endpoint editor shows icon buttons and adds Duplicate.** Point at an icon to see its name. **Duplicate** copies the active preset as "*preset name* (copy)", built-in presets included. The text endpoint editor has no Import or Export, so an API token never lands in a file.
    - **The preset header in Settings → AI Endpoints → Image shows icon buttons with tooltips, and adds Duplicate.** Point at an icon to see its name. On a narrow screen, every action is in the **Preset Actions** menu. **Duplicate** copies the active preset and selects it.
    - **Every prompt you can edit in Settings → Prompts and Formaquestion Settings has Reset and Compare buttons.** **Compare** opens a diff that tints added text and strikes through removed text. **Reset** asks you to confirm. Both are disabled while the text matches the default.
    - **The text endpoint preset in Settings → AI Endpoints and on the Formaquestion Endpoint tab shows whether its server answers.** The badge reads Checking…, Reachable, Didn't answer or Not checked, and **Recheck** tests again. The check asks for the server's model list and never sends a prompt, so it costs nothing.
    - **The image preset in Settings → AI Endpoints → Image and the Generate image dialog shows whether its server answers.** ComfyUI, InvokeAI and Automatic1111 / Forge are checked in every build, and OpenAI-compatible servers in the desktop app. The check never generates an image or costs credits.
  - **Bugs and Suggestions:**
    - **Bug and Suggestion lists in the Feedback dialog have a search bar for titles and descriptions.** The list searches when you stop typing, or at once when you press Enter. **Clear Search** shows the full list again. The search stays when you open a thread and go back.
    - **Bug and Suggestion lists in the Feedback dialog sort by Oldest and Recently Active.** Recently Active puts the thread with the latest reply or status change first. Suggestions add Most Voted. The Feedback dialog shows Sort in every list.
    - **Bug and Suggestion lists show search and the main filters on one row, and the rest under a Filters button.** A badge on **Filters** counts the filters you changed. **Reset Filters** returns every filter to its default and keeps your search.
  - **Patreon Supporters:**
    - **`formamorph.ai/account` and your profile's Settings tab have a Patreon section to link Patreon and show Supporter Flair.** The section shows your tier and how long you've supported. Clear **Show Supporter Flair** to hide your flair. **Unlink** asks first and removes the flair at once.
    - **A supporter's name shows a Supporter or Supporter+ badge, the tier color and a ring around their Profile Image.** It shows on community cards, listing details, comments, feedback, notifications and profiles. Point at the badge to see how long they've supported.
    - **`formamorph.ai/supporters` lists the Patreon supporters who linked their account and kept Supporter Flair on.** Supporter+ names come first, and the longest-standing supporter leads each section. Each name links to the profile. The landing page footer and the account page link to it.
  - **On the World Editor's Locations tab, List and Canvas are icons with tooltips at the end of the search row.**
  - **In Backup & Restore, each save shows the name of its world at the right of its row.** Point at the row to see the full name when it is too long to fit.
  - **The User Profile dialog has a Settings tab with your email, Change Password and Delete Account.** You can add or change your account email there, and resend the verification email. The dialog header now shows only **Log Out**.
- **🛠️ Developer tooling**
  - **Formaquestion:**
    - **A help probe scores Formaquestion answers against the app's docs, beside a control that gets no docs.** `help-probe.cli.ts` scores keyed control names, bold names, steps, declined answers and names that are nowhere in the docs. `--alt`, `--lookup`, `--flag` and `--before` add arms in the same batch.
    - **`npm run probe:help` runs a fixed question set through Formaquestion and reports how often the answers are right.** Each question in `help-baseline-cases.json` has keyed facts and forbidden names, and a text match scores it. The report gives the grounded-correct rate per arm and a first cause for the worst questions.
    - **A test fails when a docs page has under two keyed baseline questions or a missing keyed name.**
    - **`help-retrieval-probe.cli.ts` scores the Formaquestion docs search alone, with no model.** It scores each "How to…" heading and the player-worded questions in `help-baseline-cases.json`, and compares against an earlier commit.
    - **`help-flag-history-probe.cli.ts` asks follow-ups after a Formaquestion answer that is not from the guide.** It runs with and without the general-knowledge marker on that answer in the history.
    - **`npm run build:help-vectors` writes the guide section vectors that the semantic search source of Formaquestion reads.** The source ships off. The script embeds only changed sections, and a test fails when the vectors come from another embedding model. Run it before a release.
    - **`npm run probe:help-recall` scores how often the right guide section reaches the AI.** `--ai --arms shipped` uses the search sources as they ship. `--screen library`, `stats` or `game` asks every question over that open screen.
    - **A docs check fails any "How to…" section that has no hidden keyword line of player words under its heading.** Write the line as an HTML comment that starts with `keywords:`. The Docs Index ranks those words like heading words and hides the line from the reader and the AI.
    - **`node scripts/cutMascotRig.mjs` cuts the Formaquestion mascot's layered file into the default rig's images.** It runs headless GIMP 3 under a timeout and writes one WebP per layer to `src/lib/formaquestion/mascotAssets/`. It stops when a layer is missing from its name table, or a listed layer is gone.
    - **The Mascot card is a new export shape: a `.webp` with the mascot data in its `XMP ` chunk.** The chunk holds `formamorphKind: "mascot"`, `version: 1`, `appVersion`, an optional `name`, an `images` table of base64 data URLs and the rig. Any other `version` is refused. The parser is `src/lib/formaquestion/mascotCard.ts`.
  - **Design System:**
    - **The guide documents the Breadcrumb Picker and shows it live in a new Breadcrumb Picker reference.** Open `#dev?modal=designSystem&tab=breadcrumb-picker` to see default, picked, no breadcrumb, disabled, empty and no-match states. Lists of world content use the Breadcrumb Picker, and short fixed option sets keep Select.
    - **The guide documents the Preset Header and shows it live in a new Preset Header reference.** Open `#dev?modal=designSystem&tab=preset-header` to see both widths, the built-in state and every reachability badge state. `PresetHeader` takes a `layout` of `wide` or `narrow`, and `EndpointReachabilityView` draws a badge with no probe.
    - **The guide documents the Landing Pulse, the ring a Take Me There landing pulses once, in a new reference.** Open `#dev?modal=designSystem&tab=landing-pulse`, pick a row, and press **Play Landing**. `pulseLanding` in `src/lib/landingPulse.ts` adds the class and removes it when the animation ends.
  - **`node scripts/buildGate.mjs <commit>` runs the production build only when a change since that commit can alter the bundle.** A change to tests, test helpers, `docs-internal/specs/`, `docs-internal/notes/` or `docs/Changelog.md` skips the build and prints why. Any other path runs `npm run build`, and the script lists the paths that forced it.
  - **`node scripts/affectedTests.mjs <commit>` runs only the tests that your changes since that commit can affect.** It runs `vitest related` and adds files the import walk can't see, such as `?raw` imports and fixtures read by path. Config or lockfile changes run the full suite. `--list` prints the selection.
  - **`node scripts/changedLint.mjs <commit>` lints only the files changed since that commit.** It lints everything when the ESLint setup changed. `npm run test` and `npm run lint` still run everything.
  - **`npm run typecheck` reuses the last run's work, so a warm check takes about 4 seconds instead of about 21.** It runs `tsc --noEmit --incremental` through `scripts/typecheck.mjs`. A new ticket worktree first copies a seed from the main checkout on the same drive. The script prints whether the run was cold, warm or seeded.
  - **A ticket branch writes its changelog entry as a fragment in `docs-internal/changelog.d/`, and prepare folds it in.** The fragment names its bucket on line 1. A lead that is already unreleased gains only the new sentences. The `union` merge driver is gone, and a direct changelog edit on a ticket branch is refused.
  - **A native scrollbar in app source now fails the tests.** A source file with a native overflow scroller must use `ScrollArea` or carry a `scroll-guard: allow` comment that names its Design System exception. Every existing native scroller carries one.
  - **`buildVariableTree` in `src/lib/statCodeVariableTree.ts` builds the stat code Variable menu as a drill-down tree of globals, world names and fields.** Each field inserts a complete path. A test runs every field's path in the stat code sandbox and fails when one throws or names the wrong entry.
- **⚙️ Backend**
  - **A help-code probe checks that Formaquestion's Code rider brings back stat code that runs.** `help-code-probe.cli.ts` runs each code fence in the real stat-code sandbox. The `rider` arm sends the Default rider, and the `control` arm sends an empty one. On the cloud default model, code answers run 86% of the time (control 3%).

#### 🔧 Fixed

- **👤 User-facing**
  - **Settings:**
    - **The Continue the Story ⓘ help in Settings says the button puts its text in the action box to send.**
    - **Settings now reads the Context Window from a llama.cpp server.** Each detected value stays with its endpoint and model.
    - **In Settings → Endpoints → Text, Reset AI Endpoint sits in the tab's footer, so you see it without scrolling.** The help and status lines on the Text and Image tabs are clearer. The Max Output checkbox reads **Override Endpoint Limit**. The **Negative Prompt** field shows example tags.
    - **Turning off Enable Image Generation keeps the Image tab in place and shows "Image generation is off".** The settings stay hidden and keep their values. The preset list and its buttons turn off too, and only **Enable Image Generation** stays usable.
  - **Bugs and Suggestions:**
    - **Every Bugs and Suggestions list opens on the threads that still need work.** Bugs open on Unresolved and Suggestions on Still Open. The Feedback dialog has a new **Status** filter, so **All statuses** brings closed threads back.
    - **In Bugs and Suggestions, Back from a thread returns to the page and scroll position you opened it from.** When the page no longer exists, the list shows the last page. Before, Back always returned to page 1.
  - **World Editor:**
    - **The World Editor opens a world file that has no `id` field.** Before, loading such a file blanked the whole app.
    - **In a chip's pop-out, the Label, Header, Prepend and Append fields keep the cursor where you type.** They keep every key you press.
    - **In a trait's Requires field, the Add Requirement list keeps each name readable when its group path is long.** A path of three or more parts shows only its first and last, as in "Lore › … › Deep". Point at the row to see the full path.
  - **In Game:**
    - **Placeholders in the library entities and dictionaries you add at Enter World now show their values in the story.** Before, their chips read empty in narration. Each value is rolled once and stays the same for the whole playthrough, after a save and a reload too.
    - **Stat code now reads the played persona's traits correctly, through `persona.traits`.** `traits` lists only the world's own traits. `persona.traits['Scarred'].enabled = false` switches the persona's trait off. `persona.name` gives the persona's name. The code editor completes the persona trait names.
    - **Scene images now draw the persona you play.** The tag pass lists the persona with the other people in the picture and uses the persona's Image Tags. The planner decides when the player is in the picture; with planning off, the persona is always drawn.
  - **Backup & Restore:**
    - **Backup & Restore saves and restores a library backup of any size.** Restore reads one item at a time in the background, so the app keeps responding. It skips an item that already exists unless you choose to overwrite it.
    - **Backup & Restore stays inside its window when an item has a long name.** A long name shortens with "…", and the list uses the app's thin scroll bar.
  - **Prompts:**
    - **The Persona chip sends the active traits of the persona you play inside the persona's block.** It does this as the Entities chip does for each entity. Full content lists each trait's AI-Facing Description under its name, and Summary gives one "traits:" line of names.
    - **When the Location, Entities or Persona chip sends an authored AI Summary, the AI reads it under "summary", not "description".** This applies in every format. A chip set to Summary still sends the full description, under "description", when no summary is written.
  - **The built-in engine loads on the GPU you pick in GPU Device on a machine with an integrated GPU.** The engine looks up each card's real device number before it loads. If it gets another card, the load stops with a message that names both. The engine updates to node-llama-cpp 3.22.1 with llama.cpp v0.5.0.
  - **The wiki's World Format page lists every world file field, with steps to add a stat, trait or entity.** It shows the chip form for hand-written text and which older fields still load. It covers placeholders, Blueprints, links, persona marks and openings on locations.
  - **A search in a multi-pick list shows its matches when you type over the old search.** This works in lists such as a location's entities.
  - **Semantic Memory, Semantic Lore, Scene Recall and Diary Recall load the files that run their model from the app.** Before, each load downloaded these files, about 21 MB, from cdn.jsdelivr.net, even with the model already downloaded.
  - **Long dialogs keep their title and buttons on screen, and only the content between them scrolls.** This covers the adult content check, the policy prompts, **Send Feedback**, **Edit This Report**, event announcements and **Custom Code Execution**. These dialogs use the app's thin scroll bar.
  - **The app and the formamorph.ai account pages open in your theme from the first frame.** This covers your color preset, and your saved theme on the account pages.
- **🛠️ Developer tooling**
  - **The Enter World tests in `MainMenu.entry.test.tsx` finish inside Vitest's 5-second limit during a full `npm test` run.** `EnterWorldFlow` holds the setup choices, so a pick renders only the setup dialog. A test fails when a pick renders the whole main menu again.
  - **The Stat Code guide's last example now closes its code block, and a docs check fails on any unclosed one.** The help window sends that section to the model as written. The check names the page and line.

</details>

---

<details>
<summary><strong>✅ 3.1.2 — Released 2026-09-30</strong> — Image attachments — contest likes hidden until results — two-column profiles — faster Community Creations — help and wiki that match the app (click to expand)</summary>

### Minor Changes

#### ➕ Added

- **👤 User-facing**
  - **In Community Creations and on profiles, a contest entry shows its like count as a dash until the winners are announced.** A tooltip says when the likes will show. The heart still likes and unlikes the entry. The author sees the number, with a tooltip that says only they see it. A sort by likes puts hidden entries with the entries that have no likes.
  - **A profile lists the author's work in two columns, most recently updated first, in the game and on formamorph.ai.** Phones show one column. The profile window is wider and has less empty space around its content. A line sets Prompts apart from the other kinds, as in Community Creations. The list opens on the kind of work the author updated last.
  - **Turn on Image Attachments in Settings → Output to attach up to 4 images to an action, and the AI gets them with your text.** An attach button beside the action box opens a file picker. You can also paste an image into the box or drop image files on it. The images wait above the box, where you can remove one, and leave with the action when you send it. Each prompt has an **Include Attachments** option on its **Options** tab. **Narration** has it on, and every other prompt has it off. The option travels in a shared preset. An image over 1568 px on its long side is shrunk to that size, and every image is sent as JPEG. Your past actions show their images, and a click opens the image viewer. **Re-generate Narration** sends the turn's images again, and with the setting off it sends none but keeps them. **Edit** on an action keeps its images and lets you remove one. A model that can't read images returns its error in the usual error toast. The bundled local engine can't read images, so it runs the turn on text and shows one warning per session. A save keeps the images, so a loaded save shows them again, on any machine.
- **🛠️ Developer tooling**
  - **`VITE_FM_HOLD_UPDATES=1` makes the dev server hold every edit until you apply it from a bar at the top of the page.** The bar names the changed files and says whether they are styles only or code that may reset what's open. **Apply** swaps them in without a reload. When a change needs a full reload, the bar shows **Reload** instead.

#### 🔧 Fixed

- **👤 User-facing**
  - **Community Creations:**
    - **Community Creations shows its window at once when you open it again, and the cards fill in after.** Before, the window waited for every card to draw, which took over a second on a slow device. Scroll, search, and **Back** stay responsive while the cards draw. When the latest catalog arrives, only the cards that changed draw again. Tooltips now share one popup, so every screen with many tooltips draws faster, not only this one.
    - **In Community Creations, press Tab to reach a card's name, then Enter or Space to open its details window.** Before, a card opened only with a pointer. Clicking the card works as before, and the like, download and hide buttons do not open the card.
    - **In Community Creations, a contest's entries stay shuffled while the contest is judged, and sort by likes only after the winners are announced.** Before, judging put the most-liked entries first, which gave away the like order. The winners still lead once announced.
    - **A listing's details window always shows the Changelog | Comments switch, so the right column no longer jumps when the window opens.** **Changelog** stays dimmed until the listing has entries. On your own listing it works at once, so you can start a changelog. The window reads the entry and comment counts from the catalog, so **Changelog** works at once when the listing has entries, and the comment count shows while the comments load. Gray rows hold the place of the comments, and a listing with no comments shows its empty message at once. A tab you press while the window loads stays selected when the listing details arrive. **Linked Content** and **Compatible Worlds** now sit at the end of the left column, so when they arrive they push nothing above them.
    - **A listing's details window in Community Creations fills in sooner: a listing you opened before shows its details at once, and a card you rest on starts to load before you open it.** The latest details replace the ones kept from before when they arrive. If the server doesn't answer, the details you saw last stay on screen. A listing deleted or hidden since your last visit doesn't show them. Signing in, signing out or switching accounts never shows you details kept for someone else. Declining the age gate clears them with the rest of the Community Creations data on your device. Keyboard focus that rests in a card loads it too. Moving across cards loads nothing, and touch never loads ahead.
    - **On formamorph.ai, declining the adult-content warning clears the Community Creations catalog, images and listing details saved on that device.** The same happens while the warning is unanswered. Before, only the game cleared them, so a reader who declined on the site kept them.
  - **Help and Wiki:**
    - **The World Editor's Overview tab has a ? help button, and the wiki's Overview, Openings, Stats, Entities, Locations and Dictionary pages now match the editor.** Each page starts with numbered steps for common tasks. Before, the Entities page said `{{char}}` imports as plain text. The Stats page named chip options that don't exist, and it said Regen adds once per turn. The Dictionary help said to separate keywords with commas. The **?** help for entities, aliases, locations, location pins, stats and the dictionary now links to its section of the page.
    - **The wiki's Traits, Placeholders and Personas for Authors pages now match the World Editor, and each now has numbered steps for common tasks.** Before, the Traits page put **Requires** on the wrong tab, put **Link To…** on the wrong tab, and named a **Begin** button that doesn't exist. The **?** help for traits, stat changes, stat availability, placeholder pins and placeholders now links to its section of the page.
    - **The ? help in the Memories dialog, the in-game Entities tab, a stat's Code tab and the linked-content dialogs now matches the app.** **Learn more** opens the matching section of the wiki page. The Memories help names each button by its tooltip. The Entities help says you can also remove an entity you added under **Library Additions**. The stat code help says `traits` holds the world's own trait list, not traits an entity owns. The wiki pages for Memory, Entities, Personas, Connect Your Own AI, Install on Android, Text Formatting, the Stat Code Guide and Linked Content gain numbered "How to…" steps and now match the app.
  - **Image generation with a blank Endpoint on A1111, ComfyUI or InvokeAI calls `http://localhost` on that server's port.** Before, it called `127.0.0.1`, which fails for a server that listens only on IPv6.
  - **In the World Editor, the buttons that write a summary, image tags or the other description work on models that think before they answer.** Before, a thinking model such as DeepSeek V4 Flash on Novita used up the reply on thinking, and the button failed with "Empty summary response." The buttons now switch thinking off on every endpoint that allows it. They also use your endpoint's sampler and Max Output settings, like the prompts in play.
- **🛠️ Developer tooling**
  - **Image presets from `VITE_DEFAULT_IMAGE_PRESETS` reset to their `.env` values and follow later `.env` edits.** A preset now saves only the fields you change. Each other field reads its `.env` entry on every load. Before, **Reset** went to the built-in defaults, and a `.env` edit never reached a preset that was already saved.

</details>

---

<details>
<summary><strong>✅ 3.1.1 — Released 2026-09-30</strong> — Persona entities own stat traits — trait links point only at Blueprints — Custom Persona stats at game start — Novita thinking switch — whole words in tables (click to expand)</summary>

### Minor Changes

#### ➕ Added

- **👤 User-facing**
  - **In the World Editor, a Playable, Persona-Only or Custom Persona entity can own traits with Stat Changes and Stat Availability.** They apply while the player plays as that entity and reverse on a switch. Drag a stat trait or a group holding one onto the entity, or detach a link, and the stats stay. Such a trait has a Stats tab with a line that says when its stats apply. Any other entity still refuses stat traits. Remove an entity's persona mark, and its stat traits stay, but their stats do nothing. A character card keeps an entity's own stat traits. The Test Bench checks them like any other stat trait.

#### ➖ Removed

- **👤 User-facing**
  - **In the Traits tab, a trait link can point only at a Blueprints trait or group, never at a top-level one.** **Link To…** shows only on Blueprints items. A drag of a Blueprints item out of Blueprints is refused while an entity links it or something in it, and the notice names those entities. Removing the Blueprints group turns each link into it into that entity's own trait and deletes the linked originals. Unlinked Blueprints traits move to the top level. The confirmation gives the link count and names each cast entity whose copies lose their stat changes. A world made with 3.1.0 loses its links to top-level traits, with their overrides, when it opens. A character card's link binds only to a Blueprints trait or group, by id or by name.

#### 🔧 Fixed

- **👤 User-facing**
  - **World Editor:**
    - **In the Traits tab, dragging a top-level trait or group onto an entity moves it to that entity in Basic and Advanced alike.** Before, Advanced tried to link it, and the Custom Persona entity refused it because the player already had it.
    - **The Test Bench's pinned placeholder check reads traits an entity owns.** Before, it read only the world's top-level and Blueprints traits.
  - **A new game as None applies the Custom Persona entity's stat traits.** Their Stat Changes now land at the start and show in the Enter World preview. Before, the stats they turned on opened at their authored value.
  - **On Novita, DeepSeek V3.1 and later and GLM 4.5 and later stop thinking on prompts with Native Reasoning off.** Short passes such as Location Change and Time Passed no longer fail with "The model reached its token limit before it wrote an answer." Each request sends Novita's `enable_thinking: false`.
  - **Tables in narration and world descriptions wrap only between words.** A narrow column no longer splits a short word such as a name across lines.

</details>

---

<details>
<summary><strong>✅ 3.1.0 — Released 2026-09-29</strong> — Tools the AI can call during play — traits on entities, trait links and Blueprints — trait requirements, pick counts and Always On or Hidden traits — Custom Persona and Self openings — Emberwatch world — Authoring Tour — Error Details on every error toast (click to expand)</summary>

### Minor Changes

#### ➕ Added

- **👤 User-facing**
  - **Tools:**
    - **Settings → Advanced has a Tools tab that lists your Tools and which prompts offer each one.** It sits between Prompts and Endpoints. Every preset lists the built-in Tools and your own under **My Tools**. Select a Tool to read its description and the schema the AI receives.
    - **In the Tools tab, each Tool's Enabled box and Offered To list set which prompts send it.** **Enabled** turns a Tool on for the preset in the tab's **Preset** selector. **Offered To** picks the prompts that send it. **Max Calls per Request** sets how many calls it gets in one request.
    - **The Tools tab's Duplicate, Delete, Import and Export buttons manage your own Tools.** **Duplicate** copies a built-in Tool into My Tools as `<name>_copy`. **Delete** removes one of yours from every preset. **Import** and **Export** move Tools as a `tools.json` pack.
    - **A prompt preset you export or publish carries copies of the Tools it turns on.** Importing it adds each Tool whose name you don't have, turned on for that preset only. When you already have that name, the preset turns yours on. A warning shows when it adds a Script Tool.
    - **The Tools tab's New Tool and Edit buttons open an editor for your own Tools.** **Definition** holds the name and the description the AI reads. **Add Outline** starts the description with Purpose, Use when, Input and Output. **Parameters** sets the values the AI passes. A built-in Tool has no **Edit**.
    - **The Tool editor's Handler tab picks Lookup, Template or Script as what the Tool runs.** **Lookup** finds entities, locations or dictionary entries by one parameter. **Template** returns text you write with parameters as chips. **Script** runs code with completions for `args`, `world`, `scene` and `placeholders`.
    - **Try It in the Tools tab runs a Tool before you save it and shows what the AI reads back.** It takes one value per parameter. It runs on the world you have open, or on a sample world outside a game. A script error shows as a plain message.
    - **During play, the AI can call the Tools your prompts offer and write with what they return.** Each prompt sends its enabled Tools to an endpoint and model known to take them. Narration streams in the same as without Tools. **Stop** ends a tool round like any other request.
    - **With Show Silent Requests on, play shows a Looking up… line and AI Context shows each tool round.** AI Context lists each round's calls, arguments, results and reasoning. With the setting off, you see neither.
    - **Settings → Output has a Tools switch that turns every prompt's Tools on or off.** It's on by default and marked Experimental. Each Tool still needs its own **Enabled** box. The row is dimmed when your text endpoint doesn't support Tools.
    - **A built-in `roll` Tool lets the AI roll fair dice.** The AI sends dice notation such as `2d6+1` and gets back each die, the modifier and the total. It's off on every preset and offered to narration.
    - **Every preset lists the built-in Tools `get_location` and `get_dictionary_entry`, turned off.** `get_location` finds a location by name and returns its full description. `get_dictionary_entry` finds an entry by its name or any trigger keyword. Your own dictionary **Lookup** Tools match entry names too.
    - **Every preset lists `recall`, a built-in Tool that searches the story's memories, turned off.** The AI passes a few words about a past event and gets up to five matches, each with its turn number. It searches turn memories and character diaries. It finds nothing while **Memory Digests** is off.
    - **With Semantic Memory on, the `recall` Tool finds a memory by its meaning as well as its words.** So "the promise to her" can find "agreed to escort Mira to the ferry". While the embedding model isn't loaded, every match is by words, so recall never waits for a download.
    - **A Script Tool can read each placeholder's value in this playthrough.** `placeholders["Hair Color"]` gives a shared placeholder's value, with pins, rolls and nested chips resolved. Each entity and dictionary entry carries its own placeholders the same way. A script can't change a value.
  - **Blueprints:**
    - **In Advanced, dragging a world trait or group onto an entity in the Traits tab links it.** One trait then serves many entities. The link reads the original live, so an edit to the original reaches every link. A linked group shows the original's traits and keeps its pick-one rule.
    - **With Advanced off, dragging a world trait or group onto an entity in the Traits tab moves it there.** The entity then owns it. The move is refused while any entity links the item, or while a trait in it has stat changes.
    - **Link To… on a world trait's or group's details links it to entities without a drag.** It lists your entities by group, and the list stays open so you can link several. An entity that already has the trait can't be picked.
    - **A trait link's This Link section changes the linked trait for that entity alone.** It sets **Enabled by Default**, **Player Can Toggle In-Game**, **Requires**, **Stat Changes** and **Placeholder Pins**. A changed field shows **Reset**. **Edit Blueprint** opens the original, where an edit reaches every link.
    - **Detach turns a trait link into the entity's own copy, and Remove Link leaves the original alone.** **Detach** gives the copy new ids. Deleting a linked trait or group asks first and names how many links go with it.
    - **At Enter World and in play, an entity's page lists its trait links where the author placed them.** One trait linked by two entities is a row on each, and picking it on one leaves the other alone. A linked trait's stat changes apply only to the persona you play.
    - **In Advanced, the Traits tab's + menu adds a Blueprints group for traits you only link.** Traits under Blueprints aren't offered at Enter World or in play. They reach play only through links. Removing the group moves its traits to the top level after a confirmation.
    - **In Advanced, the Placeholders tab's + menu adds a Blueprints group, and each placeholder in it is a blueprint.** The group stays at the top level and holds world placeholders and folders. A drag in or out is refused while something uses the placeholder, and a note names each use.
    - **On the Placeholders tab, each entity gets its own copy of every blueprint placeholder its traits pin or place.** You never make a copy by hand. A copy shows under its entity, named like `Albus.Class Garb`. An untouched copy goes away when nothing needs it.
    - **On the Placeholders tab, a blueprint copy opens as a value list you change for that entity alone.** Reword a value, change its weight, remove it, or add values of your own. A changed value shows **Reset**. Values the blueprint adds later show in every copy.
    - **A blueprint chip in a world trait's text reads the copy of whoever has the trait.** Each entity with the trait reads its own copy in play, at Enter World and in the AI's context. The chip shows a link icon. Fields outside trait text and blueprint values refuse it.
    - **A trait pin on a world placeholder sets each bearer's own copy in play.** So Albus's Paladin sets Albus's garb, and Mira's sets Mira's. A bearer with no copy sets the placeholder itself.
    - **A character card or library entity carries the blueprints its copies read.** In a world with a blueprint of the same id or name, the copy follows that blueprint. Without one, the copy becomes the entity's own placeholder.
    - **The Test Bench checks each entity's linked traits and blueprint copies.** An error names a link that can never unlock. Warnings flag links that add nothing, pins on removed values, missing copies, and blueprint chips in fields that refuse them. **Open** goes to the problem.
  - **Entity Traits:**
    - **An entity can own traits and trait groups in the World Editor.** In Advanced, the entity's **Traits** tab holds them, and the entity gets a node in the **Traits** tab. Drag the node into one of the world's groups or anywhere at the top level. Owned traits don't change stats.
    - **Trait requirements work across owners, so an owned trait can require a world trait and the reverse.** The **Add Requirement** list shows an owned trait as "Ash's Tamed". A trait dragged to another owner keeps its id, so its requirements still work.
    - **An entity's World Editor Persona setting can be Persona-Only, so it exists only while you play it.** In Advanced, the **Persona** control offers **Cast**, **Playable** and **Persona-Only**. When you play someone else, the entity is out of the scene, and its openings never draw. Use it for a blank slot such as "Custom Character".
    - **The World Editor's Custom Persona role gives an entity's traits and links to a player with no world persona.** It applies when you play with no persona or a library persona. The entity never joins the cast. One entity per world can have the role, set from its **Persona** control in Advanced.
    - **At Enter World and in Change Persona, the Custom Persona entity stands in None's place with your own name.** Pick it, and fill **Name** and **Description**. **Name** replaces the entity's name in the story, and **Description** follows the author's. A save keeps your entry. A world without the entity keeps **None**.
    - **In Advanced, the Traits tab's + menu adds a trait or group straight onto an entity.** **Add Trait to Entity** and **Add Group to Entity** open a list of your entities by group. The new item lands at the end of that entity's traits and opens for editing.
    - **The entity panel's Traits tab edits that entity's traits without leaving the entity.** In Advanced, it shows the entity's traits, groups and Links in the same tree as the **Traits** tab, with a search box and a **+** menu. Select a row, and its details slide in over the list.
    - **A trait requirement means the same bearer, or it can name a bearer.** "Smite requires Paladin" holds only when the entity with Smite also has Paladin. **Add Requirement** offers **Same Bearer**, **You**, or an entity that bears the target. A named requirement reads "Albus: Paladin".
    - **Enter World lets you pick the traits of every entity that owns some.** Each such entity has a page in the trait list, with its picture, name and description. Its default traits start picked. The entity you play is marked "You". Saves keep each entity's picks.
    - **The in-game Traits tab shows each entity that owns traits, and you can switch its traits during play.** The entity you play is marked "You". Locks and the banner work as for your own traits, and gates hold across owners. The banner and the story log name the owner, such as "Grey Wolf's Loyal to Paladins".
    - **The AI reads each entity's active traits, and the traits of the entity you play as your own.** An entity's full description lists its active traits, and its summary gets a "traits:" line. In a trait's text, `{{char}}` reads as the name of whoever has the trait.
    - **An entity's active traits pin placeholders in that entity's own text, on top of your traits' pins.** Your traits pin locations, the world prompt, narration and every entity's text. An entity's own traits pin its name, descriptions and trait cards, and they win where both pin.
    - **A library entity's traits come with it into any world.** Character cards, **Save to Library** and world bundles carry an entity's traits, groups and links. On arrival, each requirement and link binds to the world's target by id, then by unique name. A requirement with no match stays locked.
    - **The library entity editor has a Traits tab with the World Editor's tree, search box and + menu.** Requirements there point only inside the entity. At Enter World, your library persona and each library character you add get a trait page with their defaults picked.
  - **Openings:**
    - **An opening card collapses to one line, and a list of three or more openings opens collapsed.** The line keeps every control, and you can drag it to reorder. Press the arrow to open a card. **Collapse all** in the list's header closes or opens every card.
    - **A placeholder with three or more values opens with its value cards collapsed in the Multiline editor.** A list of one or two values still opens expanded.
    - **Every Openings tab in the World Editor and the library has a search box and a + button.** Type in the box, and only the openings whose text matches show. Press **+** to add an opening.
    - **A persona's opening can be Self in the World Editor, so it starts the game when you play that persona.** Each persona opening has an **Others | Self** switch. When you play the persona, its Self openings replace every other opening in the draw. A persona with none starts on the usual openings. The library has the switch too.
    - **In Advanced, a location can have openings that draw when a game starts there.** A location's new **Openings** tab works like an entity's. Its openings join the draw only when that exact location is the start. A persona's Self openings replace them.
    - **On the World Editor's Openings panel, a Starting Location filter shows the openings that can come up at one start.** It replaces the **Chances At** picker. **All Locations** shows every opening. Pick a starting location to see only its openings, with their chances.
    - **The Test Bench's Opening tab has a Persona picker that shows which openings a game draws for that persona.** Pick a persona, and the pool shows its Self openings when it has any. **None** shows the Custom Persona entity's Self openings. The pool also lists the starting location's own openings.
  - **Authoring Tour:**
    - **The World Editor offers an Authoring Tour that walks you through making a world one field at a time.** The offer shows once. On a new world, the tour fills that world. On any other world, it starts a new one. Start it any time from **Settings** → **Data** → **Start Authoring Tour**.
    - **The Authoring Tour covers the Overview, two locations, an entity, a stat, a trait and a dictionary entry.** Each step has **Use Example**, which fills the field or loads one of the tour's own pictures. **Next** waits for a value you chose.
    - **The Authoring Tour's In Play pane shows each item as players see it and as the AI reads it.** It marks the step's field and updates as you type. Each AI block sits under the header your active prompt preset gives it. On mobile, **Show Effect** opens it as a bottom sheet.
    - **The Authoring Tour's dictionary step tests a line against the entry's trigger keywords.** In Play shows whether the entry fires, and on which keyword. **Try a Miss** and **Try a Hit** swap in a line without or with a keyword.
    - **The Authoring Tour saves your world after each step and picks up where you left off.** It keeps the editor in Simple while it runs. If you delete an item the tour added, it goes back to that add step.
    - **The Authoring Tour's last step offers Play, which saves your world and enters it.** The step before it points at the Test Bench flask. **No Thanks** on the offer retires it for good.
  - **Built-in Placeholders:**
    - **`{{char}}` in an entity's own text shows that entity's current name in play.** It works in the entity's descriptions, summary and openings, in any spelling. A renamed entity never leaves its old name in its text. Anywhere else, `{{char}}` shows nothing.
    - **The placeholder palette and the `{` menu list Player Name and Character Name first, under a Built-in heading.** Character Name shows only in an entity's own fields. Player Name shows in every text field that takes placeholders, except prompts. Type `{user` or `{char` to find them by their SillyTavern names.
    - **A SillyTavern card you import keeps `{{char}}` as a Character Name chip.** It works in the entity's AI-Facing Description and openings, so a rename reaches its text. The card's lorebook still names the character as plain text. Entities you imported before keep their text.
    - **In an entity's fields, the Preview tab shows a Character Name chip as the entity's current name.** It works in the World Editor, the world's Openings tab and your library. With no name yet, the chip shows its label.
    - **A placeholder you make from an entity's opening joins that entity's placeholders, like one made from its descriptions.**
  - **Trait Modes:**
    - **A trait group in the World Editor sets how many of its traits the player can pick.** **Pick Count** replaces **Exclusive** with **Any**, **Exactly One**, **Up to One** or **Custom**. At Enter World, a group short of its minimum keeps **Start game** disabled. In play, you can't switch off a trait that leaves its group short.
    - **A trait in the World Editor can be Always On, so it's active whenever its requirements hold.** The **Mode** control on the trait's Availability tab picks **Optional** or **Always On**. The player can never switch it. A curse can require a cursed item: pick the item and the curse arrives.
    - **A trait in the World Editor can be Hidden: it works like Always On, but the player never sees it.** The AI reads it, and its stat changes apply. Enter World, the in-game Traits tab, the turn log and the banner never name it. The Prompt viewer and the Test Bench show it.
    - **A trait link can set its own Mode, so one entity has a trait Always On while another picks it.** Open a linked trait and use **Mode** on its Availability tab. The link reads the original's Mode until you change it, and **Reset** puts it back.
    - **The Test Bench catches trait group pick counts that a player can't meet.** Errors flag defaults below the minimum, a minimum too few traits can unlock, and a minimum above the maximum. A warning flags more defaults than the maximum. The rule "Trait Group Multiple Defaults" is now "Trait Group Defaults Over Max".
  - **Trait Requirements:**
    - **A trait in the World Editor has an Availability tab with its checkboxes and a new Requires field.** **Add Requirement** picks another trait, any trait in a group, or a persona to play as. Requirements show as chips joined by "or". A requirement whose target is gone turns red.
    - **The Enter World trait step locks a trait until one of its requirements is picked.** A locked trait shows a lock and a line such as "Requires Paladin or Knight". Removing a requirement turns off the traits that need it, along the chain. A banner says what turned off and why.
    - **The in-game Traits tab locks a trait until one of its requirements holds.** Switching a trait off or changing persona turns off the traits that need it, with the same banner. Each gives back its stat changes. A trait turned off this way comes back when its requirement holds again.
    - **The Test Bench reports traits that can never unlock, requirements that point at nothing, and defaults that start unselected.** An error lists traits no pick can unlock, such as two that only require each other. An error names each requirement whose target was deleted. A warning flags a default that starts unselected with every persona choice.
  - **Morph Art:**
    - **Your library shows Morph art for an entity or Avatar with no picture.** Each one gets its own picture: its first letter made of goo, on a color picked from the entity. The same entity always gets the same picture. It follows your **Font** setting and your theme.
    - **A character card exported from an entity with no picture shows Morph art.** It replaces the initials on a flat color. Cards you already exported keep their initials.
    - **Community Creations shows Morph art for an entity or Avatar published without a picture.** It replaces the purple silhouette on the card, the details window and the author's profile. An entity you download shows the same picture in your library.
  - **Avatars:**
    - **The library's Avatars tab has a Detailed view, and each tab remembers its own view.** An Avatar's card text names the authors its file credits.
    - **An Avatar card's menu lets you pick its thumbnail: the image from the file, or a generated portrait.** Right-click an Avatar and pick **From File** or **Generated** under **Thumbnail**. **Generated** draws a head-and-shoulders portrait. Your next publish sends the image you picked. The Avatar file doesn't change.
    - **An Avatar's details start collapsed, and its Export and Publish buttons share one row.** The 3D preview gets the room. Open **Details** to read the author, format, size and license. **Export** and **Publish** sit side by side at equal width.
  - **World Editor Search:**
    - **The World Editor's Traits search finds each entity's own traits and Links, not only the world's traits.** An entity's trait or Link shows the entity's name first, such as "Ash › Tamed". Click a row to open its trait or Link.
    - **The World Editor's Placeholders search lists every matching placeholder: the world's, each entity's and each book's.** An entity's or book's placeholder shows its owner's name first, such as "Molly › Eyes". Each row has the same **Duplicate** and **Delete** buttons as its tree row.
    - **The World Editor's Dictionary tab and the library dictionary editor search their entries.** The list shows the matching books and entries flat, each entry with its book's name first. Each row keeps its tree buttons. In the library editor, **Add entry** names the new entry from the text.
  - **Placeholders Tab:**
    - **In the World Editor, an entity's or book's Placeholders tab has a search box and a + button.** **+** adds a placeholder named from the text. Select a row, and its details slide in over the list. A blueprint copy opens its copy editor.
    - **In the library entity and dictionary editors, the Placeholders tab has a search box and a + button.** **+** adds a placeholder named from the text. In an entity, a blueprint copy opens over the blueprint the entity carries, so you never change the blueprint.
    - **In the library entity and dictionary editors, the placeholder palette sits at the top of the right pane.** It shows on the Traits, Placeholders and Dictionary tabs, whether or not anything is selected. Click a chip to put the placeholder into the field you are editing.
  - **Publishing:**
    - **Community Creations refuses the default Avatar.** When you publish it from the **Avatars** tab, a message tells you to upload your own VRM. A copy under a new name is refused too, because the check reads the file's bytes.
    - **Publish World refuses a bundled world you haven't edited.** The publish dialog doesn't open, and a message tells you to edit the world first. Save an edit to the world's text, and it publishes as before. A world you made always publishes.
  - **Emberwatch joins the bundled worlds: a high-fantasy frontier keep built as an example RPG race-and-class system.** Build a character from a **Race** and a **Class**, or play **Albus** the Human Paladin or **Sylvie Thornwhistle** the Elf Rogue. Its readme ends with **How this world is built**, which names the world's example of each authoring feature.
  - **A world persona can name its own starting location, and Enter World selects it when you pick that persona.** In Advanced, a persona has a **Starting Location** dropdown in the World Editor. Enter World's persona picker shows "Starts at Old Road" under it. You can still change the location.
  - **The World Editor's Overview tab splits Persona Choice into Allowed Personas and Starts On.** **Allowed Personas** is **Any** or **World Only**, which offers no library personas. **Starts On** picks the persona a new player starts on. Worlds you made with Persona Choice load with the same behavior.
  - **The Markdown Guidance chip has a Definitions variant, and the Experimental preset uses it.** It lists the inline syntax the story displays, and what each one means to a reader. It gives no direction on when to use them. It's empty while **Markdown Formatting** is off.
  - **The World Editor's Overview tab labels its two descriptions Player-Facing Description and AI-Facing Description, each with an ⓘ tip.** Players see the Player-Facing Description on the library card, and the AI never reads it. The AI reads the AI-Facing Description on every turn. Saved worlds don't change.
  - **On mobile, a detail panel's back button is an arrow in the panel's own header.** The arrow leads the panel's tab strip, or its first row. Point at it to see the list it returns to. The placeholder strip above a panel starts collapsed on mobile.
  - **A world that placed in a contest wears its place as a gold, silver or bronze chip.** It shows on the community card, the library card and both details views. In Community Creations, clicking it opens that contest's tab.
  - **Community Creations and the library's Detailed view show entities and Avatars as wide cards with a tall image.** The tall image shows a face in full. The details window shows the image tall too, with the author, counts, dates, tags and download button beside it.
  - **Your persona always heads the in-game Entities tab, marked (You).** It shows in every scene and opens like any other entity: its picture in the side view, or its card.
  - **AI Context shows each request's raw reasoning in its own section.** **Raw Reasoning** sits between **Raw Input** and **Raw Output**, on the turn it was generated. Search finds text in it, and the export includes it. The thinking is never sent back in later turns.
  - **The Test Bench's Triggers tab says when an entry missed only because of Case-Sensitive.** An entry with **Case-Sensitive** on that finds its keyword in another case reads, for example, “bell” appears only as “Bell”. The entry still doesn't activate.
  - **In the World Editor, each Connection direction has its own Travel Hint, and the AI reads the one you travel.** A two-way Connection shows two boxes, **To** and **From** the other location. A link toggle beside them makes the top hint apply to both directions. Worlds you already have keep each hint in both directions.
  - **Each World Editor tab keeps its own selection.** Open a trait, go to Stats, and come back to Traits: the trait is still open. A search hit or a Test Bench finding selects its item on its own tab only.

- **🛠️ Developer tooling**
  - **Chip Values:**
    - **Chip Values is one module that turns a Chip Scene into a value for every scene-derived chip.** A Chip Scene is a plain value for one moment of play. A drift guard fails when a registry token has no value. The World Editor's Preview tab and the Opening instrument read it.
    - **The Settings Preview's sample chips come from Chip Values.** A small sample world in code becomes a Chip Scene through the authored adapter. The sample text uses play's layout, such as `Health: 82/100 (Bruised)` for stats.
    - **Play reads Chip Values through a live adapter.** A hook builds a Chip Scene from the playthrough, and a second one from a stat-code before box in flight. The game view's own context builder and the standalone scene-token function are gone.
    - **The Test Bench's AI Context instrument and the stat-update request read Chip Values.** Each AI Context block now shows the value its chip carries, and the Dictionary block joins Background and Foreground lore. The stat-update request renders its Stats chips through the module's Stats renderer. Neither decodes chip tokens anymore.
  - **Narration Tool-Call Probe:**
    - **The probe can open the model's thinking with authored text.** `reasoningPrefill` adds the thought-channel token and an opening sentence to the first request only. `narration-prefill.cli.ts` crosses two openers with a control, and records which entities each trial fetched.
    - **The probe measures reasoning kept between tool rounds.** `narration-reasoning-rounds.cli.ts` compares echoing the model's `reasoning_content` between rounds with removing it, and records the prompt tokens of each shape. `narration-selection-score.ts` scores a trial under the involved-entity rule.
  - **The World Editor's search box and + control are one shared widget that every editor list can use.** It holds the search term, renders the box and the + control, hands each add the trimmed text, and clears the box. The placeholder-aware match is a helper beside it.
  - **Every multi-select dropdown has Select All, and its Clear and Close buttons stay in view.** Select All shows in a location's **Entities**, an entity's **Locations** and a stat's body slider dropdowns. **Clear** and **Close** sit in a footer below the list.
  - **The library trait editor is one entity traits editor that takes a Trait Store, a layout, and its selection.** `EntityTraitsEditor` renders the toolbar, the tree or search list, and the detail panel, side by side or stacked. `ListDetail` gains a `stacked` option. The Trait Store's one-entity root is `entityRoot`.
  - **A bearer-resolution module answers which traits each bearer has, with links read live from their originals.** A world file can hold links, a Blueprints group, Custom Persona and persona-only marks, and requirement bearers. `resolveBearers` takes the world and persona, and returns each bearer's tree with links expanded one level.
  - **A blueprint-copies module reconciles every entity's copies in one pure pass, at load and after every editor write.** `neededCopies` names the blueprints each entity needs, and `copyNeeds` gives each need's first reason. `syncBlueprintCopies` creates missing copies and removes untouched ones nothing needs. It returns the same array when nothing changes.
  - **A blueprints module reads trait link overrides and placeholder copies live from their blueprint until edited.** One shape serves both: a blueprint id and a sparse override map. `effectiveRecord` lays the overrides over the blueprint. `lookupCopy` traces a blueprint id to the placeholder one bearer reads. `bindCarriedBlueprints` binds a carried entity's copies.
  - **An owned traits probe compares the AI context with and without entities' active traits.** `owned-traits-probe.cli.ts` gives two Sedge Landing characters and a world persona one trait each. It scores trait uptake in narration and the planner's roster, with leak, length and dialogue checks. `--linked` builds the same traits as links.
  - **A Markdown definition probe compares syntax definitions, usage guidance, and no formatting section in the Experimental preset.** It narrates calm, dialogue, and pivot scenes in Sedge Landing at paired seeds. It counts each defined syntax per reply, and counts stray syntax as false positives.
  - **A Playwright spec walks the whole Authoring Tour as a new author.** `e2e/authoring-tour.spec.ts` makes a world, takes every step, and checks the counter, **Next** and In Play on each. A stub answers the model calls. It runs under `npm run test:e2e` in about 12 seconds.
  - **The request layer runs a tool loop.** It sends Tools only to endpoints and models known to take them, and runs each streamed call through the caller's executor. A Tool's call limit, or the default of 4, ends the loop. A request sends at most 6 rounds.
  - **`npm run fingerprints` writes the list the server uses to refuse bundled worlds and default Avatars.** It fingerprints every git revision of every bundled world, and hashes every revision of both default Avatar files. A fingerprint skips stat code, so migration doesn't change it. A test fails when a bundled world's text is missing.
  - **The Grouped Context Actions reference shows the item-action section players see.** Its sample is a persona entity on the production entity card. The Main Menu and the reference build the default-persona item from one component. The guide's rule puts the item's own actions last, with **Delete** last.

#### ➖ Removed

- **👤 User-facing**
  - **A new world no longer starts with the World and Player trait groups.** Simple mode can't make or manage groups, so a new world's traits start in one flat list. Worlds that already have the two groups keep them.
  - **Semantic Memory, Scene Recall, Semantic Lore and Diary Recall no longer carry the Experimental flask.** Time in Memory, Measured Clock and the new Tools switch keep it.

#### 🔧 Fixed

- **👤 User-facing**
  - **Reasoning Budget:**
    - **A prompt's Reasoning Budget in Settings → Prompts adds thinking room on top of its Max Output.** The percent is a share of the endpoint's Max Output, so a prompt's **Max Output** row sets only its answer. With a 1,024-token endpoint, Milestone Select at 75% thinks in 768 tokens and keeps 300 for its reply.
    - **The Reasoning Budget slider runs from 50% to 200% and starts higher, so a model finishes thinking before it answers.** Narration starts at 150%, and every other prompt at 75%. A budget you saved below 50% loads as 50%. The readout shows tokens on every prompt.
    - **Formamorph stops a request once its answer passes the prompt's Max Output, without counting the model's thinking.** A cut narration ends on its last full sentence. An endpoint that sends the whole reply at once gets the same cut.
    - **An endpoint that takes no reasoning budget gets room for a long thought before the answer.** Its request allows the answer's cap plus twice the endpoint's Max Output. With **Inline** thinking, narration gets the same extra room.
    - **The story history leaves room for narration's thinking, so a long thought never overflows the context window.** The narration length guidance still counts only the reply.
    - **With the endpoint's Max Output off, the Reasoning Budget slider is disabled, and a note says to set it.** No budget goes out then. A prompt with its own cap allows three times that cap.
    - **A Claude 4.6 or earlier model always gets at least the 1,024 thinking tokens its API needs.**
    - **A thought your server cuts fails the turn with the Failed to process AI request toast, not an empty turn.** **View Details** shows the token limit the request sent. The cut thought is never sent to the model again.
    - **AI Context shows the limit each request sent in a Max Tokens chip beside its reasoning chip.**
  - **Error Details:**
    - **An image generation error toast has a View Details link to the full error.** For ComfyUI, it lists each failing node and what's wrong with it. For other providers, it shows the HTTP status and the full reply. **Copy** puts it all on your clipboard, with your Formamorph version, platform and system.
    - **The "Failed to process AI request" toast has a View Details link to your AI server's reason.** **View Details** shows the endpoint, the model, the HTTP status and the server's message, such as "model not found". A key or token in the endpoint URL shows as `[redacted]`.
    - **A failed delete, quarantine or release toast in Community Creations has a View Details link to the failed request.** It shows the route, the HTTP status and the server's full reply. It never includes your sign-in token.
    - **Error toasts in Feedback, Messages and Backup have a View Details link to the full error.** It shows the cause and any failed request with its HTTP status, then your version block. A toast that only asks you to fill in a field has no link.
    - **Error toasts in Settings, the library editors and Community Creations listings have a View Details link to the full error.** A failed save, import, comment, like or report shows its cause and any failed request. When several add-on reviews fail at once, it lists each add-on's reason.
    - **Error toasts in play, the World Editor, the library and downloads have a View Details link to the full error.** This covers a failed game save or load, world import, export, download or AI **Generate**. A failed turn whose AI request already has a link keeps its toast short.
    - **Error Details has a Report Bug button that opens a bug report with the error filled in.** **Report Bug** fills the title with the toast's message and the description with the details. It works in the main menu, the World Editor and play. When you're signed out, it asks you to sign in first.
  - **In Game:**
    - **A character who introduces themselves in dialogue shows in the Entities tab.** A self-introduction such as "I'm Freya" or "Call me" in a character's own line counts. A new character who introduces themselves joins your cast on sight. Your own introduction never counts.
    - **The persona picker shows each persona's portrait and player-facing description.** In **Enter World** and **Change Persona**, each persona shows a 2:3 portrait and up to three lines of its description. Square entity thumbnails crop from the top, so they show the face.
    - **Each character's planning and diary requests read that character's description with its placeholders filled in.** They sent the raw placeholder tokens before. The planning request runs with Staged thinking. Scene pictures built from a character's description fill them in too.
    - **Drawing a scene again uses the tags you edited.** **Draw again** and **Generate Scene Image** wrote new tags from the narration before, so a redraw after an edit used the old tags and the next one used your edit. Only **Re-roll tags** writes new tags now.
  - **Openings:**
    - **The Player Action | Narration switch on an opening card keeps its selected pill inside the switch.** The pill was taller than the switch and stuck out of it. Every switch of this kind now fills its pill to the height of its track.
    - **Openings is the last tab in the World Editor's entity panel.** It sat before Placeholders.
    - **The add button under an entity's openings in the World Editor names the entity.** It reads "Add Opening to Guide" instead of "Add Opening", so you see where the new opening goes.
  - **World Editor:**
    - **In the World Editor's entity and dictionary panels, the Placeholders tab's editor fills the panel at any window height.** The list scrolls inside the box, with its + button in place. The pushed panel on mobile does the same.
    - **A stat's default descriptors follow its name when you rename it.** Renaming a stat rewrites each "New Stat is low" style descriptor you haven't edited. A descriptor you wrote yourself stays as written. Stats already saved with the old text don't change.
    - **The World Editor's detail panel and the library's entity and dictionary editors keep their tab strip still while fields scroll.** It stays on the stat, entity, location, trait and dictionary panels, with the placeholder palette.
  - **Settings:**
    - **The Output tab's Native Reasoning row follows your active endpoint, not the prompt selected on the Prompts tab.** Every Global prompt follows that row. The prompt's own **Native Reasoning** control on the Prompts tab follows the endpoint that prompt is pinned to.
    - **Settings reads each new LM Studio model's reasoning and Tools support, even with the model left as `default`.** Formamorph reads LM Studio's model list again once per session, so a model you load in LM Studio replaces the last model's answers after a reload. The check costs one quick request and sends no test message.
    - **The Entities chip with Name content lists only who is in the scene in the Choices and re-roll prompts.** That variant read the whole location roster, past the presence filter the other variants respect. Every variant of the chip now comes from one enumerated set, so a new variant cannot miss the filter.
  - **The dark shade behind a card's name fades smoothly into its picture.** The shade had a visible line where it ended and faint stripes over dark pictures. It now eases out over a longer distance on library and Community Creations cards, and eases out on library tiles too.
  - **A changelog entry you write while an update uploads reaches the listing.** The publish attaches the entry as it is when the upload finishes. If the entry popup is still open then, the publish waits for **Attach to Update** or **Cancel**.
  - **A select's value starts at its left edge, however long it is.** A long value starts at the left, like a short one, and is cut off at the right.

- **🛠️ Developer tooling**
  - **Design System:**
    - **The Settings reference renders the production Display and Output sections, with the Simple/Advanced switch.** The sections run on local values built from the settings defaults, so a change writes no settings and downloads nothing. The font, reveal animation and theme preview dialogs open in the showcase.
    - **The Panel Tab Strip reference shows all five entity tabs, and each tab shows what it holds.** A test fails when a registry gains a tab with no body, or when a heading states the wrong tab count. The Design System guide lists the five entity tabs.
    - **The Narration Turn reference shows the Pages action line and the Stats panel's Edit Stats and Re-generate Stats pair.** Both are production components, `ActionLine` and `StatsActions`, that the game and the reference render. The pair is enabled on the latest turn and disabled on a past turn.
    - **The Prompt Chips reference shows Character Name, and its Preview reads the owning entity's name.** A sample entity owns a new Entity Description field, so the palette lists both Built-in chips. The Design System guide states the Preview rule.
    - **The Community Creation Cards reference shows an entity listing that the server flags as a stand-in.** The card draws its Morph art and never shows the stored file. The entity with no image stays, so the reference shows both ways to Morph art. The Design System guide states the stand-in rule.

</details>

---

<details>
<summary><strong>✅ 3.0.1 — Released 2026-09-23</strong> — Experimental prompt preset — headed prompt chips as self-contained sections — Prepend and Append on World and Dictionary chips — Night Pharmacy and Surveyor's Camp become places (click to expand)</summary>

### Minor Changes

#### ➕ Added

- **👤 User-facing**
  - **Settings → Prompts includes an opt-in Experimental preset with a minimal narration role and context definitions.** Each context chip carries its definition in Prepend, beneath its section header. Default, Simple, XML, and saved custom presets keep their current text. Experimental can change as testing continues.

- **🛠️ Developer tooling**
  - **A lore definition probe compares Background and Foreground Lore definitions in the Experimental preset.** It plants one standing fact and one scene detail in Sedge Landing. Then it scores uptake, contradiction, and intrusion into an unrelated turn for each definition arm at paired seeds.
  - **The narration tool probe compares lore-retrieval rules, preparation instructions, and tool-based or ordinary narration against saved trials.** Runners compare minimal and full prompts, lookup descriptions, and narration presets across greeting, object inspection, silent observation, and cached-lore scenes. Variants test decision notes, narration role and context alone, entity summary labels, retrieval before any mention, or an explicit entity definition, with separate vocabulary diagnostics, a fixture-example removal control, definitions beneath populated context headers, entity header/tool naming controls, a combined header/name/parameter/documented-output variant, an expanded-character selection comparison with upcoming-narration, inclusion, retrieval-before-planning, and appearance-prerequisite wording, continuation comparisons with prior reasoning omitted or an unrelated demonstration added, a reasoning-style comparison with identical demonstration narration, three-turn chains comparing concise and background-retrieval demonstrations, and complete paired outputs for review. Comparisons verify saved requests and loaded-model metadata, keep unrelated request settings fixed, and preserve every response. Ordinary narration rejects empty and truncated replies. LM Studio runs allow three minutes per request and remap outgoing call IDs for nine-character-ID templates while retaining original server responses in the evidence.

#### 🔧 Fixed

- **👤 User-facing**
  - **Prompt Chips:**
    - **World and Dictionary chips have Prepend and Append fields.** Text added before or after these chips can be seen and edited in the chip editor.
    - **Long Prepend and Append text can be edited normally.** Removed the 40-character limit that blocked changes to section definitions.
    - **A chip with a Header is a self-contained section.** It adds a blank line, the heading, and its content, and it ends its own line. Place headed chips back to back for one blank line between sections. An empty headed chip adds nothing. Line breaks you type stay as typed. Edit shows the frame with `↵` on otherwise empty lines. Location and Entity lists no longer add an extra blank line before the section that follows an empty one.
    - **Anatomy's Chips view keeps headed sections evenly spaced when sample values are empty.** An empty headed chip still shows its section frame. Inline chips keep their placement, and Resolved view still shows the exact request text.
  - **Slime Outbreak's Night Pharmacy and Veilwood's Surveyor's Camp are now places, not entities.** Each is a sublocation of the district or tree that holds it, so you can travel there. Unedited copies update on next launch.
  - **The website gallery and social preview show the updated interface and load fresh images after each screenshot update.** Captures use a 1600×900 viewport across all five palettes in light and dark themes. The gameplay image shows a submitted player action and its response, with Entities selected. The capture script rejects clipped action text, narration, choices or input and crowded tabs before saving the gameplay image. Website deployments give the gallery, thumbnails, and social preview content-based URLs so cached images do not hide new captures.

</details>

---

<details>
<summary><strong>✅ 3.0.0 — Released 2026-09-22</strong> — Personas and weighted openings — Open Chat and conversation layout — shared prompt presets and native reasoning controls — editable placeholder values (click to expand)</summary>

### Minor Changes

#### ➕ Added

- **👤 User-facing**
  - **Persona:**
    - **A Persona checkbox in both entity editors marks an entity you can play as.** It sits above **Type**. In the library it marks one of your personas. In a world it marks an entity the player can play as. The World Editor shows it in Advanced mode.
    - **Entity editors take pronouns and send them to the AI.** Both entity editors have a **Pronouns** field on the **Profile** tab. It takes free text, such as "she/her". Every entity with pronouns sends them to the AI beside its name and aliases.
    - **The library's Entities tab can show only your personas.** An **All | Personas** switch above the grid picks the view. The Personas view keeps your folders and tile sizes, and it never changes your layout.
    - **You can set one persona as your default in the library.** Right-click a persona in the **Entities** tab and select **Set as Default Persona**. A **Default** badge marks it. The default stays on this device and never goes into an export.
    - **World exports, character cards and published listings keep an entity's pronouns and Persona mark.** An import keeps both, so a shared persona arrives as a persona.
    - **Enter World opens on a Persona category where you pick who you play.** It lists **None**, the world's own personas and your library personas, each with its portrait and name. It shows only when a persona is available. Your pick goes with the new game.
    - **Enter World starts on your last persona pick for that world, then your default persona, then None.** Each world remembers your last pick on this device. **Quick Start** uses the same order.
    - **The game's side panel shows your persona, and you can change it mid-game.** A row above **Stats**, **Traits** and **Location** shows the persona's portrait and name. Select **Change** to pick again from the same list as Enter World. A save from before personas starts on **None**.
    - **You can play as one of a world's own entities.** A world entity with the Persona mark shows under **From This World** in the persona lists. The entity you play leaves the cast for that game. The AI reads that everyone in the world knows this person.
    - **A world's Persona Choice setting in the World Editor says who the player can be.** It sits on the Overview tab in Advanced mode. **Open** lets the player pick any persona. **Fixed** starts the player on **None**. **Cast** lists only the world's own personas.
    - **Saves record the persona you play.** A save stores a world entity, a library entity, or None. A library persona is read from your library each time, so an edit to it reaches the save.
    - **The staged planner treats the persona's name and aliases as the player, in place of trait names.** With no persona, it doesn't read a cast member that shares a trait's name as the player.
    - **A Persona chip in Settings → Prompts sends the persona you play to the AI.** The chip sends it at **Full**, **Summary** or **Name** detail. The built-in presets carry it. A custom preset or a world's own prompt gets the persona only when you add the chip.
    - **A Player Name chip lets world, entity, dictionary and opening text name the player.** Type `{` in one of those fields and pick **Player Name**. In play it reads as your persona's name. With no persona, it reads "you" in an opening and "the player" elsewhere.
    - **A library persona's own placeholders work in play.** Chips in your persona's name and description read the persona's own placeholders. Its Wildcards roll one time when you pick the persona and keep their values in the save.
    - **The Entities tab imports SillyTavern's persona backup.** Select **Import Entity**, then pick the backup `.json` file and your persona avatar images together. Each persona becomes a library persona, and a matching image becomes its portrait. A report lists what didn't match.
  - **Native Reasoning:**
    - **Every prompt has a Native Reasoning switch and a strength, in every Thinking mode.** The **Native Reasoning** row in Settings → Output is a checkbox beside a dropdown of the strengths your endpoint accepts. Each prompt's Options tab has the same switch, with **Global** to follow the Output row.
    - **Each prompt's Native Reasoning ships with its own default switch and strength.** Planning, Director, Character, Storyboard, Summary and Diary ship on at **Low** with a **25%** budget. Stat updates, location, time, scene tags, discovery, milestone picks and Choices ship off. Narration keeps **Global**.
    - **The Inline, Planning and Staged Thinking modes follow each pass's own Native Reasoning switch.** Under **Inline**, the narration call writes its own thinking block, so its native reasoning stays off. A level or **None** you set before loads into the switch as it was.
    - **The Reasoning Budget slider caps thinking on LM Studio as well as the built-in engine.** It shows on a prompt's Options tab when LM Studio reports a reasoning model. Every request carries that cap in tokens. A switched-off prompt sends a cap of zero.
    - **The AI Context viewer shows the reasoning fields each request carried.** Every captured request shows its effort level and its thinking cap beside its endpoint.
    - **Formamorph reads your server's own reasoning capability list instead of testing it.** It reads the lists that Ollama, a llama.cpp server and a cloud gateway publish. The strength dropdown lists only the strengths your server honors. Only an endpoint that publishes nothing gets one test request.
    - **A public model catalog tells Formamorph your model reasons before you take a turn.** For an endpoint that publishes nothing, Formamorph matches the model id against a catalog of about 7,800 models. A well-known reasoning model gets the right controls and no test request.
    - **Formamorph reads a model's replies to tell whether it reasons.** A reply that carries reasoning, in a separate field or a `<think>` block, shows the controls. A reply with no reasoning, after asking for a strength above **None**, hides them. Your server's published list always wins.
    - **Kimi models on a Moonshot endpoint get the reasoning controls their model id supports.** **k3** offers **Low**, **High** and **Max**, and its switch is locked on. **k2.6** has a working switch and no strength. No Kimi model shows the Reasoning Budget slider, because Moonshot takes no token cap.
    - **On OpenRouter, each model gets the reasoning controls it actually takes.** Formamorph reads OpenRouter's model list. A model that takes a thinking cap shows the **Reasoning Budget** slider. The strength dropdown lists only that model's efforts, so a pick never fails a turn.
    - **On a vLLM server, the reasoning controls appear after a reply carries the server's own reasoning.** Until then, Formamorph shows no **Native Reasoning** controls and sends no reasoning field. The built-in hosted endpoint is such a server, so its controls stay hidden. Its Thinking modes work as before.
    - **Anthropic endpoints get the reasoning controls their API takes, with no test request.** The strength dropdown doesn't show, because Anthropic ignores the effort level. Claude 4.6 and earlier show the **Reasoning Budget** slider. Claude 4.7 and later show the switch alone.
    - **Google Gemini endpoints get the reasoning controls their API takes, with no test request.** A 2.5 model shows the **Reasoning Budget** slider. A 3.x model shows a strength dropdown, and its switch is locked on because it can't stop thinking. Gemini 2.0 and 1.x show a short note.
  - **Prompt Settings:**
    - **Settings → Prompts navigation uses smaller subsection labels, a filled active row, and independent scrolling.** Indentation shows the hierarchy. The open prompt stays visible as context.
    - **Settings → Prompts heads every surface of a prompt with the line that says what it does.** The one-line description heads the Anatomy hub, the System Prompt editor, the User Message editor and the Options panel. The hub's how-to-read sentence moved behind its ⓘ.
    - **A Max Output row on a prompt's Options tab sets how many tokens that prompt may write.** It shows on capped prompts such as **Planning**, **Summaries** and **Choices**. Off, it reads **Auto** with the cap the prompt ships with. On, a slider sets the cap from 8 to 2,048 tokens.
    - **The Max Output setting belongs to the prompt preset, so a shared preset carries it.** It is read-only under a built-in preset. A shared preset from an older version imports with every row on **Auto**.
    - **The Reasoning Budget readout on a prompt's Options tab shows its token result beside the percent.** It follows the Max Output row.
    - **Choices, Stat Updates and Location Change send an output cap, so a verbose model stops before the endpoint's limit.** Choices ships at 256 tokens. Stat Updates sizes its cap from the world's stat count, and Location Change from its longest destination name.
    - **A Discover Entity prompt in Settings → Prompts holds the text that writes a new character's note.** It sits under **Story** after **Character** while **Describe New Characters** is on. It has a System Prompt, a User Message and a Max Output row.
    - **A Milestone Select prompt in Settings → Prompts holds the text that picks which turns stay in memory.** It sits under **Memory** while **Memory Summaries** is on. The reply lines the app reads are always added after the User Message, so an edit can't break them.
    - **Prompt-variable chips in Settings and the World Editor take a formatted Header.** Header appears above the chip's Prepend and Append controls. Its **Format** picks Markdown, Simple, or XML presentation. Empty values omit the section. Headers stay when you move, copy, save, or share a chip.
    - **Built-in presets hide empty single-chip sections in every style.** The XML preset keeps Traits and Player Character as separate sections. Markdown Guidance uses its editable Header in place of a fixed Formatting heading.
    - **Chip options open when you select a generated heading, closing tag, affix or chip.** Press Enter in an affix to add a line break, shown as ↵.
    - **Shared prompts that use a chip Header need an updated parser.** Existing custom prompts keep their authored text.
  - **Openings:**
    - **The World Editor's Openings panel holds several openings, and a new game draws one by weight.** Each opening has its text, a draw weight and the chance that weight gives it. Weight 0 keeps an opening without drawing it. The checkbox beside **Openings** turns the list off and keeps the text.
    - **An opening set to open as Narration becomes page one exactly as you wrote it.** Each opening has an **Opens As** toggle. **Player Action** fills the player's input box, and the AI writes page one from it. **Narration** starts the game at once with no narration request.
    - **Re-generate on page one draws an opening the player hasn't seen this session.** It starts the set over when all have been shown. Quick Start draws the same way, and loading a save draws nothing.
    - **Entities carry their own openings, drawn with the world's when the entity is at the starting location.** Both entity editors have an **Openings** tab after **Descriptions**, with the same rows as the World Editor's panel. Openings go with the entity in its character card and published listing.
    - **The Openings checkbox checks itself once the world or one of its entities has an opening.** A world with no openings reads unchecked and disabled, and plays the default opening. After that, uncheck it to bench every opening and keep the text.
    - **Adding an entity that brings openings checks the world's Openings checkbox.** A message names the entity. It works from **Add Entity**, from a character card, and from the library.
    - **The World Editor's Openings panel shows every opening in the world, grouped by owner.** The world's openings come first under **This World**, then one group per entity. You edit any row in place, and the change goes to its owner. Each row's chance is its share of the draw.
    - **Entities you pick at Enter World open the world with their own openings.** When a picked entity has an opening that can be drawn, the draw uses only the picked entities' openings. Otherwise the world's draw applies.
    - **SillyTavern cards import their greetings as Narration openings on the entity.** The first message and each alternate greeting become openings at equal weight, so page one reads as the card's author wrote it. In play, `{{user}}` reads "you".
    - **SillyTavern JSON and PNG card imports keep the creator as author and the tags in the library.** JSON cards keep their avatar URL as a linked image. You can edit the tags in the library.
    - **The Test Bench's Opening tab lists every opening a new game can draw, and what each sends.** It shows each opening's owner, **Opens As** kind and chance. A Player Action opening shows the first prompt. A Narration opening shows its text as page one, with no narration request.
  - **Narration Layout:**
    - **Re-generate Stats sits to the right of Edit Stats in the Stats panel, and both buttons have tooltips.** Pages and Chat share the controls. The button is disabled on past turns and while a reply or scene render runs.
    - **The Chat narration layout shows the story as a conversation.** Pick **Chat** under **Narration Layout** in Settings → Display; **Pages** stays the default. Your action shows as a bubble on the right, and the narration answers it at full width below.
    - **Chat's Jump to Latest button takes you back to the newest text.** It stays hidden before the opening narration. The stats, notes and other panels follow the turn you scroll to.
    - **Chat shows choices as unsent bubbles under the latest reply.** Each reply has its actions in an icon row and on right-click. Past replies offer **Rewind to Here**, and a right-click on your own line lets you edit it.
    - **Chat draws only the turns near the view, so a save of a thousand turns opens in a moment.**
    - **Pages shows each turn on a card with its actions in an icon row under the narration.** Your action is a quiet line above the narration. The row holds the turn number, and a right-click on the narration lists the same actions. A past page offers **Rewind to Here**.
    - **Pages shows unnumbered choices, and a staged choice takes the accent fill.** **Re-generate Choices** shares the **[Continue the Story]** row, or sits under the choices when Continue is hidden.
    - **Re-generate Choices waits for the latest turn's narration in both Chat and Pages.** This includes a turn that returned no choices.
    - **Generate Scene Image sits in More and the right-click menu in both layouts.** Click a scene image to zoom it, and point at it for the browse arrows and delete.
  - **Values Tab:**
    - **World Editor text fields with placeholders gain a Values tab beside Edit and Preview.** On **Values**, each chip opens in place on the value the Preview drew. A header names the placeholder and shows the value's place in the list, such as `2/3`. Settings prompt fields don't get it.
    - **Arrows on a Values tab header step through a placeholder's other values.** The Preview and every other field follow the step. A World chip moves all of that placeholder's World chips; a Unique chip moves only itself.
    - **The Values tab arrows step onto each pin a trait, location, stat band or value lays on a placeholder.** The header names the source, such as **Pinned by Trait: Sworn**. The counter counts values and pins together.
    - **Typing in an open value on the Values tab changes that placeholder's value everywhere.** Every field that uses it shows the new text at once, and the field's own text keeps the chip. Undo takes a value edit back.
    - **Typing in a pinned value on the Values tab rewrites the pin where it lives.** The edit goes to the trait, location, stat band or value that carries the pin. Every chip that reads that pin shows your edit.
    - **Editing keys on the Values tab respect each open value's edges.** The arrow keys step into an open value and out the other side. Backspace at its start and Delete at its end reach nothing outside it. Enter adds a line break.
    - **On the Values tab, only the active value shows an outline and its full label.** The active value holds your cursor or had its header pressed last. Other open values show their fill alone, so a field of many chips reads as text.
    - **An Edit Value button in a placed chip's pop-out opens the Values tab at that value.** One click puts the cursor at the end of the chip's value. The button doesn't show where there is nothing to type into.
  - **Prompt Presets:**
    - **Prompt presets you made have an Overview in Settings → Prompts that goes with them when you share.** **Overview** sits at the top of the prompt list. It holds **Author**, a markdown **Description**, **Tags** and **Models**. **Export** puts it in the `.json` file and the share code.
    - **The Overview's Tags and Models fields suggest values from your endpoints and Community Creations.** **Models** lists the models your endpoints report, or your installed models on the desktop built-in engine. After you browse Community Creations, both fields suggest values from prompt listings. You can still type anything.
    - **You can publish a prompt preset you made to Community Creations.** While you're signed in, **Publish** sits beside **Export** in Settings → Prompts. The listing holds the whole preset and never your endpoint routing. **Models** must name at least one model.
    - **Community Creations has a Prompts section with a Models filter for presets.** **Prompts** sits after **Avatars** in the section list. A prompt's details show its description, author, tags, models and Formamorph version. **Add Filter** has a **Models** field, and `model:` in the search box adds it.
    - **You can download a prompt from Community Creations and switch to it with one button.** **Download Prompt** adds the preset to your list and doesn't change your current preset. **Use This Preset** then makes it yours. When the author updates the listing, the card shows **Update available**.
    - **On a narrow screen, the preset actions in Settings → Prompts sit in one ⋯ menu.** The **Preset Actions** menu lists **Rename**, **Export**, **Publish**, **Reset** and **Delete**. A wide screen keeps the full row of buttons.
  - **Quoted Speech:**
    - **Quoted speech in the story shows in its own dialogue color.** Narration, your typed lines and the choice buttons color the text between double quotes. The color comes from your theme. **Quote Color** in Settings → Display → Accessibility turns it off.
    - **You can pick your own dialogue color for light mode and dark mode.** A color field under **Quote Color** sets it for the mode you're in. **Reset to Theme** brings back the theme's color.
    - **Quote Italic in Settings → Display → Accessibility sets quoted speech in italic.** It works with or without the color, and it's off by default.
    - **Only double quotes get the dialogue color, so apostrophes stay plain.** Straight and curly quotes both count. A quote the model never closes stops at the end of its line.
    - **Preview theme… lists the dialogue color beside a sample line of story text.**
  - **Library Editors:**
    - **The library entity and dictionary editors share one layout.** Both open at the same size, up to 1400px wide on a large screen, and their fields keep a readable width.
    - **The library entity editor has Entity and Placeholders tabs.** **Entity** holds the World Editor's **Profile**, **Descriptions** and **Openings** tabs, with the tags in a column beside them. It opens on **Entity** at **Profile**.
    - **The library dictionary editor puts the book's Name and Description on Overview.** They sit beside its author, tags and cover. Its **Dictionary** tab lists the entries, and a **+** button at the top adds one.
    - **The library editors put Author above Tags, and shared files keep the credit.** Author travels with entity cards, dictionary files and Community Creations uploads. Downloads fill a blank credit with the publisher's name.
  - **Likes:**
    - **The heart in Community Creations works without an account.** Press it on any listing to like it, and press again to take the like back. Likes are kept against this copy of the app, not against you. One connection can give one listing three likes.
    - **The likes you gave before signing in move to your account when you sign in.** A new account starts with the listings you already liked. A listing you liked both ways still counts once.
    - **A world you downloaded asks once, after fifteen turns, whether you like it.** A small card under the story offers **Like** and **Not Now**. Either press answers for that listing. Worlds that ship with the game, worlds you wrote and imported files never ask.
    - **The Privacy Policy covers liking a listing while signed out.** A **Liking while signed out** section says what such a like stores: a random id for that copy of the app, a salted hash of your network address, and a browser family. The hash is blanked after 90 days.
  - **Demo AI:**
    - **The built-in hosted AI endpoint reads Demo AI where it read Default, in Settings and the AI Context viewer.** It's a small free model for trying Formamorph with no setup. Older changelog entries call it the "Default" endpoint. Your selected preset and prompt routing stay as they are.
    - **A one-time dialog explains the Demo AI the first time you play on it.** It says a stronger model gives better narration. **Connect an AI** opens Settings on the Endpoints tab, and **Keep Playing** closes it. It doesn't show when your narration goes to your own AI.
    - **A Demo AI badge shows in the game view while the Demo AI writes your narration.** It sits beside the narration options in both layouts. Click it to open the dialog again.
  - **Library Folders:**
    - **A folder tile in the library's grid layout shows the top-left corner of the folder's own board.** Each member's art stands where it stands in the open folder, at its own size. A `+N` badge counts the members it leaves out. The detailed layout keeps the four-image mosaic.
    - **A library folder opens with a zoom into its tile.** Click a folder tile, or pick **Open Group**. The library board zooms toward the tile while the folder's board grows out of it to full size. The reduced-motion setting keeps the instant swap.
    - **Library in a folder's header zooms back out to the folder's tile.** The folder's board shrinks into the tile while the library board zooms back. The library returns at the scroll position you left.
  - **Contest Podium:**
    - **Two or more worlds can share a place on a contest podium.** Each row below the first in the Podium dialog has a **Tie With Above** checkbox. A tie takes no place away, so two worlds on 1st put the next one on 2nd.
    - **The Podium dialog's entry grid sorts entries by likes and marks ties.** Entries lead with the most-liked world, and every world level on likes is marked **Tied**. Level counts hold a fixed order, earliest published first.
    - **Worlds tied on a contest podium each read as a full win.** Worlds that share 1st place each carry the gold **1st Place** badge. The contest bar reads **2 worlds tied for 1st**. The podium band shows one card per placed world.
  - **Open Chat:**
    - **Open Chat is a new bundled world for talking with an entity from your library.** The world has no story, no stats, and one room, so an imported card's scenario is the only scenario. Existing installs get the world after the update.
    - **Open Chat's Reply Length, Style and Pacing traits set the chat's tone.** **Chat** style reads like a text thread, **Plain** like a short story, and **Literary** like a novel with you as the lead. You can switch a tone trait during play.
  - **The World Editor's Custom Prompts field takes placeholder chips, and play sends each chip's value in the prompt.** Type `{` and pick a placeholder, or drag one in from the palette. In play, each chip reads the value this playthrough rolled. This works in the narration, choices and stats prompts.
  - **Every placeholder chip's pop-out shows World | Unique, and says why it takes no choice where it can't.** For a placeholder that always draws the same value, both items are disabled. A line under them says Unique would change nothing until the placeholder can roll.
  - **A dictionary in the World Editor has Details and Placeholders tabs.** **Details** shows its name, description, **Enabled** switch and entry count. **Placeholders** holds the dictionary's own placeholders in a full-panel editor, in Advanced mode only.
  - **The World Editor tells you when it unlinks a copy whose library item is gone.** A message names the copy, or gives the count when there are two or more. The change leaves the world unsaved.
  - **The game view's side panel tabs have icons and fill the panel, and the narration sits in the exact center.** On a narrow window the labels hide and a tooltip names each tab. The **Stats** tab doesn't show in a world with no visible stats.
  - **Settings copy reads the way a person writes it.** Every setting line, option line and Prompts note starts with the verb or speaks to you, and uses contractions. What each setting does is unchanged.
  - **World Editor help reads the way a person writes it.** Field lines, ⓘ tips, empty states, Test Bench notes and help topics start with the verb or speak to you, and use contractions. What each control does is unchanged.

- **🛠️ Developer tooling**
  - **Open Chat:**
    - **A narration probe compares the Open Chat world's narration prompt with revision 1 or the built-in one.** `open-chat-probe.mjs` runs under `vite-node` with a card from `open-chat-cards.json`. It scores first-person voice, asterisk actions, name prefixes, reply length and the model leaving the chat. `--no-rider` sends the bare player message.
    - **A choices probe compares the Open Chat world's choices prompt with revision 1 or the built-in one.** `open-chat-choices-probe.mjs` reads each reply through the choices parser. It scores parse success, the player's voice, quotation marks, deed format, choice length and overlap. `--rescore` scores a stored run again and sends nothing.
  - **Persona:**
    - **A persona probe compares a persona with a player named in a trait.** `persona-probe.mjs` runs Narration, Choices, Summaries, Planning and Director on the same identity both ways. It scores stranger-name leaks, second person, the Cast's Player Character bullet, and the dialogue and length regressions.
    - **A world persona probe measures the line that tells the AI the world knows the player.** `world-persona-probe.mjs` runs Narration, Planning and Director on a played world entity, with and without the line. It scores name use, recognition, stranger treatment, second person and the Cast's Player Character bullet.
  - **The standalone narration tool-call probe can run the reviewed batch against LM Studio.** A local mode records the selected model and fixed seed in every request. The offline cloud preview and explicit cloud command stay. Scripted full-trial tests cover lookups, tool results, failures, budgets, cancellation and timeouts.
  - **Quote-color tests wait for the picker to close after Escape.** The check verifies dismissal before switching themes, including when the full suite delays popover cleanup.
  - **Built-in Header probes compare narration, planning, and choices output before and after template changes.** They use production rendering, committed test cases, sampler pins, and paired seeds.
  - **A stat-reasoning probe measures whether the stat pass should think.** `stat-reasoning-probe.mjs` runs the live stat-updates prompt over the gold cases under several native-reasoning arms. It scores relevance, and reasoning spilled into the answer that hits the output cap. The gold cases gain three idle turns.
  - **The dev event samples carry a tied contest beside one won outright.** `devEventSample('end')` serves a podium whose 1st place is shared, so the banner, results poster and contest bar show the tied form through `#dev`.
  - **A dev fixture boots a 1000-turn save in one call.** `#dev?view=gameViewer&fixture=thousandTurns` cycles real Sedge Landing narration with a scene image on every twentieth turn. `e2e/chat-scale.spec.ts` uses it to check Chat's open, pin, and scroll on a long save.
  - **A dev fixture starts a new game with a picked entity.** `#dev?view=gameViewer&fixture=pickedOpening` boots the white room with one picked entity whose Opening Action replaces the world's own, so the input box shows which pool the draw used.
  - **A dev hook names why a world reads as unsaved.** `__fmDev.dirtyDiff()` returns each path where the open world differs from its saved baseline, with both values, under the same comparison the Save indicator uses. An empty list means the world is clean.
  - **The contest e2e journey announces a tie through the Podium dialog and checks it on the player surfaces.** `e2e/contest-entry.spec.ts` builds a shared 1st through **Tie With Above**, then checks the contest bar, the podium band and the 1st-place badges. It runs under `npm run test:e2e`, outside the four gates.
  - **A Playwright spec measures the folder camera frame by frame.** `e2e/folder-fly-in.spec.ts` records the folder tile's and the region's rectangles once per frame and holds them to one pixel through a fly-in and a fly-out. It runs under `npm run test:e2e` in about two minutes.
  - **A shared ColorPicker component opens a saturation square, a hue bar and a hex field from a swatch.** It lives in `src/components/ui/color-picker.tsx`. Its popover is modal, so it works inside a dialog. The **Control States** reference in the design-system showcase shows it.

- **⚙️ Backend**
  - **Chip Editor:**
    - **The chip editor's Lexical library moves from 0.46 to 0.50.** It brings four releases of selection and clipboard fixes. Both behavior changes were checked against the app. 0.50 adds experimental named slots, which the **Values** tab uses.
    - **The chip editor keeps an open placeholder chip's value in a Lexical named slot.** `VariableNode` keeps its value in a `ValueBoxNode` shadow root under the `value` slot, so the field still serializes to its tokens. `OpenValuesPlugin` opens and closes chips in `history-merge` updates, so undo records no step.
    - **An open value's edges are decided by a pure module, and one plugin owns the keys.** `valueEdges.ts` cuts edge whitespace and reads whether a caret sits in an edge run, with no DOM. `ValueEdgesPlugin` registers the arrow and delete behavior. `OpenValuesPlugin` ejects edge spaces on every other caret exit.
    - **A relay carries a chip's flyout ask to the value that answers it.** `EditValueContext` holds `{ ask, asked, settle }`. `VariableChip` asks by node key, `PromptField` switches the tab, and `OpenValueChip` answers from its own mount. The ask outlives the opening render, because Lexical renders a decorator after its update listeners.
    - **A pure module computes an open value's outline and header place, and one plugin lays out the editor.** `openValueShape.ts` merges client rects into line boxes, traces them as one SVG path, and places every header in one pass. `OpenValueLayoutPlugin` feeds it measurements after every update, resize and `ResizeObserver` change.
    - **One pure rule decides an open value's active state, and the header pages over the view's position.** `activeValueKey(caretKey, fieldFocused, pressed)` lets the caret win, and with none the last header press stands. `OpenValueView` carries `pager: { index, count, step }`, so the header renders the position without parsing a string.
    - **A placeholder's pins are stops the Values tab steps onto.** `placeholderStops` lists a placeholder's values, then every pin row aimed at it, folding a pin that names a listed value into that stop. `openStopIndex` picks the stop a chip opens on. Play-time resolution never sees a step.
    - **An author draw reports which value laid each pin.** `drawPins` holds a `{ text, placeholderId, valueId }` record per pinned placeholder. `PlaceholderField` uses it to write a pin edit back to its carrying value. No export shape changes.
    - **`PromptVariantAxis` gains `readOnly` and `readOnlyHelp`.** The placeholder vocabulary returns the World | Unique axis for every known chip and marks it read-only where `placeholderRandomizes` is false. `promptVocabulary` is untouched.
  - **Native Reasoning:**
    - **One resolver fills the reasoning capability record and replaces the seven-request effort probe.** `resolveReasoningCapability(target, fetch)` walks the LM Studio, Ollama, llama.cpp and gateway model lists and returns the first record that answers. Only when none answers does it send one `reasoning_effort: "none"` request.
    - **The resolver identifies each source by its body shape, not its status code.** LM Studio answers a foreign path with HTTP 200 and an error payload. `probeMemo` records 404, 405, 415 and a 200 with an `error` key, so a foreign endpoint is asked once per session.
    - **The capability record names the endpoint's reasoning dialect, and a table spells every request.** `reasoningDialect.ts` holds one row per dialect, naming the budget key, the off spelling, and whether off is allowed. `reasoningDialectBody` writes the request slice from that row alone. The `unknown` row keeps the existing body byte for byte.
    - **`DebugEndpointInfo.reasoningFields` holds the reasoning keys each endpoint received.** The AI Context viewer reads them. A dialect that rejects off sends no reasoning field for a switched-off prompt.
    - **Reasoning is stored as a switch plus a strength and resolved per request kind.** `ReasoningSetting` and `PromptReasoningSetting` (`{ enabled, level }`) replace the plain level strings. `parseReasoningSetting` reads both shapes, so stored values and older shared presets migrate on read. `resolvePromptReasoning` returns `none` only for Inline narration.
    - **A first-party endpoint's own address names its reasoning dialect.** `reasoningIdentity.ts` holds one row per first-party API, with its hostnames and a model-id function. `reasoningIdentityAnswer(url, model)` sends no request, and `identitySource` runs first in the resolver chain.
    - **Anthropic has two dialect rows, because Claude 4.7 and later reject a manual thinking budget.** `anthropic-adaptive` sends `thinking.type: adaptive` and no budget, while `anthropic-budget` keeps `budget_tokens`. A budget under `budgetMin` is raised to it, or dropped when the output cap leaves no room.
  - **Quoted Speech:**
    - **One quote segmenter, one span class and one theme token drive the dialogue color.** `quoteSegments.ts` pairs double quotes in a run of text. `rehypeQuoteSpans.ts` wraps each quoted run in `span.dialogue-quote` after the sanitizer, skipping code. A `--dialogue` token lands in all sixteen theme blocks.
    - **`MarkdownRenderer` gains a `dialogue` prop that picks one of four module-constant plugin arrays.** This keeps Streamdown's per-block memoization intact.
    - **The quote settings write attributes on the document root, so a switch paints without a re-render.** `quoteColor` writes `data-quote-color`, and `quoteItalic` writes `data-quote-italic`. The active mode's custom color lands on the root as `--dialogue-custom`.

#### 🔧 Fixed

- **👤 User-facing**
  - **Prompt and Placeholder Chips:**
    - **Prompt and placeholder chips share dragging and undo in Settings → Prompts and the World Editor.** A palette drop creates one placement at the drop caret, including in empty and unfocused fields. A prompt toolbar targets its own field.
    - **A chip drag shows its drop caret inside the field on the target line.** Starting a drag doesn't insert a copy at the old caret. Crossing fields clears the previous insertion indicator.
    - **Dragging a chip over its own prepend or append text leaves the chip in place.** No drop target shows.
    - **Blank affix lines show a highlighted ↵ marker in Edit.** The stored text keeps its original line breaks.
  - **World Editor:**
    - **A field's Preview keeps a placeholder's drawn value when you re-spell that value on the Placeholders tab.** Every Preview shows the same value with its new spelling, where it used to draw a different one. Removing the value still draws a new one.
    - **The library editors use only the entity's or dictionary's own placeholders.** Parts of both editors read and changed the placeholders of the last world you opened. Each editor reads and writes only its own item's placeholders. The **Placeholders** tab is the one place to edit them.
    - **Selected text in a stat code field is readable.** The field tinted a selection with the theme's accent color, which left the text under it hard to read. It now uses a pale tint of your system's selection color, and the selected code keeps its syntax colors.
    - **Deleting a location in the World Editor removes it from every entity and Connection.** The delete took the location off the list only, and entities and Connections kept its id. The delete clears both, and its sub-locations move up one level. **Exit Without Saving** brings it all back.
  - **In Game:**
    - **The narration reveal's Move, Scale and Blur effects stay visible on a fast model.** A fast stream cut each word's animation to a frame or two. **Min fade duration** defaults to 250ms. Set it to **Unlimited** for the old pacing. An install that already ran keeps its stored value.
    - **An entity that stays in the scene stays in the Entities tab while the next reply streams.** With Thinking set to **Off** or **Inline**, a new reply rebuilt the scene list. The list only gains names while a reply streams, and an entity that left goes when the reply ends.
    - **The Notes tab warns only when the narration prompt really has no Notes chip.** The warning looked for the bare `<NOTES>` text, so a chip with options showed it anyway. The tab checks the prompt the game sends.
  - **Community Creations:**
    - **A creation's details open with one fade on the website.** Opening a creation on formamorph.ai dimmed the page, cleared it and dimmed it again, so the background flashed twice. The details now open once and stay open.
    - **Community Creations thumbnails stay cached between launches when you are signed in.** The launch check of your adult-content answer emptied the thumbnail caches, so every thumbnail downloaded again. The caches empty only when the warning is unanswered or declined.
  - **The Privacy Policy on `formamorph.ai` says what the one in the app says.** The public page had fallen a revision behind. It didn't say that a verified address receives verification and password-reset mail, or name **Resend**, which delivers it. The two texts match in full.

- **🛠️ Developer tooling**
  - **Baseline Harness:**
    - **The baseline harness enters a world again.** It clicks the enter dialog's **Start game** button and the contest popup's **Got It** button. When the game screen doesn't mount, its error names the buttons and dialogs on screen.
    - **The baseline runner logs page errors, console errors and navigations.** A game screen that unmounts mid-run says why.
    - **The baseline screen scorer refuses to pad a multi-seed score with dumps from another day.** A failed run once reported a July score as a fresh one.
  - **`npm test` exits clean when every test passes.** Seven surfaces left a timer or fetch running after they unmounted, so the suite exited non-zero with every test green. Each surface stops on unmount, and a new test fails if the grid's countdown outlives its drag.
  - **World Editor connection tests find the library picker while a tutorial is open.** The confirmation helper now finds the picker by its name, so a tutorial's dialog cannot make the query ambiguous. Tutorials stay enabled, and the existing selection and connection checks remain intact.

- **⚙️ Backend**
  - **The editor's preview rolls store keeps each roll by value id and takes a directed set.** `EditorPreviewRolls.setRoll(placement, valueId)` rolls one value for one placement and bumps `version`. A World placement moves every chip of its placeholder; a Unique placement moves only itself. The session store and the Test Bench's Opening rolls still key by text.

</details>
