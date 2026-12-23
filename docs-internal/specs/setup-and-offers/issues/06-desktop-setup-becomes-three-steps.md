# 06: Desktop Setup Becomes Three Steps

Status: ready-for-agent
Blocked by: 02, 05
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: medium
Model rationale: Judgment on copy that players read, on three steps that ask about privacy. The flow is settled in Q11 to Q17 and the prototype.

**What to build:** a new desktop player gets one flow over the Emberwatch image: choose an AI, play now or wait, then Emberwatch (Q11, Q12, Q13, Q17, D3, D4, D6, D7, D9, D10; spec, Setup window). Version C of the prototype is the reference for each step and state.

- [ ] Step 1 shows the recommended model, the full list on request, and the low-VRAM Formamorph AI card under its current rules. Its buttons are Later and Download. Download reads Continue when that model already downloads.
- [ ] Step 2 shows the progress with Retry and the two choices. Continue is off until the player chooses. When the model is ready, the step says so and offers no choice. It never advances by itself.
- [ ] Step 3 shows the progress, or after Later the Demo AI line: a small free model online, and story text goes to its server.
- [ ] After "wait", Play Emberwatch is off until the model is ready, and Browse Worlds stays on.
- [ ] After Later or play now, Play Emberwatch starts on the Demo AI and no AI setup window opens. Browse Worlds leaves the Demo AI selected too.
- [ ] After play now, the game switches to the player's model as ticket 05 built it. After Later, nothing switches.
- [ ] Back keeps every earlier answer. After Later it returns to step 1.
- [ ] Escape before step 3 changes no AI selection and keeps a running download.
- [ ] Closing setup during a download hands over to the progress and ready notifications.
- [ ] The flow starts at step 3 when the engine already runs a model, or when the active AI is not the Built-In Engine. It waits until that is known.
- [ ] Startup opens no AI setup window by itself. An existing desktop player with no model meets it when they press Play.
- [ ] The web and Android still have one step, with no step bars and no Back.
- [ ] The second click of a double click never answers the next step. Progress never moves a button.
- [ ] A screen reader gets the step position, each new title and the progress. The whole flow works with the keyboard.
- [ ] A dev route opens each step in each state. Frames in both themes at desktop and mobile width: `.scratch/frames/setup-<step>-<theme>-<width>.png`.
- [ ] Docs: the first step in Starting a Game, and the desktop pages that describe AI setup. One changelog fragment.

For you: on the desktop build with a fresh profile, go through setup once with Download and once with Later. Say whether each step is clear.
