# Spec: Prompt Preset Fields

Status: done
Status note: 2026-12-28, tickets 01 to 04, last landing 7fbbc1544. Review: spec text corrected. Three small gaps fixed in e36145b16. Gates green on 2026-12-28.
Spec session: prompt-preset-fields — spec

One table states what a **Prompt Preset** holds and how each field behaves. Duplicate, Add New Preset, import, overwrite, listing update, share, publish and Reset all read it, so none of them forgets a field.

This spec comes from the architecture review of 2026-12-28, candidate 2.

## Problem Statement

A player loses preset settings without notice.

- **Duplicate** drops the preset's **Tuning** and **Endpoint Routing**. The copy becomes active, so prompts change temperature, output cap and endpoint at once.
- An update from Community Creations drops the player's Endpoint Routing. Prompts can move from a local endpoint to a paid one. Routing does not mark a preset as edited, so the app does not ask first.
- An import with Overwrite drops the routing too.
- An overwrite with "Include the preset's tuning" unchecked resets the existing tuning. The label says that only the prompt text is imported.
- The import dialog hides the tuning checkbox for a file whose only tuning is a reasoning budget, and imports the budget anyway.
- Reset on a preset clears its text only. The same button on a Formaquestion preset clears its text and its options.
- A prompt's Options have no Reset. The player must set each row back by hand.

The cause of the first five is one fault class. About eight hand-written field lists describe the same preset, and each action copies its own subset.

## Solution

Every field of a Prompt Preset has one row in one table. A field without a row fails the typecheck.

For the player:

- A duplicate keeps everything its original stores, except the community link.
- **Add New Preset…** starts from Default on both Prompts tabs.
- An update or an overwrite never changes which endpoint a prompt uses.
- Reset on a preset returns its text, tuning and endpoints to the defaults.
- Each prompt's Options have a **Reset** button in the footer, in Settings and in Formaquestion Settings.

## Rulings

| # | Ruling |
|---|---|
| Q1 | Duplicate copies every field except the community link. |
| Q2 | A listing update keeps the held preset's Endpoint Routing. |
| Q3 | An import with Overwrite keeps the overwritten preset's Endpoint Routing. |
| Q4 | An overwrite with tuning unchecked keeps the tuning the preset already has. |
| Q5 | **Add New Preset…** starts from Default. It no longer copies the active preset. |
| Q6 | Reset on a Prompt Preset clears its text and tuning. Tool switches and the Overview stay. Q10 adds the routing. |
| Q7 | An overwrite with a file that has no tuning applies the default tuning. The tuning checkbox shows while Overwrite is checked, so the player can keep the old tuning. |
| Q8 | Each table row states shared or local. Tests pin the exact shared list. This replaces the prompt-sharing ruling that the share builder keeps its own field list. The guard tests for routing and the link stay. |
| Q9 | **Add New Preset…** on the Formaquestion Prompts tab starts from Default too. The text and image endpoint headers still copy the active preset. |
| Q10 | Reset on a Prompt Preset clears its Endpoint Routing too. The dialog uses the Formaquestion text: "Reset every prompt and option in the "{{name}}" preset to its default value? This can't be undone." |
| Q11 | A prompt's Options get a footer Reset in Settings Prompts and in Formaquestion Prompts. |
| Q12 | The Options Reset clears the rows on screen for that prompt, Endpoint included. Hidden rows keep their values. The button is disabled while every shown row has its default. |
| Q13 | The Options Reset asks first, with the same dialog as the text Reset. It hides on a built-in preset. |
| Q14 | Tests sit at the existing seams. No test targets the table directly. |

## User Stories

### Duplicate and add

1. As a player, I want a duplicate to keep each prompt's temperature and repetition penalty, so that the copy writes like the original.
2. As a player, I want a duplicate to keep reasoning, reasoning budget, max output, attachments and verbatim turns, so that I do not set them again.
3. As a player, I want a duplicate to keep each prompt's endpoint, so that no prompt moves to a paid endpoint.
4. As a player, I want a duplicate to keep the Overview and the Tool switches, so that the copy is complete.
5. As a player, I want a duplicate of a downloaded preset to have no community link, so that an update never replaces my copy.
6. As a player, I want an edit to a duplicate to leave the original alone, so that I can test a variant safely.
7. As a player, I want a duplicate of a built-in preset to use the Tool switches I set on it, so that the copy acts like the preset I used.
8. As a player, I want Duplicate & Edit in a read-only notice to act the same as Duplicate, so that both give one result.
9. As a player, I want Add New Preset… to start from Default, so that I can begin clean whichever preset is active.
10. As a player, I want Add New Preset… to use the Tool switches I set on Default, so that it matches a duplicate of Default.
11. As a player, I want Add New Preset… to act the same on the Formaquestion Prompts tab, so that one label has one meaning on both Prompts tabs.
12. As a player, I want Add New Preset… on the endpoint tabs to keep copying the active endpoint, so that I keep its connection to edit.
13. As a player in a world that pins a preset, I want a new or duplicated preset to become that world's preset, so that it works as it does today.

