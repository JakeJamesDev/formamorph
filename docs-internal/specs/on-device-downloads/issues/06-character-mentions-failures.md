# 06: Character Mentions Failures

Status: ready-for-human
Source: close review 2026-12-14: a failed change of Mentions Model stops Character Mentions, and a model that does not start shows as a failed download
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Opus at high for a named risk, concurrency: the fix loads the earlier model again in the same worker, while a new choice, a delete or a lost model can come in between.

## What to build

Spec: "Character Mentions" under "The items", and "The circle and the popover"; rulings Q18 and Q19.

**A failed change of Mentions Model (Q18).** Today the failure ends in an error state, and Character Mentions reads nothing until Retry. The earlier model's files are still on the device.

- Character Mentions keeps reading with the earlier model after the failure. If the new model was already loaded in its place, the app loads the earlier one again.
- The setting keeps the new choice. The row in Settings, the list and the circle show the error and Retry. Retry tries the new model again.
- If the player selects the earlier choice, the error goes away and nothing downloads.
- If the earlier model does not load again, Character Mentions stops and shows that error.
- A failed update to a newer version stays quiet, as today.

**A model on the device that does not start (Q19).** Today the list shows it as a failed download, and so does the circle.

- When all files of the model are on the device, the row in the list is ready, with Delete, and the circle shows no failure. This is the Semantic Model's rule.
- It covers a model that does not start after its download, at the start of a session, or after the browser lost it during a game.
- The Character Mentions row in Settings and the game's story card show the error and Retry. Their text must not say that the download failed.

Both can happen at once: the new model arrives but does not start. Then the earlier model reads on, the list is ready, the circle shows no failure, and the row in Settings shows the error and Retry.

## Acceptance criteria

- [x] After a failed download of the newly chosen model, a passage still gets a reading from the earlier model, and the list, the circle and Settings show the error with Retry.
- [x] Retry after that failure gets the new model, and the earlier model reads until the new one is ready.
- [x] After that failure, the earlier choice clears the error with no download.
- [x] When the new model arrives but does not start, the earlier model is loaded again and reads.
- [x] A new choice, turning the setting off, or Delete while the earlier model loads again wins, and no old error comes back.
- [x] When the earlier model does not load again, the state is an error, and Retry works.
- [x] A model with all its files on the device that does not start shows as ready in the list and shows nothing in the circle. Settings shows the error and Retry.
- [x] A first download that fails still shows as failed in the list, the circle and Settings.
- [x] A failed update to a newer version still shows no error anywhere.
- [x] Frames, dark and light, 1280 and 390 wide: `.scratch/frames/mentions-change-failed.png` (Settings and the list), `.scratch/frames/mentions-not-started.png` (Settings and the list).
- [x] The guide pages and help topics that describe these failures agree with the new behavior.
- [x] Changelog fragment.

For you: with Character Mentions on, change Mentions Model and disconnect the network during the download. Check that names are still marked in the story, and that the error in Settings is clear.

## Landed

Frames, dark and light, 1280 and 390 wide: `.scratch/on-device-downloads-06/frames/mentions-change-failed.png`, `mentions-not-started.png`.

- The controller, with a made-up model server and host, plays each failure: a bad download, a model that does not start, an earlier model that does not load again, and a new choice, turning it off, or Delete during that load.
- In a real browser, Mentions Model stays in place between the description, the progress and both errors, at 1280 and 390 wide.
- The error takes the place of the description line in Settings. A failed change shows its error again in each session until it works or the player picks the earlier choice.
- Without a connection, Retry starts a model whose files are already on the device.
- When the speed test for Auto hangs, the earlier model loads again and the error says that the model stopped responding.
- Not asked for: after a change that worked, old files that cannot be deleted show no error. The next session tries again.
- Not asked for: the worker frees a model that started only in part, so the earlier one has room to load.

**Not verified**

- A real model that runs out of memory. The tests use made-up models, and nothing tests the worker's clean-up.
- The desktop and Android apps. They run the same code.

**For you**

- with Character Mentions on, change Mentions Model and disconnect the network during the download. Check that names are still marked in the story, and that the error in Settings is clear.
