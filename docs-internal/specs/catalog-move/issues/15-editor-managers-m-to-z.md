# 15: Editor Managers, M To Z

Status: ready-for-human
Blocked by: 04
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: The move copies the Catalog Pilot's pattern. The unedited tests check the English and the guard checks for misses.

## What to build

Move every player-facing string of this ticket's files to the catalog. A player sees no change.

**Owns:** the files directly in the managers folder whose names start with M to Z, in either case, and every subfolder of the managers folder.

Follow the translation guide and the Catalog Pilot's report. The rules of the spec apply:

- English is equal, character for character. A sentence that reads wrong moves as it is and is reported.
- A ticket moves the text of the files it owns and no other file. Text shown through another ticket's file stays for that ticket; name it in the report.
- Whole sentences with named placeholders. Plural keys for counts. Numbers, dates and lists through the format rule.
- A default name that the app writes into stored data comes from the catalog at creation (Q8).
- Text that an AI prompt also uses is split: the prompt keeps a fixed English copy, exempt by the marked helper (Q7).
- Content that stays English by ruling does not move: the bundled guide and help topics, the changelog and What's New, bundled worlds, AI prompts, staff-written text.

## Acceptance criteria

- [x] Every player-facing string of the owned files reads the catalog, in the namespace the guide names for this area. 1,267 guard findings before; 0 after. Every file writes `editor`: only the World Editor, the two Library editor modals (both behind `editor` gates), the design-system showcase and test benches import them.
- [x] The guard's line for this ticket is on, and the lint passes with no disable comment that lacks a reason. Line 15 on; `eslint src/managers/**` exits 0.
- [x] The guard bites: one string of each form present in the area goes back inline, the lint fails and names it, the file is restored. JSX text, expression, prop and handler in `SlotsSection.tsx`; plain module, all-caps constant and default value in `useMediaItemActions.ts`: seven findings, files restored.
- [x] The existing tests pass. Each edited test is listed with its reason; no assertion is weaker. 152 manager/editor/i18n files green before the review fold-in; prepare's test gate on the landing.
- [x] The prompt request test stays green. `GameViewer.uiLanguage.test.tsx`, 3 of 3.
- [x] The Landed section reports: strings moved, tests edited, guard exemptions added, default names moved, copy faults (key, sentence, fault), and text that stayed English with its owner.
- [x] The guide gains each pattern this area needed and did not find there. Four rows in "Pass a value": token sentences, a clause shared by several reasons, undo-history labels, a toast's error message.

For you: open the stat, trait, placeholder and routine editors. Each must read as before.

## Landed

**Strings moved:** 1,001 catalog strings in `editor` (plural forms counted once), in one group per file. No existing key changed, so `qaa` needs nothing.

