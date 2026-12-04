# 06: Server Coded Errors

Status: ready-for-human
Base: a5bd133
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

- [x] The proof route answers with the same status and the same English `error` text as before, plus `code` and `params`. HTTP test "the proof error: a short new password" (400, exact body).
- [x] Each dynamic value in the proof sentence appears in `params` under a name. Same test: `params.count` is the constant and appears in the sentence; it went red with `count: 7`.
- [x] The proof validation rule answers with a code and its values on the item, and the same message as before. HTTP test "puts the code and its value on the item and keeps the message" (exact body).
- [x] A response sent through the helper without a code fails a test, so a new error cannot skip the code. `sendCodedError` "refuses no code" and "refuses a validation rule without a code when the route is built".
- [x] Existing server tests pass unchanged. `npm test` gate green; the branch edits no existing test file.
- [x] The ticket names the two proof codes and their `params` names, so ticket 07 can use them. See "Proof codes".
- [x] The server docs state the convention. "Coded errors" section in `docs-internal/server.md`.

## Proof codes

| Code | `params` | Where | English sentence |
|---|---|---|---|
| `NEW_PASSWORD_TOO_SHORT` | `count` (number, 6) | `POST /api/auth/change-password`, top-level `error`, `code`, `params` | New password must be at least 6 characters long |
| `PASSWORD_TOO_SHORT` | `count` (number, 6) | `POST /api/auth/register`, on the `errors[]` item: `msg`, `code`, `params` | Password must be at least 6 characters long |

A validation response has no top-level `code`. The reset-password validator sends the first sentence with no code.

## Landed

**Not verified**

- None.

**For you**

- Nothing to judge by play. The change adds fields to two error responses.
