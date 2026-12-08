# 03: Spanish Layout Pass

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: Copies Russian ticket 11: many small component fixes guided by the overflow report; each fix is checked by a re-run.

## What to build

Every player-facing screen fits its Spanish text.

- Run `npm run test:e2e:overflow` with `OVERFLOW_LANG=es`, at desktop and mobile viewports.
- Fix each overflow in the component first. A shorter Spanish wording is a last resort for a control that cannot grow. Write it through the draft tooling so it stays a draft.
- Screens the check cannot reach are checked by hand, as in the Russian pass.

## Acceptance criteria

- [x] The overflow check runs clean in Spanish outside its content-clamp allow list. Full run, both viewports: 121 screens each, 0 overflows, none unreached (25.2 min). The touched screens were checked again on the final code: 0 overflows.
- [x] The landing notes list each shortened Spanish string with its back-translation, or say there are none. None: see Landed.
- [x] A component fix keeps English and Russian clean: the overflow check runs clean for `en` and `ru` too. Full runs, both viewports: 121 screens each, 0 overflows (23.9 min each). The touched screens were checked again on the final code.
- [x] Frames of each fixed screen before and after: `.scratch/frames/03-<screen>-es-before.png` and `.scratch/frames/03-<screen>-es-after.png`, at 1280 px and 390 px, light theme. Four screens; the width sits in the screen part (`03-engine-footer-390-es-after.png`).

## Landed

The first Spanish run found three controls too narrow, all in endpoint settings. It also found that the check could not open the built-in engine landing in any language, because that screen arrived after the Russian pass and exists only on desktop.

- **Sampler readout** (Prompts options, Formaquestion endpoint): sizes to its widest state through a new `SizedLabel` (`src/components/ui/sized-label.tsx`), so toggling Custom never moves the slider.
- **Endpoints tab bar**: tabs stay equal, but a long label widens its own tab (`minmax(max-content, 1fr)`, as in the Russian pass).
- **Engine footer**: the buttons wrap on narrow screens, and Save and Reload keeps one size in all three of its states (measured at 390 px: 305×40 at the same spot for each label).
- **Engine landing in the check** (spec session ruling B): a `SCREEN_SETUP` entry shows a stand-in desktop bridge to the preset list only. A bare bridge stops the app from starting.

Shortened Spanish strings: none.

**Not verified**

- The desktop-only rows of the engine panel (engine status, CUDA row) in Spanish. The browser shows the panel in its web state, so those rows never render in the check.

**For you**

- In the desktop build, set App Language to Spanish and open Settings → Endpoints on the built-in engine. Check that the engine status and CUDA rows fit.
- Skim the after frames for anything that reads cramped: `.scratch/spanish-translation-03/frames/03-*-es-after.png`.
