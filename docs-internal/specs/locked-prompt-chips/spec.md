# Spec: Locked Prompt Chips

Status: ready-for-agent
Spec session: locked-prompt-chips — spec

Builds on [prompt-chip-fidelity](../prompt-chip-fidelity/spec.md), which ruled "no hidden appends of any kind" and made the AI Language line a chip. Related specs: [chip-options](../chip-options/spec.md), [anatomy-hub](../anatomy-hub/spec.md), [world-custom-prompts](../world-custom-prompts/spec.md), [skills](../skills/spec.md).

## Problem Statement

The prompt an author writes is not the prompt the AI gets. The app adds reply formats, notes about item and Skill effects, the equipment slots, the Skills block, the Inline thinking plan and the introduction to the turn plan. No prompt editor shows any of it. An author can't see it, move it or remove it, and it also goes into prompts that the author wrote from scratch.

Three related gaps make this worse:

- The Request Anatomy leaves out some of the added text, and the World Editor has no Anatomy at all.
- Planning, Character, Storyboard and Diary have an editable system prompt, but the app writes their user message.
- With Thinking on Inline, Planning or Staged, the app drops the player's own narration message, direction message, actions message and effects message without saying so.

Some requests also have no editable prompt: new item descriptions in play, and the World Editor's summary and description buttons.

## Solution

The prompt is what the editor shows. Each piece the app supplies becomes a **Locked Chip**: a chip in the prompt that the author can move or delete, with text that the author can't change. With no chip, the app sends nothing in its place.

Instructions that the app used to add around live data become ordinary editable text on the chip. Every prompt with a fixed user message gets an editable one. Every remaining fixed prompt in play and in the World Editor gets an editor. The Request Anatomy shows all the text the app adds and the JSON shape, in Settings and in the World Editor.

Presets that already exist get each chip placed once, where its text is sent today. Worlds keep their prompts exactly as written.

## Rulings

Q1 to Q23 were settled with the user on 2027-01-01. Q24 to Q28 were settled the same day, after a review of this spec. Q29 to Q33 were settled the same day, from the [mock](mock.html).

The mock is the approved look. Its labels, chip names, chip colors and warning text are placeholders.

