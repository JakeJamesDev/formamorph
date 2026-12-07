# 03: Client Fit by Rebuild

Status: ready-for-human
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

- [x] A narration body over the window is rebuilt with less history and sends one that fits. `hostedFit.test.ts` "rebuilds with less history, oldest first"; the banded case keeps the note and the newest turn.
- [x] A thinking body and a Help body over the window rebuild and fit. `hostedFit.test.ts` "rebuilds its planner band smaller"; Help "drops the oldest earlier exchange first", then "shrinks the story so far".
- [x] A body whose fixed parts are over the window still reports can't-fit, after the trimmable part is empty. `hostedFit.test.ts`: narration "after the history is empty", the note case, and Help "once the story is at its smallest".
- [x] A tool round over the window rebuilds and continues. `hostedFit.test.ts` "rebuilds the history, keeps the round, and continues".
- [x] On Formamorph AI, a narration with room keeps history up to the full window; on another endpoint the budget is unchanged. `hostedFit.test.ts` "the narration history budget"; `SettingsContext.hosted.test.tsx` reads the full window.
- [x] Each guard bites: keep the output reserve on Formamorph AI, and the full-window test goes red; skip the callback on a tool round, and that test goes red. Both went red with the bug put back, as did: no fit in the stream, Help's story before its exchanges, the unfitted capture, notes counted in the band's tokens, and the floor charged for the notes.

For you: play a long game on Formamorph AI past the window and check that the narrator keeps the recent story and the memories.

## Landed

**Not verified:**
- The game's own wiring of the narration refit in `GameViewer.tsx` has no test. The tests drive the same builders and `budgetFit` through the narration pass and the transport.
- The planner band's fit is sized by the band's own token count. No test tells that apart from sizing by the recap text, because both send nearly the same recap.
- The fit's stop when a rebuild holds no less is a safety net. With the notes left out of the size, a real builder reaches an empty trimmable part first, so no test drives the stop on its own.
- A fit on a later tool round keeps the AI context viewer's first-round messages as sent. No test covers it; it was checked by reading `requestTransport.ts`.

**For you:**
- Play a long game on Formamorph AI past the window and check that the narrator keeps the recent story and the memories.
- After a turn that had to fit, the Memory panel shows the memories from before the fit. A fit's trial builds leave the panel alone, so a can't-fit never empties it. Check whether that reads as wrong in play.
