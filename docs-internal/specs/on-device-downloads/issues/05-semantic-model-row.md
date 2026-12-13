# 05: Semantic Model in the Downloads List

Status: ready-for-agent
Status note: Do not start before the last ticket of the memory-settings-rework effort lands. It replaces the settings that this row turns off.
Blocked by: 04
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Default model at high: the ticket has a `For you:` line, and concurrency. The game, the help window and the list can wait for, hold or delete one model.

## What to build

Spec: "The items" (Semantic Model), "Delete, Cancel and failure" and "Risks to settle first while building"; rulings Q2, Q3, Q6, Q7, Q8. The model of the semantic features gets a row in the Downloads list, named Semantic Model. The circle then also shows the downloads that start by themselves at the start of a session.

- Check first that a canceled download really stops the transfer.
- The shared answer to "does an active setting need the model" also says, for each use, how it turns off and which name the player sees. A test fails when a new use has neither.
- Delete turns off every active use and the help window's Semantic Search, then ends the load and every hold, then removes the files by their addresses. The two priorities go to all Newest.
- Cancel turns off only what waits: the semantic settings, Semantic Search, or both. A download that only the list started turns nothing off.
- Download in the list changes no setting. It frees the model from memory when nothing else holds it.
- The semantic rows in Settings and the help window keep their own progress. A semantic row still shows nothing for a download that starts by itself.
- The recall Tool and the character rewrite keep their settings and fall back as today.

This ticket adds one item to the module and does not change its shared rules.

## Acceptance criteria

- [ ] Download in the list gets the model, changes no setting and keeps no model in memory.
- [ ] A download that starts by itself at the start of a session shows in the circle and in the list, and in no semantic row.
- [ ] Delete names the active uses, with the names the player sees in Settings and the help window. It names none that is off.
- [ ] After Delete, every named setting is off, and a new session downloads nothing.
- [ ] Delete during a game takes effect at once. The turn in progress finishes.
- [ ] Delete leaves the voice model in the same cache.
- [ ] Cancel stops the transfer. With the game and the help window waiting, both turn off. With one waiting, only that one does. With only the list, nothing does.
- [ ] A failure leaves every setting on. Retry in the list, the popover, the semantic row and the help window all start the same one download.
- [ ] A new use of the model without a name and a way to turn off fails a test.
- [ ] Frames, dark and light, 1280 and 390 wide: `.scratch/frames/semantic-model-row.png`, `.scratch/frames/semantic-model-delete.png`.
- [ ] Each guard fails a named test when its bug is put back.
- [ ] The Memory and Settings guide pages and the help topics say where to delete the model. The Writing Guide's word list has Semantic Model.
- [ ] Changelog fragment.

For you: with Semantic Lore on, delete the Semantic Model during a game. Check that the confirmation is clear and that play continues normally.
