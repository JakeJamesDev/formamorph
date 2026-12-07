# 03: Open Engine Settings From the Can't-Fit

Status: ready-for-agent
Blocked by: 02
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: medium because it is a clear navigation feature the toast test and a dev-route DOM read check; Opus is the default.

## What to build

The built-in engine's can't-fit toast offers Open engine settings, which lands on the panel holding Context Size and Max Output Tokens, even when another preset is active. Spec rulings Q4, Q10; Implementation Decision "Engine settings landing".

- **Landing.** Settings opens on the Text tab with the built-in engine preset's panel shown, whatever preset is active. Selecting the panel does not change the active preset.
- **Button.** Open engine settings shows on every built-in engine can't-fit, in game, Help and the World Editor. It never shows for Formamorph AI or another endpoint. It closes the toast.
- **Surface.** The landing gets a surface id and a dev route.

## Acceptance criteria

- [ ] The engine can't-fit toast shows Open engine settings; the endpoint and hosted forms do not. Toast test.
- [ ] The button lands on the engine panel with Context Size and Max Output Tokens visible while another preset is active, and the active preset is unchanged after. Component test, plus a dev-route DOM read.
- [ ] Each guard bites: land on the active preset's panel, and the landing test goes red.
- [ ] Frame `.scratch/frames/engine-settings-landing.png`, light and dark, at 1280 wide and 390 wide.
