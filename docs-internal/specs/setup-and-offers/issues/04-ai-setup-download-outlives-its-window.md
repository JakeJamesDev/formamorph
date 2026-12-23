# 04: AI Setup Download Outlives Its Window

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. Behavior does not change, and the AI setup window's tests state it.

**What to build:** the model choice, the download state, and the progress and ready notifications move out of the AI setup window into one shared AI step (Q14; spec, Shared AI step). Players see no change. Tickets 05 and 06 build on it.

- [ ] One download state lives outside any window. Two windows that read it show the same model, progress and failure.
- [ ] The model choice with its fit groups, badges, GPU line and low-VRAM Formamorph AI card is a part that another window can show.
- [ ] The model progress with Pause, resume, failure and loading is a second part of its own.
- [ ] Closing the window during a download still shows the progress notification, then the ready notification. Opening it again takes both back.
- [ ] The window keeps its other branches: an endpoint that does not answer, an unknown model, a blocked embed, and an engine that is down.
- [ ] The existing tests of the window pass with no weaker assertion.
