# 02: Downloads Circle

Status: ready-for-agent
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Default model at high: the ticket has a `For you:` line, and its failure and popover rules depend on the order of events.

## What to build

Spec: "The circle and the popover"; rulings Q7, Q8, Q10. A circle shows in the main menu and in the game while something downloads, and after a failure that the player has not seen. Its ring fills with the combined progress. It opens a popover with the running and failed downloads, Cancel, Retry and Manage Downloads.

- The circle reads the downloads module only. It shows every item in the module, so tickets 03 to 05 need no change here.
- It is the leftmost item of the main menu footer's right group and of the in-game button row.
- The popover uses the row from ticket 01. A row that ends stays, marked as done, until the popover closes.
- Opening and closing the popover marks the failures as seen. This ticket adds that state to the module. The list in Settings keeps the error and Retry.
- In a mobile game, the ring sits on the ⋯ button, and that menu gets a Downloads row at the top. The menu decides on opening whether to show the row.

This ticket owns the ring, the circle, the popover and the seen state.

## Acceptance criteria

- [ ] The circle shows for a download that starts from a setting, from the list and by itself at the start of a session.
- [ ] The circle goes away when the last download ends, and stays while its popover is open.
- [ ] Two running downloads show as one combined ring and two popover rows.
- [ ] A failure shows the dot and the warning icon. They stay until the popover was opened and closed. A new failure shows them again.
- [ ] After a seen failure, the list in Settings still has the error and Retry.
- [ ] Cancel and Retry in the popover do the same as in the list.
- [ ] Manage Downloads opens Settings at the Downloads section, from the main menu and from a game.
- [ ] The circle's accessible name gives its purpose and the progress or the failure.
- [ ] In a mobile game, the ring shows on the ⋯ button. The Downloads row in the open menu neither appears nor goes away until the menu closes.
- [ ] An end-to-end test measures the buttons beside the circle before, during and after a download, in the main menu and the game, at 1280 and 390 wide. None moves. The popover's rows do not move when a download ends.
- [ ] Frames, dark and light: `.scratch/frames/circle-menu.png` and `.scratch/frames/circle-failed.png` at 1280 and 390 wide, `.scratch/frames/circle-game.png` at 1280, `.scratch/frames/circle-game-menu.png` at 390.
- [ ] Each guard fails a named test when its bug is put back.
- [ ] The circle has a Design System entry and a showcase example.
- [ ] The Settings guide page and the help topics say where the circle is and what it does.
- [ ] Changelog fragment.

For you: start a Character Mentions download, then enter a world. Check that the circle is noticeable and does not distract while you play, on desktop and mobile.
