# 03: Roll Back Prefills the Action Box

Status: ready-for-agent
Blocked by: 02
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The regenerate that waits for Send already puts an action and its images back in the box and is the in-repo example. Q14 settles the dialog sentence.

**What to build:** after Rewind to Here, the action the player sent after the chosen turn is back in the action box with its images, ready to edit and send (spec: Q5, Q8, Q14; stories 14 to 18, 21; Roll back prefill, Copy).

- [ ] A roll back by one turn puts the next turn's action text and images in the box.
- [ ] A roll back over several turns uses the turn right after the chosen one.
- [ ] The prefill replaces typed text and waiting images. It also wins over anything the cleanup between turns puts back.
- [ ] The text and images are read before the history is cut and the images are pruned.
- [ ] A turn sent with an Action List and no text gives an empty box. The Action List is empty after every roll back.
- [ ] Rewind to Here acts the same in Pages and in Chat.
- [ ] The roll back test of ticket 02 now expects the prefilled box, and its other values keep their expected lifetime.
- [ ] The rewind dialog says, before "This can't be undone.": "The action you sent after this turn goes back in the action box and replaces anything typed there." The German, Spanish and Russian texts say the same.
- [ ] Frames show the dialog in the dark theme at 1280 px: `.scratch/frames/rewind-dialog-pages.png` and `.scratch/frames/rewind-dialog-chat.png`.
- [ ] The rewind section of the player guide says that the next action and its images return to the action box.
- [ ] Changelog fragment `docs-internal/changelog.d/view-lifetimes-03.md` covers the prefill.

For you: rewind a real story by a few turns, change the action in the box and send it.

Out of this ticket: an Action List that returns, and a redo of a roll back (spec, Out of Scope).
