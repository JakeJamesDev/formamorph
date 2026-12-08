# 15: A Covered Menu Dialog Returns Focus

Status: ready-for-human
Source: backlog line 2026-12-03 (ticket 14, Found, not fixed), picked as a hold on release 3.11.0 on 2026-12-08.
Blocks: release 3.11.0
Blocked by: none
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium

## What to build

A menu dialog that a screen covered drops focus on the page body when it closes. When the screen closes and the dialog shows again, Radix mounts the dialog's focus scope again and records the closing screen's control as its return target. That control is gone when the dialog closes.

The dialog must return focus the way ticket 14's rulings do: to the control that opened it, or by T14-1 when that control is gone.

## Acceptance criteria

- [x] Open a menu dialog, open a screen over it, close the screen, close the dialog: focus lands on the control that opened the dialog. App-shell test, red before the fix. Verified: App.screenFocus.shell.test.tsx "returns focus to the control that opened it", red with the return disabled; e2e/screen-focus.spec.ts "then returns from the world dialog to the world that opened it" on desktop and mobile, red with the covered check disabled
- [x] When that control is gone, focus follows T14-1. App-shell test. Verified: App.screenFocus.shell.test.tsx "with no opening control" (a click that focused nothing); dialog-focus.test.ts for a removed opener, the dialog still open, and an open screen
- [ ] Ticket 14's focus tests and the zoom browser tests stay green. Ticket 14's app-shell tests and e2e/screen-focus.spec.ts are green; four zoom specs fail on a cause outside this diff, not run on Base (see Landed)
- [x] No changelog entry if the bug never shipped; otherwise a 👤 Fixed entry (check with `git merge-base --is-ancestor` against v3.10.1). Verified: ScreenShell's first commit is an ancestor of v3.10.1, so the fragment adds a 👤 Fixed entry

## Landed

**Not verified**

- The zoom browser tests: the three "opens and closes from the center" specs and the Community Creations skeleton spec fail with `Invalid currentTime ... progress based animations`. Their frame stepper seeks every page animation, and the seasonal menu's scroll-driven animation (`src/index.css`, landed 2026-12-06) cannot be seeked. No focus code is involved.
- No real path removes a menu dialog's opener while a screen covers it, so the removed-opener case is a unit test. The app-shell test covers a dialog opened with nothing focused.

**For you**

- None.

**Found, not fixed**

- The zoom specs' frame stepper (`e2e/*-zoom.spec.ts`) sets `currentTime` on every page animation, which throws on the seasonal scroll-driven animation. It should skip animations whose timeline is not the document timeline.
- Dialogs outside the menu (the dialog host's Settings, game dialogs) still return focus to the page body when their opener is gone. This ticket keeps Radix's own step for them.
