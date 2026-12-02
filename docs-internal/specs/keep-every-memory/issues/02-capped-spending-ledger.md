# 02: Capped Spending Ledger

Status: ready-for-agent
Repo: FormamorphServer
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

A money guard; its failure modes need tests.

## What to build

A paid run mode for the hosted live harness that cannot pass a cap (Q18, Q25; spec: The Formamorph AI run).

- Input: a list of request bodies, each with its prompt type, an arm label and a wait before sending. Output: one row per response with the provider's billed cost, cost source, tokens, cached tokens and type. The same file format serves the smoke and the full run.
- The total is saved outside the in-memory database and survives a restart. A run starts from it.
- Only a billed cost counts as measured. A computed or estimated cost counts as spent at twice its value and is reported apart.
- Before each call, reserve twice the call's worst case, because the proxy can retry once. Stop if the reserve would pass the cap. Retry rows count.
- Send the prompt type header. The seeded test account's weekly, daily and tier budgets must not end the run first.
- Refuse to run without the testing key setup. Never reach the production API or key. Never print a key.

## Acceptance criteria

- [ ] A run stops before the first call whose reserve would pass the cap, proved with a stub provider
- [ ] Stopping and starting again keeps the total, proved with a stub provider
- [ ] A response with no billed cost counts double and shows apart, proved with a stub provider
- [ ] A retried call counts both rows, proved with a stub provider
- [ ] Rows carry the prompt type
- [ ] No paid call is made by the tests or by this ticket
