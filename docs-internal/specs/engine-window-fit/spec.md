# Spec: Engine Window Fit

Status: done
Status note: 2026-12-08. Tickets 01 to 04 are done; the last landing is 592dba0b9. Review: spec text corrected, fixes in 65820e9f2. 1 gap and 79 mutant survivors deferred to the backlog. Closed red: App.shell.test.tsx and statCodeExecutor.preludeCost.test.ts failed under full-suite load and pass alone; both are outside this effort.
Spec session: engine-window-fit — spec

## Problem Statement

Players on the **built-in engine** get a raw "Failed to process AI request" dialog with HTTP 400 in the middle of a game (bug 285).

- The engine loads a model at the player's **Context Size** (8,192 by default). Its proxy keeps room for the request's answer (the request's `max_tokens`, capped at half the slot's context). The prompt gets the rest: 5,632 tokens in the report.
- The proxy counts the rendered prompt exactly. Under the **Context Overflow** policy (Truncate Middle by default) it drops whole middle messages, oldest first. When what it must keep is still over, it refuses with `exceed_context_size_error`, `n_prompt_tokens` (the uncut total) and `n_ctx`.
- Under Truncate Middle the engine keeps the system turn, the first user turn, the last user turn and any tool round after it. In narration, every history turn sits between them, so a refusal means the system prompt plus the current turn is over.
- Hosted Window Fit gave Formamorph AI a fit-by-rebuild, one retry and a can't-fit toast. None of it runs for the built-in engine or for a player's own llama-server, which sends the same error.

## Solution

When an endpoint refuses a prompt with the llama-server context error, the game rebuilds the pass's trimmable part to the endpoint's exact count. It resends once, and only when the rebuild changes a message the engine keeps. Otherwise, or when the resend is refused again, the player gets the can't-fit toast with exact numbers. On the built-in engine the toast points at Context Size and Max Output Tokens and offers the engine's settings. On a player's own llama-server it names that server's context.

## Rulings

- **Q1.** Any endpoint whose 400 carries `exceed_context_size_error` with numeric `n_prompt_tokens` and `n_ctx` gets the fit. That covers the built-in engine and a player's own llama-server. No endpoint check.
- **Q2.** The engine's Context Overflow policy cuts first. The player's setting is unchanged. (Refined by Q9.)
- **Q3.** No count before sending. A refusal costs a local send and count. (Replaced by Q12 for game turns.)
- **Q4.** On the built-in engine the can't-fit toast offers Open engine settings, which lands on the panel that holds Context Size and Max Output Tokens. Open in World Editor stays for a game turn. The Patreon tier button never shows here.
- **Q5.** The built-in engine's toast uses exact numbers, with no "~", and names Context Size and Max Output Tokens. (Wording replaced by Q10.)
- **Q6.** On a player's own llama-server the toast says the endpoint's context holds the room in tokens. Open in World Editor is its only button, for a game turn.
- **Q7.** One resend at most, as on Formamorph AI. In a tool loop that is one resend per round.
- **Q8.** The measured characters per token is not carried into later turns' budgets.
- **Q9.** Q2 reopened on review evidence. The game resends only when the rebuild changes a message the engine keeps: the system turn, the first user turn, or the last user turn and what follows it. A rebuild that changes only middle messages can't help, so the can't-fit toast shows at once. This makes the retry pay for the planner band and Help's story so far. In narration, where the trimmed history is all in the middle, a refusal goes straight to the toast.
- **Q10.** Q5's arithmetic is not always true: the answer's room can come from a pass's own cap or Thinking Room, the engine caps it at half the context, and parallel requests split the context. The toast names both settings without the subtraction. Direction: "The opening turn for this world needs 6,787 tokens. With your Context Size and Max Output Tokens, the built-in engine has room for 5,632." Final wording follows the Writing Guide. Open engine settings shows on every built-in engine can't-fit.
- **Q11.** A background pass that can't fit on the engine is sent and refused every turn. The cost is accepted. Its toast still shows once per pass per session.
- **Q12.** Q3 reopened on new evidence, 2026-12-22. A sample prompt 50 tokens over made Truncate Middle drop the whole memory block. The game now counts a turn request that has a fit before it sends, on every endpoint of the player's own, the built-in engine included. Over the context, it trims the history first. A request that still can't fit is sent, and the refusal path above applies. Help keeps Q3.
- **Seams.** The request stream against a fake fetch, the engine proxy test with the fake llama-server, and the can't-fit toast test. All exist today.