| # | Ruling |
|---|---|
| Q1 | An author can move and delete a Locked Chip. Only its wording is locked. No chip means nothing is added |
| Q2 | For the item effects note, the Skill effects note, the Inline thinking plan and the equipment slot rules, only live data is locked. The instruction around it is editable. The rules inside the Inventory reply format stay locked (Q26) |
| Q3 | Planning, Character, Storyboard and Diary get an editable user message |
| Q4 | The custom narration message, direction, actions and effects go out in every thinking mode if tests hold |
| Q5 | The World Editor gets the Locked Chips and the Request Anatomy |
| Q6 | The Request Anatomy shows all added text and the forced JSON shape. It does not show the plain-text fallback |
| Q7 | The three helper prompts are in scope: new item descriptions, the summary button, the description buttons |
| Q8 | Each chip is placed once in the presets that exist, where its text is sent today |
| Q9 | Worlds that exist keep their stat prompt as written. Their item and Skill effects notes stop until the author adds the chips |
| Q10 | A missing reply format gets a warning in the editor and a button that adds it back. The prompt is sent as written |
| Q11 | The Inline thinking plan gets its own narration field. Clearing it sends no plan |
| Q12 | The Skills block is locked as one piece |
| Q13 | The turn plan is a chip. Its introduction is editable and disappears when there is no plan |
| Q14 | The World Editor's helper prompts are edited beside their buttons. Item descriptions are edited in Settings, under Trackers |
| Q15 | A Locked Chip looks like every other chip. Chip Options shows its exact text under What the AI Reads |
| Q16 | The World Editor warns when a world's stat prompt lacks the item or Skill effects chip and the world has such effects. It offers an Add button |
| Q17 | If a thinking mode gets worse with Q4, the user decides for that mode from the numbers |
| Q18 | The World Editor's helper prompts are saved in the active Prompt Preset |
| Q19 | Each helper prompt gets its own options: endpoint, samplers, and the other rows a prompt has |
| Q20 | The cut stat reply fix is not part of this spec. It landed on its own |
| Q21 | The World Editor helper's options sit in the same dialog as its text |
| Q22 | In presets that exist, item descriptions start with a copy of the Inventory prompt's options |
| Q23 | The description buttons have two prompts, one per direction. A chip fills in the character or place wording |
| Q24 | The list of panel actions and the list of held effects become Locked Chips too |
| Q25 | A narration message that holds the Skills or Turn Plan chip is sent in every thinking mode |
| Q26 | The equipment rules inside the Inventory reply format stay locked |
| Q27 | In a Steam build, the Request Anatomy shows the Steam content rule, read-only. The steam-build spec owns that work |
| Q28 | An empty helper prompt turns its helper off |
| Q29 | Each World Editor generate button becomes a split button. The face generates. The arrow opens a menu with Edit Prompt and Options |
| Q30 | The image tags button becomes the same split button, so every generate button works the same way |
| Q31 | The Request Anatomy shows the JSON shape as raw JSON. The user approved this new block |
| Q32 | A missing-chip warning sits below the prompt text, so that removing a chip moves no other chip |
| Q33 | The Turn Plan field shows only while Thinking is Planning or Staged, as the Inline Plan field shows only while it is Inline |
| Q34 | In a running game, Locked Chip previews use the game's own data. Ticket 10 builds this once for every Locked Chip; until then they show the example turn (spec session, 2027-01-02) |
| Q35 | The World Editor warning counts what its chip would name: items with a stat row of their own, and Skills that the Skill Effects chip lists. An item that only applies an Effect with stat rows is not named today, so it shows no warning. A stat prompt that is unchecked or blank shows none (spec session, 2027-01-02) |
| Q36 | The thinking mode test measures an empty action box with listed actions as its own case. A mode can win and still keep an empty box unsendable, if those turns read badly. The planner does not get the listed actions in this spec (spec session, 2027-01-02) |
| Q37 | In a new message, a `## ` heading is a chip Header with its format set to Markdown. A plain label, such as "Recap:", is Prepend text. Neither is restyled (spec session, 2027-01-02) |
| Q38 | The World Editor Anatomy draws the text in the field, also while the prompt is unchecked, and the line that says it is off stays visible. A blank prompt draws the preset prompt that play sends. A click on a preset run shows a toast that names the preset, prompt and page. The Stats tab draws Stat Updates only, because a world's own stat prompt turns Stat Pick off. Its effects chips name every item and Skill that the Q35 warning counts, wherever they are. The rest is the opening scene (spec session, 2027-01-02) |
| Q39 | The arrow of a generate button shows in the World Editor's Advanced mode only, because every other prompt editor is Advanced only. In Simple mode the button is the plain one of today, and the saved prompt still applies. The tip of an empty prompt then also says that the prompt is edited in Advanced mode. This covers the image tags button too (spec session, 2027-01-02) |
| Q40 | The image tag prompt and its user message sit behind a System Prompt / User Message switch, in the dialog and in Settings. Each has its own Reset and Compare. While the prompt is empty, a scene image still sends its scene tag request, and characters and places without image tags of their own add none (spec session, 2027-01-02) |
| Q41 | The user message, direction, actions and effects go out in Inline, Planning and Staged, as with Thinking off. An empty action box with listed actions can be sent in every mode. The editor note from story 24 is not built, because no mode skips a message. This is the user's decision after the Q4 test, 2027-01-02. The known cost: on Formamorph AI's model, the player says an invented line on most actions without speech, as happens today with Thinking off |
| Q42 | In the World Editor, a Show Whole Request button in the field's toolbar replaces the Prompt \| Anatomy switch of ticket 11. With it on, the other parts of the request stand around the world's prompt. Edit shows chips and Preview shows values, so no second switch is needed. Settings keeps its Anatomy. The rest of Q38 holds. The user picked this from the [mock](mock-whole-request.html), option E, 2027-01-02 |
| Q43 | With Show Whole Request on, each message is one card, then the JSON shape. The header gives the role and whose text it is: this world's prompt, the named preset, or the example story. Text that the app adds to the world's message shows read-only inside the same card, in send order. The parts have no source label chips or tints, but fixed app text stays dimmed. An untouched prompt names the preset in Edit and Preview. A blank one names the world in Edit and the preset in Preview (spec session, 2027-01-02) |
| Q44 | The Values tab stays with Show Whole Request on: the world's card shows open values, and the other parts draw as in Edit. The whole request reads the editor's Placeholder rolls, one draw per Placeholder, and Reroll redraws every part (spec session, 2027-01-02) |

