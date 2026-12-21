# 01: Limit the Tray's Height

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The spec sets the limit and the scroll rule, and Playwright checks both.
Spec: `docs-internal/specs/chat-action-tray/spec.md` (Tray height; Q6; stories 28-30)

## What to build

In both layouts, a long Action List scrolls inside the tray and does not push the story off the screen. The newest row, with its Undo, is always in view when it matters. Today only Pages mounts the tray, so this ticket proves the limit there. Ticket 03 mounts the same tray in Chat.

## Acceptance criteria

- [x] The rows stop growing at five rows or a third of the app's height, whichever is smaller. The app's height is the one that shrinks with the on-screen keyboard. Rows past the limit scroll in the shared scroll area. (limit test at desktop (160px) and at 420px tall (140px))
- [x] The tray's header stays outside the scroll area and is always visible. (the same test reads the header fully in view)
- [x] The newest row is in view when the tray appears with a long list: after a load, a failed turn and a Regenerate. (load, failed turn and Regenerate tests)
- [x] The newest row is in view after an action adds a row, repeats the newest row or changes it. (add and change in the stat edit test (desktop); repeat, and a change that keeps the line's text, in `ActionListTray.test.tsx`)
- [x] Hiding or showing a row does not scroll the list. (scroll position read before and after)
- [x] Repeated clicks at one point undo row after row, over the limit and under it. (nine clicks at one point, ten rows down to one)
- [x] Playwright checks the limit and the newest row at a desktop size, a mobile size, and a mobile size with the short height that an open keyboard leaves. (`e2e/action-list-height.spec.ts`, desktop and mobile projects plus the 420px height)
- [x] A changelog fragment covers the height limit as its own entry, since it changes Pages. (`docs-internal/changelog.d/01-limit-the-tray-height.md`)

Out of this ticket: the tray in Chat (03), the chat's scroll position (04), and holding the header still when the tray opens or closes (Q6).

## Landed

The layout tests are in `e2e/action-list-height.spec.ts`; `ActionListTray.test.tsx` covers which changes scroll. The diff is over 100 lines, so two review agents checked it.

**Not verified**

- A real on-screen keyboard. The test shrinks the browser window to 420px instead.

**For you**

- Whether five rows feels right on a phone with the keyboard open: play a game, list more than five actions, then tap the action box.
