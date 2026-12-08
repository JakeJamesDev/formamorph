# 11: Russian Layout Pass

Status: ready-for-human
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

- [x] A final run of the overflow check with `ru` reports nothing outside the allow list. Full run, both viewports: 120 screens each, 0 overflows, none unreached (32.7 min).
- [x] The same run with `en` reports nothing new. Full run, both viewports: 120 screens each, 0 overflows, none unreached (32.4 min).
- [x] Frames: `.scratch/frames/11-<screen>-ru.png` for each screen that changed, at 1280 px light theme, and `.scratch/frames/11-main-menu-ru-mobile.png` at 390 px. Ten 1280 px screens plus the 390 px main menu.

For you: skim the Russian frames for anything that reads cramped.

## Landed

Controls in fixed widths now size to their own labels or wrap. `SelectSizedValue` sizes a select trigger to its widest option (Theme Color, Font, Narration Font, Community sort, Simple/Advanced); segmented controls size each segment to at least its label; rows of buttons wrap. The developer approved the select width change from before/after frames, and `docs/Design-System.md` says so. Player, world and community text cut on purpose carries `data-content-clamp`, the one allow-list entry. The read-only bar shows "Read-Only" in every language, with the full sentence in its tip and for screen readers (the developer's pick).

Russian wording shortened as a last resort, through the draft step:

| Key | Was | Now | Back-translation |
|---|---|---|---|
| `game:promptEditor.readOnly.duplicateAndEdit` | «Дублировать и изменить» | «Копировать» | "Copy" |
| `game:promptEditor.readOnly.label` (new) | — | «Только чтение» | "Read only" |

**Not verified**

- (none)

**For you**

- skim the Russian frames for anything that reads cramped.
- The translation notice body ends «…для всех, кто играет на языке «Русский»». Check that it reads naturally: `.scratch/russian-translation-11/frames/11-main-menu-ru-mobile.png`.
- The clamp mark on the AI Context question line and the feedback byline also covers the app text around the player's text, so the check cannot flag a cut there.
- Select width frames: `.scratch/russian-translation-11/frames/selectwidth-*.png`; read-only bar: `.scratch/russian-translation-11/frames/readonly-{a,b,c,d}.png` (a and b are before; c and d are the real build).
