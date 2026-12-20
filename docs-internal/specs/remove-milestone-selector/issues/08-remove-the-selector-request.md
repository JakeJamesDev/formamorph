# 08: Remove the Selector Request

Status: ready-for-human
Blocked by: 07
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: named risk: the save export shape changes (the stored selection field goes) and the Background Pass Queue's order changes.

## What to build

The game stops sending the selector request; every memory stays until the player forgets it (spec: The build; Q12, Q14, Q17).

- **Background Pass Queue:** the milestone pass, its request, its order slot, its stored selection and the rule that it waits for every due digest go. Discover, describe item, digest and diary keep their order.
- **Saves:** loading ignores and drops the stored selection; nothing writes it. Let-go memories return unless the player forgot them. Pins, notes and edits survive. ⚠️ Save export shape: a field is removed; the version is the user's call.
- **Weights:** new turns get none and rank as neutral; stored weights and the player-rewrite weight keep working.
- The selection-side force-keep of the opening goes; trimming keeps it (07).
- **Formamorph AI:** the client's Usage breakdown still maps the old request type to Memory.
- **Scripts:** `kept` is true unless the memory is forgotten; the changelog and scripting docs say so.
- **Docs:** the Memory page, help topics and the AI context views describe the new rule; the line that says the story prunes memories on purpose goes. Copy follows the Writing Guide.
- The Turn Pipeline parity record loses the request.
- The probes keep the frozen selector copy; production code loses the parsers.

## Acceptance criteria

- [x] A finished digest starts no further memory pass; remaining passes keep their order
- [x] An old save with verdicts loads, drops the field, and keeps pins, notes and edits; let-go memories return, forgotten ones stay forgotten
- [x] The memory ledger shows kept, let go and held rows per pin, and old verdicts change nothing
- [x] `memories` script surface: `kept` matches the new rule
- [x] Docs and help describe the new rule
- [x] Changelog fragment written

## Landed

**Not verified**
- The three memory probes typecheck but did not run; they need their data folders. They now always strip links from the selector request, as the frozen copy does.
- `statCodeExecutor.preludeCost.test.ts` failed 3 of 4 gate runs under load (1-7% over 1.5x); it passes alone, and this diff does not touch it. It stays a known flaky test for the Script Landing Freeze effort.
- `memory-fact-check.cli.ts:130` has a type error from before this ticket (a narration pass body missing `silent` and `quiet`).

**For you**
- ⚠️ Save export shape: saves no longer write `milestoneSelection`. Recorded as additive, since 3.9.0 reads a missing selection as none. The version is your call.
- The Memory tab still has the Clear the Pin and Let the Story Decide button; ticket 09 renames it. Settings → Prompts still lists Milestone Select, with no request drawn under it; ticket 10 removes it.
- The de, es and ru hover text for `kept` now needs review.

Review: two agents, standards and spec. Folded in: help topics, stale comments, the root glossary, the Memory page's order line, the anatomy tests, ported parser tests.
