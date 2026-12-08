# 04: Trim and Resend on an Engine Refusal

Status: ready-for-human
Blocked by: 02
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: high because it has a `For you:` line (a thinking turn and Help over the edge in play) and changes the one-resend loop the tool loop shares; Opus is the default.

## What to build

A thinking turn or a Help answer that runs slightly over the engine's room trims itself and goes through. A narration turn the engine already cut goes straight to the can't-fit. Spec rulings Q7, Q9; Implementation Decisions "Reading the refusal", "Retry".

- **Trigger.** The one-resend loop accepts the engine refusal beside the hosted `window_exceeded`.
- **Ratio.** The reduced JSON characters of the sent body, as the hosted count measures them, divided by `n_prompt_tokens`.
- **Fit to the room.** The stream calls the pass's fit callback until its estimate at that ratio is at or under the room, or the fit returns nothing.
- **Resend only if it can help (Q9).** The game resends only when the result changes a message the engine keeps: the system turn, the first user turn, or the last user turn and what follows it. Otherwise the refusal becomes the ticket 02 can't-fit at once.
- **Cut body.** A refusal marked as cut gets no retry.
- **Tool rounds.** At most one resend per round (Q7).
- **Viewer.** The AI Context viewer shows the resent request.

## Acceptance criteria

- [x] A refusal whose rebuild changes the last user turn (the planner band) is resent once and succeeds. Stream test with a fake fetch. `aiStream.contextFit.test.ts` "trims the last user turn to the room and resends once"; viewer: `requestTransport.hosted.test.ts` "shows the resent request in the AI context after a trim".
- [x] Help's fit is called until the estimate fits the room, then one resend. Stream test. "Help on the built-in engine": the real `askHelp` drops both long exchanges, then one resend.
- [x] A rebuild that changes only middle messages (narration history) is not resent and becomes a can't-fit. Stream test. "does not resend a rebuild that changes only middle messages"; Rolling Window and plain llama-server cases beside it.
- [x] A second refusal becomes a can't-fit with the source's numbers. Stream test. "reports a second refusal as can't-fit with that refusal's numbers".
- [x] A refusal marked as cut gets no retry. Stream test. "gives a refusal of a body the proxy cut no retry".
- [x] A tool round gets at most one resend. Tool-loop test. "resends at most once per round": a scripted fake refuses round 2 twice, and a fifth call would fail the test.
- [x] Formamorph AI's retry is unchanged. Existing hosted tests stay green untouched. `requestTransport.hosted`, `hostedWindowFit`, `aiStream`, `toolLoop` and toast tests: 209 green, no existing test edited.
- [x] Each guard bites: resend when only middle messages changed, and that test goes red; drop the cut check, and that test goes red. Counting every message as kept turned 3 tests red; dropping `bodyCut` turned the cut test red; dropping the kept==total rule turned the plain llama-server test red.

For you: on the built-in engine at a small Context Size, play a thinking turn and ask Help a question near the edge. Check that both go through, and that a world too large for the engine shows the toast at once.

## Landed

**Not verified**

- None of the criteria. The live engine path is the For you line below.

**For you**

- For you: on the built-in engine at a small Context Size, play a thinking turn and ask Help a question near the edge. Check that both go through, and that a world too large for the engine shows the toast at once.
