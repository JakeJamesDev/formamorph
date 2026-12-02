# 01: Offline Cost Model

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

Careful accounting across every request type; little code.

## What to build

A script that prices one turn with and without the selector, with no model calls (Q23, Q24; spec: Cost model).

- From the stored story chains, build every request a turn sends under each arm, with the app's own builders and full prompts for an average authored world: narration, planner, choices, stat updates and the other passes as they are, selector, summary, and Formaquestion where it reads the story.
- Report input and output tokens per turn at 50, 100 and 200 turns, for summaries of about 90 and about 290 characters.
- Price each request with no caching and with the shared prefix cached, using the provider's public list prices. Report both bounds. Keep any figure that describes the production service out of the repo.
- The stored chains are in the main checkout's untracked `.scratch/keep-every-memory/` (`facts.json`, `dlg.json`, `replay.json`). Ask if they are missing.

Mark: a saving of at least 5% of turn cost at 50 turns, and no rise at 100, under at least one caching bound. The ticket ends with a `## Verdict` section: pass or fail against its mark, the numbers, and what they do not show. On a fail, the landing message to the spec session says so in its first words.

## Acceptance criteria

- [ ] The script prints tokens and cost per request type, per arm, per length and per caching bound
- [ ] Arms differ only in requests that carry memories, shown by a byte comparison of every other request
- [ ] A run with a fixed input gives the same output twice
- [ ] The notes hold the table and how to run it
- [ ] The ticket has its `## Verdict`
