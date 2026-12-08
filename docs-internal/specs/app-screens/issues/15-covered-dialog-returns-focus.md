# 15: A Covered Menu Dialog Returns Focus

Status: needs-triage
Source: backlog line 2026-12-03 (ticket 14, Found, not fixed), picked as a hold on release 3.11.0 on 2026-12-08.
Blocks: release 3.11.0
Blocked by: none
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium

## What to build

A menu dialog that a screen covered drops focus on the page body when it closes. When the screen closes and the dialog shows again, Radix mounts the dialog's focus scope again and records the closing screen's control as its return target. That control is gone when the dialog closes.

The dialog must return focus the way ticket 14's rulings do: to the control that opened it, or by T14-1 when that control is gone.

## Acceptance criteria

- [ ] Open a menu dialog, open a screen over it, close the screen, close the dialog: focus lands on the control that opened the dialog. App-shell test, red before the fix.
- [ ] When that control is gone, focus follows T14-1. App-shell test.
- [ ] Ticket 14's focus tests and the zoom browser tests stay green.
- [ ] No changelog entry if the bug never shipped; otherwise a 👤 Fixed entry (check with `git merge-base --is-ancestor` against v3.10.1).