**Rulings applied (spec session):**
- Q1 undo-history labels: one whole key per label, read with `i18n.t` at the call (`weatherMaskButton.*Step`, `mediaPicker.entryKinds.<kind>.renameStep` / `deleteStep`, `useWorldMediaEditor.newLayeredStep`, `useImportMedia.importStep*`, `useMediaItemActions.*`, `useMapBackground.removeFirstImageStep`, `routineTab.history.*`, `dayStrip.moveRoutineTime`).
- Q2 token sentences: `modifierSentence` holds 16 `Trans` shapes (stat, trait, body, effect × plain, lasting, led, ledLasting); `routineRow` one shape per action (stay, wander, patrol, patrolRepeats, away). Facet words, verbs and regen units are per-kind keys. `qps` keeps self-closing tags: the generator's kept-tag pattern matches `<tag/>`, checked with `accentText`. `worldStatTree` holds 15 whole sentences (3 clauses × 5 reasons), not a clause passed into a reason.
- Q3: `MODIFIER_KIND_LABEL` stays an exported constant with getter fields (ticket 14's `AddModifierMenu` reads it).
- Ticket 13's leftovers: the rename hook's noun is `MediaRenameNoun` (`'image' | 'sound' | 'layeredImage'`) in `src/lib/statCodeRename.ts` and `useCodeRename.ts`; `CodeRenameOffer.mediaNoun` switches over it with no default. `MediaHeader`'s `Publish Size` field name reads `mediaHeader.publishSize`.

**Visible changes (planned):**
- Numbers in moved sentences take the region's format: `Up to 1,280 px on the long edge`; modifier amounts and power, stat descriptor ranges and chance percents of 1,000 or more gain grouping, and long decimals show at most 3 places.
- `placementsSection.gapNoSlot`: a hand `join(' or ')` became a disjunction list format, so three slots read `A, B, or C`.

**Tests edited:**
- `editorHelpCopy.test.ts`: 25 imported ⓘ constants became getter calls (`optionsInfo()` and the like). Assertions unchanged.
- `StatManager.preview.test.tsx`: the removed `FLAT_RANGE_PREVIEW_HINT` import became the English literal (ticket 04 ruling).
- `useWorldMediaEditor.test.tsx`: `1280 px` → `1,280 px` (planned number-format edit).
- `editorHelpCap.test.ts`: the `PlaceholderDetail` exemption's source is now the `t(…)` call; the scan reads its catalog text.
- `eslint.literal-guard.test.ts`: the "file on an off line" sample moved from `StatManager.tsx` to `src/App.tsx` (ticket 22), because line 15 is on.
- `src/lib/worldSearchLabels.test.ts` needs ticket 14's scanner change (it reads `<InfoLabel field={t(…)}>` and `<Label>{t(…)}</Label>`); not edited here.

**Guard exemptions added (all reasoned disables, no new list entries):**
- History field paths (`fieldFrame`, `historyField`, list paths): OpeningsPanel ×6, WorldDetailsManager ×3, WorldOverviewManager ×2, PlaceholderManager ×4, PlaceholderGroupManager, StatGroupManager, TraitManager, TraitLinkPanel, PlacementsSection, SlotsSection, useWorldOptionsAdapter ×8, useWorldScriptsAdapter, ScriptsSection ×3, OptionItemsField, RoutineTab ×9, RoutineRow ×2, StatDescriptorsSection ×3.
- Draft field keys (`setField('name', …)`): PlaceholderGroupManager, StatGroupManager, TraitManager.
- Ids and values: WorldOverviewManager Select sentinels; WorldDetailsManager chip palette key and sample chips; useWorldItemsAdapter `EQUIPMENT_ID` / `CURRENCIES_ID`; useWorldScriptsAdapter `FLAT_KINDS`, row-id builders (one block pair), lead mode, drop position ×2; ScriptsAddMenu `levelKey`; OptionItemsField `'you'`; OpeningsAddMenu slide direction; useWorldOpeningsEditor row lead variant; ModifierSentence `MODIFIER_KINDS` and the `list` record field default; WorldWeatherFields `CLEAR_ONLY`.
- CSS and file types: WeatherMaskEditor media queries ×2 and `style.display`; maskView transform; StatDescriptorsSection font sizes ×2; RoutineTab `KEEPS_SELECTION` selector; MediaActionRow `ACCEPT` (block pair) and useImportMedia `IMPORT_ACCEPT`.
- `react-refresh/only-export-components` on the exported ⓘ getters, as ticket 13 did.
- Passed by type instead of a disable: `MaskAction`, `NeverDrawsOwner`, `DrawnFor`, `ReadmeTab`, `RangeEdge`, `IdleUnit`, `RowField`, `keyof EditingStat`, `keyof Stat`, `TraitPanelTab`, `MediaStepVerb`, and the descriptor field union.

**Default names moved:** `useWorldPlaceholdersAdapter.newGroupName`, `useWorldTraitsAdapter.newGroupName`, `useWorldEffectsAdapter.newGroupName`, `useWorldEntitiesAdapter.newGroupName`, `useWorldItemsAdapter.newGroupName` ("New Group"); `editorFindBar.newPlaceholderName` reused ("New Placeholder"); `useWorldPlaceholdersAdapter.blueprintsGroupName`, `useWorldTraitsAdapter.blueprintsName`, `useWorldStatsAdapter.blueprintsName` ("Blueprints"); `usePlaceholderRowActions.copyName` ("{{name}} (Copy)"); `slotsSection.newSlotName` ("New Slot"); `useWorldDictionaryAdapter.newDictionaryName` ("New Dictionary"); `useWorldOptionsAdapter.newOption` ("New Option"), `.valueNumbered` ("Value {{number}}"). `useWorldToolsAdapter.newTool` labels an unsaved draft only.

**Copy faults:**
- `placeholderManager.statePicksOne_one` / `stateShowsAll_one`: "…{{count, number}} values": plural noun for one (unreachable).
- `weatherMaskEditor.sharedNotice_one`, `weatherMaskButton.sharedBy_one`, `mediaGallery.stackImages_one`, `useWorldStatsAdapter.detachedMany_one`, `useRemoveWorldTrait.detachedMany_one`: never shown in English (count always 2 or more, or an exact-one key covers 1).
- `placeholderCopyEditor.valueField` "value {{n, number}}": lowercase fragment placed into ticket 13's `Reset {{field}}`.
- `scopedPlaceholdersSection.readsAs`: the syntax sample's words "Name" and "Placeholder" are translatable.
- `openingsPanel.defaultStartsEverywhere` "No opening can come up, so every game starts on this text": no closing period, unlike `defaultStartsAt`.
- Straight apostrophes where the guide uses ’: `worldOverviewManager.playersDefault`, `useWorldOptionsAdapter.cantApply`, `.rangeStuck`, `.optionsInfo`, `.otherChoicesInfo`, `useWorldToolsAdapter.toolsInfo`, `modifierSentence.forEffectDuration`, `.effectDuration`, `routineFields.playerStartName`, `routineTab.startLocationsInfo`, `.canAlsoGoInfo`, `weatherMaskEditor.cannotDraw`.
- `openingsPanel.neverDraws*`: "Self" in straight double quotes.
- `worldOverviewManager.addTags` "Add tags", `useDictionaryActions.addEntry` "Add entry", `.deleteDictionary` "Delete dictionary": sentence case beside Title Case.
- `worldDetailsManager.rowCustom` / `rowDefault` "{{name}}, Custom": a label tail joined with a comma.
- `worldStatTree.held` "<reason/>.": wraps a sentence built in `src/lib/heldReasons.ts`.
- `traitTree.refusal.blueprintLinked`: the plural picks the verb only ("links" / "link"); no number shows.
- `useWorldStatsAdapter.blueprintsLine`, `useRemoveWorldTrait.blueprintsLine`: whole sentences joined with a space in code.
- `traitLinkPanel.linkedFrom`: a path joined with ` › ` in code.
- `routineFields.amountLabel` / `unitLabel` "{{label}} Amount": joins the caller's word "Waits".
- `routineRow.restOfDay` / `allDay`: capitalized because the token starts the sentence (English casing).
- `useWorldOptionsAdapter.rowNumbered` "{{label}} Row {{number}}": joins a value's name.
- `useWorldOptionsAdapter.deletedOne` / `deleted`: "Option" capitalized, "trait", "persona", "location" not.
- `scriptBox.testing` "Testing...": three dots, not an ellipsis. `scriptBox.hintWorld` / `hintStatBefore` / `hintStat` start with "// ".
- `mediaEntryPanel.nothingUses.model` "Nothing uses this 3d model" and the other lowercased kind words (`mediaPicker.fileKinds.*.noneYet`, `entryKinds.*.nothingUses`, `removeTip`): English casing made in code before.
- `mediaPicker.entryKinds.*.nothingUses` end with a period; `mediaEntryPanel.nothingUses.*` do not.
- StatDescriptorsSection's trash button has no accessible name (as before).

**Text that stayed English, with its owner:**
- Ticket 14: `LocationConnections.tsx:132` aria-label `${partnerName}, ${travel}` (the spec listed it for 15; the guard line gives the file to 14, told). `LibraryAddRows` / `UrlCommitField` nouns.
- Ticket 16: `OWNER_LABEL` in `OwnerHeading.tsx` (PlaceholderOwnerPanel no longer reads it).
- Tickets 19–21: `src/lib/weatherMask.ts` default names `${subject} Mask` and `${name} (Copy)`; `worldPrompt.ts` `WORLD_PROMPT_KIND_LABELS` (now duplicated as `worldDetailsManager.kinds.*`); `openings.ts` `openingLabel` ("· Opening N", "Unnamed"); `routineTime.ts` `rangeText`, `idleText`, `edgeText`, `DAYPART_LABELS`; `weather.ts` `WEATHER_LABELS` (WorldWeatherFields' `KIND_OPTIONS` reads them at module load; build it at render when they become getters); `weatherMask.ts` `MASK_SHADE_LABELS`; `routineEditing.ts` `ACTION_LABELS`; `timedRowMigration.ts` `durationText`; `routineList.ts` `routineLabel`, `entityKind.ts` `routineName`; `regenUnits` `REGEN_UNIT_LABELS`; `usedByText.ts`; `onMap.ts` `ON_MAP_INFO`; `scripts` `SCRIPT_TIMING_LABEL`; `mediaIndex.ts` `MEDIA_KIND_LABELS`, `MEDIA_KIND_WORDS`, `mediaParentSpec` labels, `MEDIA_FILTERS`; `WEB_LINK_ERROR`; `heldReasons.ts`; `useHostRuleText`; `@/types` `PLAYER_START_LABEL`.
- Ticket 13 (landed): `OptionStatRowsField`'s `statChangesWhen` "Stat Changes {{when}}" takes the `whenOn` / `whenOff` fragment from `useWorldOptionsAdapter`; `OptionItemsField` now has whole keys.
- AI prompt text: `openings.ts` `DEFAULT_OPENING.text`, `OPENING_SCENE_CUE`.

**Exports whose shape changed:** 25 exported ⓘ constants became functions (only `editorHelpCopy.test.ts` read them), `KIND_INFO`, `SHARED_ROW_INFO` and `OWNER_PLACEHOLDERS_INFO` among them; `FLAT_RANGE_PREVIEW_HINT`, `UNCONNECTED_TIP` removed; `PLAYER_START_NAME` → `playerStartName()`; `mediaStepLabel` takes `MediaStepVerb`; `OptionItemsField`'s `when` string became `state: 'on' | 'off'`.

**Not verified:** nothing unticked.

**For you:**
- Open the stat, trait, placeholder and routine editors. Each must read as before.
- Open the Media tab, rename and delete an image and a Layered Image, and read the History list: each step names its kind as before.
- A modifier or regen amount of 1,000 or more now shows grouping, and three missing slots read `A, B, or C`.
