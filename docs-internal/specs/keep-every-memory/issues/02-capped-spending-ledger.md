# 02: Capped Spending Ledger

Status: ready-for-human
Base: b7e9878
Repo: FormamorphServer
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

A money guard; its failure modes need tests.

## What to build

A paid run mode for the hosted live harness that cannot pass a cap (Q18, Q25; spec: The Formamorph AI run).

- Input: a list of request bodies, each with its prompt type, an arm label and a wait before sending. Output: one row per response with the provider's billed cost, cost source, tokens, cached tokens and type. The same file format serves the smoke and the full run.
- The total is saved outside the in-memory database and survives a restart. A run starts from it.
- Only a billed cost counts as measured. A row without complete token counts counts at twice its worst case; a complete one without a cost, at twice its computed cost; a plain HTTP error, at twice its estimate. Each is reported apart.
- Before each call, reserve four times the call's worst case: the proxy can retry once, and an unbilled row counts double. Stop if the reserve would pass the cap. Retry rows count.
- Send the prompt type header. The seeded test account's weekly, daily and tier budgets must not end the run first.
- Refuse to run without the testing key setup. Never reach the production API or key. Never print a key.

## Acceptance criteria

- [x] A run stops before the first call whose reserve would pass the cap, proved with a stub provider: "stops before the first call whose reserve would pass it"
- [x] Stopping and starting again keeps the total, proved with a stub provider: "keeps the total and starts from it"; also the real command, run twice
- [x] A response with no billed cost counts double and shows apart, proved with a stub provider: the "cost the provider did not bill" tests, one per class
- [x] A retried call counts both rows, proved with a stub provider: "counts both rows, each with its own cost"
- [x] Rows carry the prompt type: "writes one row per response", read from the usage row
- [x] No paid call is made by the tests or by this ticket: every provider is a local stub

## Landed

All tests are in FormamorphServer `tests/hostedAiPaid.test.js`. The command and its rules are in `docs-internal/server.md`, "Run a list under a hard cap".

**Not verified**

- Nothing ran against the real provider. Ticket 03 is the first to see its real usage block.

**For ticket 03**

- Start the saved total once with `--new-ledger`. Hold $0.30 with `--cap 0.30`: it reads the saved total, so a restart keeps it. `--run-cap` starts again at each run.
- A streamed 1-token reply whose only token has no text is sent twice and can bill twice. Put `"stream": false` in those bodies.
- A row can be `ok` and cost its worst case, when the provider sends no complete usage block. Check `costClass` before comparing costs.

**For you**

- None.