## User Stories

### Seeing and placing what the app adds

1. As a prompt author, I want every piece of text the app supplies to show as a chip in my prompt, so that the editor shows the whole prompt.
2. As a prompt author, I want to move a Locked Chip, so that the text sits where my model obeys it best.
3. As a prompt author, I want to delete a Locked Chip, so that my prompt carries nothing I don't want.
4. As a prompt author, I want a prompt without a Locked Chip to be sent without that text, so that nothing is put back behind my back.
5. As a prompt author, I want to open a Locked Chip and read its exact text, so that I know what the AI gets.
6. As a prompt author, I want a deleted Locked Chip in the chip list, so that I can add it again.
7. As a prompt author, I want each chip offered only in the prompts where it has a value, so that the list stays short.
8. As a prompt author, I want a chip with no data this turn to add nothing, not even its introduction, so that the prompt has no empty notes.

### Effects notes and slots

9. As a prompt author, I want to reword the note that the game already applies item effects, so that it fits my prompt's voice.
10. As a prompt author, I want the item names in that note filled in by the game, so that they are always right.
11. As a prompt author, I want the same for the note on Skill effects, so that both read alike.
12. As a prompt author, I want Stat Pick and Stat Updates to hold their own wording of these notes, so that each tells its model the right thing.
13. As a prompt author, I want the equipment slots as a chip with an editable introduction, so that I can explain slots in my own words.

### Reply formats

14. As a prompt author, I want the reply format as one chip, so that I can keep it last or move it.
15. As a prompt author, I want that one chip to send the right format for my endpoint, so that I don't keep a JSON and a text copy.
16. As a prompt author, I want a warning when a prompt lacks a reply format it needs, so that I know why replies may fail.
17. As a prompt author, I want a button in that warning that adds the chip, so that one click repairs it.
18. As a prompt author, I want the app to send my prompt as written even with the warning, so that the choice stays mine.

### Narration and thinking

19. As a player with Inline thinking, I want to read and edit the plan instruction, so that I can shape how the model thinks.
20. As a player with Inline thinking, I want clearing that field to send no plan, so that I can turn it off in my preset.
21. As a player with Planning or Staged thinking, I want to edit the introduction to the turn plan, so that the narrator uses the plan the way I want.
22. As a prompt author, I want the Skills block as a chip, so that I can see it and place it.
23. As a player with a custom narration message, I want it sent in every thinking mode that the tests allow, so that changing the mode does not drop my text.
24. As a player, I want the editor to say which of my messages the current thinking mode skips, so that I don't edit text that is never sent. (Not needed after Q41: no mode skips a message.)
25. As a player who writes `[brackets]`, I want my direction message sent in every thinking mode that the tests allow, so that directing works the same everywhere.
26. As a prompt author, I want the listed actions and the held effects as chips in their messages, so that clearing a message sends nothing.
27. As a prompt author who moves the Skills or Turn Plan chip into the narration message, I want that message sent in every thinking mode, so that the text is never lost.

### User messages that had no editor

