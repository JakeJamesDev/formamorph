# 14: Turn Transport and Reveal

Status: ready-for-agent
Blocked by: 11
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Named risk: streaming and reveal timing. The transport sinks pace the narration on screen and feed read-aloud.

**What to build:** the turn's transport and reveal become module functions (spec, Game Actions; Q12, Q35). These are the AI request and its sinks, the narration landing, the choices release, the turn failure report and the debug-turn capture. A port holds the effects: reveal timing, read-aloud and toasts. The game view's call sites call the module.

- [ ] Each moved function reads the stores and the play context when it runs; the port holds effects only.
- [ ] Streaming, reveal pacing and read-aloud behave as before (parity suites).
- [ ] Unmounted tests cover a streamed reply, a failed reply and a Stop mid-stream with a recording port (seam 2).

For you: Play turns with read-aloud on and Stop one mid-stream; nothing a player sees changes.
