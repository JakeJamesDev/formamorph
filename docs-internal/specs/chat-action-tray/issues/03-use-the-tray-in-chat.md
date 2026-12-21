# 03: Use the Tray in Chat

Status: ready-for-human
Blocked by: 02
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk: no prompt text or save field changes. Chat takes the paths that Pages already runs, and the GameViewer harness checks the requests and the state.
Spec: `docs-internal/specs/chat-action-tray/spec.md` (One rule for both layouts; Telling the narrator; Empty send; Regenerate; Tray in Chat; Q0, Q1, Q3, Q4; stories 1-13, 21-26, 31)

## What to build

A Chat player sees the Action List tray above the action box and can hide, show and undo entries. Send tells the narrator the shown entries, with or without typed text. Regenerate on a turn with listed actions gives the list, text and images back and waits for Send.

The send, the empty-send check and the regenerate stop reading the narration layout. These changes land together, because a tray whose rows the narrator never hears would mislead the player.

## Acceptance criteria

Tray:

- [x] Chat shows the tray that Pages shows, in the same place above the action box, with working hide, undo and fold. — `GameViewer.tellNarrator` tray test; preview frame `.scratch/chat-action-tray-03/frames/chat-tray.jpg`. Fold is the same component, not clicked in Chat.
- [x] The tray's buttons are off while a turn runs, while an earlier action's runs go on, and while a past turn is viewed. The rows stay visible. — `GamePanels.chatBarrier` (past turn, running turn). The list-busy case is read from `ActionTray`, not run.
- [x] A layout switch keeps the live list, its hidden flags and the sent lists. — `GamePanels.chatBarrier` layout switch test.

Send:

- [x] A Chat send tells the shown entries, leaves out hidden ones, closes the list and marks the record as told under the Pages rule. — `GameViewer.tellNarrator` tray test.
- [x] The same list and action give the same narration request in both layouts. — `GameViewer.tellNarrator` request parity test.
- [x] The Inventory pass guard drops a matching use in Chat. A hidden entry blocks nothing. — `GameViewer.tellNarrator` guard test (fails with no told entries); hidden entries by `pass.guard.test.ts`.
- [x] An empty box sends in Chat with at least one shown entry and `thinkingMode` 'off', which Settings labels **Native**. It is held in Inline and in Planning. — `GameViewer.tellNarrator` empty send and `inline`/`precall` held tests.
- [x] The handler and the Send button share the check for whether an empty box can send. With an empty box and an empty list, the button stays enabled and the click does nothing. — `sendsEmptyBox`; `GameViewer.tellNarrator` and `GamePanels.chatBarrier`.

Regenerate:

- [x] A Chat regenerate of a turn with listed actions restores the state at send, reopens the list, puts the text and images back in the box and sends no request. They replace what was waiting in the box, as in Pages. — `GameViewer.tellNarrator` reopen test; images and replaced box in `turnRerollActions.test.tsx`.
- [x] After a reopen, the view shows the end of the turn before, and that turn is the viewed turn. A reopen from a past viewed turn leaves the tray's buttons on. — `e2e/chat-pin.spec.ts` (desktop); viewed turn in `turnRerollActions.test.tsx`.
- [x] A turn with no listed actions still resends at once. The opening turn keeps its own path. A record without its snapshots falls back to the pre-turn restore. — `GameViewer.tellNarrator` and `turnRerollActions.test.tsx` (snapshot fallback).
- [x] A turn that Chat recorded as untold reopens, and is told when it is sent again. — `GameViewer.tellNarrator` untold test.
- [x] Regenerate Stats keeps the listed actions applied. A stopped or failed turn gives its list, text and images back. — `GameViewer.tellNarrator` Q53 test; `GameViewer.stoppedTurnList` (failed re-send gives list, text, images).

Cleanup and tests:

- [x] The Chat-only resend with its old record, the send option that carried it, the layout in the turn's start values, and the resend's wait for a changed persona are gone. The wait for the start weather and the images of a no-list resend stay. — typecheck; no-list resend tests.
- [x] The Chat tests that pin the replaced rulings (Action List Q31, Q55) now assert the new behavior. They are in `GameViewer.tellNarrator.test.tsx`, `GameViewer.stoppedTurnList.test.tsx` and `turnRerollActions.test.tsx`, and some carry no Q tag. — the three files.
- [x] A changelog fragment covers the tray in Chat. It folds into the entry from 02 when that entry is unreleased. — `changelog.d/03-use-the-tray-in-chat.md`. A fragment cannot edit 02's line, so it adds its own under Chat Layout.

- For you: in Chat, use an item, press Send with an empty box, then press Regenerate. Judge whether it is clear that the list came back and waits for Send.

Out of this ticket: scrolling when the tray grows (04). No save field changes.

## Landed

**Not verified**

- The tray buttons while an earlier action's runs go on: read from the code, not run.
- The new browser test skips mobile, because the stat edit sits in a drawer there.

**For you**

- In Chat, use an item, press Send with an empty box, then press Regenerate. Judge whether it is clear that the list came back and waits for Send.
