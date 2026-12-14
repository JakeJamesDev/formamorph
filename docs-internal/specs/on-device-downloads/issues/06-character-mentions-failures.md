# 06: Character Mentions Failures

Status: ready-for-agent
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
- The Character Mentions row in Settings and the main menu's story card show the error and Retry. Their text must not say that the download failed.

Both can happen at once: the new model arrives but does not start. Then the earlier model reads on, the list is ready, the circle shows no failure, and the row in Settings shows the error and Retry.

## Acceptance criteria

- [ ] After a failed download of the newly chosen model, a passage still gets a reading from the earlier model, and the list, the circle and Settings show the error with Retry.
- [ ] Retry after that failure gets the new model, and the earlier model reads until the new one is ready.
- [ ] After that failure, the earlier choice clears the error with no download.
- [ ] When the new model arrives but does not start, the earlier model is loaded again and reads.
- [ ] A new choice, turning the setting off, or Delete while the earlier model loads again wins, and no old error comes back.
- [ ] When the earlier model does not load again, the state is an error, and Retry works.
- [ ] A model with all its files on the device that does not start shows as ready in the list and shows nothing in the circle. Settings shows the error and Retry.
- [ ] A first download that fails still shows as failed in the list, the circle and Settings.
- [ ] A failed update to a newer version still shows no error anywhere.
- [ ] Frames, dark and light, 1280 and 390 wide: `.scratch/frames/mentions-change-failed.png` (Settings and the list), `.scratch/frames/mentions-not-started.png` (Settings and the list).
- [ ] The guide pages and help topics that describe these failures agree with the new behavior.
- [ ] Changelog fragment.

For you: with Character Mentions on, change Mentions Model and disconnect the network during the download. Check that names are still marked in the story, and that the error in Settings is clear.
