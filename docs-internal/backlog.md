# Backlog

Spec gaps that a close review found and deferred. None of them is player-facing harm: those block the close and become tickets.

Review this list before each release. Fix a line by opening a ticket or a spec for it, then delete the line.

One line per gap, newest last:

`- <YYYY-MM-DD> · <spec slug> · <spec line or ruling> · <the gap, one sentence>`

## Gaps

- 2026-12-01 · app-screens · T09-1 (Escape runs the leave step when no layer sits above it) · Escape typed in the Help window over a screen runs that screen's back step, because Help does not mark the press handled; new for Character Customization, where it goes Back or aborts the entry.
- 2026-12-01 · app-screens · Q3 (keep today's zoom) · A closing screen does not return focus to the control that opened it, as the Radix dialogs did, so keyboard players land on the page body.