28. As a prompt author, I want to edit the Planning user message, so that I control the whole request.
29. As a prompt author, I want the same for Character, Storyboard and Diary, so that no planning request has fixed text.
30. As a prompt author, I want chips for the data those messages hold, such as the diary, the stance, the scene and the intentions, so that I can arrange them.
31. As a prompt author, I want the image tag prompt's user message to be editable, so that it follows the same rule.

### Helper prompts

32. As a player, I want to edit the prompt that describes new items, so that the descriptions match my story.
33. As a player, I want item descriptions to have their own endpoint and options, so that a small model can write them.
34. As a player who set an endpoint for Inventory, I want item descriptions to keep using it after the update, so that nothing moves to another endpoint by itself.
35. As a world author, I want to edit the summary prompt beside its button, so that I can change it where I use it.
36. As a world author, I want to edit the player description and AI description prompts beside their buttons, so that the results fit my world.
37. As a world author, I want one description prompt to serve characters and places, so that I don't keep two copies in step.
38. As a world author, I want those dialogs to hold the endpoint and options too, so that everything about the button is in one place.
39. As a world author on a built-in preset, I want the dialog to show the prompt read-only and offer Duplicate, so that it works like Settings.
40. As a player, I want an empty item description prompt to stop those requests, so that I can turn them off.
41. As a world author, I want a helper button with an empty prompt to be off and say why, so that it never returns unusable text.

### Worlds

42. As a world author, I want the Locked Chips in my world's stat prompt, so that I see what the AI gets.
43. As a world author, I want the Request Anatomy for my world's prompts, so that I can read the whole request without leaving the editor.
44. As a world author, I want a warning when my stat prompt lacks an effects chip that my world needs, so that changes are not counted twice.
45. As a world author, I want the app to leave my released world's prompt as I wrote it, so that no update edits my text.
46. As a player, I want a world that uses the new chips to say that it needs a newer app, so that an old app never sends raw chip text.

### Request Anatomy

47. As a player, I want the Anatomy to show the effects notes, the slots and the Skills block, so that the example request is complete.
48. As a player, I want the Anatomy to show the JSON shape that the reply must have, so that I see when my prompt asks for something else.
49. As a player, I want each added piece named for what it is, so that an effects note is not called a thinking instruction.
50. As a player, I want a click on a Locked Chip's run to open the editor that holds it, so that reading and changing stay one click apart.

### Existing content

51. As a player with a custom preset, I want the chips placed for me where their text was sent, so that play does not change on the day of the update.
52. As a player who deletes a placed chip, I want it to stay deleted, so that the app places it only once.
53. As a player who imports an older preset file, share code or community preset, I want the same placement, so that old and new presets work alike.
54. As a player on a built-in preset, I want requests to stay the same, except where the Q4 test changed a thinking mode, so that the update costs me nothing.

## Implementation Decisions

### Locked Chips

- **Locked Chip** is a new glossary term: a prompt chip whose text the app supplies. It joins the chip registry, the chip list, Chip Options, the previews and the Chip Values lookup like every other prompt chip. No new visual pattern.
- The bare chip renders the locked part only. Editable instructions are the chip's Prepend and Append. An empty value drops the chip, its header and its affixes, as it does today.
- The blank line before a chip that can be empty is part of its Prepend. In Entity Move, blank space just before the Reply Format chip is dropped, as today.
- Prepend and Append must accept a double quote, because the Character recap label holds one. Text with a quote is stored in a second, escaped spelling. Text without one keeps today's spelling, so stored affixes parse as before.
- The turn passes stop adding text. Each reads its additions from the template. The helper that appends a reply format, a mode line or the Skills block is removed, so that a pass has no way to add text past the template.
- **One exception: the Steam content rule** of the [steam-build](../steam-build/spec.md) spec. It is added where the request body is built, at the place that spec chooses, and no author can move or remove it. It is not a Locked Chip, and this spec does not touch it.
- `/no_think` stays as it is. The player's own setting adds it, and it is a switch for the model, not an instruction.

