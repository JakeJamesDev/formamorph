# Copy faults found by the Catalog Move

Sentences that read wrong and moved as they are (Q3). The effort does not fix them. A copy sweep fixes this list after the move.

One line per fault: `<ticket> · <key> · <sentence> · <fault>`

- pilot · `game:loadGame.switchWorldsUnnamed`, `otherWorldUnnamed` · `This save belongs to “another world”` · the fallback is in quotes, as if it were a name.
- pilot · `game:loadGame.worldNotInstalledUnnamed` · `“a world”` · the fallback is in quotes, as if it were a name.
- pilot · `game:loadGame` folder title · `Saves / ` · shows with an empty name for a moment while a folder closes.
- 04 · `shared:pagination.label` · `pagination` · lowercase.
- 04 · `shared:multiSelect.addedOne`, `removed`, `triggerLabel` · `1 of 1 options selected` · no plural form.
- 04 · `shared:import.cannotSave.save` · `Formamorph cannot save the save.` · reads oddly.
- 04 · `shared:saveFailure.downloadFailed` · `Failed to download world` · no article, no period.
- 07 · `game:memoryManager.countAll_one` and the seven filtered `count*_one` keys · `1 Total Memories`, `N of 1 Memories …` · the singular keeps the plural noun.
- 07 · `game:memoryManager.memoryRewriteFailed` · `Could not rewrite that memory — try again in a moment.` · differs from its diary twin `Couldn't rewrite that entry. Try again in a moment.`
- 07 · `game:locationModal.hiddenPlaces_one` · `{{count, number}}<sr> place</sr>` · the screen-reader word has no space in the visible text.
- 07 · `game:toolsView.summary.*NoParam` · `Looks up entities by (no parameter) …` · a placeholder reads as prose.
- 07 · `game:codeTemplates.paramTakenList` · `“{{name}}” is a One of a List Parameter` · the type label reads oddly in a sentence.
- 07 · `game:codeTemplates.saveFailed`, `deleteFailed`, `readFailed` · `Couldn’t save: {{message}}` · appends a raw error message.
- 07 · `game:updateRequired.downloadFailed` · `The download failed` · no period.
- 07 · `game:menuModal.saveExistsTitle`, `keepBoth` · `Save already exists`, `Keep both` · sentence case on a title and a button.
- 07 · `game:menuModal.saveNamePlaceholder` · `Enter save name` · no article.
- 07 · `game:updateAvailable.readingCopy` · `Reading this copy` · a progress line with no ellipsis.
- 07 · `game:dictionaryEditor.loadFailed`, `game:entityEditor.loadFailed` · `Could not load dictionary.`, `Could not load character.` · no article; the second says character on the entity screen.
- 07 · `game:dictionaryEditor.addEntry`, `game:connectReferences.selectOne` · `Add entry`, `Select one` · sentence case on labels.
- 07 · `game:worldUpdateReview.description`, `game:updateAvailable.keepMineHint`, `game:importComponent.offline` · straight `'` beside curly `“ ”` in one sentence.
- 06 · `settings:localModelModal.moveDescription_one` · `{{count, number}} model ({{size}}) are in your old download folder. …` · the verb does not agree.
- 06 · `settings:localModelPanel.gpuLayers_one` · `{{count, number}} layers` · no singular.
- 06 · `settings:textEndpointEditor.maxOutputCap_one` · `Up to {{count, number}} tokens` · no singular.
- 06 · `settings:settingsModal.recreatesDeletedWorlds_one` · `Re-creates {{count, number}} deleted bundled world at their latest version.` · "their" with one world.
- 06 · `settings:localModelModal.title`, `settings:presetOptionName.supporterPreset` · `Local model`, `Supporter preset` · sentence case in a title.
- 06 · `settings:settingsModal.resetPromptPresetConfirm`, `resetImagePresetConfirm`, `deletePresetConfirm`, `settings:textEndpointEditor.resetPresetConfirm`, `deletePresetConfirm`, `game:endpointReachabilityBadge.reachableNoModelNamed` · straight quotes around a name.
- 06 · `settings:settingsModal.tagPromptHint` · `The<subject>Subject</subject>chip …` · no spaces in the text; a margin spaces it on screen.
- 06 · `game:toolEditor.fixesToSave` · `{{fixes}} to save` · the items are lowered with an English-only rule.
- 06 · `game:toolsTab.callLimitHintWithMax` · `Takes up to {{max, number}} calls.` · not plural-aware.
- 06 · `game:toolsTab.paramType`, `paramTypeOptional` · ` · {{type}}` · shows the raw type id, not its label.
- 06 · `game:toolEditor.outlinePlaceholder` · the Add Outline headings · a translated build shows translated headings in the placeholder and inserts English ones, because the AI reads the description (Q7).
