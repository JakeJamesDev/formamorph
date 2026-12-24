# 05: Play on the Demo AI While Your Model Downloads

Status: done
Blocked by: 04
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: Named risk: concurrency. The switch must never land inside a turn, and the engine's life depends on what selects it.

**What to build:** a desktop player whose model still downloads can play on the Demo AI now. The game switches to their own model when it is ready, from the next turn, with a notification. The AI setup window during play offers this first; ticket 06 puts it in setup (Q12, Q14, Q16, D18 to D21; spec, Return to the player's own model).

This ticket owns the choice between the Demo AI and waiting as a part of the shared AI step.

- [x] The AI setup window during play shows two choices while a model downloads or loads: play now on the Demo AI, or wait. Each has one line on whether story text goes online. *Read in the dev route at 1280 and 375 px, both themes; `AiSetupGate.test.tsx`.*
- [x] Play now selects the Demo AI, starts the game and keeps the download. *A browser run of the app with a fake shell; the window closes and the player sends the turn (D35).*
- [x] When the engine is ready and no turn runs, the app selects the Built-In Engine and shows one notification. The next turn goes to the engine. *The same browser run: the next turn's three requests went to the engine's port.*
- [x] When the engine becomes ready during a turn, every request of that turn, and what the turn still runs in the background, goes to the Demo AI. The switch follows after it. *The same browser run: all requests of the running turn went to the Demo AI. `ModelReturnSwitch.test.tsx`, `GameViewer.passes.test.tsx` and `useTurnMentionReadings.test.tsx` hold the order. A pass that a rate limit paused does not hold the switch (D41).*
- [x] On the main menu the switch happens at once. *`ModelReturnSwitch.test.tsx`, with no game on screen.*
- [x] The engine is not stopped while the switch waits, though nothing selects it. *`ModelReturnSwitch.test.tsx` counts the engine stops. The switch also sends no unsaved engine option, which would reload the model.*
- [x] The wait survives a restart. A download that the app's exit cut continues at the next launch, unless the player paused it. *`ModelReturnSwitch.test.tsx`, over a second launch. A normal quit during a load loads again; a crash needs Retry (D40).*
- [x] A pause keeps the wait. Discarding the download, or selecting another AI by hand, ends it, and nothing switches later. *`ModelReturnSwitch.test.tsx`, `LocalModelModal.modelReturn.test.tsx`, `TextEndpointEditor.test.tsx`. During a wait, the Demo AI preset shows Local Model, so Resume and Discard need no preset change.*
- [x] A failed download or load leaves the player on the Demo AI and says what failed. *`AiSetupGate.test.tsx`: the window and the notification show the reason with Retry.*
- [x] A dev route shows the choice in its downloading, loading and failed states. *`#dev?modal=aiSetup&fixture=downloading|paused|loading|downloadFailed|loadFailed`.*
- [x] Docs: the page on connecting your own AI and the Built-In Engine section. One changelog fragment. *`docs/Connect-Your-Own-AI.md`, `docs/Endpoint-Settings.md`, one fragment.*

For you: on the desktop build, start a download, play on the Demo AI, and watch the switch. Say whether the game stalls while the model loads, and whether the notification is clear.

## Landed

Two reviewer agents ran (standards, spec). They found no switch inside a turn. Fixed after the review, each with a test: a paused download had no reachable Resume on the Demo AI, an unsaved engine option reloaded the model at the switch, passes after a Mention Reading could reach the wrong AI, the Demo AI picked again did not end the wait, and a normal quit during a load counted as a failure.

**Not verified**

- No real desktop download or model load ran. The tests and the browser run use a fake shell, and no model loaded on a GPU.
- The normal-quit case is tested with a `pagehide` event, not with the real window closing.

**Known limits**

- When the model becomes ready while the window is open, the window gets shorter and its buttons move up. Fixed after landing (D57, `40e80accb`).
- Older than this ticket: a download that finishes after the player picked another AI, or loaded another model by hand, still stops the engine and loads. Fixed after landing (D56, `40e80accb`).
- A window reload while the download still runs shows a "download stopped" notification until the next progress event.

**For you**

- On the desktop build, start a download, play on the Demo AI, and watch the switch. Say whether the game stalls while the model loads, and whether the notification is clear.
