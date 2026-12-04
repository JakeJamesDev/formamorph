# 06: Server Coded Errors

Status: ready-for-agent
Blocked by: None (can start immediately)
Repo: FormamorphServer
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: A small server change with in-repo examples (the responses that already send a code) and a result the HTTP tests check in full.

## What to build

The server can send an error that a client can translate (Q16, Q18).

- One helper sends a coded error. The response keeps its current shape: the English sentence stays in the `error` field. A `code` and a `params` object travel beside it.
- Every dynamic value in the sentence is also a named entry in `params`.
- Codes are `UPPER_SNAKE`. The lowercase hosted-AI codes stay as they are.
- Validation errors carry a code and values per item, beside the existing message.
- Convert one existing error that has a dynamic value as the proof case, and one validation rule.
- The other error strings stay as they are.
- The server's developer docs state the convention: the helper, the code style, and that a code never changes once released.

## Acceptance criteria

- [ ] The proof route answers with the same status and the same English `error` text as before, plus `code` and `params`.
- [ ] Each dynamic value in the proof sentence appears in `params` under a name.
- [ ] The proof validation rule answers with a code and its values on the item, and the same message as before.
- [ ] A response sent through the helper without a code fails a test, so a new error cannot skip the code.
- [ ] Existing server tests pass unchanged.
- [ ] The ticket names the two proof codes and their `params` names, so ticket 07 can use them.
- [ ] The server docs state the convention.
