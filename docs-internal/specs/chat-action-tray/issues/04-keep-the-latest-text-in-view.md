# 04: Keep the Latest Text in View

Status: ready-for-agent
Blocked by: 01, 03
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The spec settles each scroll case, and Playwright measures each one.
Spec: `docs-internal/specs/chat-action-tray/spec.md` (Chat view position; Q12; stories 26, 27)

## What to build

A Chat player who reads the latest text keeps seeing its end when the tray grows. A player who scrolled up keeps their place.

## Acceptance criteria

- [ ] A player is at the latest text when the latest turn is the viewed turn and its end is in view. If the tray then grows over that end, the view scrolls to the bottom of the list.
- [ ] If the end still fits, nothing scrolls. A short turn pinned to the top stays pinned.
- [ ] If a short pinned turn no longer fits, its end stays in view and the pin gives way.
- [ ] A player who is not at the latest text keeps their place when the tray grows or shrinks.
- [ ] While a turn runs or its text still appears, the tray never scrolls the view. Closing the tray at Send does not stop the new turn's glide to the top.
- [ ] A tray height change never moves the viewed turn from the latest turn to an older one, so the tray's buttons stay on.
- [ ] The tray's fold and unfold follow the same rules as a new row.
- [ ] Playwright covers each case above at a desktop and a mobile size, and measures positions, not scroll calls.
- [ ] The change ships in the unreleased Chat tray entry. It gets no changelog entry of its own.

- For you: in Chat, read the end of the latest turn and use several items in a row. Judge whether the scroll feels calm.
