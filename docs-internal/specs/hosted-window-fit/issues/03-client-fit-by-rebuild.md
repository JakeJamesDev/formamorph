# 03: Client Fit by Rebuild

Status: ready-for-agent
Blocked by: 02
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: high because it changes which story history the narrator sees on Formamorph AI and has a `For you:` line; Opus is the default.

## What to build

A long Formamorph AI game fits its prompt to the full window instead of failing. Passes with a trimmable part rebuild it smaller until the request fits.

- **Fit callback:** the stream spec may carry one. Given how far over the window the body is, it rebuilds the pass's trimmable part with a smaller budget and returns a new body. The pre-send check from 02 calls it until the body fits or the trimmable part is empty, and reports can't-fit only then.
- **Narration:** rebuilds its banded history with a smaller budget.
- **Thinking:** rebuilds its planner band with a smaller budget.
- **Help:** rebuilds its story so far and earlier exchanges with a smaller budget.
- **Hosted narration budget:** on Formamorph AI the banding takes the full window and does not subtract the output reserve or its own 5% margin. Other endpoints keep today's budget.
- **Tool rounds:** a round over the window calls the fit callback before it ends with can't-fit.

## Acceptance criteria

- [ ] A narration body over the window is rebuilt with less history and sends one that fits.
- [ ] A thinking body and a Help body over the window rebuild and fit.
- [ ] A body whose fixed parts are over the window still reports can't-fit, after the trimmable part is empty.
- [ ] A tool round over the window rebuilds and continues.
- [ ] On Formamorph AI, a narration with room keeps history up to the full window; on another endpoint the budget is unchanged.
- [ ] Each guard bites: keep the output reserve on Formamorph AI, and the full-window test goes red; skip the callback on a tool round, and that test goes red.

For you: play a long game on Formamorph AI past the window and check that the narrator keeps the recent story and the memories.
