# 12: Item Description Prompt

Status: ready-for-human
Blocked by: 02 — Accept Three New Request Types on the Server; 08 — Planning User Messages
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: Named risk: it moves a request to a new type and copies stored options.
Spec: `docs-internal/specs/locked-prompt-chips/spec.md` ("Helper prompts", "Placement in presets that exist"; Q14, Q19, Q22 and Q28)

## What to build

The prompt that describes a new item in play gets its own editor in Settings, under Trackers.

- It has a system prompt and a user message. The message holds the narration chip and a new Item chip. Both are part of the Prompt Preset.
- It sends as `itemDescription`, no longer as Inventory. The new type joins every list of request types, options and labels.
- It has the options that other prompts have: endpoint, samplers, reasoning and Max Output. It ships with Inventory's sampler pins and its own 80-token limit.
- In presets that exist, it starts with a copy of Inventory's options: samplers, reasoning, budget, output limit and endpoint. The copy runs once, as a placement step.
- The placement steps are in `STEPS` in `src/lib/lockedChips.ts`. They hold chips only today, so this step needs its own kind. Preset format 3 covers it while format 3 is unreleased.
- An empty system prompt turns it off. New items then get no written description, and no request is sent.
- It has a Request Anatomy like the other prompts.
- The default text is the same in every built-in preset and is not restyled.

This ticket sets how a prompt is added to the preset for a helper. Ticket 13 follows it. Update the wiki page on prompts. Remind the user of the preset file change in the landing message.

## Acceptance criteria

- [x] With default settings, the request equals the recorded one, apart from its type. (`requestRecording.test.tsx`: request 325 alone differs; `turnPasses.test.ts`, "sends the same text from the built-in … preset")
- [x] A preset with an Inventory endpoint and options sends item descriptions with the same ones after the update. (`SettingsContext.itemDescription.test.tsx`, "sends the request that Inventory Updates sent, with its endpoint and options")
- [x] That check has its own test. The recording from ticket 01 does not hold samplers, reasoning or endpoint. (the same test, on the whole request body, the endpoint and the model)
- [x] A later change to Inventory's options does not change item descriptions. ("keeps its options when Inventory Updates changes later, also after a restart")
- [x] The copied endpoint never appears in an exported or shared preset. ("exports its text and options, and never the copied endpoint", through the file and the share code)
- [x] An empty prompt sends no request, and the new item is still added. (`GameViewer.itemDescription.test.tsx`, in a played turn; it fails when the switch is forced on)
- [x] The text and options survive an export and an import. ("exports its text and options, and never the copied endpoint")
- [x] The cost breakdown names item descriptions. (`breakdownRollup.test.ts`, "nests Item Pick, Inventory Updates and Item Descriptions under the Inventory group")

For you: read the new prompt's label and hint in Settings, under Trackers.

## Landed

**The preset file grew.** It holds two new texts, `itemDescriptionPrompt` and `itemDescriptionUserPrompt`, and `itemDescription` keys in its option maps. It stays format 3, which is unreleased. **Tool, world and help-preset files** can name `itemDescription` in a Tool's `offeredTo`. Save files do not change.

- **The copy is a placement step of its own kind.** `OptionsCopy` in `src/lib/lockedChips.ts` names the two request types. It copies the samplers, reasoning, budget, output limit and endpoint once, and an option that the new prompt already has stays. Ticket 13 can use the same kind.
- **The two headings are Headers on the chips** (the spec session's ruling). Both fields stay out of section styling, through `UNSTYLED_KEYS` in `src/lib/sectionStyle.ts`. The sent text is the same in every built-in preset.
- **A Tool offered to Inventory Updates no longer rides on these requests.** It can be offered to Item Descriptions by itself.
- **The recording** changed in one request: its type, and the internal `quiet` flag that every background pass has. The flag is not in the request body.
- **Coverage** of the migration code, from its own tests: `lockedChips.ts` 28 of 28 lines and 25 of 25 branches, `promptPresetShare.ts` 91% of lines, `promptPresets.ts` 75% of lines.

**Not verified**
- No request went to a live model. The request text is unchanged, so there are no probe numbers.
- `inventory-regain-probe.cli.ts` was not run. Its changed lines typecheck.
- The User Message editor was not looked at again after the headings moved onto the chips. The Settings test reads and edits that field.

**For you**
- Read the label "Item Descriptions" and the hint "Writes a one-sentence description for each new item the story adds" in Settings, under Trackers.
- Deploy the server before the app release. It must accept `itemDescription` (ticket 02).

**Left for later**
- That probe has two older type errors, at lines 113 and 216. The second reads `doses`, which the Inventory result no longer has, so its dose numbers need a repair before the next use.

**Mutation check**
- M1 same-behavior: an assembled block leads only to Summaries (`CONTEXT_OWNER` in `promptJump.ts`), so no click reaches this line. The switch needs it to compile.
- M2 same-behavior: no code reads the `name` on line 55. Line 121 now has its test, "shows describeItem as Describing item… with sparkles".
- M3 test: itemdescription: shows its own text, and saves a chip from its bar to it alone
- M4 test: nests Item Pick, Inventory Updates and Item Descriptions under the Inventory group
- M5 same-behavior: this list reaches only the read-only Compare window, which names every chip without it. The editor's bar has its own list, which M3 covers.
- M6 test: itemdescription: shows its own text, and saves a chip from its bar to it alone
- M7 same-behavior: an options copy has no field, so the next check skips it.
