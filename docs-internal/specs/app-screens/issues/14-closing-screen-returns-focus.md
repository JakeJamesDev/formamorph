# 14: A Closing Screen Returns Focus

Status: ready-for-agent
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
- Focus that sits in Help at the close stays there, as `keepLayerFocus` does for dialogs.

## Acceptance criteria

- [ ] Closing the World Editor, Community Creations and Character Customization returns focus to the control that opened each one. App-shell tests, red before the fix.
- [ ] When that control is gone, focus lands on the menu's first control, or the open dialog's (T14-1). App-shell test.
- [ ] The return runs after the menu is visible again, and the zoom does not change. Existing zoom browser test stays green.
- [ ] Focus in Help stays in Help through a close. App-shell test.
- [ ] A close that enters a game leaves focus to the game.
- [ ] No changelog entry: the shell is not in 3.9.0.
