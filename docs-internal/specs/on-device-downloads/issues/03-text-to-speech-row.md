# 03: Text to Speech in the Downloads List

Status: ready-for-human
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

- [x] Download in the list, then Text to Speech in a game: the window starts the voice model with no model request to the network. *Real files in a browser: 0 requests after the list download.*
- [x] A download that starts in the window shows in the row, and continues when the window closes. *E2E: the player leaves the game and the row still shows it.*
- [x] A player who already has the present model downloads nothing again. *Unit test, with a model that an earlier build stored whole.*
- [x] Cancel stops the transfer and leaves no model files. The window goes back to its state before the download. *Unit tests for the files, E2E for the row.*
- [x] A failure shows the error in the row and in the window. Retry gets only the missing files. *E2E for both places. Real files: the retry asked for the one missing file.*
- [x] Delete removes the model, the voices and the older official files, and leaves the other models in the same cache. *Unit test and real files: the memory search model stayed.*
- [x] Delete during a generation stops it without an error message. The next use downloads again. *Real files: the generation ended in 0.5 s, and the next download and reading worked.*
- [x] A player who is offline with only the older official files still has Text to Speech, as today. *Unit tests, also for two games that wait on one download.*
- [x] Without WebGPU, the row gives the reason, and Delete works when files exist. *E2E for the row, unit test for the delete.*
- [x] Frames, dark and light, 1280 and 390 wide: `.scratch/frames/tts-row.png`, `.scratch/frames/tts-unsupported.png`. *Linked below.*
- [x] The How to Play, Glossary and Settings guide pages and the help topics describe the row and the delete. *The help topics come from those pages.*
- [x] Changelog fragment.

For you: on a device with WebGPU, download the voice model from the list, let it read one page in a game, delete it, then use it again.

## Landed

Frames, dark and light, 1280 and 390 wide: `.scratch/on-device-downloads-03/frames/tts-row.png`, `tts-unsupported.png`.

- The weights are stored in 64 MB parts, and the voice library reads them through a custom cache as one file. A private Chromium window refuses one cache entry of 256 MB or more. A model that an earlier build stored whole still opens.
- Leaving the game frees the loaded voice model, so a next game starts it again from the cache.
- A browser that can't store the files, for example on a full disk, now shows a failed download. Before, the library ran the model from memory and downloaded it again each time.

**Not verified**

- The real official model offline. The tests use a fake cache and a fake library.
- The desktop app, the Android app, Firefox and Safari.
- `e2e/settings-downloads.spec.ts`, "Download, Cancel and the end of a download…", from ticket 01: it failed in 2 of 8 runs inside the whole file on a busy machine, and passed 8 of 8 alone. Its sample download needs 5 s of a 15 s limit, while the default worlds import blocks the page.

**For you**

- On a device with WebGPU, download the voice model from the list, let it read one page in a game, delete it, then use it again.
