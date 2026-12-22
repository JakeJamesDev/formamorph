# Spec: Chat Action Tray

Status: done
Status note: 2026-12-21, tickets 01-04, last landing 77b86bc0d. Review found four small fixes, landed before the close; 1 gap deferred to the backlog. Closed red: scripts/selectionReplay.test.mjs (test tooling, not this effort).
Spec session: chat-action-tray — spec

The Chat layout gets the Action List tray, and a Chat send tells the narrator the shown entries. Lands before the panel ticket of the Skills spec, whose panel uses wait in this tray until Send.

## Problem Statement

A player in the Chat layout uses an item, switches a trait or travels from the panels. The action is recorded, but Chat has no tray. The player cannot see what is listed, hide a correction or undo a misclick. The narrator never hears about any of it, so the story ignores what the player did.

The two layouts also behave differently in ways the player cannot see. Chat needs typed text where Pages can send a panel action alone. A Chat regenerate resends at once where Pages gives the list back. A sent Chat turn shows no sign of the actions it carried, and a turn that Pages sent with an empty action box shows in Chat as an empty bubble.

In both layouts, a long list has no height limit and takes the story's space.

## Solution

Chat shows the same tray above the action box as Pages: the same rows, hide toggle, undo and header. A Chat send tells the narrator the shown entries and closes the list. The player can send with an empty action box under the same conditions as in Pages.

A sent turn shows one folded line under the player's bubble with a count, such as "2 actions". A click opens it and shows the rows, with hidden ones marked "Only You".

Regenerate on a Chat turn that was sent with listed actions reopens the list, puts the action back in the box and waits for Send, as in Pages.

In both layouts the tray's rows have a height limit and scroll.

## Rulings

Q-numbers here belong to this spec. Rulings of the Action List spec are cited as "Action List Q…".

- **Q0** (user, 2026-12-21) The missing Chat tray was an oversight. Chat gets the same rows, hide and undo as Pages, and a Chat send tells the narrator the shown entries. This replaces the interim rule in Action List Q31.
- **Q1** (user) A Chat regenerate of a turn whose sent list has entries reopens the list and waits for Send, as Pages does (Action List Q14, Q51). A turn with an empty list still resends at once. This replaces Action List Q55.
- **Q2** (user, from the prototype) A sent turn's list shows in Chat as one folded line under the bubble (variant C). A click opens the rows.
- **Q3** (user) An empty action box can send in Chat under the Pages conditions: at least one shown entry, and the narration's native thinking off (Action List Q11, Q32).
- **Q4** (user) While an older turn is the viewed turn, the tray's rows stay visible and its hide and undo buttons are off, as on a past page in Pages.
- **Q5** (user) The folded line shows a plain count of the actions. It does not split the count into told and hidden.
- **Q6** (user) This effort adds the tray's height limit, in both layouts. The tray's header and arrow still move when the tray opens and closes; that is not fixed here.

Details stated to the user before the spec, with no objection:

- **Q7** The count is rows: "Used Tonic ×2" is one action.
- **Q8** Folded lines start folded each time the game opens. The open state is not saved, and no save shape changes.
- **Q9** The folded line shows as soon as the sent turn shows in the chat, not when the narration arrives.
- **Q10** A turn sent with an empty action box shows no bubble. Its folded line carries the bubble's menu. Edit works. Copy is off, because there is no text to copy (user, 2026-12-21).
- **Q11** Chat turns sent before this change keep "Only You" on every row, because the AI never heard them.
- **Q12** A player at the latest text stays there when the tray grows or shrinks.

In this spec, "native thinking off" means `thinkingMode === 'off'`, the mode that Settings labels **Native**. Inline, Planning and Staged all count as on.

## User Stories