## User Stories

1. As a player on the built-in engine, I want a thinking turn that runs slightly over the engine's room to trim its planner context and go through, so that my game keeps going.
2. As a player using Help on the built-in engine, I want Help's story so far to trim and go through, so that Help answers instead of failing.
3. As a player on the built-in engine, I want the engine's own Context Overflow setting to keep dropping old history as it does today, so that long games keep going without the game's help.
4. As a player on the built-in engine, I want a narration turn whose world prompt and current turn can't fit to tell me at once, so that I don't wait for a resend that can't work.
5. As a player on the built-in engine, I want the world's own text never cut without my knowing, so that the narrator never plays a world with missing rules.
6. As a player on the built-in engine, I want a short toast that names the tokens the prompt needs and the room the engine has, so that I understand at a glance why it failed.
7. As a player on the built-in engine, I want the toast to name Context Size and Max Output Tokens, so that I know which settings move the room.
8. As a player on the built-in engine, I want a button that opens the engine's settings, so that I can raise Context Size or lower Max Output Tokens.
9. As a player whose prompt is routed to the engine while another endpoint is active, I want that button to open the engine's settings, not the active endpoint's, so that I change the right thing.
10. As a player, I want the needed number to be what the engine had to keep, not the whole history, so that the number is the real shortfall.
11. As a player starting a world, I want the toast to say it is the opening turn that doesn't fit, so that I can find the same number in the Test Bench.
12. As a player at a location, I want the toast to name the location, so that I know which place's text is too large.
13. As an author, I want Open in World Editor to land on the Test Bench instrument that shows the number, so that I know what to shrink.
14. As a player on my own llama-server, I want the same trim and retry, so that my game keeps going on my own server too.
15. As a player on my own llama-server, I want the toast to name my server's context size, so that I know my server's launch setting is the limit.
16. As a player on my own llama-server, I want no settings button that can't fix it, so that I'm not sent somewhere useless.
17. As a player, I want a background pass that can't fit to tell me once per session, not every turn, so that the toasts don't pile up.
18. As a player, I want a repeat of the same can't-fit to replace the open toast, so that it never shows stale numbers.
19. As a player, I want no Report button on a can't-fit, so that I'm not asked to report something my settings or the world cause.
20. As an author in the World Editor, I want a generate button that doesn't fit to show the same toast, so that I see the same numbers there.
21. As a player, I want the AI Context viewer to show the request that was actually sent after a trim, so that what I inspect matches what the model saw.
22. As a player on Formamorph AI, I want nothing to change, so that the hosted fit keeps its own numbers and its tier button.
23. As a player on LM Studio or a cloud provider, I want their context errors to stay as they are today, so that nothing guesses at numbers those endpoints don't send.

## Implementation Decisions

- **Engine proxy error.** The proxy's context stop adds fields beside `n_prompt_tokens` and `n_ctx`: the prompt room it checked against, the tokens of what it had to keep, and the Context Overflow policy that ran. When llama-server itself refuses a body the proxy already cut, the stop marks it as cut. A plain llama-server sends none of these fields: the client reads the room as `n_ctx` and the kept count as `n_prompt_tokens`. The client never copies the proxy's reserve formula.
  - Ticket 01 ruling: the fields sit in the stop's `error` object as `n_prompt_room`, `n_kept_tokens`, and `body_cut: true` (present only when llama-server refused a body the proxy cut).
  - The kept count is the prompt with every message the policy may drop dropped: the largest cut it tries. With nothing droppable, or under Stop At Limit, it equals `n_prompt_tokens`.
  - A refusal from llama-server that the proxy relays carries both fields too: the room for that body, and the server's own `n_prompt_tokens` as the kept count.
