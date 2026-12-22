# 04: Keep the Latest Text in View

Status: ready-for-human
Blocked by: 01, 03
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The spec settles each scroll case, and Playwright measures each one.
Spec: `docs-internal/specs/chat-action-tray/spec.md` (Chat view position; Q12; stories 26, 27)

## What to build

A Chat player who reads the latest text keeps seeing its end when the tray grows. A player who scrolled up keeps their place.

## Acceptance criteria

- [x] A player is at the latest text when the latest turn is the viewed turn and its end is in view. If the tray then grows over that end, the view scrolls to the bottom of the list. (`chat-pin`: "a new row and an unfold keep the end")
- [x] If the end still fits, nothing scrolls. A short turn pinned to the top stays pinned. ("a short pinned turn stays pinned")
- [x] If a short pinned turn no longer fits, its end stays in view and the pin gives way. ("a short pinned turn gives way")
- [x] A player who is not at the latest text keeps their place when the tray grows or shrinks. ("folds and unfolds", "a first row leaves a player", "a past viewed turn")
- [ ] While a turn runs or its text still appears, the tray never scrolls the view. Closing the tray at Send does not stop the new turn's glide to the top.
- [x] A tray height change never moves the viewed turn from the latest turn to an older one, so the tray's buttons stay on. ("an unfold at the bottom")
- [x] The tray's fold and unfold follow the same rules as a new row. ("a new row and an unfold", "folds and unfolds")
- [ ] Playwright covers each case above at a desktop and a mobile size, and measures positions, not scroll calls.
- [x] The change ships in the unreleased Chat tray entry. It gets no changelog entry of its own. (no changelog edit)

- For you: in Chat, read the end of the latest turn and use several items in a row. Judge whether the scroll feels calm.

## Landed

**Not verified**

- "Its text still appears": no browser case. The running case (stats re-roll) and the Send glide pass.
- Playwright at both sizes: the past viewed turn case is desktop only. On mobile the latest turn always reaches the reading line.
- Older `chat-pin` cases (Jump to Latest, reduced motion, player scroll during a jump) failed in full runs on a loaded machine. The unchanged base file failed the same way.
- No turn takes a new row while it runs, because every panel action is refused then.

**For you**

- In Chat, read the end of the latest turn and use several items in a row. Judge whether the scroll feels calm.