1. As a Chat player, I want a tray above the action box that lists my panel actions, so that I can see what I did since the last turn.
2. As a Chat player, I want the narrator to hear the shown entries when I send, so that the story reacts without my typing the action again.
3. As a Chat player, I want to hide an entry, so that a correction never reaches the story.
4. As a Chat player, I want to show a hidden entry again, so that I can change my mind before I send.
5. As a Chat player, I want to undo the newest entry, so that a misclick is fully reversed.
6. As a Chat player, I want undo on a ×3 row to take back one repeat, so that I lose only the last one.
7. As a Chat player, I want stat edits to arrive hidden, so that fixing a value takes no extra step.
8. As a Chat player, I want the tray header to count what the AI will hear and what is hidden, so that I can check at a glance.
9. As a Chat player, I want to fold the tray, so that it does not crowd the story.
10. As a Chat player, I want to send with an empty action box when the list has shown entries, so that using a potion and pressing Send is a whole turn.
11. As a Chat player whose Thinking setting is Inline, Planning or Staged, I want Send to need typed text while the list has entries, so that I never send a turn that tells the narrator nothing.
12. As a Chat player, I want the Inventory pass not to repeat an item I already used from the panel, so that I do not lose it twice.
13. As a Chat player, I want a hidden entry to block nothing, so that typing the same action after a correction still works.
14. As a Chat player, I want a sent turn to show how many actions it carried, so that I can see why the story reacted.
15. As a Chat player, I want to open that line and read the rows, so that I can check the details.
16. As a Chat player, I want hidden rows of a sent turn marked "Only You", so that I know the AI never saw them.
17. As a Chat player, I want sent lists folded by default, so that a long chat stays easy to read.
18. As a Chat player, I want the folded line to appear together with my sent turn, so that nothing jumps in above the narration while it streams.
19. As a Chat player, I want no empty bubble for a turn I sent without text, so that the chat shows only what I did.
20. As a Chat player, I want to edit the action of a turn I sent without text, so that I can add the words later.
21. As a Chat player, I want Regenerate to bring back the list and my text and wait, so that I can hide or undo before I resend.
22. As a Chat player, I want Regenerate on a turn with no listed actions to resend at once, so that the common case stays one click.
23. As a Chat player, I want my images back in the box when Regenerate reopens a turn, so that I do not attach them again.
24. As a Chat player, I want Regenerate Stats to keep my listed actions applied, so that a stat re-roll never reverts them.
25. As a Chat player, I want a stopped or failed turn to give its list and text back, so that nothing is lost.
26. As a Chat player who scrolls up to read, I want the tray's buttons off until I return, so that I do not change live state while the panels show an old turn.
27. As a Chat player at the latest text, I want to stay there when a new row makes the tray taller, so that the tray never covers what I am reading.
28. As a player in either layout, I want a long list to scroll inside the tray, so that it does not push the story off my screen.
29. As a player in either layout, I want the newest row in view when the list scrolls, so that Undo is always within reach.
30. As a mobile player, I want the tray to leave room for the story and the action box, so that I can still read and type.
31. As a player who switches layouts, I want the live list, its hidden flags and the sent lists to be the same in both, so that a switch changes only the look.
32. As a player with an older save, I want past Chat turns to say the AI never heard their actions, so that the record stays true.
33. As a keyboard or screen reader player, I want the folded line to be a button that says whether it is open, so that I can use it without a mouse.

## Implementation Decisions

**One rule for both layouts.** The send, the empty-send check and the regenerate stop reading the narration layout. The layout decides only how a turn is drawn. The turn's start values no longer carry it.

**Telling the narrator (Q0).** A Chat turn passes the shown entries into the turn like a Pages turn. Narration appends the Action List block in the thinking-off lane (Action List Q10), and the Inventory pass guard matches the same entries (Action List Q44, Q45). The sent record marks itself as told under the Pages rule. The prompts and the block's text do not change.

**Empty send (Q3).** The handler and the Send button share one check for whether an empty box can send: at least one shown entry, and `thinkingMode === 'off'`. The button is held only when the box is empty, the list has entries and that check fails. With an empty box and an empty list the button stays enabled and the click does nothing, as today.

**Regenerate (Q1).** Every page-two-or-later regenerate of a turn with a sent record goes through the reopen path: restore the state at send, reopen the list, put the action and its images back, wait. The Chat-only path that resends a turn with its old record goes away, with the send option that carried it. A record without its snapshots still falls back to the pre-turn restore (Action List Q57). The opening turn keeps its own path (Action List Q56). A turn that Chat recorded as untold reopens like any other and is told when it is sent again. The reopened text and images replace what was waiting in the box, as in Pages. The resend's wait for a changed persona goes; its wait for the start weather stays.

After a reopen, the Chat list ends on the turn before. The view shows that end, and that turn becomes the viewed turn, so the tray's buttons work.

**Tray in Chat (Q0, Q4).** Chat mounts the tray that Pages mounts, in the same place above the action box. Its buttons are off while a turn runs, while an earlier action's runs go on, and while a past turn is viewed. Chat sets the viewed turn from the reading line, so this needs no new state.

**Tray height (Q6).** The rows sit in the shared scroll area with a limit of five rows or a third of the app's height, whichever is smaller. The app's height is the one that shrinks with the on-screen keyboard. The header stays outside it. The newest row is in view when the tray appears, and after an action adds to it or changes it. The newest row stays at the bottom edge, so after an Undo the next row's Undo lands under the cursor. Toggling hide does not scroll.