- **Reading the refusal.** The request stream reads a 400 with `exceed_context_size_error` and numeric counts into the over-window shape the hosted path uses. The estimate is the kept count, and the window is the room. The ratio is the reduced JSON characters of the sent body (as the hosted count measures them) divided by `n_prompt_tokens`. That keeps the fit's cut in the client's 4-characters-per-token units. A refusal of a cut body gets no retry, because its count and the sent body differ.
- Ticket 02 rulings:
  - The source comes from the target: the engine flag means built-in engine, the hosted flag means Formamorph AI, and anything else is another endpoint. The proxy fields pick only the numbers. The room is `n_prompt_room`, else `n_ctx`. The kept count is `n_kept_tokens`, else `n_prompt_tokens`.
  - A hosted target never reads `exceed_context_size_error`.
  - A `body_cut` refusal is a can't-fit with its numbers. Ticket 04 keeps it out of the retry.
  - The details lines are the request lines, then the exact labels, then the server Status and Message. They carry no raw response body, because the labels already hold its numbers.
  - Toast ids stay per form (turn or prompt) and are shared across sources.
  - Ticket 04 owns the ratio. Ticket 02 does not compute it.
  - "Hosted tests stay green untouched" means hosted behavior is unchanged. An expected can't-fit record may gain `source: 'hosted'`, with the same numbers and tier flag. The absence of a source never reads as hosted.
- **Source.** The over-window shape gains a source: Formamorph AI, the built-in engine, or another endpoint. Only the hosted source carries the larger-tier flag. The doc of the can't-fit check changes: an engine can't-fit was sent.
- **Retry.** The existing one-resend loop accepts the engine refusal as a second trigger beside the hosted `window_exceeded`. Fit callbacks already reach every target. After the refusal, the stream calls the pass's fit callback until its estimate at the measured ratio is at or under the room, or the fit returns nothing. This matters for Help, whose fit drops one exchange per call. It resends only when the kept-part estimate reaches the room. A rebuild that changes only middle messages never lowers that estimate, so it ends at the can't-fit unsent (Q9). A rebuild no smaller than the last one stops the loop.
- Ticket 04 rulings:
  - **What the loop estimates.** It estimates the kept part, not the whole body: `n_kept_tokens` plus (the reduced characters of the kept messages in the new body, less the same in the sent body) divided by the ratio. The fit loop runs until that estimate is at or under the room, or the fit returns nothing.
  - **The kept set follows the engine's Context Overflow policy.** Truncate Middle keeps the system turn, the first user turn before the last user turn, and the last user turn with everything after it. Rolling Window keeps the system turn and the last user turn with everything after it. The proxy's context stop reports the policy that ran as `overflow_policy`, beside `n_kept_tokens`. A refusal without it uses the rule for when the kept count equals the total.
  - **When nothing was dropped.** When the kept count equals the total (a plain llama-server, or Stop At Limit), every message counts as kept. Any change then passes the Q9 rule, and the estimate uses the whole body. So narration on a plain llama-server gets the trim and one resend. Narration on the engine under Truncate Middle still goes straight to the toast.
  - **Help.** Help's fit drops its oldest exchange first, which changes a kept message. The loop keeps calling until the kept part fits, or the fit returns nothing and the can't-fit shows.
  - **Small rules.** The fit receives the estimate, the room as the window, the ratio, and no larger tier. A refusal with no fit, or with `body_cut`, stays ticket 02's can't-fit at once.
