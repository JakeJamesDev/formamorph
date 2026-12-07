# 04: Overflow Check

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: Default. A new reusable Playwright check with a clear output; proven by a deliberate overflow.

## What to build

The developer can run one command with a language tag and get every place where text overflows its box, on every dev-router screen (Q5).

- Opens every dev-router screen with that UI Language and reports each element whose text overflows: horizontal overflow, an ellipsis, or text clipped by a fixed height.
- Reports the screen, a selector, and the overflow in pixels.
- Reads the dev-router's route list, so new screens join without edits.
- An allow list holds accepted cases (an ellipsis that is the design), each with a reason.
- Lives with the e2e suite, outside the gates. The e2e README documents the command.

## Acceptance criteria

- [x] Against a screen with a deliberately overflowing element, the check reports it with screen, selector and pixels; with the element fixed, it does not. Proven by `overflow-scan.spec.ts` "reports horizontal overflow… nothing once it fits", and through the runner by "a screen the check opens reports an overflow placed on it" (Settings → Display). Each scanner guard went red when its bug was put back.
- [x] An allow-listed element is not reported. Proven by "skips an allow-listed element on its screen or on any screen, and only there".
- [x] A run with the generated test language completes over every route and prints a report. A `qps` run over both viewports took 32.6 min and opened 118 screens each. It found 112 overflows on desktop and 69 on mobile. The last two screens (`corrections.review`, `settingsPromptSurfaces.user`) opened in a separate run after their fix.

## Landed

**Not verified**
- No full run since the last two screens were fixed. They were proven in their own run on both viewports.

**For you**
- The `qps` report is the starting list for the Russian layout pass. Most hits are titles and user names that are cut off on purpose, in community and world cards. Those go on the allow list. Some are real UI text, such as the Test Bench trigger buttons and `#themeColor` on mobile.
- A full run takes about 15 minutes per viewport, because each screen opens on a fresh page. Use `OVERFLOW_ONLY` to recheck the screens you fixed.