### Update and import

14. As a player, I want a listing update to keep each prompt's endpoint, so that an update never costs me money.
15. As a player, I want a listing update to replace the text, tuning, Overview and Tool switches, so that I get what the author published.
16. As a player, I want a listing update to keep the preset's id, so that worlds and folders that pin it still find it.
17. As a player, I want an import with Overwrite to keep each prompt's endpoint, so that a file cannot change my setup.
18. As a player, I want an overwrite with tuning unchecked to keep my tuning, so that the checkbox does what its label says.
19. As a player, I want an overwrite with tuning checked to replace my tuning, so that the preset matches the file.
20. As a player, I want the tuning checkbox to show whenever I overwrite, so that I can keep my tuning when the file has none.
21. As a player, I want the tuning checkbox to show for a file with only a reasoning budget, so that no tuning arrives unseen.
22. As a player, I want an import as a new preset to start with no endpoint choices, so that every prompt uses the active endpoint.
23. As a player, I want an overwrite by file to remove the community link, so that a listing update does not replace the imported text.

### Share and publish

24. As a preset author, I want my endpoint choices kept out of every file, code and listing, so that my setup stays private.
25. As a preset author, I want the community link kept out of every file, code and listing, so that a copy does not claim my listing.
26. As a preset author, I want all of my tuning to be shared, so that other players get the result I tested.
27. As a player, I want older preset files and codes to import as before, so that nothing I saved is lost.
28. As a player on an older version, I want new exports to import, so that sharing works across versions.

### Reset

29. As a player, I want Reset on a preset to clear its text, tuning and endpoints, so that it runs like Default in its own section style.
30. As a player, I want the Reset dialog to name prompts and options, so that I know what I lose.
31. As a player, I want Reset on a preset to keep its name, Overview and Tool switches, so that it stays my preset.
32. As a player, I want a Reset button in the footer of a prompt's Options, so that I can undo my changes there in one step.
33. As a player, I want the Options Reset to change only the prompt on screen, so that my other prompts keep their options.
34. As a player, I want the Options Reset to return the prompt to Use Active Endpoint, so that one reset covers the Endpoint row too.
35. As a player, I want hidden rows to keep their values, so that nothing changes that I could not see.
36. As a player, I want the button disabled when every row has its default, so that it tells me whether I changed anything.
37. As a player, I want the Options Reset to ask first and name the prompt, so that a wrong click costs nothing.
38. As a player, I want no Options Reset on a built-in preset, so that a read-only panel has no dead button.
39. As a player, I want the same Options Reset in Formaquestion Settings, so that both Prompts tabs work the same way.
40. As a player with a downloaded preset, I want a reset of its tuning to mark it as edited, so that the next update asks first.

### Upkeep

41. As a developer, I want a new preset field to fail the typecheck until it has a table row, so that no action can forget it.
42. As a developer, I want each row to state shared or local, so that nothing leaves the device by accident.
43. As a developer, I want one place to read what a preset holds, so that I do not compare eight lists.

## Implementation Decisions

### The table

- One module owns the table. It covers every stored field of a Prompt Preset except its id.
- Each row gives the field's kind and states shared or local. The kind decides how each action treats the field:

| Kind | Fields | Shared | Duplicate | Listing update | Overwrite by file | Reset |
|---|---|---|---|---|---|---|
| Content | Name, Overview, Tool switches | yes | copied; new name | replaced; Overview and Tool switches removed when absent | replaced; Overview and Tool switches removed when absent | kept |
| Text | Prompt text, section style | yes | copied | replaced; a missing prompt takes the default | replaced; a missing prompt takes the default | text to default, in the preset's own style |
| Tuning | Samplers, reasoning, reasoning budget, max output, attachments, verbatim turns | yes | copied | replaced; default when absent | replaced; default when absent; kept when tuning is unchecked | cleared |
| Routing | Endpoint Routing | no | copied | kept | kept | cleared |
| Link | The community link fields | no | dropped | replaced | dropped | kept |

