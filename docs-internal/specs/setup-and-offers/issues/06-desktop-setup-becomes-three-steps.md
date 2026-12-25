# 06: Desktop Setup Becomes Three Steps

Status: done
Blocked by: 02, 05
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: medium
Model rationale: Judgment on copy that players read, on three steps that ask about privacy. The flow is settled in Q11 to Q17 and the prototype.

**What to build:** a new desktop player gets one flow over the Emberwatch image: choose an AI, play now or wait, then Emberwatch (Q11, Q12, Q13, Q17, D3, D4, D6, D7, D9, D10; spec, Setup window). Version C of the prototype is the reference for each step and state.

- [x] Step 1 shows the recommended model, the full list on request, and the low-VRAM Formamorph AI card under its current rules. Its buttons are Later and Download. Download reads Continue when that model already downloads. (`FirstRunStep.ai.test.tsx` (recommended model, list, Later, Download, Continue); low-VRAM card: frame `setup-1-lowvram`)
- [x] Step 2 shows the progress with Retry and the two choices. Continue is off until the player chooses. When the model is ready, the step says so and offers no choice. It never advances by itself. (`FirstRunStep.ai.test.tsx`)
- [x] Step 3 shows the progress, or after Later the Demo AI line: a small free model online, and story text goes to its server. (`FirstRunStep.ai.test.tsx`; frames `setup-3-*`)
- [x] After "wait", Play Emberwatch is off until the model is ready, and Browse Worlds stays on. (`FirstRunStep.ai.test.tsx`)
- [x] After Later or play now, Play Emberwatch starts on the Demo AI and no AI setup window opens. Browse Worlds leaves the Demo AI selected too. (`FirstRunStep.ai.test.tsx` (Demo AI selection in both cases); `App.accountDialogs.shell.test.tsx` plays the whole app after Later)
- [x] After play now, the game switches to the player's model as ticket 05 built it. After Later, nothing switches. (`FirstRunStep.ai.test.tsx` (the switch is remembered after play now only); ticket 05 tests the switch)
- [x] Back keeps every earlier answer. After Later it returns to step 1. (`FirstRunStep.ai.test.tsx`)
- [x] Escape before step 3 changes no AI selection and keeps a running download. (`FirstRunStep.ai.test.tsx`)
- [x] Closing setup during a download hands over to the progress and ready notifications. (`FirstRunStep.ai.test.tsx`)
- [x] The flow starts at step 3 when the engine already runs a model, or when the active AI is not the Built-In Engine. It waits until that is known. (`useStartupSequence.test.tsx`)
- [x] Startup opens no AI setup window by itself. An existing desktop player with no model meets it when they press Play. (`App.accountDialogs.shell.test.tsx`, `App.dialogHost.shell.test.tsx`)
- [x] The web and Android still have one step, with no step bars and no Back. (web: one-step tests; Android uses the same path, no device run)
- [x] The second click of a double click never answers the next step. Progress never moves a button. (`FirstRunStep.ai.test.tsx`, `SetupWindow.test.tsx`; button positions measured in Playwright at both widths)
- [x] A screen reader gets the step position, each new title and the progress. The whole flow works with the keyboard. (`FirstRunStep.ai.test.tsx` and `SetupWindow.test.tsx` for the texts and focus; keyboard walk in Playwright; no real screen reader)
- [x] A dev route opens each step in each state. Frames in both themes at desktop and mobile width: `.scratch/frames/setup-<step>-<theme>-<width>.png`. (56 frames, opened through the dev routes)
- [x] Docs: the first step in Starting a Game, and the desktop pages that describe AI setup. One changelog fragment. (`docs/Starting-a-Game.md`, `docs/Connect-Your-Own-AI.md`, one fragment)

For you: on the desktop build with a fresh profile, go through setup once with Download and once with Later. Say whether each step is clear.

## Landed

Two reviewer agents ran (standards, spec). Fixed after the review:

- A model replaced just after its download ended could load and show as the new model. Test added.
- Setup hidden behind another window forgot a stopped download. Test added.
- Status text joined its parts in code. Each form is now a catalog key.
- The Connect page no longer named Later and Start Playing in the AI setup dialog.

**Not verified**

- No real desktop build, download or model load ran. The tests and the browser run use a fake shell.
- No Android device and no real screen reader ran.
- No automated test covers the low-VRAM card inside setup. The frame shows it.
- The German, Spanish and Russian texts are drafts.

**Changed at startup**

- What's New and the CUDA notice no longer wait for the model to load. They waited because the AI setup window could open late (whats-new Q30), and that window is gone from startup. Two tests now expect this: `MainMenu.whatsNew.test.tsx`, `MainMenu.cudaNotice.test.tsx`.

**Known limits**

- The whole-app test for Later takes about 2.2 s, over the 1.2 s component budget. It waits out the real click guard twice.

- Older than this ticket: a download that finishes after the player picked another AI still loads its model and uses VRAM. Fixed after landing (D56, `40e80accb`).
- After a window reload during a download, a change of model can fail with a "busy" error. Retry should recover it. This comes from reading the code.
- Older than this ticket: after the Levels scene closes, focus is on the page body. The next Tab goes to See Levels.

**For you**

- on the desktop build with a fresh profile, go through setup once with Download and once with Later. Say whether each step is clear.
- Frames, dark at desktop width: [step 1](.scratch/setup-and-offers-06/frames/setup-1-dark-1440.png), [step 2](.scratch/setup-and-offers-06/frames/setup-2-dark-1440.png), [step 3 after wait](.scratch/setup-and-offers-06/frames/setup-3-wait-dark-1440.png), [step 3 after Later](.scratch/setup-and-offers-06/frames/setup-3-later-dark-1440.png). The same folder holds light and mobile.
