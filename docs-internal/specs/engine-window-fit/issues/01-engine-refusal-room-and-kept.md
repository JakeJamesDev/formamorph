# 01: Engine Refusal Carries Its Room and Kept Count

Status: ready-for-human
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

- [x] A refusal from the proxy's own count carries the room and the kept count, and the kept count is under the uncut `n_prompt_tokens` when the policy cut messages. Proxy test with the fake llama-server. "carries the room it checked and the tokens of what the policy had to keep"; "counts the whole prompt as kept when the policy has nothing to drop".
- [x] Under Stop At Limit the kept count equals `n_prompt_tokens`. Proxy test. "Stop at Limit returns a context-length stop…".
- [x] A refusal from llama-server after the proxy cut the body carries the cut marker; one with an uncut body does not. Proxy test. "marks the server's own context error as cut…" and "restates the server's own context error…".
- [x] The pinned build's context error shape and its streaming behavior are checked against the real engine binary or its source at the pinned tag, and recorded in the spec. llama.cpp source at `b12199` (server-task.cpp, server-context.cpp, server-models.cpp); spec Further Notes.
- [x] Each guard bites: drop each new field, and its test goes red. Seven mutations (drop room, drop kept, kept = uncut, kept 0 when nothing droppable, drop cut marker, cut always, cut never), each red on its test.

## Landed

**Not verified**

- None. The check of the real engine binary used llama.cpp source at the pinned tag, not a run of the binary.

**For you**

- None. The fields are proxy-internal until tickets 02 and 04 read them.
