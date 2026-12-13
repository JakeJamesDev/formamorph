# 03: Text to Speech in the Downloads List

Status: ready-for-agent
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Default model at high: the ticket has a `For you:` line, and the download must work with the voice library's own cache reads.

## What to build

Spec: "The items" (Text to Speech) and "Risks to settle first while building"; rulings Q3, Q6, Q8, Q11. The voice model gets a row in the Downloads list. Its download moves out of the Text to Speech window into the downloads module.

- Check first that the voice library opens files the app put in the browser cache, with no network request. If it can't, stop and ask the spec session.
- The pin of the voice model lists its files and their sizes. The check script that compares a pin with its upload covers them.
- Download in the list gets those files and does not start the voice model. The Text to Speech window uses the same download, then starts the model from the cache.
- The download continues when the window closes. The window still shows its own progress.
- Delete removes the model, the saved voices and the older official files. It frees a loaded voice model and stops a generation in progress. No setting turns off.
- Without WebGPU, the row is disabled with the reason that the window gives.

This ticket adds one item to the module and does not change its shared rules.

## Acceptance criteria

- [ ] Download in the list, then Text to Speech in a game: the window starts the voice model with no model request to the network.
- [ ] A download that starts in the window shows in the row, and continues when the window closes.
- [ ] A player who already has the present model downloads nothing again.
- [ ] Cancel stops the transfer and leaves no model files. The window goes back to its state before the download.
- [ ] A failure shows the error in the row and in the window. Retry gets only the missing files.
- [ ] Delete removes the model, the voices and the older official files, and leaves the other models in the same cache.
- [ ] Delete during a generation stops it without an error message. The next use downloads again.
- [ ] A player who is offline with only the older official files still has Text to Speech, as today.
- [ ] Without WebGPU, the row gives the reason, and Delete works when files exist.
- [ ] Frames, dark and light, 1280 and 390 wide: `.scratch/frames/tts-row.png`, `.scratch/frames/tts-unsupported.png`.
- [ ] Each guard fails a named test when its bug is put back.
- [ ] The How to Play, Glossary and Settings guide pages and the help topics describe the row and the delete.
- [ ] Changelog fragment.

For you: on a device with WebGPU, download the voice model from the list, let it read one page in a game, delete it, then use it again.
