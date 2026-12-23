# 05: Play on the Demo AI While Your Model Downloads

Status: ready-for-agent
Blocked by: 04
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: Named risk: concurrency. The switch must never land inside a turn, and the engine's life depends on what selects it.

**What to build:** a desktop player whose model still downloads can play on the Demo AI now. The game switches to their own model when it is ready, from the next turn, with a notification. The AI setup window during play offers this first; ticket 06 puts it in setup (Q12, Q14, Q16, D18 to D21; spec, Return to the player's own model).

This ticket owns the choice between the Demo AI and waiting as a part of the shared AI step.

- [ ] The AI setup window during play shows two choices while a model downloads or loads: play now on the Demo AI, or wait. Each has one line on whether story text goes online.
- [ ] Play now selects the Demo AI, starts the game and keeps the download.
- [ ] When the engine is ready and no turn runs, the app selects the Built-In Engine and shows one notification. The next turn goes to the engine.
- [ ] When the engine becomes ready during a turn, every request of that turn, and what the turn still runs in the background, goes to the Demo AI. The switch follows after it.
- [ ] On the main menu the switch happens at once.
- [ ] The engine is not stopped while the switch waits, though nothing selects it.
- [ ] The wait survives a restart. A download that the app's exit cut continues at the next launch, unless the player paused it.
- [ ] A pause keeps the wait. Discarding the download, or selecting another AI by hand, ends it, and nothing switches later.
- [ ] A failed download or load leaves the player on the Demo AI and says what failed.
- [ ] A dev route shows the choice in its downloading, loading and failed states.
- [ ] Docs: the page on connecting your own AI and the Built-In Engine section. One changelog fragment.

For you: on the desktop build, start a download, play on the Demo AI, and watch the switch. Say whether the game stalls while the model loads, and whether the notification is clear.