- **Can't-fit after a refusal.** A second refusal, or a refusal the fit can't help, becomes the existing can't-fit error with the source's numbers, never the raw HTTP failure. Its details lines use exact-count labels for the engine and endpoint sources.
- **Fit callbacks.** Narration history, the planner band and Help's story so far keep their Hosted Window Fit callbacks unchanged.
- **Copy.** The can't-fit text picks its second sentence by source: the Formamorph AI window (unchanged, with "~"), the built-in engine's room with both setting names (Q10), or the endpoint's context (Q6). The first sentence keeps the opening, location and prompt subjects. The engine and endpoint forms drop the "~".
- **Toast actions.** Open in World Editor as today for a game turn. Open engine settings for the built-in engine source. See Tiers on Patreon only for the hosted source with a larger tier.
- **Engine settings landing.** Today the settings Text tab edits the active preset, and the engine panel shows only when the engine is active. The landing opens the engine preset's panel whatever preset is active. It gets a surface id and a dev route.
  - Ticket 03 rulings:
    - The preset select acts as it does today: picking a preset makes it active, and the editor follows it. The select shows Built-In Engine during the landing, so picking that same value does nothing.
    - The landing lasts until Settings closes or the player picks a preset. Switching tabs inside Settings keeps it.
    - The landing pulses the Context Size row with the existing Take Me There pulse.
    - The button label is "Open Engine Settings". On a game turn it comes after Open in World Editor.
    - The surface is a new Endpoints ledger entry for the built-in engine, with no tab of its own. Help's Take Me There can route there too.
- **Once per pass.** The once-per-request-type claim already covers every target, through the app's hosted session. It stays there. A hosted can't-fit and an engine can't-fit of the same request type share one claim per session.
- **Dev routes.** The engine and endpoint forms get dev routes beside the existing can't-fit routes.
- No save or world shape change. No FormamorphServer change.

## Testing Decisions

- Tests drive the public seam and assert what the player or the next request sees: the body that was resent, the error kind and its numbers, the toast's text and buttons. They never assert private helpers or mirror the rebuild formula.
- **Request stream** (prior art: the Hosted Window Fit stream and transport tests). A fake fetch answers the first send with the llama-server 400. Cases:
  - A rebuild that changes the last user turn is resent once and succeeds.
  - A rebuild that changes only middle messages is not resent and becomes a can't-fit.
  - A second refusal becomes a can't-fit with the source's numbers.
  - No fit callback becomes a can't-fit.
  - A refusal marked as cut gets no retry.
  - A 400 without the counts stays a plain HTTP failure.
  - Formamorph AI behavior is unchanged.
- **Engine proxy** (prior art: the proxy's context-stop tests with the fake llama-server). The stop carries the room and the kept count for its own count. It marks a cut body when the server's own context error comes back.
- **Can't-fit toast** (prior art: the failure-toast test). Each source renders its sentence and buttons. A repeat replaces the open toast. Open engine settings lands on the engine panel while another preset is active.
- Each guard is shown to fail with its bug put back.

## Out of Scope

- Counting a Help request before sending (Q3, Q12).
- Carrying the measured ratio into later budgets (Q8).
- Skipping a background pass that keeps failing (Q11).
- LM Studio's and cloud providers' context errors, which carry no counts.
- Changing the Context Overflow policy or its default.
- The client's 4-characters-per-token estimate.

## Further Notes

- The 285 reporter can avoid it now: Max Output at 1,024 leaves 7,168 prompt tokens, which fits the 6,787 sent.
- Verified against llama.cpp source at the pinned tag `b12199` (ticket 01): the context error is HTTP 400 `{"error":{"code":400,"message":…,"type":"exceed_context_size_error","n_prompt_tokens":N,"n_ctx":C}}`, where `n_ctx` is the slot's context (`server-task.cpp` `server_task_result_error::to_json`, `server-context.cpp` `send_error`). On a streaming request the first result is read before any stream starts, and an error there goes out as that plain 400 (`server-context.cpp`, "in streaming mode, the first error must be treated as non-stream response"). The router copies the child's status and body (`server-models.cpp` `server_http_proxy`). The fake server matches.
- Builds on Hosted Window Fit (`docs-internal/specs/hosted-window-fit/`). Its rulings on subjects, the World Editor landing and replace-on-repeat apply unchanged.