| Chip | Prompts | Locked part | Editable part |
|---|---|---|---|
| Reply Format | Stat Pick, Item Pick (system); Inventory Updates, Skill Updates, Clock, Weather, Entity Move (user) | the whole format | none |
| Item Effects | Stat Pick, Stat Updates, world stat prompt | the item names | the note around them |
| Skill Effects | Stat Pick, Stat Updates, world stat prompt | one line per Skill with the stats it moves | the note around them |
| Equipment Slots | Inventory Updates | the slot names | the note around them |
| Skills | Narration, Planning, Director, Character, Storyboard; the list form in Skill Updates | the whole block | none |
| Turn Plan | Narration | the plan | the introduction |
| Listed Actions | Narration, in the Actions field | the actions | the line above them |
| Held Effects | Narration, in the Effects field | the effects | the line above them |

- **Reply Format** has one value per request. The JSON request and its plain-text fallback each fill it with their own format, so one template serves both.
- The plain-text stat prompt that built-in presets fall back to holds the two effects chips too, with its own wording. A custom preset or a world has one template for both requests, so its Skill Effects note reads the same in each: the wording of the JSON request. The rows are filled per request. Today the app words it differently per request. Skills are unreleased, so no player loses anything.
- For Entity Move, the Reply Format chip holds the time line, the question, and each entity's state and allowed moves. These depend on the turn and on each other.
- **Equipment Slots** is empty in a world without Bodies and in the plain-text fallback, as today.
- **Skills** keeps its forms: the scene form for the narrator and the planners, the owner's own form for a Character request, and the list for Skill Updates. The prompt decides the form. The author doesn't pick one.

### Narration message

- The Actions field of this spec is **Since Last Turn Message** in the app. It sits with Direction and Effects on Narration's Messages page, not beside the user message.
- That page gains three fields: **Skills**, **Inline Plan** and **Turn Plan**. Skills holds the Skills chip. Turn Plan holds the Turn Plan chip with its introduction, and shows while Thinking is Planning or Staged (Q33). Inline Plan is plain text and shows while Thinking is Inline.
- A hidden field keeps its text.
- They follow the user message in the order the app sends today: user message, Direction, Actions, Effects, Skills, Inline Plan, Turn Plan. The built-in request stays the same byte for byte, until Q4 changes a mode.
- The Actions field holds the Listed Actions chip and the Effects field holds the Held Effects chip, each under the author's line. A field is sent only when the turn has actions or effects to list. An empty field sends nothing.
- The Skills and Turn Plan chips are also offered in the user message. An author moves one by placing it there and clearing its field.
- Every thinking mode sends the user message, direction, actions and effects (Q41).

### User messages

- Planning, Character, Storyboard and Diary each gain a user message in the Prompt Preset. The defaults render the same text as the code does today.
- New chips carry the data these messages need: the recap, the last narration, the character's identity, stats, diary and stance, the scene, the intentions, and the others present. A piece that is absent today when empty is absent as a chip too.
- The character's identity chip covers both cases, a known entity and one that the Director introduced. Its text is locked, because the two cases say different things.
- The image tag prompt gains a user message. It is stored where that prompt is stored today, outside the preset.
- The new user messages and helper prompts read the same in every built-in preset. They are not restyled, because the app sends the same text in every preset today. Their plain labels are Prepend text. A `## ` heading is a Header with its format set to Markdown, so the text that is sent stays the same (Q37).

### Helper prompts