**Chat view position (Q12).** A player is at the latest text when the latest turn is the viewed turn and its end is in view. If the tray then grows over that end, the view scrolls to the bottom of the list. If the end still fits, nothing scrolls, so a short turn pinned to the top stays there. A player who is not at the latest text keeps their place. While a turn runs or its text still appears, the tray never scrolls the view. A tray height change never moves the viewed turn from the latest turn to an older one.

**Folded line (Q2, Q5, Q7–Q11).** From the prototype: right-aligned under the bubble and its images, in the muted foreground at the label size, no wider than the bubble's limit. It is the Action List icon, the count and a chevron that points right when closed and down when open. The rows open below it with the tray's animation, so the line itself does not move. The rows are the same read-only rows the Pages action line shows.

- The line and the player's images read by turn id. A turn with no narration yet uses the live turn's id, as its script images do. So both appear together with the sent turn, and nothing moves when the narration arrives (Q9).
- A turn with an empty action and a sent list draws no bubble, whichever layout sent it. The line takes the bubble's place and its menu (Q10). Empty means no text after trimming. If the turn has images, the line stays under them, as on every other turn.
- A turn with an empty action and no sent list keeps its bubble, so the player can edit the text back. A sent record with no entries counts as no sent list.
- Copy is off on an empty action, in both layouts.
- The opening turn shows no folded line, as in Pages.
- The open state lives above the virtualized rows, so scrolling a turn out of view and back keeps it for the session.

**Copy.** The count needs a new plural string in every shipped language, written under the Writing Guide. Everything else reuses the tray's strings.

**Docs.** The Design System's turn card section gains the folded line. The changelog entry covers Chat; the height limit is its own line, since it changes Pages too.

## Testing Decisions

A good test drives the game as a player does and asserts what the player or the model sees: the request body, the rows, the state after a click. No new seam is needed.

- **GameViewer harness (main seam).** It renders the game with a stubbed endpoint and already covers the Action List in both layouts. In Chat: a send tells the shown entries and leaves out hidden ones; the record is marked told; an empty send works with `thinkingMode` 'off' and is held in Inline and in Planning; a matching Inventory pass use is dropped; Regenerate reopens the list, text and images and sends no request; a reopen from a past viewed turn leaves the tray's buttons on; Regenerate with no list resends at once; Regenerate Stats keeps the listed actions; a stopped or failed turn gives the list back. The tests that pin Action List Q31 and Q55 in Chat are replaced, because those rulings are replaced. These are the Chat tests in `GameViewer.tellNarrator.test.tsx` and `GameViewer.stoppedTurnList.test.tsx`, and the Chat persona re-send in `turnRerollActions.test.tsx`. Some carry no Q31 or Q55 tag.
- **GamePanels Chat harness (existing).** The tray renders in Chat with working hide and undo; its buttons are off on a past turn and during a turn. The folded line shows the count, opens, marks hidden rows, shows during the live turn, and stands alone with a working menu when the action is empty. An untold record marks every row "Only You". A sent turn shows its images and its line before the narration exists. An action edited to empty with no sent list keeps its bubble and menu. Copy is off on an empty action. Send stays enabled with an empty box and an empty list.
- **Playwright Chat specs (existing).** Layout facts that jsdom cannot show: the view stays at the latest text as the tray grows; a scrolled-up view keeps its place; a short pinned turn stays pinned while its end fits, and its end stays in view when the tray would cover it; the tray stops growing at the limit with the newest row in view, at desktop and mobile sizes; repeated clicks at one point undo row after row.
- Each guard is proven by putting back the bug it prevents (`test-bar` skill).
- **No probe.** The prompt text is unchanged. A test asserts that the same list and action give the same narration request in both layouts.

## Out of Scope

- Holding the tray's header and arrow still when the tray opens and closes (Q6). A control that changes the layout may move.
- Keeping the latest text in view when something other than the tray takes the space: a taller action box, added images, the mobile keyboard or a window resize. These keep today's behavior.
- A folded line in Pages. Its sent rows stay as they are.
- Telling the narrator with native thinking on (Action List Q10).
- The `skill` entry kind and the Skills panel, which the Skills spec owns.
- New entry kinds, and undo of anything but the newest entry.
- Telling the AI about actions on Chat turns that were already sent.

## Further Notes

- **Save shape:** no change. The live list and the sent lists keep their fields. Chat turns now store their record as told.
- **Prototype:** branch `prototype/chat-action-tray`, commit `41ba7306c`. Question: where does a sent turn's list show on a Chat bubble? Verdict: C, folded under the bubble. Launch: `preview_start` with `prototype-chat-action-tray` from that worktree, then `http://localhost:5371/?variant=C#dev?view=gameViewer&fixture=whiteRoom&mode=chat`. It was checked on desktop in dark mode only.
- The Action List spec is closed and stays as written. This spec is the current source for its Q31 and Q55.
