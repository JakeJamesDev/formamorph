# 14: Turn Transport and Reveal

Status: ready-for-human
Blocked by: 11
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Named risk: streaming and reveal timing. The transport sinks pace the narration on screen and feed read-aloud.

**What to build:** the turn's transport and reveal become module functions (spec, Game Actions; Q12, Q35). These are the AI request and its sinks, the narration landing, the choices release, the turn failure report and the debug-turn capture. A port holds the effects: reveal timing, read-aloud and toasts. The game view's call sites call the module.

- [x] Each moved function reads the stores and the play context when it runs; the port holds effects only. (`turnTransport.test.ts`: the read-aloud model and the dictionary activation are read when a request sends; the port holds the settings getter, reveal, read-aloud, toasts, mounted, and two temporary members per the rulings)
- [x] Streaming, reveal pacing and read-aloud behave as before (parity suites). (12 mounted suites by hand, 85 tests, among them narrationStream, steadyNarration, turnEndTiming, choicesHold, stoppedTurnList; the rest run at prepare)
- [x] Unmounted tests cover a streamed reply, a failed reply and a Stop mid-stream with a recording port (seam 2). (6 tests over real stores and the real transport on scripted SSE; four guards proved by putting their bug back)

For you: Play turns with read-aloud on and Stop one mid-stream; nothing a player sees changes.

## Landed

Module: `src/lib/gameActions/turnTransport.ts`, `turnTransportOver(deps)` (Q33), built once per mounted game. It holds the AI request with its sinks, the narration landing, the choices release and the failure report. The transport's handles moved to the run-control holder; the AI-context turns are the Game View Store's `debugTurns` field (ruling Q1). `TurnReveal` is exported for ticket 10 (ruling Q4).

Temporary port members, per the rulings: `discardUnpaired(running, history)` until ticket 16 (Q2), `openOutputRun()` until ticket 15 (Q3).

Review: both agents ran (Opus). Folded in:
- The failure report's discard restored the choices from the latest render's history, so a reply that streamed and then broke left no choice buttons. The report now takes the caller's history (the send's start, per Q2). A mounted test in `GameViewer.stoppedTurnList.test.tsx` guards it; putting the bug back fails it with `[]`.
- Comments no longer name later tickets; one notice comment corrected; a triple blank line and a ref name (`sceneListContextRef`) fixed.

Kept:
- The can't-fit landing counts the committed messages only, the live turn's own user message and partial reply aside, as the send-start closure did. The image-tags notice's `cantFitTurnNow` in the game view still counts the raw history, as before.
- Coverage of the module: 85.5% lines, 71% branches. The Tool-lookup rounds, the retract paths, and the empty-narration and connection branches of the report run only in the mounted suites.

**Not verified**
- Four reads moved from the send's start to request time (spec session ruling; ticket 16 carries them): the can't-fit location, the scene-list cast, the streaming read-aloud gate (`voiceLoaded`), and the reveal mode, which the narration sink and the landing read apart, so a Fade-in toggle mid-turn could skip the drain wait. Settings follow the latest render, as ticket 11 left them.
- The other mounted suites run at prepare.

**For you**
- Play turns with read-aloud on and Stop one mid-stream; nothing a player sees changes.
