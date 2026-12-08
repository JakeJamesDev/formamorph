# 03: Open Engine Settings From the Can't-Fit

Status: ready-for-human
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

- [x] The engine can't-fit toast shows Open engine settings; the endpoint and hosted forms do not. Toast test. `aiRequestFailureToast.test.tsx`: engine opening, Help and click cases; hosted and endpoint cases assert no button.
- [x] The button lands on the engine panel with Context Size and Max Output Tokens visible while another preset is active, and the active preset is unchanged after. Component test, plus a dev-route DOM read. `SettingsModal.engineLanding.test.tsx` (Advanced and Simple); the click test asserts the route `settingsEndpoints.engine#context-size`. DOM read on the preview with a stubbed desktop bridge: `subtab=engine` and `__fmDev.requestSurface` both showed Built-In Engine, Context Size and Max Output Tokens, with Default still active.
- [x] Each guard bites: land on the active preset's panel, and the landing test goes red. That bug turned 4 landing tests red. Also bitten: no close reset (1 red), a pick that keeps the landing (1 red), no engine button (3 red), the button on every non-hosted source (1 red).
- [x] Frame `.scratch/frames/engine-settings-landing.png`, light and dark, at 1280 wide and 390 wide. One contact sheet with all four.

## Landed

**Not verified**
- The Take Me There pulse on Context Size in a real window: the Browser pane suspends rAF, so the frames show no ring. The jsdom tests assert it.
- A real desktop build: the preview used a stubbed bridge, so the frames show the engine with no model and no GPU list.

**For you**
- On the desktop app with another preset active, hit a can't-fit (or `#dev?modal=cantFitEngine`), select Open Engine Settings, and check that Context Size pulses and the preset menu reads Built-In Engine: [.scratch/engine-window-fit-03/frames/engine-settings-landing.png](.scratch/engine-window-fit-03/frames/engine-settings-landing.png).
- Picking Built-In Engine in that menu while the landing shows it does nothing (Radix same-value pick); any other pick makes that preset active.
