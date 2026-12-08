# 03: German Layout Pass

Status: ready-for-agent
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: High: a `For you:` line (desktop-only rows the check cannot reach). Copies Spanish ticket 03: component fixes guided by the overflow report; each fix is checked by a re-run.

## What to build

Every player-facing screen fits its German text.

- Run `npm run test:e2e:overflow` with `OVERFLOW_LANG=de`, at desktop and mobile viewports.
- Fix each overflow in the component first. Long compounds may need wrapping or `hyphens: auto` with `lang="de"`. A shorter German wording is a last resort for a control that cannot grow. Write it through the draft tooling so it stays a draft.
- When a component fix lands, `en`, `ru` and `es` get full overflow runs at both viewports. With no fixes, they need no run.
- Screens the check cannot reach are checked by hand, as in the Spanish pass.

## Acceptance criteria

- [ ] The overflow check runs clean in German outside its content-clamp allow list, at both viewports.
- [ ] The landing notes list each shortened German string with its back-translation, or say there are none.
- [ ] A component fix keeps the other languages clean: the overflow check runs clean for `en`, `ru` and `es`.
- [ ] Frames of each fixed screen before and after, at 1280 px and 390 px, light theme: `.scratch/frames/03-<screen>-<width>-de-before.png` and `.scratch/frames/03-<screen>-<width>-de-after.png`.

For you: in the desktop build, check that the engine status and CUDA rows fit in German.
