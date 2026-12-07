# 04: Trim and Resend on an Engine Refusal

Status: ready-for-agent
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

- [ ] A refusal whose rebuild changes the last user turn (the planner band) is resent once and succeeds. Stream test with a fake fetch.
- [ ] Help's fit is called until the estimate fits the room, then one resend. Stream test.
- [ ] A rebuild that changes only middle messages (narration history) is not resent and becomes a can't-fit. Stream test.
- [ ] A second refusal becomes a can't-fit with the source's numbers. Stream test.
- [ ] A refusal marked as cut gets no retry. Stream test.
- [ ] A tool round gets at most one resend. Tool-loop test.
- [ ] Formamorph AI's retry is unchanged. Existing hosted tests stay green untouched.
- [ ] Each guard bites: resend when only middle messages changed, and that test goes red; drop the cut check, and that test goes red.

For you: on the built-in engine at a small Context Size, play a thinking turn and ask Help a question near the edge. Check that both go through, and that a world too large for the engine shows the toast at once.
