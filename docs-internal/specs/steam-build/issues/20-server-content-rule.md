# 20: Add the Content Rule on the Server

Status: ready-for-agent
Blocked by: 04 — Measure the Content Rule; 07 — Sign In With Steam on the Server
Repo: FormamorphServer
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: Named risk: it changes the prompt text of every Steam request.
Spec: `docs-internal/specs/steam-build/spec.md` ("Content rule", the server bullet)

## What to build

A changed app can't leave out the content rule.

- The server puts the current rule into every request from a Steam account, in the place that ticket 04 chose. It removes any older copy first.
- The wording comes from the app repo's data file, through a script that copies it with its version. The server also knows the older versions, so it can remove them.
- A request that already holds the current rule in the right place keeps the same bytes, so caching still works.
- The added text never makes a request fail that the app had fitted to the window.
- Requests from Patreon supporters and Formamorph accounts don't change.

## Acceptance criteria

- [ ] A Steam request with no rule, an old rule, a changed rule or two rules leaves the server with the current rule once, in the right place.
- [ ] A request that already has it keeps the same bytes.
- [ ] A request that fills the window still passes with the rule added.
- [ ] A test fails when the server's copy has a different version than its source file, or the landing message says why it can't.
- [ ] Requests of other accounts keep the same bytes.
