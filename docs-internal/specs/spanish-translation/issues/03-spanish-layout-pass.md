# 03: Spanish Layout Pass

Status: ready-for-agent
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

- [ ] The overflow check runs clean in Spanish outside its content-clamp allow list.
- [ ] The landing notes list each shortened Spanish string with its back-translation, or say there are none.
- [ ] A component fix keeps English and Russian clean: the overflow check runs clean for `en` and `ru` too.
- [ ] Frames of each fixed screen before and after: `.scratch/frames/03-<screen>-es-before.png` and `.scratch/frames/03-<screen>-es-after.png`, at 1280 px and 390 px, light theme.