- The Prompt Preset gains four prompts: item description, description summary, player description and AI description. Each gains the options that other prompts have.
- Item description, player description and AI description each get their own request type. FormamorphServer must accept the three types before the app is released, because it keeps a fixed list of prompt types and stores an unknown one as empty. It keeps the old description type for older apps.
- Item description also gets a user message, with the narration chip and a new Item chip. The summary and description buttons send only the author's text, so they get no user message.
- Two chips fill in the character or place wording in the description prompts: **Subject** ("this character") and **Subject Details** (what to cover). Subject is the chip that the image tag prompt already has.
- Each World Editor generate button becomes a split button in the look of the Markdown toolbar's split buttons (Q29). The face generates, as today. The arrow opens a menu with Edit Prompt and Options. Both open one dialog, each on its own page. The arrow stays on while the face is off or a request runs. The dialog has the text and an Options page, built from the components that Settings uses. The write goes to the active preset. A built-in preset is read-only there and offers Duplicate.
- These helpers keep their current sampler pins as defaults. Item description ships with Inventory's pins and its own 80-token limit, and it joins the prompts that have a Max Output row. With default options its request is the same as today.
- The summary and description prompts no longer force reasoning off. Their reasoning switch ships off. The image tag prompt keeps reasoning off.
- An empty item description prompt sends no request, so new items get no written description. An empty World Editor helper prompt disables the face of its button, with a tip that says why.
- The image tags button becomes the same split button (Q30). Its dialog holds the image tag prompt and its user message, with no Options page, because that prompt has no options of its own. Settings keeps its editor, and both edit the same stored text.

### Placement in presets that exist

- One pure function places the chips in a preset's values. It runs when the stored presets load, and when a file, a share code or a community preset is read. The built-in presets, their plain-text stat prompts and the shipped world stat prompt use the same function.
- It adds each chip at the place where its text is sent today, with the exact text the app sends today. It runs after section styling, so headings in that text are not restyled and no section closes around it.
- The order in one prompt stays as today: Reply Format, Item Effects, Skill Effects.
- Stat Updates gets the JSON request's wording of the Skill Effects note. Stat Pick gets its own.
- Listed Actions and Held Effects go under the author's line, or alone in an empty field, because the app sends the list alone there today.
- It skips a prompt that already holds the chip, and a field that the preset doesn't have.
- It skips an empty Inventory or Skill Updates system prompt, because empty turns that request off. It places chips in an empty Stat Pick, Item Pick or Stat Updates prompt, because those are still sent.
- The stored preset list carries one mark, written with every save. A list without the mark gets the chips when it loads. The mark is a number, because the chips land over several tickets: each one adds a step, and a list gets only the steps above its mark. A file, share code or community preset below the new format number gets them while it is read, before missing fields are filled. So every preset in memory already has its chips. A chip that the player deletes after that stays deleted.
- An older app drops the mark when it saves. After that, a deleted chip comes back once.
- The website's preset download places the chips before it writes the new format number. Without this, an old preset would be marked as new and lose its reply formats.
- New fields that a preset lacks read as the shipped default, as a missing field does today.
- The item description options copy the Inventory options in the same step: samplers, reasoning, budget, output limit, and the endpoint.

### Worlds

- No world is changed on load. The shipped stat prompt that an author starts from holds the effects chips, so new world prompts have them.
- A world's narration and choices prompts get no Locked Chip. Narration's chips sit in the preset's message fields.
- The notice for a missing effects chip shows only when the world has items or Skills that move stats. The same notice component serves a missing reply format in Settings, and a missing Skills chip in Skill Updates, because its replies must use the names in that list. It does not show for an empty prompt that is off.
- The notice sits below the prompt text (Q32).
- The notice never blocks a save, an export or a request.
- A world whose prompt holds a new chip or the escaped affix spelling needs a new world format, so that an older app refuses it with its usual message. The number follows the existing content format rules.

### Request Anatomy

- The example turn gains items with effects, a Skill with effects, a world with slots, and Skill outcomes, so that every Locked Chip has a value.
- In a running game, the previews of a Locked Chip use that game's slots, weather, entities, Skills and effects, as other chips do. Outside a game they use the example turn.
- A chip run is drawn as a chip, as the other chips are. The label for added thinking instructions stays only where it is true.
- The JSON shape shows as its own block after the messages, marked as a request setting and not as a message. It is raw JSON (Q31), from the same schema the request sends.
- The World Editor's prompt tabs draw the same hub from the world's own prompt and the world's own data, with the active preset for the rest.

