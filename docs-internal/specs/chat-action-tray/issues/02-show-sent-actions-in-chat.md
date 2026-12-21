# 02: Show a Sent Turn's Actions in Chat

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk and no open look: the prototype settled the visual pattern, and the GamePanels Chat harness checks the states. The one new string is a plain count.
Spec: `docs-internal/specs/chat-action-tray/spec.md` (Folded line; Copy; Docs; Q2, Q5, Q7-Q11; stories 14-20, 32, 33)

## What to build

A Chat turn that carried listed actions shows one folded line under the player's bubble, such as "2 actions". A click opens the rows. A turn sent without text shows the line alone, with no empty bubble.

Chat already records a list with each sent turn, marked as untold, so this ticket works before Chat has the tray. The approved look is variant C of the prototype: branch `prototype/chat-action-tray`, commit `41ba7306c`. Take the look from it, not the code.

## Acceptance criteria

- [x] The line shows the Action List icon, the count of rows and a chevron, right-aligned under the bubble and its images. "Used Tonic ×2" counts as one action. (`GamePanels.chatSentActions.test.tsx` "counts rows…"; frames)
- [x] A click opens the rows below the line with the tray's animation, and the line does not move. The rows are the read-only rows that the Pages action line shows, with hidden rows marked "Only You". (same test; browser measure: line position unchanged on open at 1280 and 390 px; frames)
- [x] Every row of an untold record reads "Only You". (`GamePanels.chatSentActions.test.tsx` "counts a repeated entry once…")
- [x] The line is a button that reports whether it is open, and it works from the keyboard. (native button with `aria-expanded`; Playwright Enter closed it)
- [x] Lines start folded each time the game opens. An open line stays open when its turn scrolls out of the virtualized list and back. Nothing new is saved. (`GamePanels.chatSentActions.test.tsx` "keeps a line open while its turn unmounts…" and "…when the Chat list remounts"; open state is in the Game View Store, which no save reads)
- [x] The line and the player's images show together with the sent turn, before its narration exists, and nothing above the narration moves when it arrives. A turn's own id wins, and only a turn with no narration yet uses the live turn's id. A test sends an image and a listed action together. (`GamePanels.chatSentActions.test.tsx` "shows the line and the images of a turn that has no narration yet…")
- [x] A turn with an empty action and a sent list draws no bubble, whichever layout sent it. The line takes its place and carries its menu, and Edit works. Empty means no text after trimming. (`GamePanels.chatSentActions.test.tsx` "draws the line instead of a bubble…")
- [x] An action edited to empty on a turn with no sent list keeps its bubble and menu. (`GamePanels.chatSentActions.test.tsx` "keeps the bubble and its menu…")
- [x] Copy is off on an empty action, in both layouts. (`GamePanels.chatSentActions.test.tsx` Chat and Pages cases)
- [x] The opening turn shows no folded line. A list with no entries shows no line. (`GamePanels.chatSentActions.test.tsx` "shows no line on the opening…")
- [x] The count is a plural string in every shipped language, written under the Writing Guide. (`count` plurals in en, de, es, ru; typecheck passes)
- [x] The Design System's turn card section and showcase include the folded line. (Design-System Narration Turn section; `#dev?modal=designSystem` DOM read)
- [x] Frames show a folded line, an open line with a hidden row, and a turn with no text, in both themes at a desktop and a mobile width: `.scratch/frames/sent-actions-<state>-<theme>-<width>.png`. (`.scratch/chat-action-tray-02/frames/`)
- [x] A changelog fragment covers the sent actions in Chat. (`docs-internal/changelog.d/show-sent-actions-in-chat.md`)

- For you: open a Chat turn that carried several actions, on desktop and on mobile. Judge whether the folded line is easy to notice without pulling attention from the story.

Out of this ticket: the tray, telling the narrator and Regenerate in Chat (03).

## Landed

**Not verified**

- A touch long-press on the line of a turn without text. Its menu was checked by right-click in jsdom.

**For you**

- Open a Chat turn that carried several actions, on desktop and on mobile. Judge whether the folded line is easy to notice without pulling attention from the story.
- A turn without text at the top of the Chat view: the **…** options button covers a few pixels of the chevron (`.scratch/chat-action-tray-02/frames/sent-actions-empty-turn-light-1280.png`). Judge whether that needs a fix.
