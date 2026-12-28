# 03: Roll Back Prefills the Action Box

Status: ready-for-human
Blocked by: 02
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The regenerate that waits for Send already puts an action and its images back in the box and is the in-repo example. Q14 settles the dialog sentence.

**What to build:** after Rewind to Here, the action the player sent after the chosen turn is back in the action box with its images, ready to edit and send (spec: Q5, Q8, Q14; stories 14 to 18, 21; Roll back prefill, Copy).

- [x] A roll back by one turn puts the next turn's action text and images in the box. Verified: `turnRerollActions.test.tsx`, "over one turn".
- [x] A roll back over several turns uses the turn right after the chosen one. Verified: `turnRerollActions.test.tsx`, "over several turns".
- [x] The prefill replaces typed text and waiting images. It also wins over anything the cleanup between turns puts back. Verified: `turnRerollActions.test.tsx`, both prefill rows and the unsent turn test.
- [x] The text and images are read before the history is cut and the images are pruned. Verified: the prefill rows expect the pruned turn's image; read from the pre-cut snapshot.
- [x] A turn sent with an Action List and no text gives an empty box. The Action List is empty after every roll back. Verified: "gives an empty box for a turn sent with a list and no text".
- [x] The Action List stays empty when the cleanup between turns holds an unsent turn's list. Ticket 02's roll back test expects that list to come back, which contradicts Q8, so change that expectation. The test still proves that the cleanup reads the unlanded list and the redo turn before those handles end. Verified: "reads an unsent turn's list and Redo before the handles end…".
- [x] Rewind to Here acts the same in Pages and in Chat. Verified: both layouts call `handleRollback`; wiring in `GamePanels.chatActions` and `GamePanels.pagesCard` tests.
- [x] When the state restore fails, a roll back and a regenerate leave the narration text, the box and the history as they were. Since ticket 02, the reveal reset empties the narration text before the restore. Verified: "leaves the narration, the box and the history as they were…", four paths.
- [x] The roll back test of ticket 02 now expects the prefilled box, and its other values keep their expected lifetime. Verified: "ends the turn and keeps the session and the play on a roll back".
- [x] The rewind dialog says, before "This can't be undone.": "The action you sent after this turn goes back in the action box and replaces anything typed there." The German, Spanish and Russian texts say the same. Verified: the four locale files; English read in both frames.
- [x] Frames show the dialog in the dark theme at 1280 px: `.scratch/frames/rewind-dialog-pages.png` and `.scratch/frames/rewind-dialog-chat.png`. Verified: [pages](.scratch/view-lifetimes-03/frames/rewind-dialog-pages.png), [chat](.scratch/view-lifetimes-03/frames/rewind-dialog-chat.png).
- [x] The rewind section of the player guide says that the next action and its images return to the action box. Verified: read in `docs/How-to-Play.md`.
- [x] Changelog fragment `docs-internal/changelog.d/view-lifetimes-03.md` covers the prefill. Verified: file written.

For you: rewind a real story by a few turns, change the action in the box and send it.

Out of this ticket: an Action List that returns, and a redo of a roll back (spec, Out of Scope).

## Landed

**Not verified**

- Nothing. Every criterion is ticked.

**For you**

- Rewind a real story by a few turns, change the action in the box and send it.
