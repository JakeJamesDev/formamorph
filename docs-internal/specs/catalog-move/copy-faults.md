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