### Export shape

- **Prompt preset files change.** New text fields, separate options for the helper prompts, and a new format number.
- **World files gain no field,** but their prompts may hold the new chips.
- Saves do not change.

## Testing Decisions

A good test reads what the request holds or what the stored preset holds. It never checks how a template was assembled.

**Seams, all existing:**

1. **The turn pass builders, with the byte-equal parity suite.** This is the main seam.
   - Every built-in preset, in every thinking mode, builds the request it builds today. The expected bytes come from the code before the change.
   - The first ticket records whole requests from the unchanged code and compares them as whole strings. Today's parity suite replays one preset in one mode and checks only parts of the text. The recording covers every built-in preset in every thinking mode, and each request in its JSON and plain-text form, with and without items, slots, Skills and effects. It includes Character, Storyboard, Diary and item description. Each option is varied on its own, not in every combination.
   - The Q4 ticket lands after the chips. It records new expected bytes only for the modes it changes.
   - A prompt without a Locked Chip has none of its text in the request.
   - A moved chip renders at its new place. An empty chip adds nothing.
   - JSON and plain-text requests each get their own format from one template.
2. **The stored preset codec and the shared preset parser.** A custom preset from before this spec builds the same requests after placement, apart from the Skill Effects wording in its plain-text stat request. Placement runs once. A prompt that is off stays off. A deleted chip also stays deleted after a reload in a duplicated, new, imported or downloaded preset. A website download of an old preset keeps its reply formats. Item description copies Inventory's options.
3. **The Anatomy preview builder.** Every Locked Chip shows in the hub of each prompt that offers it. The JSON shape matches the request's schema.
4. **Rendered panels,** for wiring only: the notice and its Add button in Settings and in the World Editor, the World Editor's Anatomy, and the helper dialog's save to the active preset.

Placement and imports are high risk: measure coverage and prove each guard fails with the bug back. Prior art: the turn pass and turn plan parity suites, the prompt preset and preset share suites, the Anatomy preview suite, and the Settings and chip surface component tests.

**Probes**

- Built-in requests that stay byte-equal need no probe. The parity suite is the evidence.
- Q4 needs a narration probe for Inline, Planning and Staged. Each compares today's request with one that carries the user message, direction, actions and effects. It measures dialogue, adherence to the plan, adherence to a `[bracket]` direction, listed actions shown, and plan text that leaks onto the page. It includes turns with no direction and no actions as controls. The bar is Formamorph AI's model. The cloud default is reported.
- That ticket ends with the numbers, and the user decides per mode (Q17). All three modes won (Q41).

## Out of Scope

- The Formaquestion help prompts.
- An editor for the plain-text stat prompts that built-in presets use when an endpoint refuses JSON. A custom preset already sends its own text there.
- The plain-text fallback in the Request Anatomy (Q6).
- New wording for any shipped prompt.
- Text that a chip's value already holds today, such as the labels inside a location or an entity entry.
- Recovery of cut stat replies, which landed on its own.

## Further Notes

- **The equipment rules are sent in two places (Q2, Q26).** The note in the system prompt is editable. The rules inside the Inventory reply format are locked. They define two fields that the reply must have, and the empty-reply line must stay last. Deleting the Equipment Slots chip does not remove them.
- **Known cost of Q9.** A released world with its own stat prompt and with items that change stats may count those changes twice after the update, until its author adds the chip. In the original test, the note took double counts from 12 of 12 to 0 of 12. The changelog must tell authors.
- Skills are not released yet, so the Skills and Skill Effects chips change nothing that a player has today.
- Some probe scripts import the builders that this spec removes. The ticket that removes a builder updates its scripts.
- The old code comment on the thinking modes says that the app's instructions "must never sandwich against custom text". That is the reason the messages are dropped today, and it is what the Q4 probe tests.
- User-facing names in this spec are placeholders. The copy is written from the Writing Guide.
