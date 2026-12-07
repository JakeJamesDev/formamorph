# 01: Engine Refusal Carries Its Room and Kept Count

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: medium because the scope is clear and the proxy's context-stop tests with the fake llama-server check the result; Opus is the default.

## What to build

The built-in engine's context refusal tells the game exactly how far over it was and whether it already cut the body. Spec Implementation Decisions, "Engine proxy error".

- **Room.** The proxy's context stop adds the prompt room it checked against (the slot's context less the answer's reserve) beside `n_prompt_tokens` and `n_ctx`.
- **Kept count.** It adds the tokens of what the Context Overflow policy had to keep. Under Stop At Limit that is the whole prompt.
- **Cut marker.** When llama-server itself refuses a body the proxy already cut, the stop marks it as cut.
- **Upstream shape.** Check the pinned llama-server build's own context error: a 400 with `exceed_context_size_error`, `n_prompt_tokens` and `n_ctx`, sent before any stream on a streaming request. Record the result in the spec's Further Notes. If the shape differs, stop and tell the spec session.
- The message text and status code stay as they are.

## Acceptance criteria

- [ ] A refusal from the proxy's own count carries the room and the kept count, and the kept count is under the uncut `n_prompt_tokens` when the policy cut messages. Proxy test with the fake llama-server.
- [ ] Under Stop At Limit the kept count equals `n_prompt_tokens`. Proxy test.
- [ ] A refusal from llama-server after the proxy cut the body carries the cut marker; one with an uncut body does not. Proxy test.
- [ ] The pinned build's context error shape and its streaming behavior are checked against the real engine binary or its source at the pinned tag, and recorded in the spec.
- [ ] Each guard bites: drop each new field, and its test goes red.
