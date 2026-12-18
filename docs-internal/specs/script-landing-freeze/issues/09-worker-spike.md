# 09: Worker Spike

Status: ready-for-agent
Blocked by: 04, 07
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: A measuring spike; its numbers return to the user if shipping eats the gain (Q8, Q14).

**What to build:** Before the sandbox moves, the spike proves a Worker can host it (Stage 3).

- [ ] QuickJS loads and runs both engines in a module Worker in the web build, the Electron build and the Android APK.
- [ ] A Worker's console output reaches the logs on each build.
- [ ] The cost of shipped HOST_READ data per run is measured at the second fixture's size, on sync and Asyncify runs.
- [ ] A channel with request ids returns the right reply to a sync run that finishes while an Asyncify run waits on a prompt.
- [ ] The results are in the Landed section and in the spec's Stage 3 section; if shipping eats the gain, the spike returns to the user (Q14).