- The compiler checks that the table is complete. A new field on the preset type without a row does not compile.
- The preset actions live behind this module: duplicate, add, replace, reset, and the read and write of a shared preset. A caller names the action. It never lists fields.
- The existing list of fields keyed by request type, which drops retired prompts from stored and shared presets, reads the table too. It covers Tuning and Routing.
- A copy shares no object with its original.

### Actions

- Duplicate and **Add New Preset…** become two actions. Today both call one. **Add New Preset…** gives the same result as a duplicate of the Default built-in under the typed name.
- Both keep today's pin behavior: while a world or folder pins a preset, the new one becomes the pin and the global selection stays.
- A duplicate of a built-in preset takes its text, its style and its current Tool switches. A built-in has no Tuning or Routing to copy.
- A listing update and an overwrite are one replace action. It takes the incoming content and whether tuning is included. It keeps the id and every local field, except the link, which each caller supplies or drops.
- The replace action does not change the selection. A listing update leaves the selection alone. An import selects its result, as today.
- The embedded Tool merge and the uploader credit on a blank Author stay as they are.
- Formaquestion's **Add New Preset…** starts from its own Default preset. Its name field starts empty, as in Settings. Formaquestion presets keep their own store and do not join the table.

### Sharing

- **The shared file format does not change.** No field is added, removed or renamed, and the format number stays. The declared share type stays as a type, and the table is checked against it. If the recorded type closure still changes, record an additive decision that names no shape change.
- Import keeps its validation per field. A shared field needs a validator in its row.
- Tool switches keep their share rule: catalog switches travel by id, and user Tools travel as embedded copies.

### Import dialog

- The tuning checkbox shows when the file holds any Tuning field, or while Overwrite is checked.
- It starts checked, as today. Clearing Overwrite on a file with no tuning hides it again.
- The label tells the player what the checkbox does now. For a new preset, unchecked gives the default tuning. For an overwrite, checked replaces the current tuning and unchecked keeps it. When the file has no tuning, the label says that checked resets the current tuning to the defaults. The label never says that only the prompt text is imported.
- The Overwrite checkbox stays under the pointer when the player checks it, so a second click in the same place clears it. Measure this in the running app, before and after the click. The tuning row sits below Overwrite, and the dialog keeps its top edge while the row or its label changes, so it grows downward. No blank space is reserved.

### Reset

- Reset on a Prompt Preset clears text, Tuning and Routing in one edit.
- The Options Reset sits in the modal footer, right-aligned, at the right edge. It uses the label, icon, size and confirm behavior of the Reset in the Reset and Compare pair. It has no Compare.
- The Options panel and its Reset read one list of the rows that show. The list decides what is cleared and whether the button is enabled, so the two cannot differ. A Tuning or Routing field that this list, the changed check or the clear step misses fails the typecheck.
- The Reset clears the rows that show at the click. When the Endpoint clears, a Native Reasoning row or control can appear. It keeps its value, and the button stays enabled when that value is not the default.
- The Native Reasoning row can show a switch, a level and a budget. A control that does not show counts as a hidden row. It keeps its value, and the button ignores it.
- A row with a switch has its default when the switch is in its shipped position for that prompt. While the switch is on, the value must also be the shipped value. A row without a switch has its default when it holds its shipped value.
- Some switches ship on: Native Reasoning on Narration and the planning prompts, and Include Attachments on Narration. Switching one off is a change.
- A switch that the endpoint locks on counts as on, and its position is not compared. A route to a deleted endpoint counts as Use Active Endpoint.
- Clearing a row also drops the value a switched-off row remembers.
- A row that follows another prompt, such as a missing Endpoint row, is not shown and is not cleared.
- Clearing Tuning marks a linked preset as edited. Clearing only endpoints does not, because routing is local. This applies to both Resets.
- The edited mark compares the shared fields only, and it reads them from the table. An absent map equals an empty map, and an absent Overview equals one with no content. A stored Tool switch differs from an absent one, as today. The mark never clears itself when the player undoes an edit.
- In Formaquestion, each row's switch is view state. A switch that is on counts as a change, also at the default value, as in Settings. The footer Reset reads the switches. After a Reset the switches must show off without a remount by the player. The tab holds the switches, so both the footer Reset and the preset Reset clear them.

