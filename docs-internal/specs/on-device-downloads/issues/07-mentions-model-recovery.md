# 07: Mentions Model Recovery

Status: ready-for-agent
Source: found while building ticket 06, 2026-12-14: a crash of the model's worker shows nothing, the speed test shows as a download, and Auto does not fall back to the small model
Blocked by: 06
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Opus at high for two named risks: it fixes bugs with no reproduction, and concurrency, because a reload can overlap a read, a new choice or a delete.

## What to build

Spec: "Character Mentions" under "The items"; rulings Q18 to Q20. All three problems were read in the code and never reproduced, so each fix starts with a test that fails on the present code.

**A crash of the worker.** Today only a read that hangs counts as a lost model. After a crash, a new worker starts with no model, every later read fails, and no error shows.

- A crash during a read, or between two reads, counts as a lost model. The present reload then loads the model again, and the read that lost it lands.
- If the model is lost again on that same read, Character Mentions stops and shows the error with Retry. This holds for a crash and for a hang. It does not reload for every passage.
- A read that fails while the worker still holds a working model changes nothing, as today.

**The speed test.** Today a change from Big to Auto shows as a download in the list and the circle, while the app only reads the model list and tests the speed.

- The list and the circle show a download only from the start of a file download. Until then the row is ready and the circle does not show.
- Settings still shows that the app prepares the model.
- If the test then picks the small model, its download shows as today, with Cancel.

**Auto and a large model that does not start (Q20).** Today the player gets the error and Retry, and Auto never tries the small model.

- When the large model has arrived for Auto but does not start, or hangs or crashes in the speed test, Auto treats it as one that is too slow. It uses the small model, deletes the large one and stays quiet.
- Auto tests the large model again for a newer version, or when the player selects Auto again.
- A failed download of the large model is not a reason to fall back. It shows the error and Retry.
- A large model that passed the test and worked before does not fall back. When it does not start later, the error and Retry show (Q19).
- When a newer version of the large model does not start, the present large model keeps working and nothing shows.
- If the small model then fails too, its error and Retry show. Retry does not download the large model again.

**A download that is an update (Q21).** Today an update looks like a first download, so a player can't tell why it started.

- While an update downloads, its row in the list and in the popover says that a new version downloads, beside the progress. "Downloading a new version" is a placeholder: write the text from the Writing Guide.
- Character Mentions: every update to a newer version. A change of Mentions Model is not an update.
- Semantic Model and Text to Speech: a download while files of an earlier model are on the device. The app knows those files already, because it counts and deletes them.
- The CUDA Engine keeps its own line.
- The status line keeps its height, and no control moves.

## Acceptance criteria

- [ ] After a worker crash during a read, the model loads again one time and that read lands.
- [ ] After a worker crash with no read running, the next read loads the model again and lands.
- [ ] When the model is lost again after its reload, by a crash or a hang, Settings shows the error and Retry, and Retry brings the model back.
- [ ] A new choice, turning the setting off, or Delete during the reload after a crash wins.
- [ ] A change from Big to Auto shows no download in the list or the circle when the test passes. When the test fails, the small model's download shows from its start.
- [ ] On Auto, a large model that does not start, and one that hangs or crashes in the test, each end with the small model working and no error. With the small model already on the device, nothing more downloads.
- [ ] The next session does not download or test that version of the large model. A newer version, and selecting Auto again, do.
- [ ] A failed download of the large model on Auto shows the error and Retry, with no fallback.
- [ ] A large model that worked before and does not start shows the error and Retry, with no fallback.
- [ ] A newer large version that does not start leaves the present one working, with no error.
- [ ] An update of Character Mentions says that it is a new version, in the list and the popover. A first download and a change of Mentions Model do not.
- [ ] The Semantic Model and Text to Speech say it only when files of an earlier model are on the device.
- [ ] With the new text, the row keeps its height and its buttons stay in place, at 1280 and 390 wide.
- [ ] Frames, dark and light, 1280 and 390 wide: `.scratch/frames/update-row.png`, `.scratch/frames/update-popover.png`.
- [ ] The guide pages and help topics that describe Auto agree with the new behavior.
- [ ] Changelog fragment, folded into ticket 06's entry where the subject is the same.

For you: with Mentions Model on Big, select Auto. Check that the Downloads list and the circle stay calm during the speed test. In the update frames, check that the text is clear.
