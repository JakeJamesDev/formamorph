# 04: Move the GameplayContext Save and Load Suites to the Family

Status: ready-for-agent
Blocked by: 02
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Default rule: a mechanical test move under a fixed contract (spec Q8 amendment), with the family's own tests as the example.

**What to build:** the contract step. The GameplayContext suites that call the context's save, autosave and load move to the family, and those calls leave GameplayContext (spec Q8, Q9). About 38 suites and 175 calls at the spec's commit.

- [ ] Each suite's cases run against the family over real stores and fake-indexeddb, and keep their assertions. The moved suites go in new family test files of their own, not in the files tickets 01 to 03 write.
- [ ] GameplayContext no longer holds the save, autosave and load calls, the load notice display or the applied-load step. It keeps its providers, the restore-failure call, the log's end ref, and the game-state load and save calls the view uses.
- [ ] The legacy load cases use the in-process flatten as the family's worker.
- [ ] No other caller of the removed calls remains in the source or the tests.