### Copy and docs

- Proposed dialog text for the Options Reset: "Reset the {{name}} options to their defaults? This can't be undone." The final wording follows the Writing Guide.
- Proposed tuning labels. The final wording follows the Writing Guide.
  - New preset: "Include the preset's tuning: its per-prompt samplers, reasoning, max output, attachments and verbatim turns. Uncheck to use the default tuning."
  - Overwrite, and the file has tuning: "Replace the tuning of “{{name}}”: its per-prompt samplers, reasoning, max output, attachments and verbatim turns. Uncheck to keep its current tuning."
  - Overwrite, and the file has no tuning: "This file has no tuning. Reset the tuning of “{{name}}” to the defaults. Uncheck to keep its current tuning."
- All four locales get each new or changed string.
- The help pages on prompts, Formaquestion settings and community updates change to match: a new preset starts from Default, Options have a Reset, an update keeps each prompt's endpoint, and the tuning checkbox does what its label says.
- The design system's preset header page gains the Options Reset placement and state.

## Testing Decisions

- A good test calls the action a player takes and reads what the store holds or what the app sends. It never reads the table. The one exception is a type guard: an incomplete table that must fail the typecheck. It checks no behavior.
- **Settings context tests** are the main seam. They run the real settings provider over local storage. Prior art: the context tests for downloads, endpoint routing, shared Tools, pins and the community link. They cover:
  - a duplicate with every field set equals its original, apart from id, name and link;
  - a duplicate resolves each prompt to the same endpoint as its original;
  - Add New Preset gives the Default result while another preset is active, and while one is pinned;
  - a listing update and an overwrite each keep the routing and replace the rest;
  - an overwrite with tuning included, not included, and absent from the file;
  - an overwrite with no Overview and no Tool switches in the file, which removes both;
  - a listing update of a preset that is not active, which leaves the selection alone;
  - a preset Reset and an Options Reset that change only endpoints, which leave a linked preset unedited;
  - a preset Reset clears text, tuning and routing, and keeps the Overview and Tool switches.
- The duplicate test sets every field from a fixture typed as a complete preset, so a new field makes the fixture fail to compile.
- **Share module tests** build a file and parse it. One test pins the exact list of shared fields. The guard tests for routing and the link stay. Files from earlier releases still import.
- **Rendered tab tests** cover the footer Reset on both Prompts tabs: shown, disabled at default, hidden on a built-in, the confirm, only the prompt on screen changes, and hidden rows keep their values. Prior art: the Settings tests for Reset and Compare and for prompt options, and the Formaquestion Prompts tab tests.
- The footer Reset tests include Narration. Untouched, its Reset is disabled. With reasoning switched off, or attachments switched off, its Reset is enabled and turns the switch on again.
- They also cover a switch that the endpoint locks on, a reasoning row that appears after the Endpoint clears, a reasoning level that does not show, and a Formaquestion switch that is on at the default value.
- The Formaquestion tests check that the name field of **Add New Preset…** starts empty.
- **Import dialog tests** cover when the tuning checkbox shows, and its label in each of the three cases. Prior art: the preset share dialog tests.
- Tests that pin today's behavior change only where a ruling changes it. Each such change names its ruling.
- Each fault in the Problem Statement gets a test that fails on today's code.

## Out of Scope

- The text endpoint, image endpoint and Mascot preset stores.
- Formaquestion presets in the field table.
- A Compare for options.
- Repair of presets that already lost tuning or routing. The lost values are stored nowhere.
- The routed endpoint's cached context window (review candidate 3).
- A warning when a prompt sends to a paid endpoint.

## Further Notes

- The preset faults were reproduced on 2026-12-28 with the real settings provider. A duplicate held no tuning, and its Summary prompt resolved to the active endpoint. A listing update dropped the Summary route.
- **Add New Preset…** from an active Simple or XML preset now gives a Markdown preset. Duplicate keeps the style.
- After a preset Reset, every prompt uses the active endpoint, which can be a paid one. The user chose this in Q10.
- A duplicate of a built-in preset can differ from it in one request. When an endpoint refuses the reply schema, a built-in sends its plain-text Stat Updates prompts. A player's own preset sends its stored text. This is today's behavior and does not change.
