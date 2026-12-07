# 11: Russian Layout Pass

Status: ready-for-agent
Blocked by: 02, 03, 04, 09
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: Default. Many small component fixes guided by the overflow report; each fix is checked by a re-run.

## What to build

Every screen fits its Russian text (Q5).

- Run the draft step first, for Russian strings added since ticket 09 (the notice and font text).
- Run the overflow check of ticket 04 with `ru`.
- Fix each real overflow in its component, so it holds for any longer language, not by Russian-only rules.
- Add accepted cases to the allow list with a reason.
- Fixes never let a selection move its choices.

## Acceptance criteria

- [ ] A final run of the overflow check with `ru` reports nothing outside the allow list.
- [ ] The same run with `en` reports nothing new.
- [ ] Frames: `.scratch/frames/11-<screen>-ru.png` for each screen that changed, at 1280 px light theme, and `.scratch/frames/11-main-menu-ru-mobile.png` at 390 px.

For you: skim the Russian frames for anything that reads cramped.
