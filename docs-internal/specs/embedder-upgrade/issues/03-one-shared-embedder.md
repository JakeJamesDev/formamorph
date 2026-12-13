# 03: One Shared Way to Run the Model

Status: ready-for-agent
Blocked by: 02
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Default model at high: the gates never load the model, so a wrong vector passes them. The evidence is the byte comparison in the criteria.

## What to build

Spec: "Queries and documents differ" and "One shared load-and-embed module". The change that makes ticket 05 easy. The model stays MiniLM, and every vector stays the same.

- One module loads the embedding model and turns texts into normalized vectors. The device is a parameter: WASM in the worker, the default in Node.
- The worker, the help-vector build, the shared Node embedder of the probes, and every probe with its own copy of the model call use this module. The spec lists the probes. One of them has the model id written in by hand, so it takes the app's id.
- Every embed call says whether its texts are queries or documents. The argument is required, in the embedding client and in the help window's embedder interface. MiniLM treats both the same.
- The spec lists which call is which. The Test Bench's pasted text and the discovered-character rewrite are queries.

This ticket owns the embed call of the embedding client. Ticket 04 can run at the same time and owns its load and download state.

## Acceptance criteria

- [ ] The same texts give byte-equal MiniLM vectors before and after, in Node and in a browser worker. The comparison and its result are in this ticket.
- [ ] A rebuild of the section vectors changes no file.
- [ ] A call without a role fails the typecheck.
- [ ] A test proves the role that each call site passes: the action, the recall query, the help question, the Test Bench text, the character rewrite, and each kind of document.
- [ ] A search finds no other direct use of the model call in the app, the scripts or the probes.
- [ ] Each moved probe starts and reports the same numbers as before.
- [ ] Changelog fragment (tooling).
