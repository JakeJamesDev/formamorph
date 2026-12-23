# 04: AI Setup Download Outlives Its Window

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. Behavior does not change, and the AI setup window's tests state it.

**What to build:** the model choice, the download state, and the progress and ready notifications move out of the AI setup window into one shared AI step (Q14; spec, Shared AI step). Players see no change. Tickets 05 and 06 build on it.

- [x] One download state lives outside any window. Two windows that read it show the same model, progress and failure. — test "shows a second reader the same progress, then the same failure"; the model is in the shared store
- [x] The model choice with its fit groups, badges, GPU line and low-VRAM Formamorph AI card is a part that another window can show. — `AiModelChoice` with `useModelFit`; preview DOM read and frames of `modal=aiSetup&vram=6144`, compact and full list
- [x] The model progress with Pause, resume, failure and loading is a second part of its own. — `AiModelProgress`; a paused or failed download resumes from Download, as before (spec session, D27)
- [x] Closing the window during a download still shows the progress notification, then the ready notification. Opening it again takes both back. — handoff tests in `AiSetupGate.test.tsx`, "reports a download that another window started and closed on", "takes the progress notification back when the window opens again"
- [x] The window keeps its other branches: an endpoint that does not answer, an unknown model, a blocked embed, and an engine that is down. — it.each "offers no model for …" (four branches)
- [x] The existing tests of the window pass with no weaker assertion. — all pass; the only setup change is `resetAiSetup()` before each test

## Landed

The diff is over 100 lines, so two reviewer agents ran (standards, spec). The spec review found one regression, now fixed with a test: the engine reports ready before the download call returns.

**Not verified**

- No criterion is unverified. No real desktop download ran; the tests use a fake engine and fake downloads.

**For you**

- Desktop build: download a model from the AI setup window once. The window must end on "You're ready".
