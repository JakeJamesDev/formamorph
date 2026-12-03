# 14: A Closing Screen Returns Focus

Status: ready-for-human
Source: backlog line 2026-12-01 (Q3), picked as a hold on release 3.10.0 on 2026-12-03.
Blocks: release 3.10.0
Blocked by: none
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium

## What to build

A closing screen leaves focus on the page body. The Radix dialogs these screens replaced returned focus to the control that opened them. The shell must do the same for all three screens.

Confirmed in code 2026-12-03: `ScreenShell` moves focus in on open and has no step on close.

## Rulings

- T14-1 (2026-12-03): when the opening control is gone, focus goes to the menu's first control, or the open dialog's when one is open over the menu. `ScreenShell` picks the first control the same way on open.
- T14-2 (2026-12-03): when a closing dialog hands focus back to a menu control during the open zoom, that control counts as the opener. The age gate is one such step: the control whose press it answered is the opener. A dialog that stays gone with no handback (Start Authoring Tour in Settings, the event poster) falls to T14-1.
- T14-3 (2026-12-03): when screen A closes while screen B opens, B's opener sat in A and is gone at B's close, so T14-1 applies. A's close never takes focus from B.
- T14-4 (2026-12-03): focus returns at the start of the close zoom. It returns once more at the unmount, only when focus was lost to the body or the closing screen meanwhile. A dialog that opens during the close keeps focus.
- Focus that sits in Help at the close stays there, as `keepLayerFocus` does for dialogs.

## Acceptance criteria

- [x] Closing the World Editor, Community Creations and Character Customization returns focus to the control that opened each one. App-shell tests, red before the fix. Verified: App.screenFocus.shell.test.tsx, red with the return disabled; e2e/screen-focus.spec.ts in a browser for the editor and Community Creations
- [x] When that control is gone, focus lands on the menu's first control, or the open dialog's (T14-1). App-shell test. Verified: App.screenFocus.shell.test.tsx "whose opening control is gone" (2 tests); screenFocus.test.ts
- [x] The return runs after the menu is visible again, and the zoom does not change. Existing zoom browser test stays green. Verified: "as the close zoom starts" test; the three zoom specs green
- [x] Focus in Help stays in Help through a close. App-shell test. Verified: "keeps focus in Help"
- [x] A close that enters a game leaves focus to the game. Verified: "leaves focus to the game it enters" (Finalize); no-menu guard in screenFocus.test.ts
- [x] No changelog entry: the shell is not in 3.9.0. Verified: none added

## Landed

**Not verified**

- Every criterion is verified. Two limits: the entry path into Character Customization always loses its opener (its dialog closes), so its return test uses an avatar request with a menu control focused. Play from the World Editor into a game is covered by the no-menu guard only, not by its own app-shell run.

**For you**

- None.

**Found, not fixed**

- A menu dialog that a screen covered records the closing screen's control as its return target when it shows again. Closing that dialog then drops focus on the body. Radix reads it as its focus scope mounts again.
- `e2e/community-zoom.spec.ts` "holds the pinned group" failed once, then passed 4 of 4: its staff session meets live-server 401 answers.
