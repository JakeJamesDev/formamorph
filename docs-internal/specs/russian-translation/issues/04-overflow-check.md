# 04: Overflow Check

Status: ready-for-agent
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

- [ ] Against a screen with a deliberately overflowing element, the check reports it with screen, selector and pixels; with the element fixed, it does not.
- [ ] An allow-listed element is not reported.
- [ ] A run with the generated test language completes over every route and prints a report.
