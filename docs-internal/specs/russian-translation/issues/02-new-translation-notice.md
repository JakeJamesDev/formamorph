# 02: New-Translation Notice

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Has a For you line: the card is a new visual pattern that needs the developer's approval of a mock before the build (Q11).

## What to build

A player whose UI starts in a language with a reviewed share under 50% sees a card on the main menu once. It says the translation is new and offers the next steps. The rule is generic (Q7).

- **Show rule:** the UI Language is not English, its reviewed share from the summary of ticket 01 is under 50%, and the language is not in this device's dismissed record.
- **Dismissed record:** one per-device local storage key outside the settings context and every export. Dismissing adds the language. A refused write keeps the card closed until the page closes.
- **Actions:** a link to corrections, a link to the UI Language setting, a button that sets AI Language to the UI Language's English name (the value the AI Language suggestions use), and a dismiss control. The AI Language button shows only when AI Language does not already name that language. Nothing changes AI Language on its own (Q9).
- **Placement:** a card on the main menu that never moves the menu's choices when it appears or closes.
- **Mock first:** build a mock and get the developer's approval of the pattern before the real card (Q11). Then add it to the Design System doc and showcase.
- Its text lives in `game`. It gets a dev-router entry so it can be shown on demand.

## Acceptance criteria

- [x] Mounted MainMenu tests: shows for a test language under 50%; hidden for English; hidden at 50% and above; hidden after dismissal and on the next mount; shown again for a second language. `MainMenu.translationNotice.test.tsx`, which also covers a refused write and the wait for the menu tour.
- [x] The AI Language button sets the setting and is absent when AI Language already names the language. Same file: "sets AI Language to the language", and the case for "russian" and " Русский ".
- [x] The main menu's choices keep their positions with the card shown and closed, measured, not eyeballed. Playwright `getBoundingClientRect` reads before and after Got It: 33 choices at 1280 px and 25 at 390 px, none moved. The card covers no tab or footer button. The Help tab overlaps only the card's padding.
- [x] Each test fails when its behavior is reverted. Eight mutations, each turning its own test red: threshold, English check, stored record, page record, name match, AI Language write, card ignoring the tour, tour not reporting due. The region-tag case fails on the full-tag name.
- [x] Frames: `.scratch/frames/02-notice-light.png`, `.scratch/frames/02-notice-dark.png` at 1280 px, and `.scratch/frames/02-notice-mobile.png` at 390 px.

For you: approve the card mock before the build, on the mock page the session links.
For you: read the card on the main menu in both themes, in the frames above.

## Landed

**Not verified**

- None.

**For you**

- For you: approve the card mock before the build, on the mock page the session links. Approved in chat on 2026-12-07, after two copy rounds.
- For you: read the card on the main menu in both themes, in the frames above: `.scratch/russian-translation-02/frames/02-notice-light.png`, `.scratch/russian-translation-02/frames/02-notice-dark.png`, `.scratch/russian-translation-02/frames/02-notice-mobile.png`.
- Read the new docs section "New Translations" in `docs/Feedback.md` (the surface registry needs a player docs heading for the card).
